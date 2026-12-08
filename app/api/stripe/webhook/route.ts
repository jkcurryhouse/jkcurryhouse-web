import { NextResponse, type NextRequest } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { markOnlineOrderPaid } from "@/lib/online-orders";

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
      // Match on the PaymentIntent id saved when the order was created
      const order = await prisma.order.findUnique({ where: { stripePaymentIntentId: pi.id } });
      if (order && pi.amount === Math.round(order.total * 100)) {
        await markOnlineOrderPaid(order.id, pi.id);
      } else if (!order) {
        console.warn("[Stripe webhook] No order for PaymentIntent", pi.id);
      } else {
        console.error("[Stripe webhook] Amount mismatch for order", order.id);
      }
    } catch (err) {
      console.error("[Stripe webhook] DB update failed:", err);
      // Let Stripe retry
      return NextResponse.json({ error: "Retry" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
