import { NextResponse, type NextRequest } from "next/server";
import { format } from "date-fns";
import prisma from "@/lib/prisma";
import { sendReservationConfirmation } from "@/lib/email";
import { formatDateDisplay, formatTimeDisplay } from "@/lib/reservations";
import { getReservationHistories } from "@/lib/reservation-history";

// PATCH /api/reservations/[id] — update status (admin use)
// Moving a booking to CONFIRMED emails the guest their confirmation.
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await req.json();
    const { status } = body;

    if (!["PENDING", "CONFIRMED", "CANCELLED"].includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const existing = await prisma.reservation.findUnique({ where: { id: params.id } });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const reservation = await prisma.reservation.update({
      where: { id: params.id },
      data: { status },
    });

    let emailSent = false;
    if (status === "CONFIRMED" && existing.status !== "CONFIRMED") {
      // Stored as the slot's local date-time (see POST /api/reservations)
      const dateKey = format(reservation.date, "yyyy-MM-dd");
      const result = await sendReservationConfirmation({
        to: reservation.email,
        name: reservation.name,
        date: formatDateDisplay(dateKey),
        time: formatTimeDisplay(reservation.time),
        partySize: reservation.partySize,
        reservationId: reservation.id,
        specialRequest: reservation.specialRequest ?? undefined,
      });
      emailSent = result.ok;
    }

    return NextResponse.json({ ok: true, reservation, emailSent });
  } catch (err) {
    console.error("[PATCH /api/reservations/[id]]", err);
    return NextResponse.json({ error: "Failed to update reservation." }, { status: 500 });
  }
}

// GET /api/reservations/[id] — get single reservation, with the guest's booking history
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const reservation = await prisma.reservation.findUnique({ where: { id: params.id } });
    if (!reservation) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const histories = await getReservationHistories([reservation]);
    return NextResponse.json({ reservation: { ...reservation, history: histories[reservation.id] } });
  } catch (err) {
    console.error("[GET /api/reservations/[id]]", err);
    return NextResponse.json({ error: "Failed to fetch reservation." }, { status: 500 });
  }
}
