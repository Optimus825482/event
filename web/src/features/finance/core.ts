// Bir etkinliğin finans çekirdeği: kişi sayıları, etkin kalemler, özet, gelir tablosu ve metrikler tek yerden.
// Detay ekranı ve finans listesi aynı hesabı kullanır; böylece iki ekran birbirinden sapmaz.
import type { Db, Tx } from "@/db/client";
import type { SaleCategory } from "@/domain/seating";
import { getSeatPrices, type SeatPrice } from "@/features/seating/prices";
import { getSalesTotals } from "@/features/ticketing/stats";
import { dateToZonedWallClock } from "@/lib/time-zone";
import { isCasinoCostItem } from "./constants";
import { type FinanceHeadcount, getFinanceHeadcount } from "./headcount";
import { buildFinanceMetrics, type FinanceMetrics } from "./metrics";
import { type FinanceSummary, getFinanceSummary, getResolvedFinanceItems, type ResolvedFinanceItem } from "./queries";
import { previewRecommendation, type RecommendationView } from "./recommendation-service";
import { buildFinanceRevenue, type FinanceRevenue } from "./revenue";

export type FinanceCore = {
  headcount: FinanceHeadcount;
  items: ResolvedFinanceItem[];
  summary: FinanceSummary;
  seatPrices: Record<SaleCategory, SeatPrice>;
  recommendation: RecommendationView;
  revenue: FinanceRevenue;
  metrics: FinanceMetrics;
};

/** Uygulama saat dilimindeki bugünün tarihi (`YYYY-AA-GG`). */
export function todayInAppZone(now: Date = new Date()): string {
  return dateToZonedWallClock(now).slice(0, 10);
}

/** Yetki denetimi çağırana aittir. Tutarlı görüntü için çağıran tek işlem içinde okutmalıdır. */
export async function readFinanceCore(tx: Db | Tx, eventId: string): Promise<FinanceCore> {
  const headcount = await getFinanceHeadcount(tx, eventId);
  const items = await getResolvedFinanceItems(tx, eventId, headcount);
  const summary = await getFinanceSummary(tx, eventId, { headcount, items });
  const seatPrices = await getSeatPrices(tx, eventId);
  const recommendation = await previewRecommendation(tx, eventId, { summary, prices: seatPrices });
  const sales = await getSalesTotals(tx, eventId);
  const autoCasinoItem =
    summary.casinoCostMode === "transfer" ? (summary.items.find((item) => isCasinoCostItem(item)) ?? null) : null;
  const revenue = buildFinanceRevenue({
    seats: recommendation.assumptions.seats,
    prices: seatPrices,
    sales: sales.byCategory,
    estimatedExpense: summary.estimatedExpense,
    actualExpense: summary.actualExpense,
    estimatedOtherIncome: summary.estimatedOtherIncome,
    actualOtherIncome: summary.actualOtherIncome,
    casinoShare: recommendation.assumptions.casinoShare,
    autoCasinoItem,
  });
  const metrics = buildFinanceMetrics({
    items: items.map((item) => ({ ...item, paidAt: item.paidAt ? item.paidAt.toISOString() : null })),
    revenue,
    headcount,
    targetProfit: summary.targetProfit,
    artistFee: summary.artistFee,
    today: todayInAppZone(),
  });
  return { headcount, items, summary, seatPrices, recommendation, revenue, metrics };
}
