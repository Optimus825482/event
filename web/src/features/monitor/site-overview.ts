// "Satış Sitesi" bölümü (site geneli, etkinlik bazlı değil) okuma modeli: satış sitesinin ziyaret sayıları ve
// bilet satışları. Ziyaret sayıları operasyon ekranlarının yetkisiz okuyucularından gelir (`readSiteLiveSummary`,
// `getDailySeries` — Ziyaretçi ve İlgi ekranıyla aynı sayılar, yalnız insan kayıtları); bilet satışları burada,
// `readDailySales` ile aynı satış anı ve gün kırılımıyla sayılır. Salt okunur; aktörü `canMonitor` + alan yetkisi denetler.
// Yanıtta yalnız toplamlar vardır: IP, tarayıcı, ziyaretçi kimliği, alıcı adı ya da e-postası yoktur.
import { and, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { events, orders, systemSettings, tickets } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getDailySeries } from "@/features/site-analytics/overview";
import { readSiteLiveSummary } from "@/features/site-analytics/queries";
import { resolvePeriod } from "@/features/site-analytics/report-core";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { canMonitor } from "./access";
import { calendarBounds, shapeSales, type EventSales, type SaleRow, type TicketTotals } from "./site-overview-model";

export type { EventSales, MoneyTotal, TicketTotals } from "./site-overview-model";

/** Grafik ve karşılaştırma penceresi (bugün dahil gün sayısı). */
export const SITE_DAILY_DAYS = 30;
const DEFAULT_CURRENCY = "TRY";

export type SiteLive = {
  /** Son 5 dakikada olay üreten tekil ziyaretçi (insan kayıtları). */
  activeNow: number;
  /** Bugün (Asia/Famagusta takvim günü) olay üreten tekil ziyaretçi. */
  visitorsToday: number;
  /** Bugünkü `page_view` + `event_view` olayı (tekil değil, görüntüleme sayısı). */
  pageViewsToday: number;
  /** Bugün en çok etkinlik sayfası görüntülenen etkinlikler (en çok 5). */
  topEvents: { eventId: string; name: string; views: number }[];
  updatedAt: string;
};

export type SiteVisitDay = {
  /** Tekil ziyaretçi (o gün). */
  visitors: number;
  /** `page_view` + `event_view`. */
  pageViews: number;
  /** Tekil oturum. */
  sessions: number;
};

export type SiteDailyRow = { date: string; visitors: number; pageViews: number; tickets: number };

export type MonitorSiteOverview = {
  generatedAt: string;
  /** Satış yoksa sıfır tutarın gösterileceği para birimi (sistem ayarı). */
  currency: string;
  today: { date: string; visits: SiteVisitDay; sales: TicketTotals };
  yesterday: { date: string; visits: SiteVisitDay; sales: TicketTotals };
  /** `YYYY-MM`; bu ay ayın 1'inden bugüne, geçen ay ayın tamamı. */
  month: { month: string; sales: TicketTotals };
  previousMonth: { month: string; sales: TicketTotals };
  /** Son 30 gün, eskiden yeniye; son satır bugündür. */
  daily: SiteDailyRow[];
  /** Bugün ya da bu ay satışı olan etkinlikler. */
  events: EventSales[];
};

/** Bilet satış anı: `readDailySales` ile aynı (siparişin `paid_at`'ı, yoksa biletin son güncellemesi). */
const soldAt = sql`coalesce(${orders.paidAt}, ${tickets.updatedAt})`;
const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/**
 * Site geneli bilet satırları: her etkinliğin `issued` biletleri. Etkinlik bazlı OMS sorgularından farklı olarak
 * `events.is_demo = false` süzgeci BİLEREK yoktur: sahip, bu kurulumda demo bayraklı etkinliklerin gerçek
 * organizasyonlar olduğuna karar verdi (etkinlik bazlı sorgular değişmedi).
 */
