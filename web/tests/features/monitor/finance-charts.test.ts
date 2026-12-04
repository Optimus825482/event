import { describe, expect, it } from "vitest";
import {
  chartNumber,
  expenseSlices,
  incomeSlices,
  profitBridge,
  salesCurveSeries,
  SALES_CURVE_MAX_POINTS,
} from "@/features/monitor/finance-charts";
import type { EventMonitor } from "@/features/monitor/snapshot";

type Finance = EventMonitor["finance"];
type FinanceOverrides = Partial<{
  projectedTicket: string;
  actualTicket: string;
  casinoShare: string;
  estimatedNet: string;
  actualNet: string;
  income: Finance["incomeByCategory"];
  expense: Finance["expenseByCategory"];
}>;

/** Küçük yerel kurucu: yalnızca seçicilerin okuduğu alanlar anlamlıdır; gerisi sıfır. */
function financeFixture(o: FinanceOverrides = {}): Finance {
  const expense = o.expense ?? [
    { category: "artist_fee", estimated: "150000.00", actual: "100000.00", variance: "-50000.00", share: 60 },
    { category: "production", estimated: "60000.00", actual: "0.00", variance: null, share: 24 },
    { category: "staff", estimated: "40000.00", actual: "42000.50", variance: "2000.50", share: 16 },
  ];
  return {
    revenue: {
      projectedTicket: o.projectedTicket ?? "500000.00",
      actualTicket: o.actualTicket ?? "300000.00",
      casinoShare: o.casinoShare ?? "0.00",
      estimatedNet: o.estimatedNet ?? "250000.00",
      actualNet: o.actualNet ?? "157999.50",
    },
    metrics: { expenseByCategory: expense },
    targetProfit: "0.00",
    incomeByCategory: o.income ?? [{ category: "sponsorship", estimated: "50000.00", actual: null }],
    expenseByCategory: expense,
  } as unknown as Finance;
}

describe("incomeSlices", () => {
  it("yalnızca kaydı olan gelir türlerini sırayla verir; boş kategori yok", () => {
    expect(incomeSlices(financeFixture()).map((s) => s.key)).toEqual(["ticket", "sponsorship"]);
  });

  it("bilet tahmini projectedTicket, gerçekleşen actualTicket; diğer dilimde gerçekleşen yoksa null", () => {
    const [ticket, sponsorship] = incomeSlices(financeFixture());
    expect(ticket).toEqual({ key: "ticket", label: "Bilet", estimated: "500000.00", actual: "300000.00" });
    expect(sponsorship).toEqual({ key: "sponsorship", label: "Sponsorluk", estimated: "50000.00", actual: null });
  });

  it("sıra: bilet, sponsorluk, diğer, casino payı; casino 0.00 ise yok", () => {
    const fin = financeFixture({
      casinoShare: "40000.00",
      income: [
        { category: "other", estimated: "1000.00", actual: "900.00" },
        { category: "sponsorship", estimated: "50000.00", actual: "50000.00" },
      ],
    });
    expect(incomeSlices(fin).map((s) => s.key)).toEqual(["ticket", "sponsorship", "other", "casino"]);
    expect(incomeSlices(fin).at(-1)).toMatchObject({ label: "Casino payı", estimated: "40000.00" });
  });

  it("hiç gelir kaydı yoksa boş dizi (tüm değerler 0.00)", () => {
    const fin = financeFixture({ projectedTicket: "0.00", actualTicket: "0.00", income: [] });
    expect(incomeSlices(fin)).toEqual([]);
  });

  it("EventMonitor'un tamamını da kabul eder", () => {
    const fin = financeFixture();
    expect(incomeSlices({ finance: fin } as EventMonitor)).toEqual(incomeSlices(fin));
  });
});

describe("expenseSlices", () => {
  it("sıra sabit: yalnızca kaydı olan kategoriler", () => {
    expect(expenseSlices(financeFixture()).map((s) => s.key)).toEqual(["artist_fee", "production", "staff"]);
  });

  it("kategori sırası girdi sırasından bağımsız sabittir", () => {
    const fin = financeFixture({
      expense: [
        { category: "other", estimated: "1.00", actual: "0.00", variance: null, share: 1 },
        { category: "marketing", estimated: "2.00", actual: "0.00", variance: null, share: 1 },
        { category: "fnb", estimated: "3.00", actual: "0.00", variance: null, share: 1 },
      ],
    });
    expect(expenseSlices(fin).map((s) => s.key)).toEqual(["fnb", "marketing", "other"]);
  });

  it("variance null ise gerçekleşen null; değilse dizge", () => {
    const slices = expenseSlices(financeFixture());
    expect(slices.map((s) => s.actual)).toEqual(["100000.00", null, "42000.50"]);
    expect(slices[0]).toMatchObject({ label: "Sanatçı ücreti", estimated: "150000.00" });
  });
});

