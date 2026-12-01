import { visibleInPanels } from "@/features/demo/flag";
import { and, asc, desc, gte, lt, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventTables, events, teams } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { APP_TIME_ZONE } from "@/lib/time-zone";

type Executor = Db | Tx;

/** Varsayılan ve azami satır sayısı; aşılırsa `truncated` bildirilir. */
export const DEPARTMENT_LIST_LIMIT = 100;

/** `upcoming`: bugün (APP_TIME_ZONE) ve sonrası, yakından uzağa. `past`: bugünden önce, yeniden eskiye. */
export type DepartmentEventScope = "upcoming" | "past";

export type DepartmentEventRow = {
  id: string;
  name: string;
  startsAt: Date;
  endsAt: Date | null;
  status: EventStatus;
  planningStage: PlanningStage;
  /** Etkinlikteki masa sayısı; 0 ise salon yerleşimi henüz yoktur. */
  tableCount: number;
  /** Etkinliğe tanımlı ekip sayısı; 0 ise hizmet ekibi henüz kurulmamıştır. */
  teamCount: number;
};

export type DepartmentEventList = { rows: DepartmentEventRow[]; truncated: boolean };

/**
 * Departman panoları, etkinlik listeleri ve rapor sayfalarının ORTAK etkinlik sorgusu.
 * Hazırlık durumuna göre süzmez: yerleşimi ya da ekibi olmayan etkinlik de listelenir, eksik adım
 * `tableCount` / `teamCount` ile okunur. Demo etkinlikler yalnızca demo anahtarı açıkken listelenir. `events:view` ister.
 */
export async function listDepartmentEvents(
  db: Executor,
  actor: Actor,
  options: { scope: DepartmentEventScope; limit?: number },
): Promise<DepartmentEventList> {
  authorize(actor, "events", "view");
  const limit = Math.min(Math.max(1, options.limit ?? DEPARTMENT_LIST_LIMIT), DEPARTMENT_LIST_LIMIT);

  // Bugünün başlangıcı iş saat diliminde; başlamış etkinlik, ekibin çalıştığı gece "yaklaşan"da kalır.
  const dayStart = sql`(date_trunc('day', now() at time zone ${APP_TIME_ZONE}::text) at time zone ${APP_TIME_ZONE}::text)`;
  const tableCount = sql<number>`(select count(*)::int from ${eventTables} where ${eventTables.eventId} = "events"."id")`;
  const teamCount = sql<number>`(select count(*)::int from ${teams} where ${teams.eventId} = "events"."id")`;
  const upcoming = options.scope === "upcoming";

  const rows = await db
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      status: events.status,
      planningStage: events.planningStage,
      tableCount,
      teamCount,
    })
    .from(events)
    .where(and(visibleInPanels(), upcoming ? gte(events.startsAt, dayStart) : lt(events.startsAt, dayStart)))
    .orderBy(upcoming ? asc(events.startsAt) : desc(events.startsAt), asc(events.id))
    .limit(limit + 1);

  return { rows: rows.slice(0, limit), truncated: rows.length > limit };
}