async function readSaleRows(ex: Db | Tx, from: Date, to: Date): Promise<SaleRow[]> {
  const day = sql<string>`to_char(${soldAt} AT TIME ZONE ${APP_TIME_ZONE}, 'YYYY-MM-DD')`;
  const rows = await ex
    .select({
      day,
      eventId: events.id,
      name: events.name,
      startsAt: events.startsAt,
      currency: orders.currency,
      tickets: sql<number>`count(*)::int`,
      revenue: sql<string>`coalesce(sum(${tickets.unitPrice}), 0)::numeric(14,2)::text`,
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .where(and(eq(tickets.status, "issued"), sql`${soldAt} >= ${ts(from)}`, sql`${soldAt} < ${ts(to)}`))
    .groupBy(sql`1`, events.id, events.name, events.startsAt, orders.currency);
  return rows.map((r) => ({
    day: r.day,
    eventId: r.eventId,
    name: r.name,
    startsAt: new Date(r.startsAt).toISOString(),
    currency: r.currency.trim(),
    tickets: r.tickets,
    revenue: r.revenue,
  }));
}

async function readOverview(ex: Db | Tx, now: Date): Promise<MonitorSiteOverview> {
  const bounds = calendarBounds(now);
  const period = resolvePeriod(now, SITE_DAILY_DAYS);
  const visits = await getDailySeries(ex, period.dayStarts, period.to);
  const from = period.from < bounds.previousMonthStart ? period.from : bounds.previousMonthStart;
  const sales = shapeSales(await readSaleRows(ex, from, bounds.tomorrowStart), bounds);
  const [settings] = await ex.select({ currency: systemSettings.currency }).from(systemSettings).limit(1);

  const visitOf = (date: string): SiteVisitDay => {
    const row = visits.find((d) => d.date === date);
    return { visitors: row?.visitors ?? 0, pageViews: row?.pageViews ?? 0, sessions: row?.sessions ?? 0 };
  };

  return {
    generatedAt: now.toISOString(),
    currency: settings?.currency ?? DEFAULT_CURRENCY,
    today: { date: bounds.todayKey, visits: visitOf(bounds.todayKey), sales: sales.today },
    yesterday: { date: bounds.yesterdayKey, visits: visitOf(bounds.yesterdayKey), sales: sales.yesterday },
    month: { month: bounds.monthKey, sales: sales.month },
    previousMonth: { month: bounds.previousMonthKey, sales: sales.previousMonth },
    daily: visits.map((d) => ({ date: d.date, visitors: d.visitors, pageViews: d.pageViews, tickets: sales.ticketsByDay.get(d.date) ?? 0 })),
    events: sales.events,
  };
}

function authorizeMonitor(actor: Actor): void {
  if (!canMonitor(actor)) throw new ForbiddenError();
  // `authorizeSiteAnalytics` bilinçli olarak kullanılmaz: Entertainment üyeliği ister ve salt-izleme rolünü (owner)
  // reddeder. Okuyucular bu iki denetimin arkasında kalır (etkinlik bazlı satış sekmesiyle aynı desen).
  authorize(actor, "events", "view");
}

/** Satış sitesi genel görünümü. İzleme yetkisi yoksa `ForbiddenError`. `Db` verilirse tek salt-okunur işlemde okunur. */
export async function getMonitorSiteOverview(ex: Db | Tx, actor: Actor, now: Date = new Date()): Promise<MonitorSiteOverview> {
  authorizeMonitor(actor);
  if ("rollback" in ex) return readOverview(ex, now);
  return ex.transaction((tx) => readOverview(tx, now), { isolationLevel: "repeatable read", accessMode: "read only" });
}

/** Anlık ziyaretçi özeti (10 sn'de bir yoklanır; üç hafif sorgu). Kapak görseli ve sipariş sayısı taşınmaz. */
export async function getMonitorSiteLive(ex: Db, actor: Actor, now: Date = new Date()): Promise<SiteLive> {
  authorizeMonitor(actor);
  const live = await readSiteLiveSummary(ex, { now });
  return {
    activeNow: live.activeNow,
    visitorsToday: live.visitorsToday,
    pageViewsToday: live.pageViewsToday,
    topEvents: live.topEvents.map((e) => ({ eventId: e.eventId, name: e.name, views: e.views })),
    updatedAt: live.updatedAt,
  };
}
