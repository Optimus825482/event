// "Satış" ekranının saf seçicileri ve metinleri (veritabanı ve DOM bağımsız). Rakamlar okuma modelinden gelir.
import type { InsightDays } from "@/features/site-analytics/report-core";
import type { MonitorSalesSite, SalesInterest, SalesTableRow, SalesTableStatus } from "./sales-site";

/** TanStack Query anahtarı (keys.ts başka görevin elinde; sekmeye özel). */
export const salesSiteKey = (eventId: string, days: InsightDays) => ["oms", eventId, "sales-site", days] as const;

export const SALES_PERIODS: readonly { days: InsightDays; label: string; /** Cümle içinde dönem anlatımı. */ description: string }[] = [
  { days: 1, label: "Bugün", description: "bugün" },
  { days: 7, label: "7 gün", description: "son 7 gün" },
  { days: 30, label: "30 gün", description: "son 30 gün" },
  { days: 90, label: "90 gün", description: "son 90 gün" },
];

export const STATUS_LABELS: Record<SalesTableStatus, string> = {
  on_sale: "Satışta",
  partial: "Kısmen satıldı",
  sold: "Satıldı",
  held: "Rezerve",
  casino: "Casino",
  closed: "Satışta değil",
};

/** Durum rozeti: renk yanında metin ve işaret taşır (renk tek başına anlam taşımaz). */
export const STATUS_MARKS: Record<SalesTableStatus, string> = {
  on_sale: "●",
  partial: "◐",
  sold: "■",
  held: "◆",
  casino: "▲",
  closed: "○",
};

const INT = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const DEC = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

export const formatCount = (n: number): string => INT.format(n);

/** 0..1 oranı "%12,5"; oran yoksa "—". */
export function formatShare(ratio: number | null): string {
  if (ratio === null) return "—";
  return `%${DEC.format(Math.round(ratio * 1000) / 10)}`;
}

/** Milisaniye → "12 sn" / "1 dk 5 sn"; veri yoksa "—". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total} sn`;
  return `${Math.floor(total / 60)} dk ${total % 60} sn`;
}

export type TableGroup = { floor: number; title: string; rows: SalesTableRow[] };

/** Masalar kata göre gruplanır (kat sırasıyla); tek kat varsa tek grup. */
export function groupTablesByFloor(tables: readonly SalesTableRow[]): TableGroup[] {
  const floors = [...new Set(tables.map((t) => t.floor))].sort((a, b) => a - b);
  return floors.map((floor) => ({
    floor,
    title: floors.length > 1 ? `${floor}. kat` : "Masalar",
    rows: tables.filter((t) => t.floor === floor),
  }));
}

/** Kısa özet: durum başına masa sayısı (sıfır olanlar yazılmaz). */
export function statusCounts(tables: readonly SalesTableRow[]): { status: SalesTableStatus; label: string; count: number }[] {
  return (Object.keys(STATUS_LABELS) as SalesTableStatus[])
    .map((status) => ({ status, label: STATUS_LABELS[status], count: tables.filter((t) => t.status === status).length }))
    .filter((item) => item.count > 0);
}

export type InterestBar = { key: string; name: string; views: number; sold: number; selects: number };

/** Grafik satırları; sayılar geometri içindir, metinler biçimlendiriciden gelir. */
export function interestBars(rows: SalesInterest["byCategory"]): InterestBar[] {
  return rows.map((r) => ({ key: r.key, name: r.label, views: r.views, sold: r.sold, selects: r.selects }));
}

export type KpiItem = { label: string; value: string; hint?: string };

/** Ziyaretçi KPI satırı: site geneli sayılar (Ziyaretçi ve İlgi > Genel ile aynı) ve bu etkinliğin huni oranı. */
export function visitorKpis(data: MonitorSalesSite): { site: KpiItem[]; event: KpiItem[] } | null {
  if (!data.visitors) return null;
  const { current } = data.visitors.site;
  const site: KpiItem[] = [
    { label: "Tekil ziyaretçi", value: formatCount(current.visitors), hint: `${formatCount(current.newVisitors)} yeni, ${formatCount(current.returningVisitors)} geri dönen` },
    { label: "Oturum", value: formatCount(current.sessions), hint: `${formatCount(current.engagedSessions)} etkileşimli` },
    { label: "Sayfa görüntüleme", value: formatCount(current.pageViews) },
    { label: "Ort. süre", value: formatDuration(current.avgEngagedMs) },
  ];
  const f = data.visitors.funnel;
  const event: KpiItem[] = f
    ? [
        { label: "Etkinliği gören", value: formatCount(f.viewers) },
        { label: "Planı açan", value: formatCount(f.planOpeners) },
        { label: "Koltuk seçen", value: formatCount(f.selectors) },
        { label: "Ödemeye geçen", value: formatCount(f.checkoutStarters) },
        { label: "Satın alan", value: formatCount(f.purchasers) },
        { label: "Dönüşüm", value: formatShare(f.conversionRate), hint: `${formatCount(f.paidOrders)} ödenen sipariş` },
      ]
    : [];
  return { site, event };
}
