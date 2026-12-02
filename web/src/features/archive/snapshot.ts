import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import {
  type ArchiveDetails,
  eventArchives,
  eventExtraStaff,
  eventStaffAssignments,
  eventTables,
  events,
  orders,
  reservations,
  teams,
  tickets,
} from "@/db/schema";
import { effectiveSellable, SALE_CATEGORIES, SALE_CATEGORY_LABELS } from "@/domain/seating";
import { readFinanceCore } from "@/features/finance/core";
import { getSalesTotals } from "@/features/ticketing/stats";
import { DomainError } from "@/lib/action";

/** `archivedAt` (zorunlu sütun) `archiveEvent`'te eklenir; anlık görüntü onu taşımaz. */
type ArchiveInsert = Omit<typeof eventArchives.$inferInsert, "archivedAt">;

/** Okuma yardımcıları tek bağlantıda (`Db`) ya da işlem içinde (`Tx`) çalışabilir. */
type Executor = Db | Tx;

/** Masa metrikleri (Karar 9): casino kapasitesi, online masaların fiilen satışa açılan koltuğu. */
async function tableMetrics(tx: Executor, eventId: string) {
  const rows = await tx
    .select({
      allocation: eventTables.allocation,
      capacity: eventTables.capacity,
      sellableSeats: eventTables.sellableSeats,
    })
    .from(eventTables)
    .where(eq(eventTables.eventId, eventId));
  const m = {
    tableCount: rows.length,
    totalCapacity: 0,
    casinoTableCount: 0,
    casinoSeatCount: 0,
    onlineTableCount: 0,
    sellableSeatCount: 0,
  };
  for (const t of rows) {
    m.totalCapacity += t.capacity;
    if (t.allocation === "casino") {
      m.casinoTableCount += 1;
      m.casinoSeatCount += t.capacity;
    } else if (t.allocation === "online") {
      m.onlineTableCount += 1;
      m.sellableSeatCount += effectiveSellable(t);
    }
  }
  return m;
}

/** Rezervasyon metrikleri (Karar 8): iptaller sayılmaz; bekleyen/onaylı rezervasyon gelmemiş sayılır. */
async function reservationMetrics(tx: Executor, eventId: string) {
  const [row] = await tx
    .select({
      reservationCount: sql<number>`count(*) filter (where ${reservations.status} <> 'cancelled')::int`,
      reservationsCheckedIn: sql<number>`count(*) filter (where ${reservations.status} = 'checked_in')::int`,
      reservationsNoShow: sql<number>`count(*) filter (where ${reservations.status} in ('no_show', 'pending', 'confirmed'))::int`,
      guestsExpected: sql<number>`coalesce(sum(${reservations.guestCount}) filter (where ${reservations.status} <> 'cancelled'), 0)::int`,
      guestsCheckedIn: sql<number>`coalesce(sum(${reservations.guestCount}) filter (where ${reservations.status} = 'checked_in'), 0)::int`,
    })
    .from(reservations)
    .where(eq(reservations.eventId, eventId));
  return {
    reservationCount: row?.reservationCount ?? 0,
    reservationsCheckedIn: row?.reservationsCheckedIn ?? 0,
    reservationsNoShow: row?.reservationsNoShow ?? 0,
    guestsExpected: row?.guestsExpected ?? 0,
    guestsCheckedIn: row?.guestsCheckedIn ?? 0,
  };
}

/** F&B ekibi (Karar 10): etkin atamalardaki tekil personel + etkin ek personel. */
export async function fnbStaffCount(tx: Executor, eventId: string): Promise<number> {
  const [assigned] = await tx
    .select({ n: sql<number>`count(distinct ${eventStaffAssignments.staffId})::int` })
    .from(eventStaffAssignments)
    .where(and(eq(eventStaffAssignments.eventId, eventId), eq(eventStaffAssignments.isActive, true)));
  const [extra] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(eventExtraStaff)
    .where(and(eq(eventExtraStaff.eventId, eventId), eq(eventExtraStaff.isActive, true)));
  return (assigned?.n ?? 0) + (extra?.n ?? 0);
}

/** Etkinliğin etkin ekip sayısı (rapordaki "ekip sayısı" alanı). */
async function activeTeamCount(tx: Executor, eventId: string): Promise<number> {
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(teams)
    .where(and(eq(teams.eventId, eventId), eq(teams.isActive, true)));
  return row?.n ?? 0;
}

