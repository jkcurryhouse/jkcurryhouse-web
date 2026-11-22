import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import Stripe from "stripe";
import { priceOrder, PricingError } from "@/lib/order-pricing";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder", {
  apiVersion: "2026-06-24.dahlia",
});

// name/price from the browser are accepted for compatibility but ignored — see priceOrder().
const itemSchema = z.object({
  menuItemId: z.string(),
  name: z.string().optional(),
  price: z.number().optional(),
  quantity: z.number().int().positive().max(50),
});

const schema = z.object({
  mode:            z.enum(["delivery", "takeaway"]),
  items:           z.array(itemSchema).min(1).max(60),
  subtotal:        z.number().nonnegative(),
  deliveryFee:     z.number().nonnegative(),
  discount:        z.number().nonnegative().default(0),
  discountCode:    z.string().optional(),
  total:           z.number().positive(),
  deliveryAddress: z.string().optional(),
  guestEmail:      z.string().email().optional(),
  userId:          z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { mode, items, deliveryAddress, guestEmail, userId, discountCode } = parsed.data;

    // Delivery radius check — SN15/SN14 postcodes only
    if (mode === "delivery") {
      const postcode = (deliveryAddress ?? "").toUpperCase().replace(/\s+/g, "");
      if (!postcode.startsWith("SN15") && !postcode.startsWith("SN14")) {
        return NextResponse.json(
          { error: "Sorry, we only deliver within the SN15 postcode area." },
          { status: 422 }
        );
      }
    }

    // Prices, delivery fee and discount come from the database, never the browser.
    let priced;
    try {
      priced = await priceOrder({ mode, items, discountCode, userId });
    } catch (e) {
      if (e instanceof PricingError) return NextResponse.json({ error: e.message }, { status: e.status });
      throw e;
    }
    if (Math.abs(priced.total - parsed.data.total) > 0.01) {
      return NextResponse.json(
        { error: "Some prices have changed since you opened the menu. Please refresh the page and try again.", total: priced.total },
        { status: 409 }
      );
    }

    const orderId = crypto.randomUUID();
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(priced.total * 100),
      currency: "gbp",
      automatic_payment_methods: { enabled: true },
      metadata: {
        restaurant: "jk-curryhouse-chippenham",
        orderId,
        mode,
        itemCount: String(items.length),
      },
    });

    // Created as PENDING / unpaid; the Stripe webhook (or /confirm) marks it paid, which is
    // what puts it on the restaurant's kitchen display.
    const order = await prisma.order.create({
      data: {
        id:      orderId,
        type:    mode === "delivery" ? "DELIVERY" : "TAKEAWAY",
        status:  "PENDING",
        total:   priced.total,
        userId:  userId ?? null,
        guestEmail: guestEmail ?? null,
        address: deliveryAddress ?? null,
        channel: "online",
        deliveryFee: priced.deliveryFee,
        discountAmount: priced.discount,
        discountCode: priced.offer?.code ?? null,
        stripePaymentIntentId: paymentIntent.id,
        items: {
          create: priced.lines.map((l) => ({
            menuItemId: l.menuItemId,
            name:       l.name,
            quantity:   l.quantity,
            price:      l.price,
            allergens:  l.allergens,
            position:   l.position,
          })),
        },
      },
    });

    return NextResponse.json({
      orderId:      order.id,
      orderNumber:  order.orderNumber,
      clientSecret: paymentIntent.client_secret,
    });
  } catch (err) {
    console.error("[POST /api/orders]", err);
    return NextResponse.json(
      { error: "Could not create order. Please try again." },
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
    // Website orders by default — the POS admin covers dine-in/till orders.
    const where: Record<string, unknown> = searchParams.get("channel") === "all" ? {} : { channel: "online" };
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
