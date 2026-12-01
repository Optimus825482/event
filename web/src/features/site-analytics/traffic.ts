// "Trafik kalitesi" sekmesi: geliş kaynağı ve cihaz başına ziyaretçi, etkileşim oranı ve satın alma dönüşümü.
import { sql } from "drizzle-orm";
import type { SiteDevice } from "@/db/schema";
import type { PolicyActor } from "@/features/auth/policy";
import {
  authorizeSiteAnalytics,
  HUMAN,
  inRange,
  IS_ENGAGED,
  IS_VIEW,
  resolvePeriod,
  rowsOf,
  type InsightDays,
  type ReportDb,
} from "./report-core";
import { ratio } from "./report-math";

const REFERRER_LIMIT = 15;

export type TrafficRow<K> = {
  key: K;
  visitors: number;
  sessions: number;
  /** En az bir etkileşimli sayfa görüntülemesi olan oturumların payı (0..1). */
  engagedRate: number | null;
  purchasers: number;
  /** `purchasers / visitors` (0..1). */
  conversionRate: number | null;
};

export type TrafficQuality = {
  /** `key: null` doğrudan geliştir. */
  referrers: TrafficRow<string | null>[];
  devices: TrafficRow<SiteDevice>[];
};

type Row<K> = { key: K; visitors: number; sessions: number; engaged_sessions: number; purchasers: number };

async function breakdown<K>(db: ReportDb, column: "referrer_host" | "device", from: Date, to: Date, limit: number): Promise<TrafficRow<K>[]> {
  const key = sql.raw(`a.${column}`);
  const rows = await rowsOf<Row<K>>(
    db,
    sql`
      select
        ${key} as key,
        count(distinct a.visitor_hash)::int as visitors,
        count(distinct a.session_hash)::int as sessions,
        (count(distinct a.session_hash) filter (where ${IS_VIEW} and ${IS_ENGAGED}))::int as engaged_sessions,
        (count(distinct a.visitor_hash) filter (where a.kind = 'purchase'))::int as purchasers
      from site_analytics_events a
      where ${inRange(from, to)} and ${HUMAN}
      group by ${key}
      order by visitors desc, ${key} asc nulls first
      limit ${limit}
    `,
  );
  return rows.map((row) => ({
    key: row.key,
    visitors: row.visitors,
    sessions: row.sessions,
    engagedRate: ratio(row.engaged_sessions, row.sessions),
    purchasers: row.purchasers,
    conversionRate: ratio(row.purchasers, row.visitors),
  }));
}

/** Kaynak ve cihaz kırılımı; kaynaklar en çok ziyaretçi getiren ilk 15 ile sınırlıdır. */
export async function getTrafficQuality(
  db: ReportDb,
  actor: PolicyActor,
  options: { days: InsightDays; now?: Date },
): Promise<TrafficQuality> {
  authorizeSiteAnalytics(actor);
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const referrers = await breakdown<string | null>(db, "referrer_host", period.from, period.to, REFERRER_LIMIT);
  const devices = await breakdown<SiteDevice>(db, "device", period.from, period.to, 3);
  return { referrers, devices };
}
