import { inArray } from "drizzle-orm";
import { db } from "@/db/client";
import {
  checkInEvents,
  eventArchives,
  events,
  notifications,
  orders,
  reservations,
  tickets,
  users,
} from "@/db/schema";

/**
 * Yalnızca verilen etkinlikleri ve onlara bağlı kısıtlı (restrict) satırları, yabancı anahtar
 * sırasıyla siler. Koşulsuz silme yoktur: her ifade kimliklerle daraltılır.
 */
export async function deleteEventsById(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const list = [...ids];
  await db.transaction(async (tx) => {
    const resRows = await tx.select({ id: reservations.id }).from(reservations).where(inArray(reservations.eventId, list));
    const ticketRows = await tx.select({ id: tickets.id }).from(tickets).where(inArray(tickets.eventId, list));
    const reservationIds = resRows.map((r) => r.id);
    const ticketIds = ticketRows.map((r) => r.id);
    if (reservationIds.length > 0) {
      await tx.delete(checkInEvents).where(inArray(checkInEvents.reservationId, reservationIds));
    }
    if (ticketIds.length > 0) {
      await tx.delete(checkInEvents).where(inArray(checkInEvents.ticketId, ticketIds));
    }
    await tx.delete(eventArchives).where(inArray(eventArchives.eventId, list));
    await tx.delete(notifications).where(inArray(notifications.eventId, list));
    await tx.delete(tickets).where(inArray(tickets.eventId, list));
    await tx.delete(orders).where(inArray(orders.eventId, list));
    await tx.delete(reservations).where(inArray(reservations.eventId, list));
    await tx.delete(events).where(inArray(events.id, list));
  });
}

/** Yalnızca verilen kullanıcıları siler; etkinlikleri silen çağrıdan sonra çağrılmalıdır. */
export async function deleteUsersById(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.delete(users).where(inArray(users.id, [...ids]));
}
