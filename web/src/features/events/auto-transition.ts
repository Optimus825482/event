import { and, asc, count, eq, gt, gte, inArray, lte, notExists, notInArray, sql } from "drizzle-orm";
import { db, type Db, type Tx } from "@/db/client";
import { eventTables, events, notifications, reservations, systemSettings } from "@/db/schema";
import { ACTIVE_RESERVATION_STATUSES } from "@/domain/reservation-status";
import { archiveEvent } from "@/features/archive/snapshot";
import { flipNoShows } from "@/features/reservations/status-service";
import { publish } from "@/features/realtime/publish";
import { recordStatusTransition } from "./status-history";
import { publishNotifications } from "@/features/notifications/publish";
import { insertNotification, type NotificationRow } from "@/features/notifications/service";

/** `system_settings` satırı yoksa kullanılan varsayılanlar (migration 0029). */
const DEFAULT_START_LEAD_MINUTES = 180;
const DEFAULT_COMPLETE_DELAY_MINUTES = 60;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Etkinlik başlangıcına 7 gün kala Casino masası hatırlatması üretilir. */
const RELEASE_REMINDER_LEAD_MS = 7 * DAY_MS;
/** Aynı etkinlik için 24 saat içinde ikinci hatırlatma yazılmaz. */
const RELEASE_REMINDER_DEDUPE_MS = DAY_MS;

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
    await recordStatusTransition(tx, { eventId: row.id, from: "published", to: "active", actorId: null });
    await publish(tx, { type: "stage.changed", eventId: row.id });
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
    await recordStatusTransition(tx, { eventId: row.id, from: "active", to: "completed", actorId: null });
    // Girişi yapılmamış rezervasyonlar arşivden önce "gelmedi" olur; geç gelen kapıda yine içeri alınabilir.
    await flipNoShows(tx, row.id);
    // Sistem geçişinde aktör yok.
    await archiveEvent(tx, row.id, null);
    await publish(tx, { type: "stage.changed", eventId: row.id });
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
 * Başlangıcına 7 gün kalan etkinliklerde rezervasyonsuz Casino masası varsa Casino kitlesine
 * hatırlatma üretir. Aynı etkinlik için son 24 saatte aynı türde bildirim varsa atlanır.
 * Bildirimler commit sonrası yayınlanır; dönen değer yazılan hatırlatma sayısıdır.
 */
export async function remindCasinoRelease(now = new Date()): Promise<number> {
  const dueEvents = await db
    .select({ id: events.id, name: events.name, tables: count() })
    .from(events)
    .innerJoin(eventTables, eq(eventTables.eventId, events.id))
    .where(
      and(
        notInArray(events.status, ["completed", "cancelled"]),
        gt(events.startsAt, now),
        lte(events.startsAt, new Date(now.getTime() + RELEASE_REMINDER_LEAD_MS)),
        eq(eventTables.allocation, "casino"),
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
    )
    .groupBy(events.id, events.name, events.startsAt)
    .orderBy(asc(events.startsAt), asc(events.id));

  const since = new Date(now.getTime() - RELEASE_REMINDER_DEDUPE_MS);
  const created: NotificationRow[] = [];
  for (const event of dueEvents) {
    const [existing] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.type, "casino_release_reminder"),
          eq(notifications.eventId, event.id),
          gte(notifications.createdAt, since),
        ),
      )
      .limit(1);
    if (existing) continue;

    created.push(
      await insertNotification(db, {
        type: "casino_release_reminder",
        title: `Casino masası hatırlatması: ${event.name}`,
        message: `${event.name} etkinliğinde rezervasyon yapılmamış ${event.tables} Casino masası var; serbest bırakmayı değerlendirin.`,
        priority: "medium",
        audience: "casino",
        eventId: event.id,
        createdById: null,
        actionUrl: `/reservations/${event.id}/allocation`,
        metadata: { kind: "casino_release_reminder", eventId: event.id },
      }),
    );
  }

  await publishNotifications(created);
  return created.length;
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
  await remindCasinoRelease(now);
  return { started, completed };
}
