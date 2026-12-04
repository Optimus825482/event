// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonitorSiteOverview, SiteLive } from "@/features/monitor/site-overview";

vi.mock("@/features/monitor/components/charts/site-overview-charts", () => ({
  SiteVisitorsChart: () => <div data-testid="visitors-chart" />,
  SiteTicketsChart: () => <div data-testid="tickets-chart" />,
}));

import { OmsSectionBar } from "@/features/monitor/components/oms-section-bar";
import { SiteOverviewView } from "@/features/monitor/components/site-overview-view";

const zeroSales = { tickets: 0, revenue: [] };
const overview: MonitorSiteOverview = {
  generatedAt: "2026-12-04T10:00:00.000Z",
  currency: "TRY",
  today: { date: "2026-12-04", visits: { visitors: 40, pageViews: 120, sessions: 55 }, sales: { tickets: 7, revenue: [{ currency: "TRY", amount: "10500.00" }] } },
  yesterday: { date: "2026-12-03", visits: { visitors: 33, pageViews: 90, sessions: 41 }, sales: { tickets: 2, revenue: [{ currency: "TRY", amount: "3000.00" }] } },
  month: { month: "2026-12", sales: { tickets: 64, revenue: [{ currency: "TRY", amount: "96000.00" }] } },
  previousMonth: { month: "2026-11", sales: { tickets: 210, revenue: [{ currency: "TRY", amount: "315000.00" }] } },
  daily: [
    { date: "2026-12-03", visitors: 33, pageViews: 90, tickets: 2 },
    { date: "2026-12-04", visitors: 40, pageViews: 120, tickets: 7 },
  ],
  events: [
    {
      eventId: "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f",
      name: "Yılbaşı Galası",
      startsAt: "2026-12-31T18:00:00.000Z",
      today: { tickets: 7, revenue: [{ currency: "TRY", amount: "10500.00" }] },
      month: { tickets: 64, revenue: [{ currency: "TRY", amount: "96000.00" }] },
    },
  ],
};
const live: SiteLive = {
  activeNow: 12,
  visitorsToday: 41,
  pageViewsToday: 125,
  topEvents: [{ eventId: "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f", name: "Yılbaşı Galası", views: 88 }],
  updatedAt: "2026-12-04T10:00:00.000Z",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** `routes` adres sonuna göre yanıt verir; işlev her çağrıda yeniden çalışır (sonraki yanıtı değiştirmek için). */
function mount(routes: { overview: () => Response; live: () => Response }) {
  const fetchMock = vi.fn(async (url: string) => (url.endsWith("/live") ? routes.live() : routes.overview()));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (
    <QueryClientProvider client={client}>
      <SiteOverviewView />
    </QueryClientProvider>
  );
  const view = render(tree);
  return Object.assign(fetchMock, { view, tree });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SiteOverviewView", () => {
  it("yüklenirken iskelet, sonra dört ana ölçü", async () => {
    mount({ overview: () => json(overview), live: () => json(live) });
    expect(screen.getByRole("status")).toHaveTextContent("yükleniyor");

    const liveCard = await screen.findByRole("region", { name: "Anlık ziyaretçi" });
    expect(await within(liveCard).findByText("12")).toBeInTheDocument();

    const head = screen.getByRole("region", { name: "Bugün ve bu ay" });
    // Kartın üç sayısı da genel görünümden (40 / 55 / 120); canlı yoklamanın 41 / 125 değerleri karışmaz.
    expect(within(head).getByText("Bugünkü ziyaretçi").nextElementSibling).toHaveTextContent("40");
    expect(within(head).getByText(/55 ziyaret \(oturum\) · 120 görüntüleme/)).toBeInTheDocument();
    expect(within(head).queryByText(/125/)).not.toBeInTheDocument();
    expect(within(head).getByText("Dün: 33 ziyaretçi")).toBeInTheDocument();
    expect(within(head).getByText("Bugün satılan bilet").nextElementSibling).toHaveTextContent("7");
    expect(within(head).getByText("Dün: 2 bilet")).toBeInTheDocument();
    expect(within(head).getByText("Bu ay satılan bilet").nextElementSibling).toHaveTextContent("64");
    expect(within(head).getByText(/Kasım 2026 \(tamamı\): 210 bilet/)).toBeInTheDocument();

    expect(screen.getByTestId("visitors-chart")).toBeInTheDocument();
    expect(screen.getByTestId("tickets-chart")).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "Etkinliklere göre bilet satışı" });
    expect(within(list).getByRole("link")).toHaveAttribute("href", "/oms/e/6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f/satis");
    const top = screen.getByRole("region", { name: "Bugün en çok görüntülenen etkinlikler" });
    expect(within(top).getByText("Yılbaşı Galası")).toBeInTheDocument();
  });

  it("60 sn içinde yeniden bağlanınca genel görünüm tekrar çekilmez; Yenile çeker", async () => {
    const fetchMock = mount({ overview: () => json(overview), live: () => json(live) });
    await screen.findByRole("region", { name: "Bugün ve bu ay" });
    const overviewCalls = () => fetchMock.mock.calls.filter(([url]) => !String(url).endsWith("/live")).length;
    expect(overviewCalls()).toBe(1);

    // Etkinlikler <-> Satış Sitesi geçişi: bileşen kaldırılıp aynı istemciyle yeniden bağlanır.
    fetchMock.view.unmount();
    render(fetchMock.tree);
    await screen.findByRole("region", { name: "Bugün ve bu ay" });
    expect(overviewCalls()).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() => expect(overviewCalls()).toBe(2));
  });

  it("yükleme hatası: dolu 'Yeniden dene' düğmesi tekrar çeker", async () => {
    let overviewResponse = () => json({ message: "x" }, 500);
    const fetchMock = mount({ overview: () => overviewResponse(), live: () => json(live) });
    expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent("Satış sitesi verisi yüklenemedi");
    overviewResponse = () => json(overview);
    const before = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(await screen.findByRole("region", { name: "Bugün ve bu ay" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
  });

  it("yenileme başarısız olursa son veri kalır ve uyarı çıkar", async () => {
    let overviewResponse = () => json(overview);
    mount({ overview: () => overviewResponse(), live: () => json(live) });
    expect(await screen.findByRole("region", { name: "Bugün ve bu ay" })).toBeInTheDocument();
    overviewResponse = () => json({ message: "x" }, 500);
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() => expect(screen.getByText(/Güncellenemedi, son başarılı/)).toBeInTheDocument(), { timeout: 4000 });
    const head = screen.getByRole("region", { name: "Bugün ve bu ay" });
    expect(within(head).getByText("Bu ay satılan bilet").nextElementSibling).toHaveTextContent("64");
    expect(screen.getAllByRole("button", { name: "Yeniden dene" }).length).toBeGreaterThan(0);
  });

  it("anlık yoklama başarısız olursa son değer kalır, bayat uyarısı çıkar", async () => {
    let liveResponse = () => json(live);
    mount({ overview: () => json(overview), live: () => liveResponse() });
    const liveCard = await screen.findByRole("region", { name: "Anlık ziyaretçi" });
    expect(await within(liveCard).findByText("12")).toBeInTheDocument();
    liveResponse = () => json({ message: "x" }, 500);
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() => expect(within(liveCard).getByText(/Güncellenemedi, son değer/)).toBeInTheDocument(), { timeout: 4000 });
    expect(within(liveCard).getByText("12")).toBeInTheDocument();
  });

  it("boş: gerçek sıfırlar ve kısa not", async () => {
    const empty: MonitorSiteOverview = {
      ...overview,
      today: { date: "2026-12-04", visits: { visitors: 0, pageViews: 0, sessions: 0 }, sales: zeroSales },
      yesterday: { date: "2026-12-03", visits: { visitors: 0, pageViews: 0, sessions: 0 }, sales: zeroSales },
      month: { month: "2026-12", sales: zeroSales },
      previousMonth: { month: "2026-11", sales: zeroSales },
      daily: [{ date: "2026-12-04", visitors: 0, pageViews: 0, tickets: 0 }],
      events: [],
    };
    mount({ overview: () => json(empty), live: () => json({ ...live, activeNow: 0, visitorsToday: 0, pageViewsToday: 0, topEvents: [] }) });
    expect(await screen.findByText(/Henüz ziyaret ya da bilet satışı kaydı yok/)).toBeInTheDocument();
    const head = screen.getByRole("region", { name: "Bugün ve bu ay" });
    expect(within(head).getByText("Bugün satılan bilet").nextElementSibling).toHaveTextContent("0");
    expect(within(head).getByText("Bu ay satılan bilet").nextElementSibling).toHaveTextContent("0");
    expect(within(head).getAllByText(/0,00/).length).toBeGreaterThan(0);
    expect(screen.getByText("Bu ay henüz bilet satılmadı.")).toBeInTheDocument();
    expect(await screen.findByText("Bugün henüz etkinlik sayfası görüntülenmedi.")).toBeInTheDocument();
  });
});

describe("OmsSectionBar", () => {
  it("iki bölüm; etkin olan aria-current ile işaretli", () => {
    render(<OmsSectionBar active="site" />);
    const nav = screen.getByRole("navigation", { name: "Bölümler" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Etkinlikler", "Satış Sitesi"]);
    expect(links[0]).toHaveAttribute("href", "/oms");
    expect(links[0]).not.toHaveAttribute("aria-current");
    expect(links[1]).toHaveAttribute("href", "/oms/satis-sitesi");
    expect(links[1]).toHaveAttribute("aria-current", "page");
    expect(links[1]!.className).toContain("bg-gold");
    expect(links[0]!.className).toContain("bg-secondary");
  });

  it("Etkinlikler etkin", () => {
    render(<OmsSectionBar active="events" />);
    expect(screen.getByRole("link", { name: "Etkinlikler" })).toHaveAttribute("aria-current", "page");
  });
});