/** Kapı dağılımı (Karar 12): kapı numarası artan, kapısı boş grup (`null`) en sonda. */
export async function gateBreakdown(tx: Executor, eventId: string): Promise<ArchiveDetails["gates"]> {
  // Kapı sayımı bilet durumuna bakmaz (yalnız `checked_in_at`); `getSalesTotals.checkedIn` ise yalnız `issued` biletleri sayar.
  const ticketRows = await tx
    .select({ gate: tickets.checkInGate, n: sql<number>`count(*)::int` })
    .from(tickets)
    .where(and(eq(tickets.eventId, eventId), isNotNull(tickets.checkedInAt)))
    .groupBy(tickets.checkInGate);
  const reservationRows = await tx
    .select({ gate: reservations.checkInGate, n: sql<number>`count(*)::int` })
    .from(reservations)
    .where(and(eq(reservations.eventId, eventId), eq(reservations.status, "checked_in")))
    .groupBy(reservations.checkInGate);
  const byGate = new Map<number | null, { gate: number | null; tickets: number; reservations: number }>();
  const slot = (gate: number | null) => {
    let s = byGate.get(gate);
    if (!s) {
      s = { gate, tickets: 0, reservations: 0 };
      byGate.set(gate, s);
    }
    return s;
  };
  for (const r of ticketRows) slot(r.gate).tickets = r.n;
  for (const r of reservationRows) slot(r.gate).reservations = r.n;
  return [...byGate.values()].sort((a, b) => {
    if (a.gate === null) return b.gate === null ? 0 : 1;
    if (b.gate === null) return -1;
    return a.gate - b.gate;
  });
}

/**
 * Satış ayarlarının para birimi ile gelir getiren (bilet kesilmiş) siparişlerin para birimi aynı olmalı;
 * karışık para biriminde toplam anlamsızdır, sessizce yanlış arşiv yazmak yerine hata verilir.
 */
async function assertSingleCurrency(tx: Executor, eventId: string, settingsCurrency: string): Promise<void> {
  const rows = await tx
    .selectDistinct({ currency: orders.currency })
    .from(orders)
    .innerJoin(tickets, eq(tickets.orderId, orders.id))
    .where(and(eq(orders.eventId, eventId), eq(tickets.status, "issued")));
  if (rows.length > 1 || (rows[0] && rows[0].currency !== settingsCurrency)) {
    throw new DomainError("conflict", "Siparişlerin para birimi satış ayarlarındaki para birimiyle uyuşmuyor");
  }
}

/**
 * Etkinliğin anlık görüntüsünü kaynak tablolardan kurar; yalnızca okur. `revision`, `archivedAt` ve
 * `archivedBy` `archiveEvent`'indir. Para alanları kaynak dizgelerden aynen kopyalanır (aritmetik yok).
 */
export async function buildArchiveSnapshot(tx: Executor, eventId: string): Promise<ArchiveInsert> {
  const [event] = await tx.select().from(events).where(eq(events.id, eventId));
  if (!event) throw new DomainError("not_found", "Etkinlik bulunamadı");
  // Aynı işlem tek istemcide çalışır; eşzamanlı sorgu yerine sıralı beklenir.
  // Finans ekranıyla aynı tanım: Casino payı gelirdir, payın otomatik gider kalemi giderden düşülür.
  const { summary: finance, revenue } = await readFinanceCore(tx, eventId);
  await assertSingleCurrency(tx, eventId, finance.currency);
  const sales = await getSalesTotals(tx, eventId);
  const tablesM = await tableMetrics(tx, eventId);
  const resM = await reservationMetrics(tx, eventId);
  const staffCount = await fnbStaffCount(tx, eventId);
  const teamCount = await activeTeamCount(tx, eventId);
  const gates = await gateBreakdown(tx, eventId);

  const details: ArchiveDetails = {
    categories: SALE_CATEGORIES.map((category) => ({
      category,
      label: SALE_CATEGORY_LABELS[category],
      issued: sales.byCategory[category].issued,
      revenue: sales.byCategory[category].revenue,
    })),
    financeItems: finance.items.map((i) => ({
      direction: i.direction,
      category: i.category,
      label: i.label,
      estimatedAmount: i.estimatedAmount,
      actualAmount: i.actualAmount,
    })),
    gates,
    teamCount,
  };

  return {
    eventId,
    eventName: event.name,
    startsAt: event.startsAt,
    eventType: event.eventType,
    artistId: event.artistId,
    artistName: event.artistName,
    currency: finance.currency,
    artistFee: finance.artistFee,
    estimatedExpense: revenue.estimatedExpense,
    actualExpense: revenue.actualExpense,
    casinoShare: revenue.casinoShare,
    estimatedOtherIncome: finance.estimatedOtherIncome,
    actualOtherIncome: finance.actualOtherIncome,
    ticketsSold: sales.issued,
    ticketRevenue: sales.revenue,
    demoTicketsSold: sales.demoIssued,
    demoTicketRevenue: sales.demoRevenue,
    ticketsCheckedIn: sales.checkedIn,
    ...tablesM,
    ...resM,
    fnbStaffCount: staffCount,
    details,
  };
}

/** Anlık görüntüyü yazar; varsa `revision + 1` ile üzerine yazar. Durum denetimi çağırandadır. */
export async function archiveEvent(tx: Tx, eventId: string, actorId: string | null): Promise<void> {
  const snap = await buildArchiveSnapshot(tx, eventId);
  const now = new Date();
  const values: Partial<ArchiveInsert> = { ...snap };
  delete values.eventId;
  await tx
    .insert(eventArchives)
    .values({ ...snap, revision: 1, archivedAt: now, archivedBy: actorId })
    .onConflictDoUpdate({
      target: eventArchives.eventId,
      set: {
        ...values,
        revision: sql`${eventArchives.revision} + 1`,
        archivedAt: now,
        archivedBy: actorId,
      },
    });
}
