// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonitorSalesSite } from "@/features/monitor/sales-site";

vi.mock("@/features/monitor/components/monitor-event-provider", () => ({
  useEventMonitor: () => ({ monitor: undefined, status: "live", lastUpdatedAt: null, isError: false, notFound: false, refresh: vi.fn() }),
}));
vi.mock("@/features/monitor/components/charts/sales-site-charts", () => ({
  VisitorsChart: () => <div data-testid="visitors-chart" />,
  InterestChart: ({ title }: { title: string }) => <div data-testid="interest-chart">{title}</div>,
}));

import { SalesSiteView } from "@/features/monitor/components/sales-site-view";

const totals = { visitors: 120, newVisitors: 80, returningVisitors: 40, sessions: 150, engagedSessions: 90, pageViews: 400, eventViews: 100, planOpens: 50, seatSelects: 20, checkoutStarts: 8, purchasers: 4, avgEngagedMs: 65000, avgScrollPct: 50, paidOrders: 4 };

const base: MonitorSalesSite = {
  generatedAt: "2026-12-04T10:00:00.000Z",
  days: 7,
  event: { id: "e1", name: "Gala", startsAt: "2026-12-20T18:00:00.000Z", isDemo: false },
  currency: "TRY",
  sale: { state: "open", stateLabel: "Satışta", eventStatus: "published", published: true, open: true, mode: "table", opensAt: null, closesAt: null },
  priceList: [{ category: "standard", label: "Standart", seatPrice: "1500.00", tables: 2, seats: 12, sold: 4, remaining: 8 }],
  tables: [
    { id: "t1", label: "A1", floor: 1, category: "standard", categoryLabel: "Standart", seatPrice: "1500.00", tablePrice: "9000.00", sellableSeats: 6, sold: 4, status: "partial", views: 10, uniqueViewers: 6, selects: 2 },
  ],
  visitors: {
    site: { current: totals, previous: totals, daily: [{ date: "2026-12-04", visitors: 10, newVisitors: 6, returningVisitors: 4, sessions: 12, pageViews: 30 }] },
    funnel: { eventId: "e1", name: "Gala", startsAt: "", viewers: 100, planOpeners: 50, selectors: 20, checkoutStarters: 8, purchasers: 4, conversionRate: 0.04, paidOrders: 4 },
  },
  interest: { totalViews: 10, totalSelects: 2, byCategory: [{ key: "standard", label: "Standart", views: 10, selects: 2, sold: 4 }], topTables: [{ key: "t1", label: "A1", views: 10, selects: 2, sold: 4 }] },
};

