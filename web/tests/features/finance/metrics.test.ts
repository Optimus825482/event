import { describe, expect, it } from "vitest";
import { effectiveAmounts } from "@/features/finance/effective";
import { EMPTY_HEADCOUNT } from "@/features/finance/headcount";
import { buildFinanceMetrics, type MetricItem } from "@/features/finance/metrics";
import { buildFinanceRevenue } from "@/features/finance/revenue";

describe("effectiveAmounts", () => {
  const people = { expected: 160, attended: 50 };

  it("sabit kalemde girilen tutarlar aynen döner", () => {
    expect(
      effectiveAmounts({ basis: "fixed", unitAmount: null, estimatedAmount: "1000.00", actualAmount: null }, people),
    ).toEqual({ estimatedAmount: "1000.00", actualAmount: null, actualIsAuto: false });
  });

  it("kişi başı: tahmini beklenen kişiyle, gerçekleşen gelen kişiyle hesaplanır", () => {
    const item = { basis: "per_guest" as const, unitAmount: "850.50", estimatedAmount: "0.00", actualAmount: null };
    expect(effectiveAmounts(item, people)).toEqual({
      estimatedAmount: "136080.00",
      actualAmount: "42525.00",
      actualIsAuto: true,
    });
  });

  it("kişi başı: kimse gelmediyse gerçekleşen yoktur; elle girilen tutar hesabın önüne geçer", () => {
    const item = { basis: "per_guest" as const, unitAmount: "100.00", estimatedAmount: "0.00", actualAmount: null };
    expect(effectiveAmounts(item, { expected: 10, attended: 0 })).toEqual({
      estimatedAmount: "1000.00",
      actualAmount: null,
      actualIsAuto: false,
    });
    expect(effectiveAmounts({ ...item, actualAmount: "777.00" }, people)).toEqual({
      estimatedAmount: "16000.00",
      actualAmount: "777.00",
      actualIsAuto: false,
    });
  });
});

