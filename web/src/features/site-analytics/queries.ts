import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { events, orders, siteAnalyticsEvents, type SiteDevice } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize, type PolicyActor } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { APP_TIME_ZONE, dateToZonedWallClock, zonedDayStart, zonedNextDayStart } from "@/lib/time-zone";

type ReadDb = Pick<Db, "select">;

/** "Şu an sitede" penceresi: son 5 dakikada olay üreten ziyaretçiler. */
export const ACTIVE_WINDOW_MS = 5 * 60_000;
const TOP_EVENTS_LIMIT = 5;
const REFERRER_LIMIT = 10;

export const INSIGHT_PERIODS = [1, 7, 30] as const;
export type InsightDays = (typeof INSIGHT_PERIODS)[number];

export type SiteLiveSummary = {
  /** Son 5 dakikada olay üreten farklı ziyaretçi. */
  activeNow: number;
  visitorsToday: number;
  /** `page_view` + `event_view`. */
  pageViewsToday: number;
  checkoutStartsToday: number;
  /** Bugün ödenen siparişler; demo etkinlikler hariç. */
  paidOrdersToday: number;
  topEvents: { eventId: string; name: string; views: number }[];
  updatedAt: string;
};

export type SiteInsightEvent = {
  eventId: string;
  name: string;
  startsAt: string;
  /** Etkinlik sayfasını görüntüleyen farklı ziyaretçi. */
  visitors: number;
  eventViews: number;
  planOpens: number;
  seatSelects: number;
  checkoutStarts: number;
  paidOrders: number;
  /** `paidOrders / visitors` (0..1); görüntüleyen yoksa `null`. */
  conversionRate: number | null;
};

export type SiteInsights = {
  totals: {
    visitors: number;
    sessions: number;
    pageViews: number;
    eventViews: number;
    planOpens: number;
    seatSelects: number;
    checkoutStarts: number;
    paidOrders: number;
  };
  daily: { date: string; visitors: number; pageViews: number }[];
  events: SiteInsightEvent[];
  devices: { device: SiteDevice; visitors: number }[];
  /** `host: null` doğrudan geliştir. */
  referrers: { host: string | null; visitors: number }[];
};

/** Ölçüm verisi Entertainment'ın alanıdır: etkinlik görüntüleme yetkisi + admin ya da Entertainment üyeliği. */
function authorizeSiteAnalytics(actor: PolicyActor): void {
  authorize(actor, "events", "view");
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) throw new ForbiddenError();
}

const e = siteAnalyticsEvents;
const visitors = sql<number>`count(distinct ${e.visitorHash})::int`;
const countKind = (...kinds: string[]) =>
  sql<number>`(count(*) filter (where ${e.kind} in (${sql.join(
    kinds.map((kind) => sql`${kind}`),
    sql`, `,
  )})))::int`;
const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/** Ödenmiş, demo etkinliğe ait olmayan siparişler (`paidAt` aralığında). */
function paidOrdersWhere(from: Date, to: Date) {
  return and(eq(orders.status, "paid"), gte(orders.paidAt, from), lt(orders.paidAt, to), eq(events.isDemo, false));
}

/** Panodaki canlı kart: şu an sitede olanlar ve bugünün (APP_TIME_ZONE) özeti. */
export async function getSiteLiveSummary(
  db: ReadDb,
  actor: PolicyActor,
  options: { now?: Date } = {},
): Promise<SiteLiveSummary> {
  authorizeSiteAnalytics(actor);
  const now = options.now ?? new Date();
  const dayStart = zonedDayStart(now);
  const dayEnd = zonedNextDayStart(now);
  const activeSince = new Date(now.getTime() - ACTIVE_WINDOW_MS);
  // Gece yarısından hemen sonra 5 dakikalık pencere dünü de kapsar.
  const scanFrom = activeSince < dayStart ? activeSince : dayStart;
  const today = sql`${e.occurredAt} >= ${ts(dayStart)}`;

  const [[summary], [paid], top] = await Promise.all([
    db
      .select({
        activeNow: sql<number>`(count(distinct ${e.visitorHash}) filter (where ${e.occurredAt} >= ${ts(activeSince)}))::int`,
        visitorsToday: sql<number>`(count(distinct ${e.visitorHash}) filter (where ${today}))::int`,
        pageViewsToday: sql<number>`(count(*) filter (where ${today} and ${e.kind} in ('page_view', 'event_view')))::int`,
        checkoutStartsToday: sql<number>`(count(*) filter (where ${today} and ${e.kind} = 'checkout_start'))::int`,
      })
      .from(e)
      .where(and(gte(e.occurredAt, scanFrom), lt(e.occurredAt, dayEnd))),
    db
      .select({ value: sql<number>`count(*)::int` })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(paidOrdersWhere(dayStart, dayEnd)),
    db
      .select({ eventId: events.id, name: events.name, views: sql<number>`count(*)::int` })
      .from(e)
      .innerJoin(events, eq(events.id, e.eventId))
      .where(and(eq(e.kind, "event_view"), gte(e.occurredAt, dayStart), lt(e.occurredAt, dayEnd)))
      .groupBy(events.id, events.name)
      .orderBy(desc(sql`count(*)`), events.name, events.id)
      .limit(TOP_EVENTS_LIMIT),
  ]);

  return {
    activeNow: summary?.activeNow ?? 0,
    visitorsToday: summary?.visitorsToday ?? 0,
    pageViewsToday: summary?.pageViewsToday ?? 0,
    checkoutStartsToday: summary?.checkoutStartsToday ?? 0,
    paidOrdersToday: paid?.value ?? 0,
    topEvents: top,
    updatedAt: now.toISOString(),
  };
}

