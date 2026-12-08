import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { normalisePhone, splitAddress } from "@/lib/online-orders";

/**
 * POST /api/orders/[id]/details
 * Saves the customer's contact details on an unpaid website order, just before
 * payment. The POS shows these on the order and kitchen ticket, and they create or
 * update the customer's phone-keyed profile when the order is paid.
 */
const schema = z.object({
  name:    z.string().trim().min(2).max(120),
  email:   z.string().trim().email().max(200),
  phone:   z.string().trim().max(30).refine((p) => normalisePhone(p).length >= 10, "Please enter a valid phone number."),
  address: z.string().trim().max(500).optional(),
  note:    z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check your details." }, { status: 400 });
    }
    const { name, email, phone, address, note } = parsed.data;

    const order = await prisma.order.findUnique({ where: { id: params.id } });
    if (!order || order.channel !== "online") return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.paymentStatus !== "unpaid") return NextResponse.json({ error: "This order has already been paid." }, { status: 409 });

    const isDelivery = order.type === "DELIVERY";
    const fullAddress = isDelivery ? (address || order.address || "") : "";
    const parts = fullAddress ? splitAddress(fullAddress) : { postcode: "", addressLine1: "", street: "" };
    if (isDelivery) {
      const pc = parts.postcode.replace(/\s+/g, "");
      if (!pc) return NextResponse.json({ error: "Please include your postcode in the delivery address." }, { status: 422 });
      if (!pc.startsWith("SN15") && !pc.startsWith("SN14"))
        return NextResponse.json({ error: "Sorry, we only deliver within the SN15 postcode area." }, { status: 422 });
    }

    await prisma.order.update({
      where: { id: order.id },
      data: {
        guestEmail: email,
        address: isDelivery ? fullAddress : null,
        customerNote: note || null,
        deliveryDetails: { name, phone, ...parts },
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[POST /api/orders/[id]/details]", err);
    return NextResponse.json({ error: "Could not save your details. Please try again." }, { status: 500 });
  }
}