describe("buildFinanceMetrics", () => {
  const revenue = buildFinanceRevenue({
    seats: { standard: 100, premium: 20, vip: 10 },
    prices: {
      standard: { finalPrice: "500.00", recommendedPrice: "450.00" },
      premium: { finalPrice: null, recommendedPrice: "900.00" },
      vip: { finalPrice: null, recommendedPrice: null },
    },
    sales: {
      standard: { issued: 40, revenue: "20000.00" },
      premium: { issued: 5, revenue: "4500.00" },
      vip: { issued: 0, revenue: "0.00" },
    },
    estimatedExpense: "80000.00",
    actualExpense: "30000.00",
    estimatedOtherIncome: "5000.00",
    actualOtherIncome: "1000.00",
    casinoShare: "0.00",
    autoCasinoItem: null,
  });
  const item = (patch: Partial<MetricItem>): MetricItem => ({
    direction: "expense",
    category: "production",
    label: "Kalem",
    note: null,
    basis: "fixed",
    source: "entertainment",
    estimatedAmount: "0.00",
    actualAmount: null,
    dueDate: null,
    paidAt: null,
    ...patch,
  });
  const items = [
    item({ category: "artist_fee", estimatedAmount: "50000.00", actualAmount: "30000.00", paidAt: "2027-01-05T10:00:00.000Z" }),
    item({ category: "fnb", source: "fnb", basis: "per_guest", estimatedAmount: "30000.00", dueDate: "2027-01-01" }),
    item({ direction: "income", category: "sponsorship", estimatedAmount: "5000.00", actualAmount: "1000.00" }),
  ];
  const headcount = {
    ...EMPTY_HEADCOUNT,
    sellableSeats: 130,
    casinoCapacity: 30,
    expected: 160,
    casinoReserved: 12,
    casinoArrived: 8,
    attended: 50,
  };
  const metrics = buildFinanceMetrics({
    items,
    revenue,
    headcount,
    targetProfit: "10000.00",
    artistFee: "30000.00",
    today: "2027-01-10",
  });

  it("gider dağılımı: kategori toplamı, sapma ve pay; gerçekleşeni olmayan kategoride sapma yoktur", () => {
    expect(metrics.expenseByCategory).toEqual([
      { category: "artist_fee", estimated: "50000.00", actual: "30000.00", variance: "-20000.00", share: 62.5 },
      { category: "fnb", estimated: "30000.00", actual: "0.00", variance: null, share: 37.5 },
    ]);
    expect(metrics.fnbSourced).toEqual({ count: 1, estimated: "30000.00", actual: "0.00" });
    expect(metrics.artistFeeRatio).toBe(37.5);
  });

  it("doluluk, ortalama fiyat, marj ve hedef", () => {
    expect(metrics.sellThrough).toBe(34.6);
    expect(metrics.averageTicketPrice).toBe("544.44");
    expect(metrics.estimatedMargin).toBe(-9.5);
    expect(metrics.actualMargin).toBe(-17.6);
    expect(metrics.targetAttainment).toBe(-45);
  });

  it("başabaş: gereken bilet geliri ortalama öngörü fiyatına bölünür, yukarı yuvarlanır", () => {
    expect(revenue.breakEvenTicketRevenue).toBe("75000.00");
    expect(metrics.breakEvenTickets).toBe(133);
    expect(metrics.breakEvenOccupancy).toBe(102.3);
  });

  it("kişi başı maliyet ve gelir: tahmini beklenen kişiye, gerçekleşen gelen kişiye bölünür", () => {
    expect(metrics.costPerGuestEstimated).toBe("500.00");
    expect(metrics.costPerGuestActual).toBe("600.00");
    expect(metrics.revenuePerGuestEstimated).toBe("456.25");
    expect(metrics.revenuePerGuestActual).toBe("510.00");
  });

  it("ödemeler: gerçekleşen yoksa tahmini sayılır; vadesi geçen ödenmemiş kalem ayrılır", () => {
    expect(metrics.payables).toEqual({
      total: "60000.00",
      paid: "30000.00",
      unpaid: "30000.00",
      overdue: "30000.00",
      unpaidCount: 1,
      overdueCount: 1,
    });
  });

  it("Casino: kapasite, rezervasyon doluluğu ve koltukların bilet değeri", () => {
    expect(metrics.casino).toEqual({
      capacity: 30,
      reserved: 12,
      arrived: 8,
      fillRate: 40,
      transferIncome: "0.00",
      seatValue: "16999.80",
    });
  });

  it("veri yokken oranlar ve kişi başı değerler null döner", () => {
    const none = { finalPrice: null, recommendedPrice: null };
    const noSales = { issued: 0, revenue: "0.00" };
    const empty = buildFinanceMetrics({
      items: [],
      revenue: buildFinanceRevenue({
        seats: { standard: 0, premium: 0, vip: 0 },
        prices: { standard: none, premium: none, vip: none },
        sales: { standard: noSales, premium: noSales, vip: noSales },
        estimatedExpense: "0.00",
        actualExpense: "0.00",
        estimatedOtherIncome: "0.00",
        actualOtherIncome: "0.00",
        casinoShare: "0.00",
        autoCasinoItem: null,
      }),
      headcount: EMPTY_HEADCOUNT,
      targetProfit: "0.00",
      artistFee: null,
      today: "2027-01-10",
    });
    expect(empty).toMatchObject({
      expenseByCategory: [],
      sellThrough: null,
      averageTicketPrice: null,
      estimatedMargin: null,
      actualMargin: null,
      targetAttainment: null,
      breakEvenTickets: null,
      breakEvenOccupancy: null,
      costPerGuestEstimated: null,
      costPerGuestActual: null,
      artistFeeRatio: null,
    });
    expect(empty.casino.seatValue).toBeNull();
  });
});
