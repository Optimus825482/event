import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db, type Db, type Tx } from "@/db/client";
import { events, systemSettings } from "@/db/schema";
import { archiveEvent } from "@/features/archive/snapshot";
import { publishNotifications } from "@/features/notifications/publish";
import { insertNotification, type NotificationRow } from "@/features/notifications/service";

/** `system_settings` satırı yoksa kullanılan varsayılanlar (migration 0029). */
const DEFAULT_START_LEAD_MINUTES = 180;
const DEFAULT_COMPLETE_DELAY_MINUTES = 60;
const MINUTE_MS = 60_000;

export type LifecycleResult = { started: number; completed: number };

type Windows = { leadMs: number; completeDelayMs: number };

async function loadWindows(ex: Db | Tx): Promise<Windows> {
  const [row] = await ex
    .select({
      leadMinutes: systemSettings.eventStartLeadMinutes,
      completeDelayMinutes: systemSettings.eventCompleteDelayMinutes,
    })
    .from(systemSettings)
    .limit(1);
  return {
    leadMs: (row?.leadMinutes ?? DEFAULT_START_LEAD_MINUTES) * MINUTE_MS,
    completeDelayMs: (row?.completeDelayMinutes ?? DEFAULT_COMPLETE_DELAY_MINUTES) * MINUTE_MS,
  };
}

async function startEvent(id: string, now: Date): Promise<NotificationRow | null> {
  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(events).where(eq(events.id, id)).for("update");
    // Arada elle başlatılmışsa tekrar işlenmez.
    if (!locked || locked.status !== "published") return null;
    const [row] = await tx
      .update(events)
      .set({ status: "active", updatedAt: now })
      .where(eq(events.id, id))
      .returning();
    if (!row) return null;
    return insertNotification(tx, {
      type: "event_started",
      title: `Etkinlik başladı: ${row.name}`,
      message: `${row.name} etkinliği başladı.`,
      priority: "medium",
      audience: "all",
      eventId: row.id,
      createdById: null,
      actionUrl: `/events/${row.id}`,
    });
  });
}

async function completeEvent(id: string, now: Date): Promise<NotificationRow | null> {
  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(events).where(eq(events.id, id)).for("update");
    // Arada elle tamamlanmış/iptal edilmişse tekrar işlenmez.
    if (!locked || locked.status !== "active") return null;
    const [row] = await tx
      .update(events)
      .set({ status: "completed", updatedAt: now })
      .where(eq(events.id, id))
      .returning();
    if (!row) return null;
    // Sistem geçişinde aktör yok.
    await archiveEvent(tx, row.id, null);
    return insertNotification(tx, {
      type: "event_completed",
      title: `Etkinlik tamamlandı: ${row.name}`,
      message: `${row.name} etkinliği tamamlandı.`,
      priority: "medium",
      audience: "all",
      eventId: row.id,
      createdById: null,
      actionUrl: `/events/${row.id}`,
    });
  });
}

/**
 * Etkinlik yaşam döngüsünü zamanı gelen kayıtlar için ilerletir:
 * `published` → `active` (başlangıçtan `lead` kadar önce) ve `active` → `completed` + arşiv
 * (bitişten `delay` kadar sonra). Her geçiş kendi transaction'ında ve satır kilidiyle yapılır;
 * bildirimler transaction içinde yazılır, commit sonrası yayınlanır.
 */
export async function advanceEventLifecycle(now = new Date()): Promise<LifecycleResult> {
  const { leadMs, completeDelayMs } = await loadWindows(db);

  const dueToStart = await db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.status, "published"), lte(events.startsAt, new Date(now.getTime() + leadMs))))
    .orderBy(asc(events.startsAt), asc(events.id));

  const dueToComplete = await db
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.status, "active"),
        lte(sql`coalesce(${events.endsAt}, ${events.startsAt})`, new Date(now.getTime() - completeDelayMs)),
      ),
    )
    .orderBy(asc(events.startsAt), asc(events.id));

  const notifications: NotificationRow[] = [];
  let started = 0;
  let completed = 0;

  for (const { id } of dueToStart) {
    const notification = await startEvent(id, now);
    if (!notification) continue;
    started += 1;
    notifications.push(notification);
  }
  for (const { id } of dueToComplete) {
    const notification = await completeEvent(id, now);
    if (!notification) continue;
    completed += 1;
    notifications.push(notification);
  }

  await publishNotifications(notifications);
  return { started, completed };
}
