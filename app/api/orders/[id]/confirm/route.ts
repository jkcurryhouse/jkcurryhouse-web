import { NextResponse, type NextRequest } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { sendOrderConfirmation, sendOrderNotification } from "@/lib/email";
import { markOrderPaid } from "@/lib/order-payment";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder", {
  apiVersion: "2026-06-24.dahlia",
});

/**
 * Called by the checkout page after Stripe confirms the card. Saves the customer's contact
 * details and — only if Stripe says the PaymentIntent succeeded — marks the order paid
 * (which sends it to the restaurant's kitchen display) and emails the confirmation.
 * The Stripe webhook does the same marking, so whichever arrives first wins.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { name, email, phone } = await req.json();

    const existing = await prisma.order.findUnique({ where: { id: params.id } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });

    await prisma.order.update({
      where: { id: params.id },
      data: {
        guestEmail: email ?? existing.guestEmail,
        deliveryDetails: {
          name: String(name ?? "").slice(0, 120),
          phone: String(phone ?? "").slice(0, 30),
          postcode: "",
          addressLine1: existing.address ?? "",
          street: "",
        },
      },
    });

    // Never trust the browser's word that it paid — ask Stripe.
    let paid = existing.paymentStatus === "paid";
    if (!paid && existing.stripePaymentIntentId) {
      const pi = await stripe.paymentIntents.retrieve(existing.stripePaymentIntentId);
      if (pi.status === "succeeded") {
        await markOrderPaid(existing.id, { id: pi.id, amount: pi.amount_received || pi.amount });
        paid = true;
      }
    }
    if (!paid) {
      return NextResponse.json({ ok: true, paid: false, orderId: existing.id });
    }

    const order = await prisma.order.findUnique({ where: { id: params.id }, include: { items: true } });
    const ref  = String(order.orderNumber);
    const mode = order.type === "DELIVERY" ? "delivery" : "takeaway";
    const eta  = mode === "delivery" ? "40–55 minutes" : "20–30 minutes";
    const lines = order.items.map((i: { name: string | null; menuItemId: string; quantity: number; price: number }) => ({
      name: i.name ?? i.menuItemId, quantity: i.quantity, price: i.price,
    }));

    // Send emails (non-blocking)
    await Promise.allSettled([
      sendOrderConfirmation({ to: email, name, ref, mode, eta, items: lines, total: order.total, address: order.address ?? undefined }),
      sendOrderNotification({ name, email, phone, ref, mode, items: lines, total: order.total, address: order.address ?? undefined }),
    ]);

    return NextResponse.json({ ok: true, paid: true, orderId: order.id });
  } catch (err) {
    console.error("[POST /api/orders/[id]/confirm]", err);
    return NextResponse.json({ error: "Failed to confirm order." }, { status: 500 });
  }
}
