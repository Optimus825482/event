// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FinanceContent, FinanceView } from "@/features/monitor/components/finance-view";
import type { EventMonitor } from "@/features/monitor/snapshot";

// jsdom'da ölçü yoktur: ResponsiveContainer yerine sabit boyutlu çocuk (375 px geniş telefon).
vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
      cloneElement(children, { width: 343, height: 300 }),
  };
});

let current: { monitor: EventMonitor | undefined } = { monitor: undefined };
vi.mock("@/features/monitor/components/monitor-event-provider", () => ({ useEventMonitor: () => current }));

afterEach(cleanup);

type Overrides = {
  income?: { estimatedIncome: string; actualIncome: string; estimatedExpense: string; actualExpense: string; estimatedNet: string; actualNet: string };
  expense?: EventMonitor["finance"]["expenseByCategory"];
  incomeByCategory?: EventMonitor["finance"]["incomeByCategory"];
  projectedTicket?: string;
  actualTicket?: string;
  points?: EventMonitor["sales"]["curve"]["points"];
  casino?: Partial<EventMonitor["finance"]["metrics"]["casino"]>;
  breakEvenTickets?: number | null;
  estimatedMargin?: number | null;
  actualMargin?: number | null;
  breakEvenOccupancy?: number | null;
};

/** Yerel kurucu: bileşenin okuduğu alanlar dışında kalanlar boştur. */
function monitor(o: Overrides = {}): EventMonitor {
  const totals = o.income ?? {
    estimatedIncome: "550000.00",
    actualIncome: "310000.00",
    estimatedExpense: "300000.00",
    actualExpense: "142000.50",
    estimatedNet: "250000.00",
    actualNet: "157999.50",
  };
  const expense = o.expense ?? [
    { category: "artist_fee", estimated: "150000.00", actual: "100000.00", variance: "-50000.00", share: 50 },
    { category: "staff", estimated: "150000.00", actual: "42000.50", variance: "-107999.50", share: 50 },
  ];
  return {
    currency: "TRY",
    sales: {
      totals: {},
      curve: {
        openedDay: "2026-11-01",
        eventDay: "2026-12-31",
        sellableSeats: 100,
        points: o.points ?? [
          { day: "2026-11-01", cumulative: 5, target: 0 },
          { day: "2026-11-02", cumulative: 9, target: 2 },
        ],
        pace: 1,
      },
    },
    finance: {
      revenue: {
        ...totals,
        projectedTicket: o.projectedTicket ?? "500000.00",
        actualTicket: o.actualTicket ?? "300000.00",
        casinoShare: "0.00",
      },
      metrics: {
        expenseByCategory: expense,
        estimatedMargin: o.estimatedMargin === undefined ? 45.5 : o.estimatedMargin,
        actualMargin: o.actualMargin === undefined ? 52.7 : o.actualMargin,
        breakEvenTickets: o.breakEvenTickets === undefined ? 136 : o.breakEvenTickets,
        breakEvenOccupancy: o.breakEvenOccupancy === undefined ? 75.6 : o.breakEvenOccupancy,
        casino: { capacity: 20, reserved: 12, arrived: 3, fillRate: 60, transferIncome: "40000.00", seatValue: null, ...o.casino },
      },
      targetProfit: "0.00",
      incomeByCategory: o.incomeByCategory ?? [{ category: "sponsorship", estimated: "50000.00", actual: null }],
      expenseByCategory: expense,
    },
  } as unknown as EventMonitor;
}

const emptyMonitor = () =>
  monitor({
    income: { estimatedIncome: "0.00", actualIncome: "0.00", estimatedExpense: "0.00", actualExpense: "0.00", estimatedNet: "0.00", actualNet: "0.00" },
    expense: [],
    incomeByCategory: [],
    projectedTicket: "0.00",
    actualTicket: "0.00",
    points: [],
    casino: { capacity: 0, reserved: 0, arrived: 0, fillRate: null, transferIncome: "0.00" },
    breakEvenTickets: null,
    estimatedMargin: null,
    actualMargin: null,
    breakEvenOccupancy: null,
  });

const kpi = () => within(screen.getByRole("region", { name: "Finans göstergeleri" }));
const card = (name: string) => within(screen.getByRole("region", { name }));

