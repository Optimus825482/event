import { and, count, eq, inArray, notExists, notInArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { customers, eventTables, events, reservations } from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { authorize, can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";

type Executor = Db | Tx;

export type CasinoDashboard = {
  /** İptal edilmemiş rezervasyon sayısı. */
  reservationCount: number;
  /** `customers:view` yoksa `null` (kart gizlenir). */
  customerCount: number | null;
  /** Casino'ya ayrılmış, aktif rezervasyonu olmayan masa sayısı (zaman penceresi yok). */
  releasableTables: number;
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

  const [releasableRow] = await db
    .select({ n: count() })
    .from(eventTables)
    .innerJoin(events, eq(events.id, eventTables.eventId))
    .where(
      and(
        eq(eventTables.allocation, "casino"),
        notInArray(events.status, ["completed", "cancelled"]),
        notExists(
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
        ),
      ),
    );

  return {
    reservationCount: reservationRow?.n ?? 0,
    customerCount,
    releasableTables: releasableRow?.n ?? 0,
  };
}