function mount(response: () => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(async () => response()));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SalesSiteView eventId="e1" />
    </QueryClientProvider>,
  );
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SalesSiteView", () => {
  it("normal: durum, fiyat, masalar, ziyaretçi ve ilgi bölümleri", async () => {
    mount(() => json(base));
    expect(screen.getByRole("status")).toHaveTextContent("yükleniyor");
    expect(await screen.findByText("Satışta", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Fiyat listesi" })).toBeInTheDocument();
    expect(screen.getByText("A1")).toBeInTheDocument();
    expect(screen.getByText("Kısmen satıldı")).toBeInTheDocument();
    expect(screen.getByText("Tekil ziyaretçi")).toBeInTheDocument();
    expect(screen.getByText("%4")).toBeInTheDocument();
    expect(screen.getByTestId("visitors-chart")).toBeInTheDocument();
    expect(screen.getAllByTestId("interest-chart")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Yenile" })).toBeEnabled();
  });

  it("boş: yayında değil, ziyaret ve ilgi kaydı yok", async () => {
    mount(() => json({ ...base, sale: { ...base.sale, state: null, stateLabel: "Sitede değil", eventStatus: "draft", published: false, open: false }, priceList: [], tables: null, visitors: null, interest: null }));
    expect(await screen.findByText("Satış sitesi henüz yayında değil")).toBeInTheDocument();
    expect(screen.queryByText("Etkinlik tamamlandı")).toBeNull();
    expect(screen.getByText("Satışa açık masa yok.")).toBeInTheDocument();
    expect(screen.getByText("Henüz ziyaret kaydı yok.")).toBeInTheDocument();
    expect(screen.queryByTestId("visitors-chart")).toBeNull();
  });

  it("hata: yeniden dene düğmesi tekrar getirir", async () => {
    let fail = true;
    mount(() => (fail ? json({ message: "x" }, 500) : json(base)));
    const retry = await screen.findByRole("button", { name: "Yeniden dene" }, { timeout: 5000 });
    expect(screen.getByRole("alert")).toHaveTextContent("yüklenemedi");
    expect(screen.getByRole("group", { name: "Dönem" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "30 gün" })).toBeEnabled();
    fail = false;
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("region", { name: "Fiyat listesi" })).toBeInTheDocument());
  });

  it("404: etkinlik bulunamadı", async () => {
    mount(() => json({ message: "Etkinlik bulunamadı" }, 404));
    expect(await screen.findByText("Etkinlik bulunamadı")).toBeInTheDocument();
  });

  it("dönem düğmesi yeni dönemle ister", async () => {
    mount(() => json(base));
    await screen.findByRole("region", { name: "Fiyat listesi" });
    fireEvent.click(screen.getByRole("button", { name: "30 gün" }));
    await waitFor(() => expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.some((c) => String(c[0]).includes("days=30"))).toBe(true));
  });

  it("tamamlanan etkinlik: yayında değil denmez, satış modu ve tarihler görünür", async () => {
    mount(() => json({ ...base, sale: { ...base.sale, state: null, stateLabel: "Sitede değil", eventStatus: "completed", published: false, open: false, opensAt: "2026-11-01T09:00:00.000Z", closesAt: "2026-12-20T15:00:00.000Z" } }));
    expect(await screen.findByText("Etkinlik tamamlandı")).toBeInTheDocument();
    expect(screen.queryByText("Satış sitesi henüz yayında değil")).toBeNull();
    expect(screen.getByText(/Satış modu: Masa/)).toBeInTheDocument();
    expect(screen.getByText(/Açılış:/)).toBeInTheDocument();
    expect(screen.getByText(/Kapanış:/)).toBeInTheDocument();
  });

  it("iptal edilen etkinlik: iptal metni", async () => {
    mount(() => json({ ...base, sale: { ...base.sale, state: null, stateLabel: "Sitede değil", eventStatus: "cancelled", published: false, open: false } }));
    expect(await screen.findByText("Etkinlik iptal edildi")).toBeInTheDocument();
  });

  it("dönem açıklaması: bugün ve son 7 gün (son bugün denmez)", async () => {
    mount(() => json(base));
    expect(await screen.findByText(/Satış sitesinin tamamı, son 7 gün\./)).toBeInTheDocument();
    cleanup();
    mount(() => json({ ...base, days: 1 }));
    expect(await screen.findByText(/Satış sitesinin tamamı, bugün\./)).toBeInTheDocument();
    expect(screen.queryByText(/son bugün/)).toBeNull();
  });

  it("dönem ve yenile düğmeleri dokunma hedefi: min-h-11", async () => {
    mount(() => json(base));
    await screen.findByRole("region", { name: "Fiyat listesi" });
    for (const name of ["Bugün", "7 gün", "30 gün", "90 gün", "Yenile"]) {
      expect(screen.getByRole("button", { name })).toHaveClass("min-h-11");
    }
  });

  it("dönem değişince önceki veri ve düğmeler kalır, yükleniyor göstergesi çıkar", async () => {
    let release: (r: Response) => void = () => {};
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? json(base) : new Promise<Response>((resolve) => (release = resolve));
    });
    await screen.findByRole("region", { name: "Fiyat listesi" });
    fireEvent.click(screen.getByRole("button", { name: "30 gün" }));
    expect(await screen.findByText("Dönem yükleniyor…")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Fiyat listesi" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "90 gün" })).toBeInTheDocument();
    release(json({ ...base, days: 30 }));
    await waitFor(() => expect(screen.queryByText("Dönem yükleniyor…")).toBeNull());
  });
});
