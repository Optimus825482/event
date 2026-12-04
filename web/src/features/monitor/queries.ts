// Etkinlik izleme anlık görüntüsünün ihtiyaç duyduğu salt okunur sorgular.
// Yetki denetimi yoktur: çağıran (getEventMonitor) önce yetkilendirir.
import { and, asc, eq, inArray, isNotNull, min, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import {
  eventArchives,
  eventStageTransitions,
  eventStaffAssignments,
  events,
  orders,
  reservations,
  servicePoints,
  tickets,
} from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { realArchivesOnly } from "@/features/archive/read";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import type { GateEntry } from "./gate-flow";
import type { StaffingReadiness } from "./readiness";
import type { DailySales } from "./sales-curve";

type Ex = Db | Tx;

/** Ödenmiş, demo olmayan siparişlerin kesilmiş biletleri; gün Asia/Famagusta'dır. */
export async function readDailySales(ex: Ex, eventId: string): Promise<DailySales[]> {
  const day = sql<string>`(${orders.paidAt} AT TIME ZONE ${APP_TIME_ZONE})::date::text`;
  const rows = await ex
    .select({
      day,
      tickets: sql<number>`count(*)::int`,
      revenue: sql<string>`coalesce(sum(${tickets.unitPrice}), 0)::numeric(14,2)::text`,
    })
    .from(tickets)
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .where(
      and(eq(tickets.eventId, eventId), eq(tickets.status, "issued"), eq(orders.status, "paid"), eq(orders.isDemo, false), isNotNull(orders.paidAt)),
    )
    .groupBy(sql`1`)
    .orderBy(asc(sql`1`));
  return rows;
}

/** Satış açılış anını çözmek için ham girdiler (çözüm `resolveSaleOpenedAt`'tadır). */
export async function readSaleOpenInputs(
  ex: Ex,
  eventId: string,
): Promise<{ onSaleAt: Date | null; firstPaidAt: Date | null; createdAt: Date }> {
  const [stage] = await ex
    .select({ at: min(eventStageTransitions.createdAt) })
    .from(eventStageTransitions)
    .where(and(eq(eventStageTransitions.eventId, eventId), eq(eventStageTransitions.toStage, "on_sale")));
  const [paid] = await ex
    .select({ at: min(orders.paidAt) })
    .from(orders)
    .where(and(eq(orders.eventId, eventId), eq(orders.status, "paid"), eq(orders.isDemo, false)));
  const [event] = await ex.select({ createdAt: events.createdAt }).from(events).where(eq(events.id, eventId));
  if (!event) throw new Error("Etkinlik bulunamadı");
  return { onSaleAt: stage?.at ?? null, firstPaidAt: paid?.at ?? null, createdAt: event.createdAt };
}

/** Kapı girişleri: kesilmiş bilet 1 kişi, rezervasyon `guest_count` kişi; zamana göre artan. */
export async function readGateEntries(ex: Ex, eventId: string): Promise<GateEntry[]> {
  const ticketRows = await ex
    .select({ at: tickets.checkedInAt })
    .from(tickets)
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "issued"), isNotNull(tickets.checkedInAt)));
  const reservationRows = await ex
    .select({ at: reservations.checkedInAt, people: reservations.guestCount })
    .from(reservations)
    .where(
      and(
        eq(reservations.eventId, eventId),
        inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES]),
        isNotNull(reservations.checkedInAt),
      ),
    );
  const entries: (GateEntry & { ms: number })[] = [];
  for (const r of ticketRows) if (r.at) entries.push({ at: r.at.toISOString(), people: 1, ms: r.at.getTime() });
  for (const r of reservationRows) if (r.at) entries.push({ at: r.at.toISOString(), people: r.people, ms: r.at.getTime() });
  entries.sort((a, b) => a.ms - b.ms);
  return entries.map(({ at, people }) => ({ at, people }));
}

/** Masa başına giriş yapan kişi sayısı (bilet + aktif rezervasyon misafirleri); anahtar masa kimliği. */
export async function readTableCheckIns(ex: Ex, eventId: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const ticketRows = await ex
    .select({ tableId: tickets.tableId, n: sql<number>`count(*)::int` })
    .from(tickets)
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "issued"), isNotNull(tickets.checkedInAt)))
    .groupBy(tickets.tableId);
  for (const r of ticketRows) out[r.tableId] = (out[r.tableId] ?? 0) + r.n;
  const reservationRows = await ex
    .select({ tableId: reservations.tableId, n: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int` })
    .from(reservations)
    .where(
      and(
        eq(reservations.eventId, eventId),
        inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES]),
        isNotNull(reservations.checkedInAt),
      ),
    )
    .groupBy(reservations.tableId);
  for (const r of reservationRows) out[r.tableId] = (out[r.tableId] ?? 0) + r.n;
  return out;
}

/** Masa başına aktif rezervasyon misafir toplamı; anahtar masa kimliği. */
export async function readTableGuests(ex: Ex, eventId: string): Promise<Record<string, number>> {
  const rows = await ex
    .select({ tableId: reservations.tableId, n: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int` })
    .from(reservations)
    .where(and(eq(reservations.eventId, eventId), inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES])))
    .groupBy(reservations.tableId);
  return Object.fromEntries(rows.map((r) => [r.tableId, r.n]));
}

/** Yalnızca aktif servis noktaları ve aktif atamalar. Gereken 0 olan nokta karşılanmış sayılır. */
export async function readStaffingReadiness(ex: Ex, eventId: string): Promise<StaffingReadiness> {
  const rows = await ex
    .select({
      required: servicePoints.requiredStaffCount,
      assigned: sql<number>`count(${eventStaffAssignments.id})::int`,
    })
    .from(servicePoints)
    .leftJoin(
      eventStaffAssignments,
      and(
        eq(eventStaffAssignments.eventId, servicePoints.eventId),
        eq(eventStaffAssignments.servicePointId, servicePoints.id),
        eq(eventStaffAssignments.isActive, true),
      ),
    )
    .where(and(eq(servicePoints.eventId, eventId), eq(servicePoints.isActive, true)))
    .groupBy(servicePoints.id, servicePoints.requiredStaffCount);
  const result: StaffingReadiness = { servicePoints: rows.length, staffedPoints: 0, unassignedPoints: 0, requiredStaff: 0, assignedStaff: 0 };
  for (const r of rows) {
    result.requiredStaff += r.required;
    result.assignedStaff += r.assigned;
    if (r.assigned >= r.required) result.staffedPoints += 1;
    else result.unassignedPoints += 1;
  }
  return result;
}

/** Gerçek arşivlerde gelmeyenlerin beklenene ağırlıklı oranı; payda 0 ise null. */
export async function readHistoricalNoShowRate(ex: Ex): Promise<number | null> {
  const [row] = await ex
    .select({
      expected: sql<string>`coalesce(sum(${eventArchives.guestsExpected} + ${eventArchives.ticketsSold}), 0)::text`,
      arrived: sql<string>`coalesce(sum(${eventArchives.guestsCheckedIn} + ${eventArchives.ticketsCheckedIn}), 0)::text`,
    })
    .from(eventArchives)
    .where(realArchivesOnly());
  const expected = Number(row?.expected ?? 0);
  if (!(expected > 0)) return null;
  return (expected - Number(row?.arrived ?? 0)) / expected;
}
