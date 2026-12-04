import { asc, eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventStatusTransitions } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";

/**
 * Durum geçişini geçmişe yazar. Çağıran, `events.status` güncellemesiyle AYNI işlemde çağırmalıdır:
 * geçmiş böylece durumla çelişemez. `stage.changed` yayını çağıranın işidir (her geçiş yolu zaten yayar).
 */
export async function recordStatusTransition(
  tx: Tx,
  input: { eventId: string; from: EventStatus; to: EventStatus; actorId: string | null },
): Promise<void> {
  await tx.insert(eventStatusTransitions).values({
    eventId: input.eventId,
    fromStatus: input.from,
    toStatus: input.to,
    actorId: input.actorId,
  });
}

export type StatusTransitionItem = {
  id: string;
  from: EventStatus;
  to: EventStatus;
  /** Sistemin (otomatik başlatma/tamamlama) yaptığı geçişte ya da kullanıcı silindiyse null. */
  actorId: string | null;
  at: Date;
};

/** Bir etkinliğin durum geçmişi, eskiden yeniye (zaman çizelgesi sırası). */
export async function listStatusTransitions(ex: Db | Tx, eventId: string): Promise<StatusTransitionItem[]> {
  const rows = await ex
    .select({
      id: eventStatusTransitions.id,
      from: eventStatusTransitions.fromStatus,
      to: eventStatusTransitions.toStatus,
      actorId: eventStatusTransitions.actorId,
      at: eventStatusTransitions.createdAt,
    })
    .from(eventStatusTransitions)
    .where(eq(eventStatusTransitions.eventId, eventId))
    .orderBy(asc(eventStatusTransitions.createdAt), asc(eventStatusTransitions.id));
  return rows;
}
