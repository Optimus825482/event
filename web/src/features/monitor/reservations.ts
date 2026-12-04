// Salon ekranının rezervasyon okuma modeli (salt okunur). Aktör çözümü çağıranındır (`monitorActorFromRequest`);
// burada yetki `reservations:view` ile denetlenir (owner için geçerli) ve loader'lara başvurulmaz.
import { eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventTables, reservations } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { buildReservationsModel, type MonitorReservations } from "./reservations-model";

export type { MonitorReservations } from "./reservations-model";

export async function getMonitorReservations(ex: Db | Tx, actor: Actor, eventId: string): Promise<MonitorReservations> {
  authorize(actor, "reservations", "view");
  await getEventOrThrow(ex, eventId);
  // Sıralı okuma: `Tx` tek bağlantıdır.
  const tables = await ex
    .select({ id: eventTables.id, label: eventTables.label, capacity: eventTables.capacity, saleCategory: eventTables.saleCategory, allocation: eventTables.allocation })
    .from(eventTables)
    .where(eq(eventTables.eventId, eventId));
  const rows = await ex
    .select({
      id: reservations.id,
      tableId: reservations.tableId,
      guestCount: reservations.guestCount,
      status: reservations.status,
      guestName: reservations.guestName,
      createdAt: reservations.createdAt,
      checkedInAt: reservations.checkedInAt,
    })
    .from(reservations)
    .where(eq(reservations.eventId, eventId));
  return buildReservationsModel(tables, rows);
}
