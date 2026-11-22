import prisma from "@/lib/prisma";
import { resolveDiscount } from "@/lib/offers";

export const DELIVERY_FEE = 2.99;
export const FREE_DELIVERY_THRESHOLD = 25;

export class PricingError extends Error {
  constructor(message: string, public status = 422) {
    super(message);
  }
}

type Line = { menuItemId: string; quantity: number };

/**
 * Prices a basket from the shared menu table (the same rows the POS uses) — the browser's
 * prices are never trusted. Mirrors the cart rules in context/CartContext.tsx.
 */
export async function priceOrder(input: { mode: "delivery" | "takeaway"; items: Line[]; discountCode?: string; userId?: string }) {
  const ids = Array.from(new Set(input.items.map((i) => i.menuItemId)));
  const menu: { id: string; name: string; price: number; allergens: string[]; isAvailable: boolean; active: boolean; availableOnline: boolean }[] =
    await prisma.menuItem.findMany({ where: { id: { in: ids } } });
  const byId = new Map(menu.map((m) => [m.id, m]));

  const lines = input.items.map((l, position) => {
    const m = byId.get(l.menuItemId);
    if (!m || !m.active || !m.availableOnline) throw new PricingError("Something in your basket is no longer on the menu. Please refresh the page.");
    if (!m.isAvailable) throw new PricingError(`Sorry — ${m.name} has just sold out. Please remove it from your basket.`);
    return { menuItemId: m.id, name: m.name, price: m.price, quantity: l.quantity, allergens: m.allergens, position };
  });

  const subtotal = round2(lines.reduce((s, l) => s + l.price * l.quantity, 0));
  const deliveryFee = input.mode === "delivery" && subtotal < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE : 0;

  let discount = 0;
  let offer: { id: string; code: string } | null = null;
  if (input.discountCode) {
    const code = input.discountCode.trim().toUpperCase();
    const o = await prisma.offer.findUnique({ where: { code } });
    const now = new Date();
    const usable =
      o &&
      o.active &&
      o.channels.includes("online") &&
      (!o.validFrom || o.validFrom <= now) &&
      o.expiresAt > now &&
      (o.maxUses == null || o.useCount < o.maxUses) &&
      subtotal >= o.minSpend;
    if (!usable) throw new PricingError("That discount code can't be used on this order.");
    if (!o.isGeneral) {
      const unlocked = input.userId
        ? await prisma.userOffer.findFirst({ where: { userId: input.userId, offerId: o.id, redeemedAt: null } })
        : null;
      if (!unlocked) throw new PricingError("That offer is only available to the account it was sent to.");
    }
    discount = resolveDiscount(o, subtotal);
    offer = { id: o.id, code: o.code };
  }

  const total = round2(Math.max(0, subtotal + deliveryFee - discount));
  return { lines, subtotal, deliveryFee, discount, total, offer };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
