import { randomUUID } from "crypto";
import prisma from "@/lib/prisma";
import { sendOrderConfirmation, sendOrderNotification } from "@/lib/email";
import { type AutoOffer } from "@/lib/auto-offers";

/**
 * Website ↔ POS hand-off for takeaway and delivery orders.
 *
 * The POS reads website orders straight from the shared Order table, so everything
 * staff need is written here: items, customer name/phone/address (deliveryDetails),
 * delivery fee, discount, payment, and a link to the phone-keyed customer profile
 * (the POS's `customers` table) so both channels share one profile per phone number.
 */

/** Must match the POS (env RESTAURANT_ID there, default "anand-main"). */
export const RESTAURANT_ID = process.env.RESTAURANT_ID ?? "anand-main";

export const DELIVERY_FEE = 2.99;
export const FREE_DELIVERY_THRESHOLD = 25;

export function deliveryFeeFor(mode: "delivery" | "takeaway", subtotal: number) {
  return mode === "delivery" && subtotal < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE : 0;
}

// Same rule as the POS (src/lib/phone.ts): digits only, leading 44 folded to 0.
export function normalisePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("44")) return "0" + digits.slice(2);
  return digits;
}

const POSTCODE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;

/** Splits the website's free-text address into the POS's contact fields. */
export function splitAddress(address: string) {
  const m = address.match(POSTCODE_RE);
  const postcode = m ? `${m[1]} ${m[2]}`.toUpperCase() : "";
  const lines = address
    .replace(POSTCODE_RE, "")
    .split(/\n|,/)
    .map((l) => l.trim())
    .filter(Boolean);
  return { postcode, addressLine1: lines[0] ?? "", street: lines.slice(1).join(", ") };
}

export interface ContactSnapshot {
  name: string;
  phone: string;
  postcode: string;
  addressLine1: string;
  street: string;
  town?: string;
}

// ── Offers ───────────────────────────────────────────────────────────────────

type OfferRow = {
  code: string; title: string; discount: number; isPercent: boolean; isGeneral: boolean;
  minSpend: number; nudgeAt: number | null; autoApply: boolean; active: boolean;
  channels: string[]; validFrom: Date | null; expiresAt: Date; maxUses: number | null; useCount: number;
};

function usableOnline(o: OfferRow, now = new Date()) {
  return (
    o.active &&
    o.channels.includes("online") &&
    (!o.validFrom || o.validFrom <= now) &&
    o.expiresAt >= now &&
    (o.maxUses == null || o.useCount < o.maxUses)
  );
}

/** Automatic (no-code) offers currently valid on the website. */
export async function loadAutoOffers(): Promise<AutoOffer[]> {
  const rows: OfferRow[] = await prisma.offer.findMany({ where: { autoApply: true, active: true, isGeneral: true } });
  return rows
    .filter((o) => usableOnline(o))
    .map((o) => ({
      code: o.code, label: o.title, discount: o.discount, isPercent: o.isPercent,
      minSpend: o.minSpend, nudgeAt: o.nudgeAt,
    }));
}

/** £ off for a typed code, or an error message. Same rules as /api/offers/validate plus minimum spend. */
export async function codeDiscount(code: string, subtotal: number): Promise<{ amount: number } | { error: string }> {
  const offer: OfferRow | null = await prisma.offer.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!offer || !usableOnline(offer)) return { error: `The code ${code} is no longer valid.` };
  if (subtotal + 0.001 < offer.minSpend)
    return { error: `The code ${offer.code} needs a minimum spend of £${offer.minSpend.toFixed(2)}.` };
  const raw = offer.isPercent ? (subtotal * offer.discount) / 100 : offer.discount;
  return { amount: Math.min(subtotal, Math.round(raw * 100) / 100) };
}

// ── Customer profile (shared with the POS) ───────────────────────────────────

