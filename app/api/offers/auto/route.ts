import { NextResponse } from "next/server";
import { loadAutoOffers } from "@/lib/online-orders";

export const dynamic = "force-dynamic";

/** GET /api/offers/auto — automatic (no-code) offers for collection orders, for the basket and popup. */
export async function GET() {
  try {
    return NextResponse.json({ offers: await loadAutoOffers() });
  } catch (err) {
    console.error("[GET /api/offers/auto]", err);
    return NextResponse.json({ offers: [] });
  }
}
