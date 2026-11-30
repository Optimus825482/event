// Etkinliğin gelir tablosu: bilet (öngörülen ve gerçekleşen), diğer gelir ve Casino payı birlikte.
// Saf modül: para dizgedir, aritmetik `bigint` ile yapılır (kayan nokta yok).
import { SALE_CATEGORIES, type SaleCategory } from "@/domain/seating";
import { addMoney as addSigned, subMoney } from "@/features/archive/money";
import { addMoney, multiplyMoney, subtractMoney } from "./money";

export type PriceKind = "final" | "recommended";

export type CategoryRevenue = {
  /** Satışa açık sandalye. */
  seats: number;
  /** Kesilmiş (issued) bilet. */
  sold: number;
  /** Öngörüde kullanılan birim fiyat: kesin fiyat, yoksa önerilen; ikisi de yoksa `null`. */
  price: string | null;
  priceKind: PriceKind | null;
  /** Tüm sandalyeler bu fiyattan satılırsa gelir. */
  projected: string;
  /** Kesilmiş biletlerin toplamı. */
  actual: string;
};

export type FinanceRevenue = {
  byCategory: Record<SaleCategory, CategoryRevenue>;
  sellableSeats: number;
  ticketsSold: number;
  /** Öngörünün dayandığı fiyat: hepsi kesin, hepsi önerilen, karışık ya da hiç fiyat yok. */
  projectionBasis: PriceKind | "mixed" | "none";
  projectedTicket: string;
  actualTicket: string;
  /** Casino'nun iç transferle karşıladığı pay (bedelsiz kipte 0). */
  casinoShare: string;
  estimatedIncome: string;
  actualIncome: string;
  /** Otomatik Casino payı kalemi düşülmüş gider (pay gelir tarafında ayrıca sayıldığı için). */
  estimatedExpense: string;
  actualExpense: string;
  /** Net = gelir − gider; negatif olabilir. */
  estimatedNet: string;
  actualNet: string;
  /** Başabaş için öngörülen bilet gelirinin karşılaması gereken tutar; negatifse 0. */
  breakEvenTicketRevenue: string;
};

export type RevenueInput = {
  seats: Record<SaleCategory, number>;
  prices: Record<SaleCategory, { finalPrice: string | null; recommendedPrice: string | null }>;
  sales: Record<SaleCategory, { issued: number; revenue: string }>;
  estimatedExpense: string;
  actualExpense: string;
  estimatedOtherIncome: string;
  actualOtherIncome: string;
  casinoShare: string;
  /** Transfer kipindeki otomatik Casino gider kalemi; yoksa `null`. */
  autoCasinoItem: { estimatedAmount: string; actualAmount: string | null } | null;
};

/** `a − b`, negatifse 0 (gider toplamından otomatik kalemi düşerken toplam altına inmez). */
function minus(a: string, b: string): string {
  try {
    return subtractMoney(a, b);
  } catch {
    return "0.00";
  }
}

export function buildFinanceRevenue(input: RevenueInput): FinanceRevenue {
  const byCategory = {} as Record<SaleCategory, CategoryRevenue>;
  const kinds = new Set<PriceKind>();
  let sellableSeats = 0;
  let ticketsSold = 0;
  let pricedSeats = 0;
  for (const category of SALE_CATEGORIES) {
    const seats = input.seats[category];
    const { finalPrice, recommendedPrice } = input.prices[category];
    const price = finalPrice ?? recommendedPrice;
    const priceKind: PriceKind | null = finalPrice !== null ? "final" : recommendedPrice !== null ? "recommended" : null;
    if (seats > 0 && priceKind) {
      kinds.add(priceKind);
      pricedSeats += seats;
    }
    byCategory[category] = {
      seats,
      sold: input.sales[category].issued,
      price,
      priceKind,
      projected: price === null ? "0.00" : multiplyMoney(price, seats),
      actual: input.sales[category].revenue,
    };
    sellableSeats += seats;
    ticketsSold += input.sales[category].issued;
  }

  const projectedTicket = addMoney(...SALE_CATEGORIES.map((c) => byCategory[c].projected));
  const actualTicket = addMoney(...SALE_CATEGORIES.map((c) => byCategory[c].actual));
  const estimatedExpense = minus(input.estimatedExpense, input.autoCasinoItem?.estimatedAmount ?? "0.00");
  const actualExpense = minus(input.actualExpense, input.autoCasinoItem?.actualAmount ?? "0.00");
  const estimatedIncome = addMoney(projectedTicket, input.estimatedOtherIncome, input.casinoShare);
  const actualIncome = addMoney(actualTicket, input.actualOtherIncome, input.casinoShare);
  const needed = subMoney(estimatedExpense, addSigned(input.estimatedOtherIncome, input.casinoShare));

  return {
    byCategory,
    sellableSeats,
    ticketsSold,
    projectionBasis:
      pricedSeats === 0 ? "none" : kinds.size === 2 || pricedSeats < sellableSeats ? "mixed" : [...kinds][0]!,
    projectedTicket,
    actualTicket,
    casinoShare: input.casinoShare,
    estimatedIncome,
    actualIncome,
    estimatedExpense,
    actualExpense,
    estimatedNet: subMoney(estimatedIncome, estimatedExpense),
    actualNet: subMoney(actualIncome, actualExpense),
    breakEvenTicketRevenue: needed.startsWith("-") ? "0.00" : needed,
  };
}
