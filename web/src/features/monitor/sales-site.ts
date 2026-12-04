// "Satış" sekmesi okuma modeli: satış sitesinde hangi masaların hangi fiyatla satıldığı ve ziyaretçi/ilgi ölçümleri.
// Rakamlar operasyon ekranlarının okuma fonksiyonlarından gelir (yeniden hesaplanmaz): satış durumu
// `getSiteContentView`, fiyat ve masa durumu `readTableHeatReport` (Salon ısı haritası), ziyaretçi sayıları
// `readSiteOverview` ve `readEventFunnels` (Ziyaretçi ve İlgi ekranı). Salt okunur; aktörü yalnızca `canMonitor` denetler.
import type { Db, Tx } from "@/db/client";
import type { EventStatus } from "@/domain/event-status";
import { SALE_CATEGORIES, SALE_CATEGORY_LABELS, type SaleCategory, type SaleMode } from "@/domain/seating";
import { fromCents, toCents } from "@/features/archive/money";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import type { SaleState } from "@/features/sales-api/contract";
import { getSiteContentView } from "@/features/sales-site/content-service";
import { siteStateLabel } from "@/features/sales-site/labels";
import { getSaleSettings } from "@/features/seating/settings-service";
import { readEventFunnels, type EventFunnelRow } from "@/features/site-analytics/funnel";
import { readSiteOverview, type DailyRow, type PeriodTotals } from "@/features/site-analytics/overview";
import { INSIGHT_PERIODS, type InsightDays } from "@/features/site-analytics/report-core";
import { readTableHeatReport } from "@/features/site-analytics/tables";
import { activeProvider } from "@/features/ticketing/payment/registry";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import { canMonitor } from "./access";

export type SalesTableStatus = "on_sale" | "partial" | "sold" | "held" | "casino" | "closed";

export type SalesPriceRow = {
  category: SaleCategory;
  label: string;
  /** Koltuk başı kesin fiyat; belirlenmemişse null. */
  seatPrice: string | null;
  /** Satışa açık (online) masa sayısı ve satılabilir koltuk toplamı. */
  tables: number;
  seats: number;
  sold: number;
  remaining: number;
};

export type SalesTableRow = {
  id: string;
  label: string;
  floor: number;
  category: SaleCategory;
  categoryLabel: string;
  seatPrice: string | null;
  /** Koltuk fiyatı x satılabilir koltuk; fiyat yoksa null. */
  tablePrice: string | null;
  sellableSeats: number;
  sold: number;
  status: SalesTableStatus;
  views: number;
  uniqueViewers: number;
  selects: number;
};

export type SalesVisitors = {
  /** Satış sitesinin tamamı (etkinlik bazlı değil): Ziyaretçi ve İlgi > Genel ile aynı sayılar. */
  site: { current: PeriodTotals; previous: PeriodTotals; daily: DailyRow[] };
  /** Bu etkinliğin tekil ziyaretçi hunisi; dönemde kayıt yoksa null. */
  funnel: EventFunnelRow | null;
};

export type SalesInterestRow = {
  key: string;
  label: string;
  views: number;
  selects: number;
  sold: number;
};

export type SalesInterest = {
  totalViews: number;
  totalSelects: number;
  byCategory: SalesInterestRow[];
  /** Masa görüntülemeye göre en çok ilgi gören masalar (en çok 10). */
  topTables: SalesInterestRow[];
};

export type MonitorSalesSite = {
  generatedAt: string;
  days: InsightDays;
  event: { id: string; name: string; startsAt: string; isDemo: boolean };
  currency: string;
  sale: {
    state: SaleState | null;
    stateLabel: string;
    /** Etkinliğin yaşam döngüsü durumu; tamamlanan/iptal edilen etkinlikte satış durumu null olur, "yayında değil" sayılmaz. */
    eventStatus: EventStatus;
    published: boolean;
    open: boolean;
    mode: SaleMode;
    opensAt: string | null;
    closesAt: string | null;
  };
  /** Satışa açık masası olmayan etkinlikte boş. */
  priceList: SalesPriceRow[];
  /** Masa kaydı yoksa null. */
  tables: SalesTableRow[] | null;
  /** Dönemde hiç ziyaret kaydı yoksa null. */
  visitors: SalesVisitors | null;
  /** Dönemde masa görüntüleme/seçme kaydı yoksa null. */
  interest: SalesInterest | null;
};

