import { visibleInPanels } from "@/features/demo/flag";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { events, orders, siteAnalyticsEvents } from "@/db/schema";
import type { PolicyActor } from "@/features/auth/policy";
import { zonedDayStart, zonedNextDayStart } from "@/lib/time-zone";
import { BOT_SCORE_SUSPECT } from "./bot-score";
import { authorizeSiteAnalytics } from "./report-core";

type ReadDb = Pick<Db, "select">;

/** "Şu an sitede" penceresi: son 5 dakikada olay üreten ziyaretçiler. */
export const ACTIVE_WINDOW_MS = 5 * 60_000;
const TOP_EVENTS_LIMIT = 5;

export type SiteLiveSummary = {
  /** Son 5 dakikada olay üreten farklı ziyaretçi. */
  activeNow: number;
  visitorsToday: number;
  /** `page_view` + `event_view`. */
  pageViewsToday: number;
  checkoutStartsToday: number;
  /** Bugün ödenen siparişler; demo etkinlikler hariç. */
  paidOrdersToday: number;
  topEvents: { eventId: string; name: string; coverImage: string | null; views: number }[];
  updatedAt: string;
};

const e = siteAnalyticsEvents;
/** Canlı kart da raporlar gibi yalnız insan sayılan kayıtları okur. */
const human = lt(e.botScore, BOT_SCORE_SUSPECT);
const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/** Ödenmiş, demo etkinliğe ait olmayan siparişler (`paidAt` aralığında). */
export function paidOrdersWhere(from: Date, to: Date) {
  return and(eq(orders.status, "paid"), gte(orders.paidAt, from), lt(orders.paidAt, to), visibleInPanels());
}

/** Panodaki canlı kart: şu an sitede olanlar ve bugünün (APP_TIME_ZONE) özeti. */
export async function getSiteLiveSummary(
  db: ReadDb,
  actor: PolicyActor,
  options: { now?: Date } = {},
): Promise<SiteLiveSummary> {
  authorizeSiteAnalytics(actor);
  return readSiteLiveSummary(db, options);
}

/** Yetki denetimsiz saf okuma: çağıran kendi yetkisini denetler (izleme paneli `getSiteLiveSummary` ile aynı sayıları okur). */
export async function readSiteLiveSummary(db: ReadDb, options: { now?: Date } = {}): Promise<SiteLiveSummary> {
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
      .where(and(gte(e.occurredAt, scanFrom), lt(e.occurredAt, dayEnd), human)),
    db
      .select({ value: sql<number>`count(*)::int` })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(paidOrdersWhere(dayStart, dayEnd)),
    db
      .select({ eventId: events.id, name: events.name, coverImage: events.coverImage, views: sql<number>`count(*)::int` })
      .from(e)
      .innerJoin(events, eq(events.id, e.eventId))
      .where(and(eq(e.kind, "event_view"), gte(e.occurredAt, dayStart), lt(e.occurredAt, dayEnd), human))
      .groupBy(events.id, events.name, events.coverImage)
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
