import { asc, gte, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventTables, events, teams } from "@/db/schema";
import { authorize, type PolicyActor } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import type { Actor } from "@/features/auth/session";

type Executor = Db | Tx;

/** Listenin üst sınırı; aşılırsa `truncated` bildirilir. */
export const FNB_LIST_LIMIT = 100;

export type FnbEventRow = {
  id: string;
  name: string;
  startsAt: Date;
  hasLayout: boolean;
  /** Etkinlikteki masa sayısı (liste satırında "N masa"; aşama etiketleriyle karışmaz). */
  tableCount: number;
  planningStage: PlanningStage;
  status: EventStatus;
  teamCount: number;
};

export type FnbEventList = { rows: FnbEventRow[]; truncated: boolean };

/**
 * F&B etkinlik listesi: bugün (APP_TIME_ZONE) ve sonrası başlayan etkinlikler, tarihe göre; böylece
 * başlamış bir etkinlik, ekibin çalıştığı gece listeden düşmez. Salon yerleşimi (en az bir masa) ve
 * ekip sayısı özetlenir. `venues:view` ve `events:view` ister (liste etkinlikleri gösterir).
 */
export async function listEventsForFnb(db: Executor, actor: Actor): Promise<FnbEventList> {
  authorize(actor, "venues", "view");
  authorize(actor, "events", "view");

  // Bugünün başlangıcı iş saat diliminde (yaz/kış saati Postgres tarafından çözülür).
  const dayStart = sql`(date_trunc('day', now() at time zone ${APP_TIME_ZONE}::text) at time zone ${APP_TIME_ZONE}::text)`;

  const tableCount = sql<number>`(select count(*)::int from ${eventTables} where ${eventTables.eventId} = "events"."id")`;
  const teamCount = sql<number>`(select count(*)::int from ${teams} where ${teams.eventId} = "events"."id")`;

  const rows = await db
    .select({ id: events.id, name: events.name, startsAt: events.startsAt, planningStage: events.planningStage, status: events.status, tableCount, teamCount })
    .from(events)
    .where(gte(events.startsAt, dayStart))
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(FNB_LIST_LIMIT + 1);
  const truncated = rows.length > FNB_LIST_LIMIT;
  return {
    rows: rows.slice(0, FNB_LIST_LIMIT).map(({ tableCount: tables, ...row }) => ({ ...row, hasLayout: tables > 0, tableCount: tables })),
    truncated,
  };
}

export type FnbMissingStep = "layout" | "team";

/** F&B akışında etkinliğin eksik adımları: masası yoksa yerleşim, ekibi yoksa ekip kurulmamıştır. */
export function fnbMissingSteps(row: { tableCount: number; teamCount: number }): FnbMissingStep[] {
  const missing: FnbMissingStep[] = [];
  if (row.tableCount === 0) missing.push("layout");
  if (row.teamCount === 0) missing.push("team");
  return missing;
}

export type FnbBackLink = {
  href: string;
  label: string;
  /** Etkinlik detayına ikinci bağlantı (yalnızca admin: hem F&B listesine hem detaya erişir). */
  eventHref: string | null;
};

/**
 * Salon yerleşimi ve ekip organizasyonu sayfalarının geri bağlantısı. Etkinlik detayı (`/events/{id}`)
 * yalnızca Entertainment'a ve admine açıktır; F&B kullanıcısı kendi etkinlik listesine döner. Bu sayfalarda
 * menü F&B bağlamında etkin olduğundan admin de F&B listesine döner, detay bağlantısı ayrıca verilir.
 */
export function fnbEventBackLink(actor: PolicyActor, event: { id: string; name: string }): FnbBackLink {
  const eventHref = `/events/${event.id}`;
  if (!isAdmin(actor) && inDepartment(actor, "entertainment")) return { href: eventHref, label: event.name, eventHref: null };
  return { href: "/fnb/events", label: "F&B Etkinlikleri", eventHref: isAdmin(actor) ? eventHref : null };
}