/** Dönemin gün başlangıçları (eskiden yeniye); son gün bugündür. Yaz saati geçişlerinde de doğru kalır. */
function periodDayStarts(now: Date, days: number): Date[] {
  const starts = [zonedDayStart(now)];
  while (starts.length < days) {
    // Gün 23-25 saat sürer: gün başlangıcından 12 saat öncesi her zaman önceki günün içindedir.
    starts.unshift(zonedDayStart(new Date(starts[0]!.getTime() - 12 * 3_600_000)));
  }
  return starts;
}

const localDate = (instant: Date) => dateToZonedWallClock(instant).slice(0, 10);

/** Ayrıntı sayfası: son `days` günün (bugün dahil, APP_TIME_ZONE) ziyaret ve ilgi dökümü. */
export async function getSiteInsights(
  db: ReadDb,
  actor: PolicyActor,
  options: { days: InsightDays; now?: Date },
): Promise<SiteInsights> {
  authorizeSiteAnalytics(actor);
  const now = options.now ?? new Date();
  const dayStarts = periodDayStarts(now, options.days);
  const from = dayStarts[0]!;
  const to = zonedNextDayStart(now);
  const inPeriod = and(gte(e.occurredAt, from), lt(e.occurredAt, to));
  // Bölge sabiti satır içine yazılır: parametre olursa SELECT ve GROUP BY ifadeleri eş sayılmaz.
  const day = sql<string>`to_char(${e.occurredAt} at time zone ${sql.raw(`'${APP_TIME_ZONE}'`)}, 'YYYY-MM-DD')`;
  const eventViewers = sql<number>`(count(distinct ${e.visitorHash}) filter (where ${e.kind} = 'event_view'))::int`;

  const [[totals], [paidTotal], dailyRows, eventRows, paidRows, deviceRows, referrerRows] = await Promise.all([
    db
      .select({
        visitors,
        sessions: sql<number>`count(distinct ${e.sessionHash})::int`,
        pageViews: countKind("page_view", "event_view"),
        eventViews: countKind("event_view"),
        planOpens: countKind("plan_open"),
        seatSelects: countKind("seat_select"),
        checkoutStarts: countKind("checkout_start"),
      })
      .from(e)
      .where(inPeriod),
    db
      .select({ value: sql<number>`count(*)::int` })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(paidOrdersWhere(from, to)),
    db
      .select({ date: day, visitors, pageViews: countKind("page_view", "event_view") })
      .from(e)
      .where(inPeriod)
      .groupBy(day),
    db
      .select({
        eventId: events.id,
        name: events.name,
        startsAt: events.startsAt,
        visitors: eventViewers,
        eventViews: countKind("event_view"),
        planOpens: countKind("plan_open"),
        seatSelects: countKind("seat_select"),
        checkoutStarts: countKind("checkout_start"),
      })
      .from(e)
      .innerJoin(events, eq(events.id, e.eventId))
      .where(and(inPeriod, isNotNull(e.eventId)))
      .groupBy(events.id, events.name, events.startsAt)
      .orderBy(desc(eventViewers), desc(sql`count(*)`), events.name, events.id),
    db
      .select({ eventId: orders.eventId, value: sql<number>`count(*)::int` })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(paidOrdersWhere(from, to))
      .groupBy(orders.eventId),
    db
      .select({ device: e.device, visitors })
      .from(e)
      .where(inPeriod)
      .groupBy(e.device)
      .orderBy(desc(visitors), e.device),
    db
      .select({ host: e.referrerHost, visitors })
      .from(e)
      .where(inPeriod)
      .groupBy(e.referrerHost)
      .orderBy(desc(visitors), sql`${e.referrerHost} asc nulls first`)
      .limit(REFERRER_LIMIT),
  ]);

  const dailyByDate = new Map(dailyRows.map((row) => [row.date, row]));
  const paidByEvent = new Map(paidRows.map((row) => [row.eventId, row.value]));

  return {
    totals: {
      visitors: totals?.visitors ?? 0,
      sessions: totals?.sessions ?? 0,
      pageViews: totals?.pageViews ?? 0,
      eventViews: totals?.eventViews ?? 0,
      planOpens: totals?.planOpens ?? 0,
      seatSelects: totals?.seatSelects ?? 0,
      checkoutStarts: totals?.checkoutStarts ?? 0,
      paidOrders: paidTotal?.value ?? 0,
    },
    daily: dayStarts.map((start) => {
      const date = localDate(start);
      const row = dailyByDate.get(date);
      return { date, visitors: row?.visitors ?? 0, pageViews: row?.pageViews ?? 0 };
    }),
    events: eventRows.map((row) => {
      const paidOrders = paidByEvent.get(row.eventId) ?? 0;
      return {
        ...row,
        startsAt: row.startsAt.toISOString(),
        paidOrders,
        conversionRate: row.visitors > 0 ? Math.min(1, paidOrders / row.visitors) : null,
      };
    }),
    devices: deviceRows,
    referrers: referrerRows,
  };
}
