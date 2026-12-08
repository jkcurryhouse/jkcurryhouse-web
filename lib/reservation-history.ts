import prisma from "@/lib/prisma";

/**
 * Booking history per guest, for the admin reservations screen.
 *
 * A guest is recognised by email (case-insensitive) OR phone number
 * (digits only, leading 44 folded to 0, same rule as the POS), so a guest who
 * books once with their email and once with a different email but the same
 * phone is still counted as one customer.
 */

export interface ReservationHistory {
  /** Every reservation this guest has made, including the current one and cancelled ones */
  total: number;
  /** How many of those were cancelled */
  cancelled: number;
}

export function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

export function normalisePhone(phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("44")) digits = "0" + digits.slice(2);
  // Too short to be a real number: don't use it to match guests
  return digits.length >= 7 ? digits : "";
}

/** Returns booking history keyed by reservation id for each of the given reservations. */
export async function getReservationHistories(
  targets: { id: string; email: string; phone: string }[]
): Promise<Record<string, ReservationHistory>> {
  if (targets.length === 0) return {};

  // Only the three columns needed to match guests, so this stays light.
  const all = await prisma.reservation.findMany({
    select: { id: true, email: true, phone: true, status: true },
  });

  const byEmail = new Map<string, number[]>();
  const byPhone = new Map<string, number[]>();
  all.forEach((r: { email: string; phone: string }, i: number) => {
    const e = normaliseEmail(r.email);
    const p = normalisePhone(r.phone);
    if (e) byEmail.set(e, [...(byEmail.get(e) ?? []), i]);
    if (p) byPhone.set(p, [...(byPhone.get(p) ?? []), i]);
  });

  const result: Record<string, ReservationHistory> = {};
  for (const t of targets) {
    const matches = new Set<number>([
      ...(byEmail.get(normaliseEmail(t.email)) ?? []),
      ...(byPhone.get(normalisePhone(t.phone)) ?? []),
    ]);
    let cancelled = 0;
    matches.forEach((i) => { if (all[i].status === "CANCELLED") cancelled++; });
    result[t.id] = { total: Math.max(matches.size, 1), cancelled };
  }
  return result;
}
