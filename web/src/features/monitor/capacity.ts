import { eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventTables } from "@/db/schema";

/**
 * Etkinliğin toplam kapasitesi: o etkinliğin `event_tables.capacity` toplamı (masa yoksa 0).
 * `events.totalCapacity` sütunu kullanılmaz; liste kartı ve etkinlik anlık görüntüsü bu tek işlevi paylaşır.
 */
export async function eventCapacity(ex: Db | Tx, eventId: string): Promise<number> {
  const [row] = await ex
    .select({ total: sql<number>`coalesce(sum(${eventTables.capacity}), 0)::int` })
    .from(eventTables)
    .where(eq(eventTables.eventId, eventId));
  return row?.total ?? 0;
}