/** Creates or updates the phone-keyed customer profile and returns its id. */
async function upsertCustomer(
  db: typeof prisma,
  contact: ContactSnapshot,
  email: string | null,
  countOrder: boolean
): Promise<string | null> {
  const phoneNormalised = normalisePhone(contact.phone);
  if (phoneNormalised.length < 7) return null;
  const details = {
    name: contact.name,
    phone: contact.phone,
    ...(email ? { email } : {}),
    // Keep a saved address when this order is a collection (no address given)
    ...(contact.addressLine1 ? { addressLine1: contact.addressLine1, street: contact.street, postcode: contact.postcode } : {}),
  };
  const now = new Date();
  const row = await db.customer.upsert({
    where: { restaurantId_phoneNormalised: { restaurantId: RESTAURANT_ID, phoneNormalised } },
    create: {
      id: `cust-${randomUUID()}`,
      restaurantId: RESTAURANT_ID,
      phoneNormalised,
      postcode: "", addressLine1: "", street: "",
      ...details,
      orderCount: countOrder ? 1 : 0,
      lastOrderAt: countOrder ? now : null,
    },
    update: {
      ...details,
      anonymisedAt: null,
      ...(countOrder ? { orderCount: { increment: 1 }, lastOrderAt: now } : {}),
    },
    select: { id: true },
  });
  return row.id;
}

// ── Placing an order (paid in person) ────────────────────────────────────────

/** How the customer pays: in the shop when collecting, or to the driver on delivery. */
export function paymentNote(mode: "delivery" | "takeaway"): string {
  return mode === "delivery"
    ? "Pay the driver when your order arrives"
    : "Pay in the shop when you collect";
}

/**
 * Website orders are not paid online. The customer pays in the shop on collection,
 * or the driver on delivery, and staff take that payment on the POS as for any till
 * order. So a placed order is written straight to the kitchen: status CONFIRMED,
 * sentToKitchen, paymentStatus "unpaid".
 *
 * Inside one transaction this links the phone-keyed customer profile, creates the
 * order and counts the discount code's use; then the confirmation email goes to the
 * customer and the notification to the restaurant.
 */
export async function placeOnlineOrder(
  data: Record<string, unknown> & { guestEmail: string | null; discountCode: string | null },
  contact: ContactSnapshot
): Promise<{ id: string; orderNumber: number }> {
  const order = await prisma.$transaction(async (tx: typeof prisma) => {
    const customerId = await upsertCustomer(tx, contact, data.guestEmail, true);
    const created = await tx.order.create({
      data: {
        ...data,
        status: "CONFIRMED",
        paymentStatus: "unpaid",
        sentToKitchen: true,
        customerId,
        deliveryDetails: { ...contact },
      },
      select: { id: true, orderNumber: true },
    });
    if (data.discountCode) {
      await tx.offer.updateMany({ where: { code: data.discountCode }, data: { useCount: { increment: 1 } } });
    }
    return created;
  });

  await sendOrderEmails(order.id);
  return order;
}

async function sendOrderEmails(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return;
  const contact = (order.deliveryDetails ?? null) as ContactSnapshot | null;
  const name = contact?.name ?? "there";
  const mode = order.type === "DELIVERY" ? "delivery" : "takeaway";
  const eta = mode === "delivery" ? "40–55 minutes" : "20–30 minutes";
  const ref = String(order.orderNumber);
  const items = order.items.map((i: { name: string | null; menuItemId: string; quantity: number; price: number }) => ({
    name: i.name ?? i.menuItemId, quantity: i.quantity, price: i.price,
  }));
  const results = await Promise.allSettled([
    order.guestEmail
      ? sendOrderConfirmation({ to: order.guestEmail, name, ref, mode, eta, items, total: order.total, address: order.address ?? undefined })
      : Promise.resolve(),
    sendOrderNotification({
      name, email: order.guestEmail ?? "", phone: contact?.phone ?? "", ref, mode, items,
      total: order.total, address: order.address ?? undefined,
    }),
  ]);
  for (const r of results) {
    if (r.status === "rejected") console.error("[order emails]", orderId, r.reason);
  }
}