export const DEFAULT_SALES_DAYS: InsightDays = 7;

export function parseSalesDays(value: string | null | undefined): InsightDays {
  const n = Number(value);
  return (INSIGHT_PERIODS as readonly number[]).includes(n) ? (n as InsightDays) : DEFAULT_SALES_DAYS;
}

/** Masanın tek bir durumu: rezerve > satış durumu; satılmamış masa tahsisine göre casino ya da kapalı. */
export function tableStatus(saleState: string, allocation: string): SalesTableStatus {
  if (saleState === "reserved") return "held";
  if (saleState === "sold") return "sold";
  if (saleState === "partial") return "partial";
  if (saleState === "available") return "on_sale";
  return allocation === "casino" ? "casino" : "closed";
}

export type SalesTableInput = {
  tableId: string;
  label: string;
  floor: number;
  category: SaleCategory;
  seatPrice: string | null;
  allocation: string;
  sellableSeats: number;
  soldSeats: number;
  saleState: string;
  views: number;
  uniqueViewers: number;
  selects: number;
};

export function buildTableRows(tables: readonly SalesTableInput[]): SalesTableRow[] {
  return tables.map((t) => ({
    id: t.tableId,
    label: t.label,
    floor: t.floor,
    category: t.category,
    categoryLabel: SALE_CATEGORY_LABELS[t.category],
    seatPrice: t.seatPrice,
    tablePrice: t.seatPrice === null ? null : fromCents(toCents(t.seatPrice) * BigInt(t.sellableSeats)),
    sellableSeats: t.sellableSeats,
    sold: t.soldSeats,
    status: tableStatus(t.saleState, t.allocation),
    views: t.views,
    uniqueViewers: t.uniqueViewers,
    selects: t.selects,
  }));
}

/** Fiyat listesi: satışa açık (online) masalar kategoriye göre; masası olmayan kategori listelenmez. */
export function buildPriceList(tables: readonly SalesTableInput[]): SalesPriceRow[] {
  const rows: SalesPriceRow[] = [];
  for (const category of SALE_CATEGORIES) {
    const group = tables.filter((t) => t.category === category && t.allocation === "online");
    if (group.length === 0) continue;
    const seats = group.reduce((sum, t) => sum + t.sellableSeats, 0);
    const sold = group.reduce((sum, t) => sum + t.soldSeats, 0);
    // Rezerve (tutulan) masaların koltukları satılabilir kalan sayılmaz.
    const remaining = group
      .filter((t) => tableStatus(t.saleState, t.allocation) !== "held")
      .reduce((sum, t) => sum + Math.max(0, t.sellableSeats - t.soldSeats), 0);
    rows.push({
      category,
      label: SALE_CATEGORY_LABELS[category],
      seatPrice: group[0]!.seatPrice,
      tables: group.length,
      seats,
      sold,
      remaining,
    });
  }
  return rows;
}

const TOP_TABLES = 10;

/** İlgi özeti; hiç görüntüleme ve seçme yoksa null (uydurma sıfır yok). */
export function buildInterest(tables: readonly SalesTableInput[]): SalesInterest | null {
  const totalViews = tables.reduce((sum, t) => sum + t.views, 0);
  const totalSelects = tables.reduce((sum, t) => sum + t.selects, 0);
  if (totalViews === 0 && totalSelects === 0) return null;
  const byCategory: SalesInterestRow[] = [];
  for (const category of SALE_CATEGORIES) {
    const group = tables.filter((t) => t.category === category);
    if (group.length === 0) continue;
    byCategory.push({
      key: category,
      label: SALE_CATEGORY_LABELS[category],
      views: group.reduce((sum, t) => sum + t.views, 0),
      selects: group.reduce((sum, t) => sum + t.selects, 0),
      sold: group.reduce((sum, t) => sum + t.soldSeats, 0),
    });
  }
  const topTables = tables
    .filter((t) => t.views > 0)
    .sort((a, b) => b.views - a.views || a.label.localeCompare(b.label, "tr") || a.tableId.localeCompare(b.tableId))
    .slice(0, TOP_TABLES)
    .map((t) => ({ key: t.tableId, label: t.label, views: t.views, selects: t.selects, sold: t.soldSeats }));
  return { totalViews, totalSelects, byCategory, topTables };
}

