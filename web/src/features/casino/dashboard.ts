import { and, asc, count, eq, inArray, isNull, notExists, notInArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { customers, eventTables, events, reservations } from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { authorize, can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";

type Executor = Db | Tx;

/** Listede gösterilen etkinlik başına masa etiketleri; sorgu maliyetini sınırlar. */
const RELEASABLE_TABLE_LIMIT = 50;

/** Karşılama listesinde etkinlik başına gösterilecek en fazla misafir. */
const AWAITING_SEATING_LIMIT = 50;

export type CasinoAwaitingSeatingRow = {
  reservationId: string;
  guestName: string | null;
  tableLabel: string;
  /** ISO 8601; eski kayıtta giriş zamanı boş olabilir. */
  checkedInAt: string | null;
};

export type CasinoAwaitingSeatingEvent = {
  eventId: string;
  eventName: string;
  /** ISO 8601. */
  startsAt: string;
  rows: CasinoAwaitingSeatingRow[];
};

export type CasinoReleasableEvent = {
  eventId: string;
  eventName: string;
  /** ISO 8601. */
  startsAt: string;
  /** Casino'ya ayrılmış, aktif rezervasyonu olmayan masa etiketleri. */
  tables: string[];
};

export type CasinoDashboard = {
  /** İptal edilmemiş rezervasyon sayısı. */
  reservationCount: number;
  /** `customers:view` yoksa `null` (kart gizlenir). */
  customerCount: number | null;
  /** Casino'ya ayrılmış, aktif rezervasyonu olmayan masa sayısı (zaman penceresi yok). */
  releasableTables: number;
  /** Bırakılabilir masaların etkinlik bazında listesi (başlangıca göre sıralı, en fazla 50 masa). */
  releasable: CasinoReleasableEvent[];
  /** Check-in yapılmış ama masasına ulaştırılmamış misafirler (etkinlik başına en fazla 50). */
  awaitingSeating: CasinoAwaitingSeatingEvent[];
};

export type CasinoEventCounts = {
  /** Casino'ya ayrılmış masa sayısı. */
  casinoTables: number;
  /** Aktif (bekleyen, onaylı, giriş yapmış) rezervasyon sayısı. */
  activeReservations: number;
  /** Casino'ya ayrılmış, aktif rezervasyonu olmayan (bırakılabilir) masa sayısı. */
  releasableTables: number;
};

/**
 * Verilen etkinliklerin Casino sayıları; tek sorgu, etkinlik başına bir satır. Kimliği bulunmayan
 * etkinlik sonuçta yer almaz. `reservations:view` ister.
 */
export async function getCasinoEventCounts(
  db: Executor,
  actor: Actor,
  eventIds: readonly string[],
): Promise<Map<string, CasinoEventCounts>> {
  authorize(actor, "reservations", "view");
  const result = new Map<string, CasinoEventCounts>();
  if (eventIds.length === 0) return result;

  const active = sql.join(
    ACTIVE_RESERVATION_STATUSES.map((status) => sql`${status}`),
    sql`, `,
  );
  const rows = await db
    .select({
      eventId: events.id,
      casinoTables: sql<number>`(
        select count(*)::int from event_tables t
        where t.event_id = "events"."id" and t.allocation = 'casino'
      )`,
      activeReservations: sql<number>`(
        select count(*)::int from reservations r
        where r.event_id = "events"."id" and r.status in (${active})
      )`,
      releasableTables: sql<number>`(
        select count(*)::int from event_tables t
        where t.event_id = "events"."id" and t.allocation = 'casino' and not exists (
          select 1 from reservations r
          where r.event_id = t.event_id and r.table_id = t.id and r.status in (${active})
        )
      )`,
    })
    .from(events)
    .where(inArray(events.id, [...eventIds]));

  for (const { eventId, ...counts } of rows) result.set(eventId, counts);
  return result;
}

/** Casino panosu özeti: hafif sayımlar; misafir sayısı yalnızca `customers:view` ile döner. */
export async function getCasinoDashboard(db: Executor, actor: Actor): Promise<CasinoDashboard> {
  authorize(actor, "reservations", "view");

  const [reservationRow] = await db
    .select({ n: count() })
    .from(reservations)
    .where(notInArray(reservations.status, ["cancelled"]));

  let customerCount: number | null = null;
  const seeCustomers = can(actor, "customers", "view");
  if (seeCustomers) {
    const [customerRow] = await db.select({ n: count() }).from(customers);
    customerCount = customerRow?.n ?? 0;
  }

  const noActiveReservation = notExists(
    db
      .select({ one: sql`1` })
      .from(reservations)
      .where(
        and(
          eq(reservations.eventId, eventTables.eventId),
          eq(reservations.tableId, eventTables.id),
          inArray(reservations.status, [...ACTIVE_RESERVATION_STATUSES]),
        ),
      ),
  );
  const releasableWhere = and(
    eq(eventTables.allocation, "casino"),
    notInArray(events.status, ["completed", "cancelled"]),
    noActiveReservation,
  );

  const [releasableRow] = await db
    .select({ n: count() })
    .from(eventTables)
    .innerJoin(events, eq(events.id, eventTables.eventId))
    .where(releasableWhere);

  const releasableRows = await db
    .select({
      eventId: events.id,
      eventName: events.name,
      startsAt: events.startsAt,
      label: eventTables.label,
    })
    .from(eventTables)
    .innerJoin(events, eq(events.id, eventTables.eventId))
    .where(releasableWhere)
    .orderBy(asc(events.startsAt), asc(events.id), asc(eventTables.label))
    .limit(RELEASABLE_TABLE_LIMIT);

  const byEvent = new Map<string, CasinoReleasableEvent>();
  for (const row of releasableRows) {
    let entry = byEvent.get(row.eventId);
    if (!entry) {
      entry = {
        eventId: row.eventId,
        eventName: row.eventName,
        startsAt: row.startsAt.toISOString(),
        tables: [],
      };
      byEvent.set(row.eventId, entry);
    }
    entry.tables.push(row.label);
  }

  // Karşılama: check-in yapılmış, masasına ulaştırılmamış misafirler. Etkinlik başına en fazla 50
  // satır için pencere işleviyle sıralanır; açık (tamamlanmamış/iptal edilmemiş) etkinlikler.
  const awaitingBase = db
    .select({
      eventId: sql<string>`${events.id}`.as("event_id"),
      eventName: events.name,
      startsAt: events.startsAt,
      reservationId: sql<string>`${reservations.id}`.as("reservation_id"),
      guestName: (
        seeCustomers
          ? sql<string | null>`coalesce(${reservations.guestName}, ${customers.fullName})`
          : sql<string | null>`${reservations.guestName}`
      ).as("guest_name"),
      tableLabel: eventTables.label,
      checkedInAt: reservations.checkedInAt,
      rank: sql<number>`row_number() over (
        partition by ${reservations.eventId} order by ${reservations.checkedInAt} asc nulls last, ${reservations.id}
      )`.as("rank"),
    })
    .from(reservations)
    .innerJoin(events, eq(events.id, reservations.eventId))
    .innerJoin(
      eventTables,
      and(eq(eventTables.eventId, reservations.eventId), eq(eventTables.id, reservations.tableId)),
    )
    .leftJoin(customers, eq(customers.id, reservations.customerId))
    .where(
      and(
        eq(reservations.status, "checked_in"),
        isNull(reservations.seatedAt),
        notInArray(events.status, ["completed", "cancelled"]),
      ),
    )
    .as("awaiting_seating");

  const awaitingRows = await db
    .select()
    .from(awaitingBase)
    .where(sql`${awaitingBase.rank} <= ${AWAITING_SEATING_LIMIT}`)
    .orderBy(asc(awaitingBase.startsAt), asc(awaitingBase.eventId), asc(awaitingBase.checkedInAt));

  const awaitingByEvent = new Map<string, CasinoAwaitingSeatingEvent>();
  for (const row of awaitingRows) {
    let entry = awaitingByEvent.get(row.eventId);
    if (!entry) {
      entry = {
        eventId: row.eventId,
        eventName: row.eventName,
        startsAt: row.startsAt.toISOString(),
        rows: [],
      };
      awaitingByEvent.set(row.eventId, entry);
    }
    entry.rows.push({
      reservationId: row.reservationId,
      guestName: row.guestName,
      tableLabel: row.tableLabel,
      checkedInAt: row.checkedInAt?.toISOString() ?? null,
    });
  }

  return {
    reservationCount: reservationRow?.n ?? 0,
    customerCount,
    releasableTables: releasableRow?.n ?? 0,
    releasable: [...byEvent.values()],
    awaitingSeating: [...awaitingByEvent.values()],
  };
}
