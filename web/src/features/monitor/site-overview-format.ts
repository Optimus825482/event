// "Satış Sitesi" ekranının saf seçicileri ve metinleri (veritabanı ve DOM bağımsız). Rakamlar okuma modelinden gelir.
import { formatMoney } from "@/features/archive/format";
import type { MoneyTotal } from "./site-overview-model";

/** TanStack Query anahtarları (site geneli; etkinlik anahtarlarıyla çakışmaz). */
export const siteOverviewKey = ["oms", "sales-site", "overview"] as const;
export const siteLiveKey = ["oms", "sales-site", "live"] as const;

/** Anlık sayı yoklama aralığı (sekme görünürken). */
export const SITE_LIVE_POLL_MS = 10_000;
/** Genel görünüm en çok bu sıklıkta yenilenir; "Yenile" anında çeker. */
export const SITE_OVERVIEW_REFETCH_MS = 60_000;

/** Para birimine göre tutarlar; satış yoksa varsayılan para biriminde sıfır. Birden çok para birimi toplanmaz. */
export function formatRevenue(revenue: readonly MoneyTotal[], fallbackCurrency: string): string {
  if (revenue.length === 0) return formatMoney("0.00", fallbackCurrency);
  return revenue.map((r) => formatMoney(r.amount, r.currency)).join(" + ");
}

const MONTH = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });

/** `2026-12` → "Aralık 2026". */
export function monthLabel(monthKey: string): string {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return monthKey;
  return MONTH.format(new Date(Date.UTC(year, month - 1, 15)));
}

/** `2026-12-04` → "04.12". */
export const dayLabel = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
