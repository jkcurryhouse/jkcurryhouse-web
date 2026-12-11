import { randomUUID } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import {
  codeDiscount, deliveryFeeFor, loadAutoOffers, normalisePhone, placeOnlineOrder, splitAddress,
} from "@/lib/online-orders";
import { autoOffersApplyTo, bestAutoOffer } from "@/lib/auto-offers";

const itemSchema = z.object({
  menuItemId: z.string(),
  name: z.string(),
  price: z.number().positive(),
  quantity: z.number().int().positive(),
  /** chosen options, e.g. Choose → Chicken */
  options: z.array(z.object({ groupId: z.string(), optionId: z.string() })).optional(),
});

type OptionGroup = {
  id: string;
  label: string;
  required: boolean;
  multiSelect: boolean;
  options: { id: string; label: string; priceDelta: number }[];
};

const schema = z.object({
  mode:            z.enum(["delivery", "takeaway"]),
  items:           z.array(itemSchema).min(1),
  subtotal:        z.number().nonnegative(),
  deliveryFee:     z.number().nonnegative(),
  discount:        z.number().nonnegative().default(0),
  discountCode:    z.string().optional(),
  total:           z.number().positive(),
  deliveryAddress: z.string().trim().max(500).optional(),
  userId:          z.string().optional(),
  // Contact details — shown on the POS and kitchen ticket, and the confirmation is emailed here
  name:            z.string().trim().min(2, "Please enter your name.").max(120),
  email:           z.string().trim().email("Please enter a valid email address.").max(200),
  phone:           z.string().trim().max(30).refine((p) => normalisePhone(p).length >= 10, "Please enter a valid phone number."),
  note:            z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const contactIssue = parsed.error.issues.find((i) => ["name", "email", "phone"].includes(String(i.path[0])));
      return NextResponse.json(
        { error: contactIssue?.message ?? "Please check your order and try again.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      mode, items, total, subtotal, deliveryFee, discount, discountCode, deliveryAddress, userId,
      name, email, phone, note,
    } = parsed.data;

    // Check every line against the live menu: the dish must be on sale online, required
    // choices made, and the price must match (base price + option add-ons).
    const ids = Array.from(new Set(items.map((i) => i.menuItemId)));
    const dishes: {
      id: string; name: string; price: number; isAvailable: boolean; active: boolean;
      availableOnline: boolean; allergens: string[]; modifierGroups: unknown;
    }[] = await prisma.menuItem.findMany({ where: { id: { in: ids } } });
    const byId = new Map(dishes.map((d) => [d.id, d]));
    const lines = [];
    for (const item of items) {
      const d = byId.get(item.menuItemId);
      if (!d || !d.active || !d.availableOnline || !d.isAvailable) {
        return NextResponse.json(
          { error: `Sorry, "${item.name}" is no longer available. Please refresh the menu.` },
          { status: 409 }
        );
      }
      const groups = (Array.isArray(d.modifierGroups) ? d.modifierGroups : []) as OptionGroup[];
      const modifiers = [];
      for (const pick of item.options ?? []) {
        const g = groups.find((x) => x.id === pick.groupId);
        const o = g?.options.find((x) => x.id === pick.optionId);
        if (!g || !o) {
          return NextResponse.json({ error: `Please re-add "${item.name}" — its options have changed.` }, { status: 409 });
        }
        modifiers.push({ groupId: g.id, groupLabel: g.label, optionId: o.id, optionLabel: o.label, priceDelta: o.priceDelta });
      }
      for (const g of groups) {
        if (g.required && !modifiers.some((m) => m.groupId === g.id)) {
          return NextResponse.json({ error: `Please choose ${g.label.toLowerCase()} for "${d.name}".` }, { status: 409 });
        }
      }
      const unit = +(d.price + modifiers.reduce((s, m) => s + m.priceDelta, 0)).toFixed(2);
      if (Math.abs(unit - item.price) > 0.005) {
        return NextResponse.json(
          { error: `The price of "${d.name}" has changed. Please refresh the menu and try again.` },
          { status: 409 }
        );
      }
      lines.push({ menuItemId: d.id, quantity: item.quantity, price: unit, name: item.name, modifiers, allergens: d.allergens ?? [] });
    }
    const linesTotal = +lines.reduce((s, l) => s + l.price * l.quantity, 0).toFixed(2);
    if (Math.abs(linesTotal - subtotal) > 0.01 || Math.abs(subtotal + deliveryFee - discount - total) > 0.01) {
      return NextResponse.json({ error: "Your basket total doesn't add up. Please refresh and try again." }, { status: 409 });
    }

    // Delivery fee and discount are worked out here, not trusted from the browser
    const expectedFee = deliveryFeeFor(mode, linesTotal);
    let codeAmount = 0;
    if (discountCode) {
      const r = await codeDiscount(discountCode, linesTotal);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: 409 });
      codeAmount = r.amount;
    }
    // Automatic offer (collection orders): the customer gets whichever saves them more
    const auto = autoOffersApplyTo(mode) ? bestAutoOffer(await loadAutoOffers(), linesTotal) : null;
    const useAuto = !!auto && auto.amount > codeAmount;
    const expectedDiscount = useAuto ? auto!.amount : codeAmount;
    if (Math.abs(expectedFee - deliveryFee) > 0.01 || Math.abs(expectedDiscount - discount) > 0.01) {
      return NextResponse.json({ error: "Your discount or delivery fee has changed. Please check your basket and try again." }, { status: 409 });
    }
    const appliedCode = useAuto ? auto!.offer.code : discountCode ? discountCode.trim().toUpperCase() : null;
    const discountLabel = useAuto ? auto!.offer.label : appliedCode ? `Code ${appliedCode}` : null;

    // Delivery radius check — SN14/SN15 postcodes only
    const addressParts = mode === "delivery" && deliveryAddress ? splitAddress(deliveryAddress) : null;
    if (mode === "delivery") {
      const postcode = (addressParts?.postcode ?? "").replace(/\s+/g, "");
      if (!postcode) {
        return NextResponse.json({ error: "Please include your postcode in the delivery address." }, { status: 422 });
      }
      if (!postcode.startsWith("SN15") && !postcode.startsWith("SN14")) {
        return NextResponse.json(
          { error: "Sorry, we only deliver within the SN15 postcode area." },
          { status: 422 }
        );
      }
    }

    // No online payment: the customer pays in the shop on collection, or the driver on
    // delivery. The order goes straight to the kitchen as unpaid; staff take payment on the POS.
    const contact = {
      name,
      phone,
      ...(addressParts ?? { postcode: "", addressLine1: "", street: "" }),
    };
    const order = await placeOnlineOrder(
      {
        type:    mode === "delivery" ? "DELIVERY" : "TAKEAWAY",
        total,
        userId:  userId ?? null,
        guestEmail: email,
        address: mode === "delivery" ? deliveryAddress ?? null : null,
        channel: "online",
        customerNote: note || null,
        deliveryFee: expectedFee,
        discountAmount: expectedDiscount,
        discountCode: expectedDiscount > 0 ? appliedCode : null,
        discount: expectedDiscount > 0
          ? {
              id: `disc-web-${randomUUID()}`,
              kind: "promo",
              code: appliedCode ?? undefined,
              label: discountLabel,
              amount: expectedDiscount,
              appliedByStaffId: "online",
              appliedAt: Date.now(),
            }
          : undefined,
        items: {
          create: lines.map((l, position) => ({
            menuItemId: l.menuItemId,
            quantity:   l.quantity,
            price:      l.price,
            name:       l.name,
            position,
            modifiers:  l.modifiers,
            allergens:  l.allergens,
          })),
        },
      },
      contact
    );

    return NextResponse.json({ orderId: order.id, ref: String(order.orderNumber) });
  } catch (err) {
    console.error("[POST /api/orders]", err);
    return NextResponse.json(
      { error: "Could not place your order. Please try again or call us on 01249 736994." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status  = searchParams.get("status");
  const userId  = searchParams.get("userId");
  const type    = searchParams.get("type");

  try {
    // Only website orders — the shared table now also holds the restaurant's till orders.
    const where: Record<string, unknown> = { channel: "online" };
    if (status) where.status = status;
    if (userId) where.userId = userId;
    if (type)   where.type   = type;

    const orders = await prisma.order.findMany({
      where,
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ orders });
  } catch (err) {
    console.error("[GET /api/orders]", err);
    return NextResponse.json({ error: "Failed to fetch orders." }, { status: 500 });
  }
}
