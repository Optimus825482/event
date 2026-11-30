// Etkinlik finans metrikleri (saf): gider dağılımı ve sapma, doluluk, başabaş, marj, kişi başı maliyet,
// ödenecekler ve Casino. Para dizgedir; oranlar yalnızca gösterim içindir (bir ondalıklı yüzde).
import { fromCents, toCents } from "@/features/archive/money";
import { type FinanceBasis, type FinanceCategory, type FinanceDirection, type FinanceSource, isCasinoCostItem } from "./constants";
import type { FinanceHeadcount } from "./headcount";
import type { FinanceRevenue } from "./revenue";

const ZERO = BigInt(0);

export type MetricItem = {
  direction: FinanceDirection;
  category: FinanceCategory;
  label: string;
  note: string | null;
  basis: FinanceBasis;
  source: FinanceSource;
  estimatedAmount: string;
  actualAmount: string | null;
  dueDate: string | null;
  paidAt: string | null;
};

export type CategoryLine = {
  category: FinanceCategory;
  estimated: string;
  actual: string;
  /** Gerçekleşen − tahmini (işaretli); gerçekleşen girilmemişse `null`. */
  variance: string | null;
  /** Tahmini giderdeki payı (yüzde). */
  share: number | null;
};

export type FinanceMetrics = {
  expenseByCategory: CategoryLine[];
  /** F&B'nin kendi panelinden girdiği kalemlerin toplamı. */
  fnbSourced: { count: number; estimated: string; actual: string };
  /** Satılan bilet / satılabilir sandalye (yüzde). */
  sellThrough: number | null;
  averageTicketPrice: string | null;
  estimatedMargin: number | null;
  actualMargin: number | null;
  /** Gerçekleşen net / hedef kâr (yüzde); hedef 0 ise `null`. */
  targetAttainment: number | null;
  /** Başabaş için satılması gereken bilet ve doluluk; fiyat yoksa `null`. */
  breakEvenTickets: number | null;
  breakEvenOccupancy: number | null;
  costPerGuestEstimated: string | null;
  costPerGuestActual: string | null;
  revenuePerGuestEstimated: string | null;
  revenuePerGuestActual: string | null;
  /** Sanatçı ücretinin tahmini giderdeki payı (yüzde). */
  artistFeeRatio: number | null;
  payables: {
    total: string;
    paid: string;
    unpaid: string;
    overdue: string;
    unpaidCount: number;
    overdueCount: number;
  };
  casino: {
    capacity: number;
    reserved: number;
    arrived: number;
    /** Rezerve edilen / ayrılan kapasite (yüzde). */
    fillRate: number | null;
    transferIncome: string;
    /** Ayrılan koltukların ortalama bilet fiyatıyla değeri (satılsaydı gelecek gelir). */
    seatValue: string | null;
  };
};

/** `part / whole` yüzdesi, bir ondalık; payda 0 ise `null`. */
function percent(part: bigint, whole: bigint): number | null {
  if (whole <= ZERO) return null;
  return Number((part * BigInt(1000)) / whole) / 10;
}

/** Tutarı kişi sayısına böler (yarım kuruş yukarı yuvarlanır); kişi yoksa `null`. */
function perHead(amount: string, people: number): string | null {
  if (people <= 0) return null;
  const cents = toCents(amount);
  const divisor = BigInt(people);
  const negative = cents < ZERO;
  const abs = negative ? -cents : cents;
  const rounded = (abs * BigInt(2) + divisor) / (divisor * BigInt(2));
  return fromCents(negative ? -rounded : rounded);
}

const sumCents = (amounts: (string | null)[]) => amounts.reduce((total, amount) => total + (amount ? toCents(amount) : ZERO), ZERO);

