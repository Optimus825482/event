// Rapor görünümlerinin CSV dışa aktarımı. Yetki, rapor sorgularının kendi denetimidir (`ForbiddenError` fırlatır).
import type { Db } from "@/db/client";
import type { PolicyActor } from "@/features/auth/policy";
import { toCsv, type CsvValue } from "./csv";
import { getSiteOverview } from "./overview";
import { getPageReport, getZoneReport } from "./pages";
import { readSiteReport } from "./report-core";
import { getTableHeatReport } from "./tables";
import { EXPORT_VIEWS, parseInsightsState, type ExportView } from "./view-params";

export type InsightsExport =
  | { ok: true; filename: string; body: string }
  | { ok: false; status: 400 | 404; message: string };

/** Oran hücresi: yüzde, bir ondalık (ör. 12.5); hesaplanamıyorsa boş. */
const percent = (value: number | null): CsvValue => (value === null ? null : Math.round(value * 1000) / 10);
const seconds = (ms: number | null): CsvValue => (ms === null ? null : Math.round(ms / 100) / 10);
const rounded = (value: number | null): CsvValue => (value === null ? null : Math.round(value * 10) / 10);

const SALE_STATE_LABELS = {
  sold: "Satıldı",
  partial: "Kısmen satıldı",
  reserved: "Rezerve",
  available: "Satışta",
  unavailable: "Satışa kapalı",
} as const;

/** `gorunum`, `gun`, `etkinlik`, `sayfa` sorgu alanlarına göre CSV üretir; veri tek anlık görüntüden okunur. */
export async function exportInsightsCsv(
  db: Db,
  actor: PolicyActor,
  query: URLSearchParams,
  options: { now?: Date } = {},
): Promise<InsightsExport> {
  const view = EXPORT_VIEWS.find((item) => item === query.get("gorunum")) satisfies ExportView | undefined;
  if (!view) return { ok: false, status: 400, message: "Geçersiz görünüm" };
  const state = parseInsightsState(query);
  const { days } = state;
  const base = { days, ...(options.now && { now: options.now }) };
  const name = (part: string) => `ziyaretci-${part}-${days}gun.csv`;

  if (view === "genel") {
    const overview = await readSiteReport(db, (tx) => getSiteOverview(tx, actor, base));
    return {
      ok: true,
      filename: name("gunluk"),
      body: toCsv(
        ["Tarih", "Ziyaretçi", "Yeni ziyaretçi", "Geri dönen ziyaretçi", "Oturum", "Görüntüleme"],
        overview.daily.map((row) => [row.date, row.visitors, row.newVisitors, row.returningVisitors, row.sessions, row.pageViews]),
      ),
    };
  }

  if (view === "sayfalar") {
    const pages = await readSiteReport(db, (tx) => getPageReport(tx, actor, base));
    return {
      ok: true,
      filename: name("sayfalar"),
      body: toCsv(
        ["Sayfa", "Görüntüleme", "Tekil ziyaretçi", "Ort. ilgi süresi (sn)", "Ort. kaydırma (%)", "Etkileşim oranı (%)", "Çıkış payı (%)"],
        pages.map((row) => [
          row.path,
          row.views,
          row.visitors,
          seconds(row.avgEngagedMs),
          rounded(row.avgScrollPct),
          percent(row.engagedRate),
          percent(row.exitRate),
        ]),
      ),
    };
  }

  if (view === "bolgeler") {
    const { path } = state;
    if (!path) return { ok: false, status: 400, message: "Sayfa seçilmedi" };
    const report = await readSiteReport(db, (tx) => getZoneReport(tx, actor, { ...base, path }));
    return {
      ok: true,
      filename: name("bolgeler"),
      body: toCsv(
        ["Sayfa", "Bölge", "Tıklama", "Tekil ziyaretçi", "Sayfa ziyaretçilerine oranı (%)", "Ölü tıklama", "Öfke tıklaması"],
        report.zones.map((row) => [
          report.path,
          row.zone,
          row.clicks,
          row.visitors,
          percent(row.visitorShare),
          row.deadClicks,
          row.rageClicks,
        ]),
      ),
    };
  }

  const { eventId } = state;
  if (!eventId) return { ok: false, status: 400, message: "Etkinlik seçilmedi" };
  const report = await readSiteReport(db, (tx) => getTableHeatReport(tx, actor, { ...base, eventId }));
  if (!report) return { ok: false, status: 404, message: "Etkinlik bulunamadı" };
  const interest = (row: (typeof report.unmatched)[number]): CsvValue[] => [
    row.views,
    row.uniqueViewers,
    seconds(row.totalEngagedMs),
    seconds(row.avgEngagedMs),
    row.selects,
    row.deselects,
    row.netSelects,
    row.uniqueSelectors,
  ];
  return {
    ok: true,
    filename: name("masalar"),
    body: toCsv(
      [
        "Masa",
        "Kategori",
        "Koltuk fiyatı",
        "Durum",
        "Satılan koltuk",
        "Satılabilir koltuk",
        "İnceleme",
        "Tekil inceleyen",
        "Toplam inceleme süresi (sn)",
        "Ort. inceleme süresi (sn)",
        "Seçim",
        "Seçimden çıkarma",
        "Net seçim",
        "Tekil seçen",
        "Not",
      ],
      [
        ...report.tables.map((row) => [
          row.label,
          row.category,
          row.seatPrice,
          SALE_STATE_LABELS[row.saleState],
          row.soldSeats,
          row.sellableSeats,
          ...interest(row),
          row.matchedByLabel ? "Etiketle eşleşti" : null,
        ]),
        ...report.unmatched.map((row) => [row.label, null, null, null, null, null, ...interest(row), "Güncel planda yok"]),
      ],
    ),
  };
}
