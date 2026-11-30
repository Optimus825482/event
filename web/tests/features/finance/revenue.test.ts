import { describe, expect, it } from "vitest";
import { buildFinanceRevenue, type RevenueInput } from "@/features/finance/revenue";

const base: RevenueInput = {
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
};

describe("buildFinanceRevenue", () => {
  it("öngörüde kesin fiyatı, yoksa önerileni kullanır; fiyatsız kategori 0 sayılır", () => {
    const r = buildFinanceRevenue(base);
    expect(r.byCategory.standard).toMatchObject({ price: "500.00", priceKind: "final", projected: "50000.00" });
    expect(r.byCategory.premium).toMatchObject({ price: "900.00", priceKind: "recommended", projected: "18000.00" });
    expect(r.byCategory.vip).toMatchObject({ price: null, priceKind: null, projected: "0.00" });
    expect(r.projectedTicket).toBe("68000.00");
    expect(r.projectionBasis).toBe("mixed");
    expect(r.sellableSeats).toBe(130);
  });

  it("net, bilet ve diğer gelirin toplamından gideri düşer; negatif olabilir", () => {
    const r = buildFinanceRevenue(base);
    expect(r.estimatedIncome).toBe("73000.00");
    expect(r.estimatedNet).toBe("-7000.00");
    expect(r.actualTicket).toBe("24500.00");
    expect(r.ticketsSold).toBe(45);
    expect(r.actualIncome).toBe("25500.00");
    expect(r.actualNet).toBe("-4500.00");
    expect(r.breakEvenTicketRevenue).toBe("75000.00");
  });

  it("transfer kipinde Casino payı gelire eklenir, otomatik gider kalemi giderden düşülür", () => {
    const r = buildFinanceRevenue({
      ...base,
      estimatedExpense: "90000.00",
      casinoShare: "10000.00",
      autoCasinoItem: { estimatedAmount: "10000.00", actualAmount: null },
    });
    expect(r.estimatedExpense).toBe("80000.00");
    expect(r.actualExpense).toBe("30000.00");
    expect(r.estimatedIncome).toBe("83000.00");
    expect(r.estimatedNet).toBe("3000.00");
    expect(r.breakEvenTicketRevenue).toBe("65000.00");
  });

  it("öngörü dayanağını ve boş durumu bildirir", () => {
    const final = { finalPrice: "100.00", recommendedPrice: null };
    expect(buildFinanceRevenue({ ...base, prices: { standard: final, premium: final, vip: final } }).projectionBasis).toBe("final");
    const none = { finalPrice: null, recommendedPrice: null };
    const empty = buildFinanceRevenue({ ...base, prices: { standard: none, premium: none, vip: none } });
    expect(empty.projectionBasis).toBe("none");
    expect(empty.projectedTicket).toBe("0.00");
    expect(
      buildFinanceRevenue({ ...base, estimatedExpense: "0.00", estimatedOtherIncome: "9.00" }).breakEvenTicketRevenue,
    ).toBe("0.00");
  });
});
