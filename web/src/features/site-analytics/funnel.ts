// "Etkinlikler / Huni" sekmesi: etkinlik başına tekil ziyaretçi hunisi ve "etkinliğe kalan gün" eğrisi.
import { desc, eq, sql } from "drizzle-orm";
import { events, orders } from "@/db/schema";
import type { PolicyActor } from "@/features/auth/policy";
import { isUuid } from "@/lib/identifiers";
import { paidOrdersWhere } from "./queries";
import { authorizeSiteAnalytics, HUMAN, inRange, resolvePeriod, rowsOf, TZ, type InsightDays, type ReportDb } from "./report-core";
import { buildDaysOutCurve, ratio, type DaysOutPoint } from "./report-math";

const EVENT_OPTION_LIMIT = 100;

export type EventFunnelRow = {
  eventId: string;
  name: string;
  startsAt: string;
  /** Adım başına TEKİL ziyaretçi. */
  viewers: number;
  planOpeners: number;
  selectors: number;
  checkoutStarters: number;
  purchasers: number;
  /** `purchasers / viewers` (0..1); görüntüleyen yoksa `null`. */
  conversionRate: number | null;
  /** Dönemde ödenen sipariş sayısı: ziyaretçi hunisinden ayrı bir ölçüdür (demo etkinlikte 0). */
  paidOrders: number;
};

export type ReportEventOption = { eventId: string; name: string; startsAt: string };

type FunnelRow = {
  event_id: string;
  name: string;
  /** ISO 8601 (UTC): ham sorguda zaman damgası sürücüden metin olarak gelir, biçim SQL'de sabitlenir. */
  starts_at: string;
  viewers: number;
  plan_openers: number;
  selectors: number;
  checkout_starters: number;
  purchasers: number;
};

const uniqueFor = (kind: string) =>
  sql.raw(`(count(distinct a.visitor_hash) filter (where a.kind = '${kind}'))::int`);

/** Etkinlik başına huni: her adımda o olayı üreten tekil (insan) ziyaretçi; en çok görüntülenen başta. */
export async function getEventFunnels(
  db: ReportDb,
  actor: PolicyActor,
  options: { days: InsightDays; now?: Date },
): Promise<EventFunnelRow[]> {
  authorizeSiteAnalytics(actor);
  return readEventFunnels(db, options);
}

/** Yetki denetimsiz saf okuma (bkz. `getSiteOverview` / `readSiteOverview`). */
export async function readEventFunnels(db: ReportDb, options: { days: InsightDays; now?: Date }): Promise<EventFunnelRow[]> {
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const rows = await rowsOf<FunnelRow>(
    db,
    sql`
      select
        ev.id as event_id, ev.name,
        to_char(ev.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as starts_at,
        ${uniqueFor("event_view")} as viewers,
        ${uniqueFor("plan_open")} as plan_openers,
        ${uniqueFor("seat_select")} as selectors,
        ${uniqueFor("checkout_start")} as checkout_starters,
        ${uniqueFor("purchase")} as purchasers
      from site_analytics_events a
      join events ev on ev.id = a.event_id
      where ${inRange(period.from, period.to)} and ${HUMAN}
        and a.kind in ('event_view', 'plan_open', 'seat_select', 'checkout_start', 'purchase')
      group by ev.id, ev.name, ev.starts_at
      order by viewers desc, count(*) desc, ev.name, ev.id
    `,
  );
  const paidRows = await db
    .select({ eventId: orders.eventId, value: sql<number>`count(*)::int` })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(paidOrdersWhere(period.from, period.to))
    .groupBy(orders.eventId);
  const paidByEvent = new Map(paidRows.map((row) => [row.eventId, row.value]));
  return rows.map((row) => ({
    eventId: row.event_id,
    name: row.name,
    startsAt: row.starts_at,
    viewers: row.viewers,
    planOpeners: row.plan_openers,
    selectors: row.selectors,
    checkoutStarters: row.checkout_starters,
    purchasers: row.purchasers,
    conversionRate: ratio(row.purchasers, row.viewers),
    paidOrders: paidByEvent.get(row.event_id) ?? 0,
  }));
}

/** Etkinlik seçicileri için liste: en yeni tarihli etkinlikler. */
export async function listReportEvents(db: ReportDb, actor: PolicyActor): Promise<ReportEventOption[]> {
  authorizeSiteAnalytics(actor);
  const rows = await db
    .select({ eventId: events.id, name: events.name, startsAt: events.startsAt })
    .from(events)
    .orderBy(desc(events.startsAt), events.name, events.id)
    .limit(EVENT_OPTION_LIMIT);
  return rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() }));
}

export type DaysOutCurve = {
  eventId: string;
  name: string;
  startsAt: string;
  /** En uzak günden etkinlik gününe (0); değerler birikimlidir. */
  points: DaysOutPoint[];
};

/**
 * Etkinliğe kalan güne göre birikimli tekil görüntüleyen ve satın alma. Gün farkı APP_TIME_ZONE takvim günleriyle
 * hesaplanır; ziyaretçi ilk görüntülediği güne yazılır. Saklanan tüm kayıtlar okunur (dönem seçiminden bağımsız).
 */
export async function getDaysOutCurve(
  db: ReportDb,
  actor: PolicyActor,
  options: { eventId: string },
): Promise<DaysOutCurve | null> {
  authorizeSiteAnalytics(actor);
  if (!isUuid(options.eventId)) return null;
  const [event] = await db
    .select({ eventId: events.id, name: events.name, startsAt: events.startsAt })
    .from(events)
    .where(eq(events.id, options.eventId));
  if (!event) return null;
  const eventDay = sql`(ev.starts_at at time zone ${TZ})::date`;
  const rows = await rowsOf<{ days_out: number; viewers: number; purchases: number }>(
    db,
    sql`
      with first_views as (
        select a.visitor_hash, min(a.occurred_at) as at
        from site_analytics_events a
        where a.event_id = ${event.eventId} and a.kind = 'event_view' and ${HUMAN}
        group by a.visitor_hash
      ),
      marks as (
        select f.at, 1 as viewers, 0 as purchases from first_views f
        union all
        select a.occurred_at, 0, 1
        from site_analytics_events a
        where a.event_id = ${event.eventId} and a.kind = 'purchase' and ${HUMAN}
      )
      select
        (${eventDay} - (m.at at time zone ${TZ})::date)::int as days_out,
        sum(m.viewers)::int as viewers,
        sum(m.purchases)::int as purchases
      from marks m
      cross join (select starts_at from events where id = ${event.eventId}) ev
      group by 1
    `,
  );
  return {
    eventId: event.eventId,
    name: event.name,
    startsAt: event.startsAt.toISOString(),
    points: buildDaysOutCurve(rows.map((row) => ({ daysOut: row.days_out, viewers: row.viewers, purchases: row.purchases }))),
  };
}
