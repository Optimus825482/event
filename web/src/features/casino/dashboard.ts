import { and, asc, count, eq, inArray, notExists, notInArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { customers, eventTables, events, reservations } from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { authorize, can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";

type Executor = Db | Tx;

/** Listede gösterilen etkinlik başına masa etiketleri; sorgu maliyetini sınırlar. */
const RELEASABLE_TABLE_LIMIT = 50;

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
};

/** Casino panosu özeti: hafif sayımlar; müşteri sayısı yalnızca `customers:view` ile döner. */
export async function getCasinoDashboard(db: Executor, actor: Actor): Promise<CasinoDashboard> {
  authorize(actor, "reservations", "view");

  const [reservationRow] = await db
    .select({ n: count() })
    .from(reservations)
    .where(notInArray(reservations.status, ["cancelled"]));

  let customerCount: number | null = null;
  if (can(actor, "customers", "view")) {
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

  return {
    reservationCount: reservationRow?.n ?? 0,
    customerCount,
    releasableTables: releasableRow?.n ?? 0,
    releasable: [...byEvent.values()],
  };
}
