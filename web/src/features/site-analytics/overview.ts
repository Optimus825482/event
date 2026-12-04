// "Genel" sekmesi: dönem toplamları, önceki dönem karşılaştırması, günlük seri ve veri kalitesi (dışlanan kayıtlar).
import { eq, sql } from "drizzle-orm";
import { events, orders } from "@/db/schema";
import type { PolicyActor } from "@/features/auth/policy";
import { BOT_SCORE_BOT } from "./bot-score";
import { paidOrdersWhere } from "./queries";
import {
  authorizeSiteAnalytics,
  HUMAN,
  inRange,
  IS_ENGAGED,
  IS_VIEW,
  LOCAL_DAY,
  localDate,
  NOT_HUMAN,
  resolvePeriod,
  rowsOf,
  ts,
  TZ,
  type InsightDays,
  type ReportDb,
} from "./report-core";

const REASON_LIMIT = 8;

export type PeriodTotals = {
  visitors: number;
  /** İlk kez bu dönemde görülen ziyaretçi (`first_seen_at` dönem başından önce değil). */
  newVisitors: number;
  /** İlk görülmesi dönem başından önce olan ziyaretçi. */
  returningVisitors: number;
  sessions: number;
  /** En az bir etkileşimli sayfa görüntülemesi olan oturum. */
  engagedSessions: number;
  /** `page_view` + `event_view`. */
  pageViews: number;
  eventViews: number;
  planOpens: number;
  seatSelects: number;
  checkoutStarts: number;
  /** `purchase` olayı gönderen tekil ziyaretçi. */
  purchasers: number;
  avgEngagedMs: number | null;
  avgScrollPct: number | null;
  /** Ödenen sipariş sayısı (ziyaretçi değil, sipariş; demo etkinlikler hariç). */
  paidOrders: number;
};

export type DailyRow = {
  date: string;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  sessions: number;
  pageViews: number;
};

export type ExcludedClass = { events: number; visitors: number };

export type DataQuality = {
  /** Puan 40–69. */
  suspect: ExcludedClass;
  /** Puan ≥ 70. */
  bot: ExcludedClass;
  /** Dışlanan kayıtlarda en sık görülen nedenler. */
  reasons: { reason: string; events: number; visitors: number }[];
};

export type SiteOverview = {
  days: InsightDays;
  current: PeriodTotals;
  previous: PeriodTotals;
  daily: DailyRow[];
  quality: DataQuality;
};

type TotalsRow = {
  visitors: number;
  returning_visitors: number;
  sessions: number;
  engaged_sessions: number;
  page_views: number;
  event_views: number;
  plan_opens: number;
  seat_selects: number;
  checkout_starts: number;
  purchasers: number;
  avg_engaged_ms: number | null;
  avg_scroll_pct: number | null;
};

async function periodTotals(db: ReportDb, from: Date, to: Date): Promise<PeriodTotals> {
  const [row] = await rowsOf<TotalsRow>(
    db,
    sql`
      select
        count(distinct a.visitor_hash)::int as visitors,
        (count(distinct a.visitor_hash) filter (where v.first_seen_at < ${ts(from)}))::int as returning_visitors,
        count(distinct a.session_hash)::int as sessions,
        (count(distinct a.session_hash) filter (where ${IS_VIEW} and ${IS_ENGAGED}))::int as engaged_sessions,
        (count(*) filter (where ${IS_VIEW}))::int as page_views,
        (count(*) filter (where a.kind = 'event_view'))::int as event_views,
        (count(*) filter (where a.kind = 'plan_open'))::int as plan_opens,
        (count(*) filter (where a.kind = 'seat_select'))::int as seat_selects,
        (count(*) filter (where a.kind = 'checkout_start'))::int as checkout_starts,
        (count(distinct a.visitor_hash) filter (where a.kind = 'purchase'))::int as purchasers,
        (avg(a.engaged_ms) filter (where ${IS_VIEW}))::float8 as avg_engaged_ms,
        (avg(a.scroll_pct) filter (where ${IS_VIEW}))::float8 as avg_scroll_pct
      from site_analytics_events a
      left join site_analytics_visitors v on v.visitor_hash = a.visitor_hash
      where ${inRange(from, to)} and ${HUMAN}
    `,
  );
  const [paid] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(paidOrdersWhere(from, to));
  const visitors = row?.visitors ?? 0;
  const returningVisitors = row?.returning_visitors ?? 0;
  return {
    visitors,
    // Ziyaretçi tablosunda satırı olmayan (v2 öncesi) ziyaretçiler yeni sayılır.
    newVisitors: visitors - returningVisitors,
    returningVisitors,
    sessions: row?.sessions ?? 0,
    engagedSessions: row?.engaged_sessions ?? 0,
    pageViews: row?.page_views ?? 0,
    eventViews: row?.event_views ?? 0,
    planOpens: row?.plan_opens ?? 0,
    seatSelects: row?.seat_selects ?? 0,
    checkoutStarts: row?.checkout_starts ?? 0,
    purchasers: row?.purchasers ?? 0,
    avgEngagedMs: row?.avg_engaged_ms ?? null,
    avgScrollPct: row?.avg_scroll_pct ?? null,
    paidOrders: paid?.value ?? 0,
  };
}