describe("profitBridge", () => {
  it("köprünün sonu nete eşit", () => {
    const fin = financeFixture();
    expect(profitBridge(fin, "estimated").at(-1)).toMatchObject({ kind: "total", end: fin.revenue.estimatedNet });
  });

  it("tahmini: gelirler yukarı, giderler aşağı, kuruş tam", () => {
    const steps = profitBridge(financeFixture(), "estimated");
    expect(steps.map((s) => [s.key, s.kind, s.start, s.end])).toEqual([
      ["ticket", "income", "0.00", "500000.00"],
      ["sponsorship", "income", "500000.00", "550000.00"],
      ["artist_fee", "expense", "550000.00", "400000.00"],
      ["production", "expense", "400000.00", "340000.00"],
      ["staff", "expense", "340000.00", "300000.00"],
      ["reconcile", "expense", "300000.00", "250000.00"],
      ["net", "total", "0.00", "250000.00"],
    ]);
  });

  it("gerçekleşen: gerçekleşeni girilmemiş gelir 0 sayılır; sonuç actualNet", () => {
    const fin = financeFixture({ actualNet: "357999.50" });
    const steps = profitBridge(fin, "actual");
    // 300000 + 0 - 100000 - 0 - 42000.50 = 157999.50; actualNet farkı mahsup adımına gider
    expect(steps.find((s) => s.key === "sponsorship")).toMatchObject({ start: "300000.00", end: "300000.00" });
    expect(steps.at(-1)).toMatchObject({ kind: "total", end: "357999.50" });
    expect(steps.find((s) => s.key === "reconcile")).toMatchObject({ kind: "income", start: "157999.50", end: "357999.50" });
  });

  it("tutarlı veride mahsup adımı çıkmaz", () => {
    const fin = financeFixture({ income: [], estimatedNet: "250000.00", expense: [
      { category: "artist_fee", estimated: "250000.00", actual: "0.00", variance: null, share: 100 },
    ] });
    const steps = profitBridge(fin, "estimated");
    expect(steps.map((s) => s.key)).toEqual(["ticket", "artist_fee", "net"]);
  });

  it("zararlı köprü negatif biter", () => {
    const fin = financeFixture({ estimatedNet: "-500.00" });
    expect(profitBridge(fin, "estimated").at(-1)?.end).toBe("-500.00");
  });

  it("gider geliri aşınca ara adımlar sıfırın altına iner", () => {
    const fin = financeFixture({
      projectedTicket: "1000.00",
      income: [],
      estimatedNet: "-500.00",
      expense: [{ category: "artist_fee", estimated: "1500.00", actual: "0.00", variance: null, share: 100 }],
    });
    const steps = profitBridge(fin, "estimated");
    expect(steps.find((s) => s.key === "artist_fee")).toMatchObject({ start: "1000.00", end: "-500.00" });
    expect(steps.at(-1)).toMatchObject({ end: "-500.00" });
  });

  it("boş finans: yalnızca Net adımı, 0.00", () => {
    const fin = financeFixture({ projectedTicket: "0.00", actualTicket: "0.00", income: [], expense: [], estimatedNet: "0.00" });
    expect(profitBridge(fin, "estimated")).toEqual([{ key: "net", label: "Net", start: "0.00", end: "0.00", kind: "total" }]);
  });
});

describe("chartNumber", () => {
  it("grafik sayısı", () => {
    expect(chartNumber("1234.56")).toBe(1234.56);
    expect(chartNumber("-500.00")).toBe(-500);
    expect(chartNumber("12345678.90")).toBe(12345678.9);
  });
});

describe("salesCurveSeries", () => {
  const point = (i: number) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, cumulative: i * 2, target: i });

  it("nokta yoksa boş", () => {
    expect(salesCurveSeries({ openedDay: "", eventDay: "", sellableSeats: 0, points: [], pace: null })).toEqual([]);
  });

  it("az noktada olduğu gibi, gün etiketi gg.aa", () => {
    const out = salesCurveSeries({ openedDay: "", eventDay: "", sellableSeats: 10, points: [point(0), point(1)], pace: null });
    expect(out).toEqual([
      { day: "2026-11-01", label: "01.11", cumulative: 0, target: 0 },
      { day: "2026-11-02", label: "02.11", cumulative: 2, target: 1 },
    ]);
  });

  it("çok noktada en fazla 90 nokta; ilk ve son korunur, sıra artan", () => {
    const points = Array.from({ length: 300 }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), cumulative: i, target: i }));
    const out = salesCurveSeries({ openedDay: "", eventDay: "", sellableSeats: 300, points, pace: null });
    expect(out.length).toBeLessThanOrEqual(SALES_CURVE_MAX_POINTS);
    expect(out[0]?.day).toBe(points[0]?.day);
    expect(out.at(-1)?.day).toBe(points.at(-1)?.day);
    const days = out.map((p) => p.day);
    expect([...days].sort()).toEqual(days);
  });
});
