// "Sayfalar" sekmesi: sayfa raporu, seçili sayfanın bölge raporu ve seçili bölgenin tıklama ısı haritası.
import { sql } from "drizzle-orm";
import { SITE_DEVICES, type SiteDevice } from "@/db/schema";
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
import { buildHeatGrid, HEAT_GRID_SIZE, ratio, REL_MAX, type HeatGrid } from "./report-math";

const PAGE_LIMIT = 50;
const ZONE_LIMIT = 60;

export type PageRow = {
  path: string;
  views: number;
  visitors: number;
  avgEngagedMs: number | null;
  avgScrollPct: number | null;
  /** Etkileşimli görüntülemelerin payı (0..1). */
  engagedRate: number | null;
  /** Bu sayfanın, oturumun son görüntülenen sayfası olduğu görüntülemelerin payı (0..1). */
  exitRate: number | null;
};

export type ZoneRow = {
  zone: string;
  clicks: number;
  visitors: number;
  /** Sayfayı görüntüleyen ziyaretçilerden bu bölgeye tıklayanların payı (0..1). */
  visitorShare: number | null;
  deadClicks: number;
  rageClicks: number;
};

export type ZoneReport = {
  path: string;
  /** Dönemde sayfayı görüntüleyen tekil ziyaretçi (payın paydası). */
  pageVisitors: number;
  zones: ZoneRow[];
};

type PeriodOptions = { days: InsightDays; now?: Date };

/** Normalize edilmiş yol başına görüntüleme ve ilgi; en çok görüntülenen ilk 50 sayfa. */
export async function getPageReport(db: ReportDb, actor: PolicyActor, options: PeriodOptions): Promise<PageRow[]> {
  authorizeSiteAnalytics(actor);
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const rows = await rowsOf<{
    path: string;
    views: number;
    visitors: number;
    avg_engaged_ms: number | null;
    avg_scroll_pct: number | null;
    engaged_views: number;
    exits: number;
  }>(
    db,
    sql`
      with views as (
        select
          a.path, a.visitor_hash, a.engaged_ms, a.scroll_pct,
          ${IS_ENGAGED} as engaged,
          row_number() over (partition by a.session_hash order by a.occurred_at desc, a.id desc) = 1 as is_exit
        from site_analytics_events a
        where ${inRange(period.from, period.to)} and ${HUMAN} and ${IS_VIEW}
      )
      select
        path,
        count(*)::int as views,
        count(distinct visitor_hash)::int as visitors,
        avg(engaged_ms)::float8 as avg_engaged_ms,
        avg(scroll_pct)::float8 as avg_scroll_pct,
        (count(*) filter (where engaged))::int as engaged_views,
        (count(*) filter (where is_exit))::int as exits
      from views
      group by path
      order by views desc, path
      limit ${PAGE_LIMIT}
    `,
  );
  return rows.map((row) => ({
    path: row.path,
    views: row.views,
    visitors: row.visitors,
    avgEngagedMs: row.avg_engaged_ms,
    avgScrollPct: row.avg_scroll_pct,
    engagedRate: ratio(row.engaged_views, row.views),
    exitRate: ratio(row.exits, row.views),
  }));
}

/** Seçili sayfanın `data-hm` bölgeleri: tıklama, tekil ziyaretçi, ölü ve öfke tıklamaları. */
export async function getZoneReport(
  db: ReportDb,
  actor: PolicyActor,
  options: PeriodOptions & { path: string },
): Promise<ZoneReport> {
  authorizeSiteAnalytics(actor);
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const onPage = sql`a.path = ${options.path} and ${inRange(period.from, period.to)} and ${HUMAN}`;
  const [page] = await rowsOf<{ visitors: number }>(
    db,
    sql`select count(distinct a.visitor_hash)::int as visitors from site_analytics_events a where ${onPage} and ${IS_VIEW}`,
  );
  const zones = await rowsOf<{ zone: string; clicks: number; visitors: number; dead_clicks: number; rage_clicks: number }>(
    db,
    sql`
      select
        a.zone,
        count(*)::int as clicks,
        count(distinct a.visitor_hash)::int as visitors,
        (count(*) filter (where a.flag = 'dead'))::int as dead_clicks,
        (count(*) filter (where a.flag = 'rage'))::int as rage_clicks
      from site_analytics_events a
      where ${onPage} and a.kind = 'zone_click' and a.zone is not null
      group by a.zone
      order by clicks desc, a.zone
      limit ${ZONE_LIMIT}
    `,
  );
  const pageVisitors = page?.visitors ?? 0;
  return {
    path: options.path,
    pageVisitors,
    zones: zones.map((row) => ({
      zone: row.zone,
      clicks: row.clicks,
      visitors: row.visitors,
      visitorShare: ratio(row.visitors, pageVisitors),
      deadClicks: row.dead_clicks,
      rageClicks: row.rage_clicks,
    })),
  };
}

export function parseDevice(value: string | null | undefined): SiteDevice | null {
  return SITE_DEVICES.find((device) => device === value) ?? null;
}

/**
 * Seçili bölgedeki tıklama noktalarının yoğunluk ızgarası (20×20). Konumlar bölge öğesinin kendi kutusuna göredir
 * (binde); ızgaraya SQL'de indirgenir, satırlar istemciye taşınmaz. `device` verilirse yalnız o cihaz türü.
 */
export async function getZoneHeatmap(
  db: ReportDb,
  actor: PolicyActor,
  options: PeriodOptions & { path: string; zone: string; device?: SiteDevice | null },
): Promise<HeatGrid> {
  authorizeSiteAnalytics(actor);
  const period = resolvePeriod(options.now ?? new Date(), options.days);
  const size = HEAT_GRID_SIZE;
  const bucket = (column: "rel_x" | "rel_y") => sql.raw(`least(${size - 1}, (a.${column}::int * ${size}) / ${REL_MAX})`);
  const device = options.device ? sql`and a.device = ${options.device}` : sql``;
  const cells = await rowsOf<{ x: number; y: number; count: number }>(
    db,
    sql`
      select ${bucket("rel_x")}::int as x, ${bucket("rel_y")}::int as y, count(*)::int as count
      from site_analytics_events a
      where a.path = ${options.path} and ${inRange(period.from, period.to)} and ${HUMAN}
        and a.kind = 'zone_click' and a.zone = ${options.zone}
        and a.rel_x is not null and a.rel_y is not null ${device}
      group by 1, 2
    `,
  );
  return buildHeatGrid(cells, size);
}
