// Finans ekranının grafik verisi (saf). Hiçbir iş sayısı yeniden hesaplanmaz: tutarlar anlık görüntüden dizge olarak gelir;
// toplamalar `features/archive/money.ts` ile kuruş (`bigint`) üzerinden yapılır. `Number`'a çevirme yalnızca grafik
// geometrisi (çubuk boyu, eksen ölçeği) içindir: ekranda gösterilen hiçbir rakam `Number`'dan üretilmez.
import { fromCents, toCents } from "@/features/archive/money";
import { FINANCE_CATEGORY_LABELS, type FinanceCategory } from "@/features/finance/constants";
import type { SalesCurve } from "./sales-curve";
import type { EventMonitor } from "./snapshot";

type Finance = EventMonitor["finance"];

/** Seçiciler anlık görüntünün tamamını ya da yalnızca `finance` bölümünü kabul eder. */
export type FinanceSource = EventMonitor | Finance;

function financeOf(source: FinanceSource): Finance {
  return "finance" in source ? source.finance : source;
}

export type BreakdownSlice = { key: string; label: string; estimated: string; actual: string | null };

const ZERO = BigInt(0);
const ZERO_AMOUNT = "0.00";

/** Kaydı olmayan dilim: tahmini sıfır ve gerçekleşen yok ya da sıfır. */
function isEmptySlice(estimated: string, actual: string | null): boolean {
  return toCents(estimated) === ZERO && (actual === null || toCents(actual) === ZERO);
}

/** Gelir dilimleri: Bilet, Sponsorluk, Diğer, Casino payı (sabit sıra); yalnızca kaydı olanlar. */
export function incomeSlices(source: FinanceSource): BreakdownSlice[] {
  const { revenue, incomeByCategory } = financeOf(source);
  const byCategory = (category: FinanceCategory) => incomeByCategory.find((line) => line.category === category);
  const candidates: BreakdownSlice[] = [
    { key: "ticket", label: "Bilet", estimated: revenue.projectedTicket, actual: revenue.actualTicket },
  ];
  for (const [key, label] of [
    ["sponsorship", "Sponsorluk"],
    ["other", "Diğer"],
  ] as const) {
    const line = byCategory(key);
    if (line) candidates.push({ key, label, estimated: line.estimated, actual: line.actual });
  }
  // Casino payı iç transferdir; hem tahmini hem gerçekleşen gelire aynı tutarla girer (`FinanceRevenue`).
  candidates.push({ key: "casino", label: "Casino payı", estimated: revenue.casinoShare, actual: revenue.casinoShare });
  return candidates.filter((slice) => !isEmptySlice(slice.estimated, slice.actual));
}

const EXPENSE_ORDER = ["artist_fee", "production", "fnb", "staff", "marketing", "other"] as const satisfies readonly FinanceCategory[];

/** Gider dilimleri: sabit kategori sırası; yalnızca `expenseByCategory`'de olanlar. Gerçekleşen girilmemişse `null`. */
export function expenseSlices(source: FinanceSource): BreakdownSlice[] {
  const { expenseByCategory } = financeOf(source);
  const slices: BreakdownSlice[] = [];
  for (const category of EXPENSE_ORDER) {
    const line = expenseByCategory.find((l) => l.category === category);
    if (!line) continue;
    slices.push({
      key: category,
      label: FINANCE_CATEGORY_LABELS[category],
      estimated: line.estimated,
      actual: line.variance === null ? null : line.actual,
    });
  }
  return slices;
}

export type BridgeStep = { key: string; label: string; start: string; end: string; kind: "income" | "expense" | "total" };
export type BridgeBasis = "estimated" | "actual";

/**
 * Kâr köprüsü (şelale): gelir dilimleri yukarı, gider kategorileri aşağı, son adım "Net". `Net.end` her zaman
 * `revenue.<basis>Net`'tir. Gider kategorileri toplamı ile net arasında fark kalırsa (Casino maliyet payı otomatik
 * kalemi gider toplamından düşülür, kategori dökümünde durur) fark "Mahsup (iç transfer)" adımı olarak gösterilir.
 */
export function profitBridge(source: FinanceSource, basis: BridgeBasis): BridgeStep[] {
  const finance = financeOf(source);
  const net = basis === "estimated" ? finance.revenue.estimatedNet : finance.revenue.actualNet;
  const steps: BridgeStep[] = [];
  let running = ZERO;

  const push = (key: string, label: string, kind: "income" | "expense", amount: bigint) => {
    const next = kind === "income" ? running + amount : running - amount;
    steps.push({ key, label, start: fromCents(running), end: fromCents(next), kind });
    running = next;
  };

  const pick = (slice: BreakdownSlice) => toCents((basis === "estimated" ? slice.estimated : slice.actual) ?? ZERO_AMOUNT);
  for (const slice of incomeSlices(finance)) push(slice.key, slice.label, "income", pick(slice));
  for (const slice of expenseSlices(finance)) push(slice.key, slice.label, "expense", pick(slice));

  const gap = toCents(net) - running;
  if (gap !== ZERO) {
    if (gap > ZERO) push("reconcile", "Mahsup (iç transfer)", "income", gap);
    else push("reconcile", "Mahsup (iç transfer)", "expense", -gap);
  }
  steps.push({ key: "net", label: "Net", start: ZERO_AMOUNT, end: net, kind: "total" });
  return steps;
}

/** Yalnızca grafik geometrisi: `Number(toCents(a)) / 100`. Ekranda gösterilen rakamlar için kullanılmaz. */
export function chartNumber(amount: string): number {
  return Number(toCents(amount)) / 100;
}

export const SALES_CURVE_MAX_POINTS = 90;

export type SalesCurveDatum = { day: string; label: string; cumulative: number; target: number };

/** "2026-11-05" → "05.11" (gün.ay). */
function dayLabel(day: string): string {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`;
}

/** Kümülatif satış ve doğrusal hedef: en çok 90 nokta (ilk ve son korunur, eşit aralıkla seyreltilir). */
export function salesCurveSeries(curve: SalesCurve): SalesCurveDatum[] {
  const { points } = curve;
  const max = SALES_CURVE_MAX_POINTS;
  const picked =
    points.length <= max
      ? points
      : Array.from({ length: max }, (_, i) => points[Math.round((i * (points.length - 1)) / (max - 1))]!);
  return picked.map((p) => ({ day: p.day, label: dayLabel(p.day), cumulative: p.cumulative, target: p.target }));
}
