import type { SaleCategory } from "@/domain/seating";
import type { FinanceOverview } from "@/features/finance/overview";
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
  return {
    event: { id: financeEventId, name: "Gala", status: "active", planningStage: "priced" },
    currency: "TRY",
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
    seats: { standard: 100, premium: 50, vip: 10 },
    seatPrices: {
      standard: price("standard"),
      premium: price("premium"),
      vip: price("vip"),
    },
    missingFinalPrice: [],
    pricesLocked: false,
    permissions: { create: true, edit: true, delete: true, ...permissions },
  };
}