describe("FinanceContent", () => {
  it("normal: gösterge satırı biçimli rakamlar taşır", () => {
    render(<FinanceContent monitor={monitor()} />);
    for (const label of ["Gelir", "Gider", "Kâr", "Marj", "Başabaş"]) expect(kpi().getByRole("heading", { name: label })).toBeInTheDocument();
    expect(kpi().getByText("₺550.000,00")).toBeInTheDocument();
    expect(kpi().getByText("₺300.000,00")).toBeInTheDocument();
    expect(kpi().getByText("₺310.000,00")).toBeInTheDocument();
    expect(kpi().getByText("₺250.000,00")).toBeInTheDocument();
    expect(kpi().getByText("%45,5")).toBeInTheDocument();
    expect(kpi().getByText("136 bilet")).toBeInTheDocument();
  });

  it("tahmini ve gerçekleşen her yerde etiketlidir (renge bağlı değil)", () => {
    render(<FinanceContent monitor={monitor()} />);
    expect(kpi().getAllByText("Tahmini").length).toBe(4);
    expect(kpi().getAllByText("Gerçekleşen").length).toBe(4);
    for (const name of ["Gelir kırılımı", "Gider kırılımı", "Tahmini ve gerçekleşen"]) {
      const legend = card(name).getByRole("list", { name: "Lejant" });
      expect(within(legend).getByText("Tahmini")).toBeInTheDocument();
      expect(within(legend).getByText("Gerçekleşen")).toBeInTheDocument();
    }
    expect(card("Satış eğrisi").getByText("Hedef (doğrusal)")).toBeInTheDocument();
  });

  it("gelir kırılımı: yalnızca kaydı olan türler; gerçekleşeni olmayan sponsorluk '—'", () => {
    render(<FinanceContent monitor={monitor()} />);
    const income = card("Gelir kırılımı");
    expect(income.getByRole("img", { name: /Bilet tahmini ₺500\.000,00, gerçekleşen ₺300\.000,00/ })).toBeInTheDocument();
    expect(income.getByRole("rowheader", { name: "Bilet" })).toBeInTheDocument();
    expect(income.getByRole("rowheader", { name: "Sponsorluk" })).toBeInTheDocument();
    expect(income.queryByRole("rowheader", { name: "Diğer" })).toBeNull();
    expect(income.queryByRole("rowheader", { name: "Casino payı" })).toBeNull();
    const sponsor = income.getByRole("rowheader", { name: "Sponsorluk" }).closest("tr")!;
    expect(within(sponsor).getByText("₺50.000,00")).toBeInTheDocument();
    expect(within(sponsor).getByText("—")).toBeInTheDocument();
  });

  it("gider kırılımı: uzun Türkçe kategori adı rakam tablosunda tam, eksende kısa", () => {
    render(<FinanceContent monitor={monitor()} />);
    const expense = card("Gider kırılımı");
    expect(expense.getByRole("rowheader", { name: "Sanatçı ücreti" })).toBeInTheDocument();
    expect(expense.getByRole("rowheader", { name: "Personel" })).toBeInTheDocument();
    expect(expense.getByText("₺42.000,50")).toBeInTheDocument();
  });

  it("grafikler çizilir: svg yüzeyleri, taralı desen ve dolu çubuklar", () => {
    const { container } = render(<FinanceContent monitor={monitor()} />);
    expect(container.querySelectorAll("svg.recharts-surface").length).toBeGreaterThanOrEqual(4);
    expect(container.querySelectorAll("pattern").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".recharts-bar-rectangle").length).toBeGreaterThan(0);
    expect(container.querySelectorAll("path.recharts-line-curve").length).toBe(2);
  });

  it("kâr köprüsü: Tahmini/Gerçekleşen düğmesi bazı değiştirir, net adımı en sonda", () => {
    render(<FinanceContent monitor={monitor()} />);
    const bridge = card("Kâr köprüsü");
    const estimated = bridge.getByRole("button", { name: "Tahmini" });
    const actual = bridge.getByRole("button", { name: "Gerçekleşen" });
    expect(estimated).toHaveAttribute("aria-pressed", "true");
    expect(actual).toHaveAttribute("aria-pressed", "false");
    const rows = () => bridge.getAllByRole("row").slice(1).map((r) => r.textContent);
    expect(rows().at(-1)).toContain("₺250.000,00");
    fireEvent.click(actual);
    expect(actual).toHaveAttribute("aria-pressed", "true");
    expect(rows().at(-1)).toContain("₺157.999,50");
    expect(rows().at(0)).toContain("Bilet");
  });

  it("satış eğrisi metin alternatifi son günü söyler", () => {
    render(<FinanceContent monitor={monitor()} />);
    expect(card("Satış eğrisi").getByRole("img", { name: /son gün 02\.11 satılan bilet 9, hedef 2/ })).toBeInTheDocument();
  });

  it("casino özeti kapasite, rezerve, gelen, doluluk ve transfer gelirini yazar", () => {
    render(<FinanceContent monitor={monitor()} />);
    const casino = card("Casino payı");
    expect(casino.getByText("20 kişi")).toBeInTheDocument();
    expect(casino.getByText("12 kişi")).toBeInTheDocument();
    expect(casino.getByText("3 kişi")).toBeInTheDocument();
    expect(casino.getByText("%60")).toBeInTheDocument();
    expect(casino.getByText("₺40.000,00")).toBeInTheDocument();
  });

  it("boş etkinlik: her grafik 'Henüz veri yok'; marj ve başabaş '—'; eksen yok", () => {
    const { container } = render(<FinanceContent monitor={emptyMonitor()} />);
    for (const name of ["Gelir kırılımı", "Gider kırılımı", "Tahmini ve gerçekleşen", "Kâr köprüsü", "Satış eğrisi", "Casino payı"]) {
      expect(card(name).getByText("Henüz veri yok")).toBeInTheDocument();
    }
    expect(container.querySelectorAll("svg.recharts-surface").length).toBe(0);
    expect(kpi().getAllByText("—").length).toBe(3);
    expect(kpi().getByText("Doluluk —")).toBeInTheDocument();
  });

  it("zarar: eksi işaretli net, 'Zarar' notu, köprü negatif biter", () => {
    const loss = monitor({
      income: {
        estimatedIncome: "1000.00",
        actualIncome: "0.00",
        estimatedExpense: "1500.00",
        actualExpense: "0.00",
        estimatedNet: "-500.00",
        actualNet: "0.00",
      },
      projectedTicket: "1000.00",
      actualTicket: "0.00",
      incomeByCategory: [],
      expense: [{ category: "artist_fee", estimated: "1500.00", actual: "0.00", variance: null, share: 100 }],
      estimatedMargin: -50,
    });
    const { container } = render(<FinanceContent monitor={loss} />);
    expect(kpi().getAllByText("-₺500,00").length).toBe(1);
    expect(kpi().getByText("Tahmini zarar")).toBeInTheDocument();
    expect(kpi().getByText("%-50")).toBeInTheDocument();
    const rows = card("Kâr köprüsü").getAllByRole("row").slice(1);
    expect(rows.at(-1)?.textContent).toContain("-₺500,00");
    expect(container.querySelectorAll("svg.recharts-surface").length).toBeGreaterThanOrEqual(4);
  });

  it("negatif gerçekleşen net de işaretlenir (eksi işareti + not), tahmini pozitifken", () => {
    const m = monitor({
      income: { estimatedIncome: "1000.00", actualIncome: "100.00", estimatedExpense: "500.00", actualExpense: "700.00", estimatedNet: "500.00", actualNet: "-600.00" },
    });
    render(<FinanceContent monitor={m} />);
    expect(kpi().getByText("-₺600,00")).toHaveClass("text-destructive");
    expect(kpi().getByText("Gerçekleşen zarar")).toBeInTheDocument();
    expect(kpi().queryByText("Tahmini zarar")).toBeNull();
  });

  it("bilinmeyen fark köprüde işaretli adım olarak ve metin alternatifinde görünür", () => {
    const inconsistent = monitor({
      income: { estimatedIncome: "550000.00", actualIncome: "300000.00", estimatedExpense: "300000.00", actualExpense: "142000.50", estimatedNet: "250000.00", actualNet: "999.00" },
    });
    render(<FinanceContent monitor={inconsistent} />);
    fireEvent.click(card("Kâr köprüsü").getByRole("button", { name: "Gerçekleşen" }));
    const bridge = card("Kâr köprüsü");
    const row = bridge.getByRole("rowheader", { name: "Fark (eşleşmeyen kayıt)" }).closest("tr")!;
    expect(row.textContent).toContain("Uyuşmazlık");
    expect(bridge.getByRole("img").getAttribute("aria-label")).toContain("Fark (eşleşmeyen kayıt)");
  });

  it("yedi haneli ve 12 gider kategorisi: tutarlar kırpılmadan biçimlenir", () => {
    const big = monitor({
      income: {
        estimatedIncome: "12345678.90",
        actualIncome: "0.00",
        estimatedExpense: "9999999.99",
        actualExpense: "0.00",
        estimatedNet: "2345678.91",
        actualNet: "0.00",
      },
    });
    render(<FinanceContent monitor={big} />);
    expect(kpi().getByText("₺12.345.678,90")).toBeInTheDocument();
    expect(kpi().getByText("₺9.999.999,99")).toBeInTheDocument();
    expect(kpi().getByText("₺2.345.678,91")).toBeInTheDocument();
  });
});

describe("FinanceView", () => {
  it("anlık görüntü gelene kadar yükleniyor durumu", () => {
    current = { monitor: undefined };
    render(<FinanceView />);
    expect(screen.getByRole("status")).toHaveTextContent("Finans yükleniyor");
  });

  it("anlık görüntü gelince göstergeleri çizer", () => {
    current = { monitor: monitor() };
    render(<FinanceView />);
    expect(kpi().getByRole("heading", { name: "Kâr" })).toBeInTheDocument();
  });
});
