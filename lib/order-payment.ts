import prisma from "@/lib/prisma";

/**
 * Marks a website order as paid once Stripe has confirmed the PaymentIntent. Idempotent:
 * safe to call from both the webhook and the post-checkout confirm call. Puts the order
 * on the restaurant's kitchen display (shared database) and records the card payment for
 * the POS reports. Returns true if this call changed the order to paid.
 */
export async function markOrderPaid(orderId: string, pi: { id: string; amount: number }) {
  return prisma.$transaction(async (tx: typeof prisma) => {
    const res = await tx.order.updateMany({
      where: { id: orderId, paymentStatus: { not: "paid" } },
      data: { paymentStatus: "paid", sentToKitchen: true },
    });
    // move out of PENDING, but never overwrite a later status (e.g. already PREPARING)
    await tx.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CONFIRMED" } });
    if (res.count === 0) return false;
    await tx.payment.upsert({
      where: { id: `pay_${pi.id}` },
      update: {},
      create: { id: `pay_${pi.id}`, orderId, method: "card", amountPence: pi.amount, stripePaymentIntentId: pi.id, takenByStaffId: "online" },
    });
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { discountCode: true } });
    if (order?.discountCode) {
      await tx.offer.updateMany({ where: { code: order.discountCode }, data: { useCount: { increment: 1 } } });
    }
    return true;
  });
}