export function buildFinanceMetrics(input: {
  items: MetricItem[];
  revenue: FinanceRevenue;
  headcount: FinanceHeadcount;
  targetProfit: string;
  artistFee: string | null;
  /** Bugünün tarihi (`YYYY-AA-GG`, uygulama saat dilimi); vadesi geçenleri ayırır. */
  today: string;
}): FinanceMetrics {
  const { revenue, headcount } = input;
  // Otomatik Casino payı kalemi gerçek bir gider değildir (pay gelir tarafında sayılır).
  const expenses = input.items.filter((item) => item.direction === "expense" && !isCasinoCostItem(item));
  const estimatedExpense = toCents(revenue.estimatedExpense);

  const categories = [...new Set(expenses.map((item) => item.category))];
  const expenseByCategory = categories
    .map((category): CategoryLine => {
      const scoped = expenses.filter((item) => item.category === category);
      const estimated = sumCents(scoped.map((item) => item.estimatedAmount));
      const actual = sumCents(scoped.map((item) => item.actualAmount));
      const hasActual = scoped.some((item) => item.actualAmount !== null);
      return {
        category,
        estimated: fromCents(estimated),
        actual: fromCents(actual),
        variance: hasActual ? fromCents(actual - estimated) : null,
        share: percent(estimated, estimatedExpense),
      };
    })
    .sort((a, b) => (toCents(b.estimated) > toCents(a.estimated) ? 1 : toCents(b.estimated) < toCents(a.estimated) ? -1 : 0));

  const fnbItems = expenses.filter((item) => item.source === "fnb");

  // Ortalama öngörü fiyatı: fiyatı olan sandalyeler üzerinden.
  const priced = Object.values(revenue.byCategory).filter((line) => line.price !== null && line.seats > 0);
  const pricedSeats = priced.reduce((total, line) => total + line.seats, 0);
  const projectedCents = toCents(revenue.projectedTicket);
  const averagePriceCents = pricedSeats > 0 ? projectedCents / BigInt(pricedSeats) : ZERO;
  const breakEvenCents = toCents(revenue.breakEvenTicketRevenue);
  const breakEvenTickets =
    averagePriceCents > ZERO ? Number((breakEvenCents + averagePriceCents - BigInt(1)) / averagePriceCents) : null;

  const payable = expenses.map((item) => ({
    cents: toCents(item.actualAmount ?? item.estimatedAmount),
    paid: item.paidAt !== null,
    overdue: item.paidAt === null && item.dueDate !== null && item.dueDate < input.today,
  }));
  const total = (rows: typeof payable) => fromCents(rows.reduce((sum, row) => sum + row.cents, ZERO));
  const unpaid = payable.filter((row) => !row.paid);
  const overdue = payable.filter((row) => row.overdue);

  const targetCents = toCents(input.targetProfit);
  return {
    expenseByCategory,
    fnbSourced: {
      count: fnbItems.length,
      estimated: fromCents(sumCents(fnbItems.map((item) => item.estimatedAmount))),
      actual: fromCents(sumCents(fnbItems.map((item) => item.actualAmount))),
    },
    sellThrough: percent(BigInt(revenue.ticketsSold), BigInt(revenue.sellableSeats)),
    averageTicketPrice: perHead(revenue.actualTicket, revenue.ticketsSold),
    estimatedMargin: percent(toCents(revenue.estimatedNet), toCents(revenue.estimatedIncome)),
    actualMargin: percent(toCents(revenue.actualNet), toCents(revenue.actualIncome)),
    targetAttainment: percent(toCents(revenue.actualNet), targetCents),
    breakEvenTickets,
    breakEvenOccupancy:
      breakEvenTickets === null ? null : percent(BigInt(breakEvenTickets), BigInt(revenue.sellableSeats)),
    costPerGuestEstimated: perHead(revenue.estimatedExpense, headcount.expected),
    costPerGuestActual: perHead(revenue.actualExpense, headcount.attended),
    revenuePerGuestEstimated: perHead(revenue.estimatedIncome, headcount.expected),
    revenuePerGuestActual: perHead(revenue.actualIncome, headcount.attended),
    artistFeeRatio: input.artistFee === null ? null : percent(toCents(input.artistFee), estimatedExpense),
    payables: {
      total: total(payable),
      paid: total(payable.filter((row) => row.paid)),
      unpaid: total(unpaid),
      overdue: total(overdue),
      unpaidCount: unpaid.length,
      overdueCount: overdue.length,
    },
    casino: {
      capacity: headcount.casinoCapacity,
      reserved: headcount.casinoReserved,
      arrived: headcount.casinoArrived,
      fillRate: percent(BigInt(headcount.casinoReserved), BigInt(headcount.casinoCapacity)),
      transferIncome: revenue.casinoShare,
      seatValue: averagePriceCents > ZERO ? fromCents(averagePriceCents * BigInt(headcount.casinoCapacity)) : null,
    },
  };
}
