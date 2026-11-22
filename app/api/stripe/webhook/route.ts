import { NextResponse, type NextRequest } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { markOrderPaid } from "@/lib/order-payment";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder", {
  apiVersion: "2026-06-24.dahlia",
});

export async function POST(req: NextRequest) {
  const body      = await req.text();
  const signature = req.headers.get("stripe-signature") ?? "";

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET ?? ""
    );
  } catch (err) {
    console.error("[Stripe webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    try {
      // Match on the PaymentIntent id stored with the order (not on amount + time).
      const order = await prisma.order.findFirst({
        where: { OR: [{ stripePaymentIntentId: pi.id }, ...(pi.metadata?.orderId ? [{ id: pi.metadata.orderId }] : [])] },
        select: { id: true },
      });
      if (order) await markOrderPaid(order.id, { id: pi.id, amount: pi.amount_received || pi.amount });
      else console.warn("[Stripe webhook] no order for", pi.id);
    } catch (err) {
      console.error("[Stripe webhook] DB update failed:", err);
      // 500 makes Stripe retry the event later
      return NextResponse.json({ error: "DB update failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
