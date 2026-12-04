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
  users,
} from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { realArchivesOnly } from "@/features/archive/read";
import { listStatusTransitions } from "@/features/events/status-history";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import type { GateEntry } from "./gate-flow";
import type { StaffingReadiness } from "./readiness";
import type { DailySales } from "./sales-curve";

type Ex = Db | Tx;

/**
 * Bilet bazında satış anı: siparişin `paid_at` değeri; `issued` bilet ödenmiş siparişe bağlıdır ve şema
 * `paid_at`'ı zorunlu kılar, yine de boşsa biletin son güncelleme anına düşer.
 */
const soldAt = sql`coalesce(${orders.paidAt}, ${tickets.updatedAt})`;

/**
 * `getSalesTotals` ile aynı küme: etkinlik demo değilse etkinliğin tüm `issued` biletleri (demo kararı
 * etkinlik düzeyindedir, sipariş bayrağına bakılmaz); tek fark gün (Asia/Famagusta) kırılımıdır.
 */
export async function readDailySales(ex: Ex, eventId: string): Promise<DailySales[]> {
  const day = sql<string>`(${soldAt} AT TIME ZONE ${APP_TIME_ZONE})::date::text`;
  const rows = await ex
    .select({
      day,
      tickets: sql<number>`count(*)::int`,
      revenue: sql<string>`coalesce(sum(${tickets.unitPrice}), 0)::numeric(12,2)::text`,
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "issued"), eq(events.isDemo, false)))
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
  // `readDailySales` ile aynı bilet kümesi; ilk satış anı o kümenin en erkeni.
  const [paid] = await ex
    .select({ at: sql<Date | null>`min(${soldAt})` })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "issued"), eq(events.isDemo, false)));
  const [event] = await ex.select({ createdAt: events.createdAt }).from(events).where(eq(events.id, eventId));
  if (!event) throw new Error("Etkinlik bulunamadı");
  return {
    onSaleAt: stage?.at ?? null,
    firstPaidAt: paid?.at ? new Date(paid.at) : null,
    createdAt: event.createdAt,
  };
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
  return noShowRate(Number(row?.expected ?? 0), Number(row?.arrived ?? 0));
}

/** Gelmeyenlerin beklenene oranı; beklenen 0 (ya da geçersiz) ise null. */
export function noShowRate(expected: number, arrived: number): number | null {
  if (!(expected > 0)) return null;
  return (expected - arrived) / expected;
}

export type PlanningTransitionRow = { from: PlanningStage; to: PlanningStage; at: Date; actorName: string | null };
export type StatusTransitionRow = { from: EventStatus; to: EventStatus; at: Date; actorName: string | null };

/**
 * Planlama aşaması ve durum geçişleri, her biri eskiden yeniye. `actorName` geçişi yapan kullanıcının adıdır;
 * sistem geçişi ya da silinmiş kullanıcıda null. Geçmişi olmayan etkinlikte listeler boştur.
 */
export async function readStageTransitions(
  ex: Ex,
  eventId: string,
): Promise<{ planning: PlanningTransitionRow[]; status: StatusTransitionRow[] }> {
  const planning = await ex
    .select({
      from: eventStageTransitions.fromStage,
      to: eventStageTransitions.toStage,
      at: eventStageTransitions.createdAt,
      actorName: users.name,
    })
    .from(eventStageTransitions)
    .leftJoin(users, eq(users.id, eventStageTransitions.actorId))
    .where(eq(eventStageTransitions.eventId, eventId))
    .orderBy(asc(eventStageTransitions.createdAt), asc(eventStageTransitions.id));

  const statusRows = await listStatusTransitions(ex, eventId);
  const actorIds = [...new Set(statusRows.flatMap((r) => (r.actorId ? [r.actorId] : [])))];
  const names = new Map<string, string>();
  if (actorIds.length > 0) {
    const found = await ex.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, actorIds));
    for (const u of found) names.set(u.id, u.name);
  }
  return {
    planning,
    status: statusRows.map((r) => ({
      from: r.from,
      to: r.to,
      at: r.at,
      actorName: r.actorId ? (names.get(r.actorId) ?? null) : null,
    })),
  };
}
