import { NextResponse, type NextRequest } from "next/server";
import Stripe from "stripe";
import prisma from "@/lib/prisma";
import { markOnlineOrderPaid } from "@/lib/online-orders";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder", {
  apiVersion: "2026-06-24.dahlia",
});

/**
 * POST /api/orders/[id]/confirm — called by the browser after Stripe says the payment
 * succeeded. The payment is checked with Stripe before the order is marked paid, so
 * this can't be used to get an order to the kitchen without paying. The Stripe
 * webhook does the same thing, whichever arrives first.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const order = await prisma.order.findUnique({ where: { id: params.id } });
    if (!order || order.channel !== "online" || !order.stripePaymentIntentId) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.paymentStatus === "paid") return NextResponse.json({ ok: true, orderId: order.id });

    const pi = await stripe.paymentIntents.retrieve(order.stripePaymentIntentId);
    if (pi.status !== "succeeded" || pi.amount !== Math.round(order.total * 100)) {
      return NextResponse.json({ error: "Payment has not been completed." }, { status: 402 });
    }

    await markOnlineOrderPaid(order.id, pi.id);
    return NextResponse.json({ ok: true, orderId: order.id });
  } catch (err) {
    console.error("[POST /api/orders/[id]/confirm]", err);
    return NextResponse.json({ error: "Failed to confirm order." }, { status: 500 });
  }
}
