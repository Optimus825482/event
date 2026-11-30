import type { SaleCategory } from "@/domain/seating";
import { EMPTY_HEADCOUNT } from "@/features/finance/headcount";
import { buildFinanceMetrics } from "@/features/finance/metrics";
import type { FinanceOverview } from "@/features/finance/overview";
import { buildFinanceRevenue } from "@/features/finance/revenue";
import type { SeatPrice } from "@/features/seating/prices";

export const financeEventId = "00000000-0000-4000-8000-000000000001";

/** Finans ekranı bileşen testleri için asgari görüntü; alanlar istenen ölçüde geçersiz kılınır. */
export function makeFinanceOverview({
  plan = {},
  prices = {},
  permissions = {},
}: {
  plan?: Partial<FinanceOverview["plan"]>;
  prices?: Partial<Record<SaleCategory, Partial<SeatPrice>>>;
  permissions?: Partial<FinanceOverview["permissions"]>;
} = {}): FinanceOverview {
  const price = (category: SaleCategory): SeatPrice => ({
    coefficient: "1.000",
    recommendedPrice: "100.00",
    finalPrice: "100.00",
    ...prices[category],
  });
  const seats = { standard: 100, premium: 50, vip: 10 };
  const seatPrices = { standard: price("standard"), premium: price("premium"), vip: price("vip") };
  const noSales = { issued: 0, revenue: "0.00" };
  const revenue = buildFinanceRevenue({
    seats,
    prices: seatPrices,
    sales: { standard: noSales, premium: noSales, vip: noSales },
    estimatedExpense: "1000.00",
    actualExpense: "0.00",
    estimatedOtherIncome: "0.00",
    actualOtherIncome: "0.00",
    casinoShare: "0.00",
    autoCasinoItem: null,
  });
  const headcount = { ...EMPTY_HEADCOUNT, sellableSeats: 160, expected: 160 };
  return {
    event: {
      id: financeEventId,
      name: "Gala",
      startsAt: "2027-01-15T18:00:00.000Z",
      status: "active",
      planningStage: "priced",
    },
    currency: "TRY",
    today: "2027-01-01",
    revenue,
    headcount,
    metrics: buildFinanceMetrics({
      items: [],
      revenue,
      headcount,
      targetProfit: plan.targetProfit ?? "5000.00",
      artistFee: null,
      today: "2027-01-01",
    }),
    summary: {
      currency: "TRY",
      estimatedExpense: "1000.00",
      actualExpense: "0.00",
      estimatedOtherIncome: "0.00",
      actualOtherIncome: "0.00",
      artistFee: null,
      targetProfit: "5000.00",
      casinoCostMode: "free",
      casinoTransferPrice: "0.00",
      items: [],
    },
    items: [],
    plan: {
      targetProfit: "5000.00",
      casinoCostMode: "free",
      casinoTransferPrice: "0.00",
      recommendedAt: null,
      ...plan,
    },
    seats,
    seatPrices,
    missingFinalPrice: [],
    pricesLocked: false,
    permissions: { create: true, edit: true, delete: true, ...permissions },
  };
}
