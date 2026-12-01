// Rapor sayfasının durumu adres çubuğunda yaşar: her görünüm bağlantıyla paylaşılabilir. Saf modül (istemci de kullanır).
import type { SiteDevice } from "@/db/schema/site-analytics";
import { isUuid } from "@/lib/identifiers";
import { TABLE_HEAT_METRICS, type TableHeatMetric } from "./report-math";

// Şema modülü istemci paketine girmesin diye liste burada yinelenir; tür uyumu derleyicide denetlenir.
const DEVICES = ["mobile", "tablet", "desktop"] as const satisfies readonly SiteDevice[];

export const INSIGHTS_PATH = "/sales-site/insights";
export const INSIGHTS_EXPORT_PATH = "/sales-site/insights/export";

export const INSIGHT_PERIODS = [1, 7, 30, 90] as const;
export type InsightDays = (typeof INSIGHT_PERIODS)[number];
export const DEFAULT_DAYS: InsightDays = 7;

export const INSIGHT_TABS = ["genel", "huni", "salon", "sayfalar", "trafik"] as const;
export type InsightTab = (typeof INSIGHT_TABS)[number];

export const EXPORT_VIEWS = ["genel", "sayfalar", "bolgeler", "masalar"] as const;
export type ExportView = (typeof EXPORT_VIEWS)[number];

export type InsightsState = {
  tab: InsightTab;
  days: InsightDays;
  /** Huni (kalan gün eğrisi) ve salon sekmelerinde seçili etkinlik. */
  eventId: string | null;
  /** Kalan gün eğrisinde kıyaslanan ikinci etkinlik. */
  compareId: string | null;
  /** Sayfalar sekmesinde seçili sayfa (normalize yol) ve bölge. */
  path: string | null;
  zone: string | null;
  metric: TableHeatMetric;
  device: SiteDevice | null;
};

const ZONE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_PATH = 200;

type Query = Record<string, string | string[] | undefined> | URLSearchParams;

function read(query: Query, key: string): string | undefined {
  if (query instanceof URLSearchParams) return query.get(key) ?? undefined;
  const value = query[key];
  return Array.isArray(value) ? value[0] : value;
}

const uuidOrNull = (value: string | undefined) => (value && isUuid(value) ? value.toLowerCase() : null);

/** Sorgu dizesini doğrular; tanınmayan ya da bozuk her değer varsayılanına döner. */
export function parseInsightsState(query: Query): InsightsState {
  const days = Number(read(query, "gun"));
  const tab = read(query, "sekme");
  const path = read(query, "sayfa");
  const zone = read(query, "bolge");
  const metric = read(query, "olcut");
  const device = read(query, "cihaz");
  const validPath = path !== undefined && path.startsWith("/") && path.length <= MAX_PATH ? path : null;
  return {
    tab: INSIGHT_TABS.find((item) => item === tab) ?? "genel",
    days: INSIGHT_PERIODS.find((item) => item === days) ?? DEFAULT_DAYS,
    eventId: uuidOrNull(read(query, "etkinlik")),
    compareId: uuidOrNull(read(query, "kiyas")),
    path: validPath,
    zone: validPath !== null && zone !== undefined && ZONE.test(zone) ? zone : null,
    metric: TABLE_HEAT_METRICS.find((item) => item === metric) ?? "ilgi",
    device: DEVICES.find((item) => item === device) ?? null,
  };
}

/** Durumun sorgu dizesi: varsayılanlar ve etkin sekmeyle ilgisi olmayan alanlar yazılmaz. */
export function insightsQuery(state: InsightsState): URLSearchParams {
  const query = new URLSearchParams();
  if (state.tab !== "genel") query.set("sekme", state.tab);
  if (state.days !== DEFAULT_DAYS) query.set("gun", String(state.days));
  if (state.tab === "huni" || state.tab === "salon") {
    if (state.eventId) query.set("etkinlik", state.eventId);
  }
  if (state.tab === "huni" && state.eventId && state.compareId) query.set("kiyas", state.compareId);
  if (state.tab === "salon" && state.metric !== "ilgi") query.set("olcut", state.metric);
  if (state.tab === "sayfalar" && state.path) {
    query.set("sayfa", state.path);
    if (state.zone) {
      query.set("bolge", state.zone);
      if (state.device) query.set("cihaz", state.device);
    }
  }
  return query;
}

export function insightsHref(state: InsightsState, patch: Partial<InsightsState> = {}): string {
  const query = insightsQuery({ ...state, ...patch }).toString();
  return query ? `${INSIGHTS_PATH}?${query}` : INSIGHTS_PATH;
}

/** Görünümün CSV dışa aktarım bağlantısı. */
export function exportHref(state: InsightsState, view: ExportView): string {
  const query = new URLSearchParams({ gorunum: view, gun: String(state.days) });
  if (view === "masalar" && state.eventId) query.set("etkinlik", state.eventId);
  if (view === "bolgeler" && state.path) query.set("sayfa", state.path);
  return `${INSIGHTS_EXPORT_PATH}?${query.toString()}`;
}