async function read(ex: Db | Tx, actor: Actor, eventId: string, days: InsightDays, now: Date): Promise<MonitorSalesSite> {
  const event = await getEventOrThrow(ex, eventId);
  const view = await getSiteContentView(ex, actor, eventId, { now, providerActive: activeProvider() !== null });
  const settings = await getSaleSettings(ex, eventId);
  const heat = await readTableHeatReport(ex, { eventId, days, now });
  const overview = await readSiteOverview(ex, { days, now });
  const funnels = await readEventFunnels(ex, { days, now });

  const inputs: SalesTableInput[] = (heat?.tables ?? []).map((t) => ({
    tableId: t.tableId,
    label: t.label,
    floor: t.floor,
    category: t.category,
    seatPrice: t.seatPrice,
    allocation: t.allocation,
    sellableSeats: t.sellableSeats,
    soldSeats: t.soldSeats,
    saleState: t.saleState,
    views: t.views,
    uniqueViewers: t.uniqueViewers,
    selects: t.selects,
  }));
  const funnel = funnels.find((row) => row.eventId === eventId) ?? null;
  const siteHasVisits = overview.current.sessions > 0 || overview.current.pageViews > 0;

  return {
    generatedAt: now.toISOString(),
    days,
    event: { id: event.id, name: event.name, startsAt: event.startsAt.toISOString(), isDemo: event.isDemo },
    currency: settings.currency,
    sale: {
      state: view.siteState,
      stateLabel: siteStateLabel(view.siteState),
      eventStatus: event.status,
      published: view.siteState !== null,
      open: view.siteState === "open",
      mode: view.saleMode,
      opensAt: settings.saleStartsAt ? settings.saleStartsAt.toISOString() : null,
      closesAt: settings.saleEndsAt ? settings.saleEndsAt.toISOString() : null,
    },
    priceList: buildPriceList(inputs),
    tables: inputs.length > 0 ? buildTableRows(inputs) : null,
    visitors: siteHasVisits
      ? { site: { current: overview.current, previous: overview.previous, daily: overview.daily }, funnel }
      : null,
    interest: buildInterest(inputs),
  };
}

/**
 * Seçili etkinliğin satış sitesi görünümü. İzleme yetkisi yoksa `ForbiddenError`; bozuk kimlik ya da olmayan
 * etkinlik `DomainError("not_found")`. `Db` verilirse tek `repeatable read, read only` işlemde okunur.
 */
export async function getMonitorSalesSite(
  ex: Db | Tx,
  actor: Actor,
  eventId: string,
  days: InsightDays = DEFAULT_SALES_DAYS,
  now: Date = new Date(),
): Promise<MonitorSalesSite> {
  if (!canMonitor(actor)) throw new ForbiddenError();
  // Alan yetkisi de aranır (rezervasyon ucuyla aynı desen). `authorizeSiteAnalytics` bilinçli olarak kullanılmaz: o,
  // Entertainment üyeliği ister ve salt-izleme rolünü (owner) reddeder; aşağıdaki `read*` okuyucuları bu iki denetimin
  // arkasında kalır.
  authorize(actor, "events", "view");
  if (!isUuid(eventId)) throw new DomainError("not_found", "Etkinlik bulunamadı");
  if ("rollback" in ex) return read(ex, actor, eventId, days, now);
  return ex.transaction((tx) => read(tx, actor, eventId, days, now), { isolationLevel: "repeatable read", accessMode: "read only" });
}