/** Dönemde dışlanan (şüpheli + bot) kayıtlar ve en sık nedenleri. */
export async function getDataQuality(db: ReportDb, from: Date, to: Date): Promise<DataQuality> {
  const classes = await rowsOf<{ is_bot: boolean; events: number; visitors: number }>(
    db,
    sql`
      select (a.bot_score >= ${BOT_SCORE_BOT}) as is_bot, count(*)::int as events, count(distinct a.visitor_hash)::int as visitors
      from site_analytics_events a
      where ${inRange(from, to)} and ${NOT_HUMAN}
      group by 1
    `,
  );
  const reasons = await rowsOf<{ reason: string; events: number; visitors: number }>(
    db,
    sql`
      select r.reason, count(*)::int as events, count(distinct a.visitor_hash)::int as visitors
      from site_analytics_events a
      cross join lateral unnest(a.bot_reasons) as r(reason)
      where ${inRange(from, to)} and ${NOT_HUMAN}
      group by r.reason
      order by events desc, r.reason
      limit ${REASON_LIMIT}
    `,
  );
  const pick = (isBot: boolean): ExcludedClass => {
    const row = classes.find((item) => item.is_bot === isBot);
    return { events: row?.events ?? 0, visitors: row?.visitors ?? 0 };
  };
  return { suspect: pick(false), bot: pick(true), reasons };
}

/** Dönemin günlük serisi (APP_TIME_ZONE günleri); verisi olmayan gün sıfır satırıdır. */
export async function getDailySeries(db: ReportDb, dayStarts: readonly Date[], to: Date): Promise<DailyRow[]> {
  const rows = await rowsOf<{ date: string; visitors: number; returning_visitors: number; sessions: number; page_views: number }>(
    db,
    sql`
      select
        ${LOCAL_DAY} as date,
        count(distinct a.visitor_hash)::int as visitors,
        (count(distinct a.visitor_hash) filter (
          where v.first_seen_at < (date_trunc('day', a.occurred_at at time zone ${TZ}) at time zone ${TZ})
        ))::int as returning_visitors,
        count(distinct a.session_hash)::int as sessions,
        (count(*) filter (where ${IS_VIEW}))::int as page_views
      from site_analytics_events a
      left join site_analytics_visitors v on v.visitor_hash = a.visitor_hash
      where ${inRange(dayStarts[0]!, to)} and ${HUMAN}
      group by 1
    `,
  );
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return dayStarts.map((start) => {
    const date = localDate(start);
    const row = byDate.get(date);
    const visitors = row?.visitors ?? 0;
    const returningVisitors = row?.returning_visitors ?? 0;
    return {
      date,
      visitors,
      newVisitors: visitors - returningVisitors,
      returningVisitors,
      sessions: row?.sessions ?? 0,
      pageViews: row?.page_views ?? 0,
    };
  });
}

/** Genel bakış: son `days` gün (bugün dahil), hemen önceki aynı uzunluktaki dönemle birlikte. Yalnız insan kayıtları. */
export async function getSiteOverview(
  db: ReportDb,
  actor: PolicyActor,
  options: { days: InsightDays; now?: Date },
): Promise<SiteOverview> {
  authorizeSiteAnalytics(actor);
  return readSiteOverview(db, options);
}

/** Yetki denetimsiz saf okuma: çağıran kendi yetkisini denetler (izleme paneli `getSiteOverview` ile aynı sayıları okur). */
export async function readSiteOverview(db: ReportDb, options: { days: InsightDays; now?: Date }): Promise<SiteOverview> {
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const current = await periodTotals(db, period.from, period.to);
  const previous = await periodTotals(db, period.prevFrom, period.from);
  const daily = await getDailySeries(db, period.dayStarts, period.to);
  const quality = await getDataQuality(db, period.from, period.to);
  return { days: period.days, current, previous, daily, quality };
}
