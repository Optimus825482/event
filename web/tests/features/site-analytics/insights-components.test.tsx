// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DaysOutPanel, EventFunnel } from "@/features/site-analytics/components/funnel-view";
import { OverviewTab } from "@/features/site-analytics/components/insights-view";
import { PageTable, ZoneHeatmap, ZoneTable } from "@/features/site-analytics/components/pages-view";
import { SalonTab } from "@/features/site-analytics/components/salon-view";
import { TableHeatmap } from "@/features/site-analytics/components/table-heatmap";
import { TrafficTab } from "@/features/site-analytics/components/traffic-view";
import type { PeriodTotals, SiteOverview } from "@/features/site-analytics/overview";
import { buildHeatGrid, HEAT_COLORS, HEAT_NEUTRAL } from "@/features/site-analytics/report-math";
import type { TableHeatReport, TableHeatRow } from "@/features/site-analytics/tables";
import { parseInsightsState } from "@/features/site-analytics/view-params";

const EVENT = "11111111-1111-4111-8111-111111111111";

const zeroTotals: PeriodTotals = {
  visitors: 0,
  newVisitors: 0,
  returningVisitors: 0,
  sessions: 0,
  engagedSessions: 0,
  pageViews: 0,
  eventViews: 0,
  planOpens: 0,
  seatSelects: 0,
  checkoutStarts: 0,
  purchasers: 0,
  avgEngagedMs: null,
  avgScrollPct: null,
  paidOrders: 0,
};

const emptyOverview: SiteOverview = {
  days: 7,
  current: zeroTotals,
  previous: zeroTotals,
  daily: [{ date: "2027-06-15", visitors: 0, newVisitors: 0, returningVisitors: 0, sessions: 0, pageViews: 0 }],
  quality: { suspect: { events: 0, visitors: 0 }, bot: { events: 0, visitors: 0 }, reasons: [] },
};

function table(o: Partial<TableHeatRow> & Pick<TableHeatRow, "tableId" | "label">): TableHeatRow {
  return {
    floor: 1,
    x: 100,
    y: 100,
    rotation: 0,
    shape: "round",
    isLoca: false,
    capacity: 8,
    category: "standard",
    seatPrice: "1500.00",
    allocation: "online",
    sellableSeats: 8,
    soldSeats: 0,
    saleState: "available",
    matchedByLabel: false,
    views: 0,
    uniqueViewers: 0,
    totalEngagedMs: 0,
    avgEngagedMs: null,
    selects: 0,
    deselects: 0,
    netSelects: 0,
    uniqueSelectors: 0,
    ...o,
  };
}

function report(tables: TableHeatRow[]): TableHeatReport {
  return {
    event: { eventId: EVENT, name: "Yılbaşı Gecesi", startsAt: "2027-12-31T18:00:00.000Z" },
    canvas: { width: 1200, height: 800 },
    decor: [{ id: "d1", kind: "stage", x: 0, y: 0, width: 200, height: 60, rotation: 0, label: "Sahne", floor: 1 }],
    tables,
    unmatched: [],
  };
}

const fills = (container: HTMLElement) =>
  [...container.querySelectorAll("svg[role='img'] > g circle")].map((node) => node.getAttribute("fill")).filter((fill) => !fill?.startsWith("url("));

describe("rapor bileşenleri", () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
  });

  it("veri yokken her sekme boş durumunu gösterir (yeni kolonlar boşken de)", () => {
    const state = parseInsightsState({});
    render(<OverviewTab overview={emptyOverview} state={state} />);
    expect(screen.getByText("Bu dönemde ziyaret kaydı yok.")).toBeTruthy();
    expect(screen.getByText("Bu dönemde dışlanan kayıt yok.")).toBeTruthy();
    expect(screen.queryAllByText("Önceki dönemde veri yok").length).toBe(0);
    expect(screen.getAllByText(/Değişim yok/).length).toBeGreaterThan(0);
    cleanup();

    render(<EventFunnel events={[]} />);
    expect(screen.getByText("Bu dönemde etkinlik sayfası ziyareti yok.")).toBeTruthy();
    cleanup();

    render(<DaysOutPanel state={parseInsightsState({ sekme: "huni" })} options={[]} curve={null} compare={null} />);
    expect(screen.getByText("Eğriyi görmek için bir etkinlik seçin.")).toBeTruthy();
    cleanup();

    const pages = parseInsightsState({ sekme: "sayfalar", sayfa: "/a", bolge: "hero" });
    render(
      <>
        <PageTable pages={[]} state={pages} />
        <ZoneTable report={{ path: "/a", pageVisitors: 0, zones: [] }} state={pages} />
        <ZoneHeatmap grid={buildHeatGrid([])} state={pages} />
      </>,
    );
    expect(screen.getByText("Bu dönemde sayfa görüntüleme kaydı yok.")).toBeTruthy();
    expect(screen.getByText(/henüz bölge tıklaması kaydı yok/)).toBeTruthy();
    expect(screen.getByText(/konumlu tıklama kaydı yok/)).toBeTruthy();
    // Konumların bölgenin kendi kutusuna göre olduğu açıkça yazılır.
    expect(screen.getByText(/bölge öğesinin kendi kutusuna göredir/)).toBeTruthy();
    cleanup();

    render(<SalonTab state={parseInsightsState({ sekme: "salon" })} options={[]} report={null} />);
    expect(screen.getByText("Isı haritasını görmek için bir etkinlik seçin.")).toBeTruthy();
    cleanup();

    render(<SalonTab state={parseInsightsState({ sekme: "salon", etkinlik: EVENT })} options={[]} report={report([])} />);
    expect(screen.getByText("Bu etkinlik için henüz yerleşim planı yok.")).toBeTruthy();
    cleanup();

    render(<TrafficTab traffic={{ referrers: [], devices: [] }} />);
    expect(screen.getByText("Bu dönemde geliş kaynağı verisi yok.")).toBeTruthy();
    expect(screen.getByText("Bu dönemde cihaz verisi yok.")).toBeTruthy();
  });

  it("özet kartı önceki döneme göre değişimi yön ve yüzdeyle gösterir", () => {
    render(
      <OverviewTab
        state={parseInsightsState({})}
        overview={{
          ...emptyOverview,
          current: { ...zeroTotals, visitors: 150, newVisitors: 100, returningVisitors: 50, sessions: 10, pageViews: 25 },
          previous: { ...zeroTotals, visitors: 100, sessions: 20 },
        }}
      />,
    );
    const visitors = screen.getByText("Ziyaretçi").closest("div")!.parentElement!.parentElement!;
    expect(within(visitors).getByText("Artış")).toBeTruthy();
    expect(within(visitors).getByText("%50")).toBeTruthy();
    expect(within(visitors).getByText("100 yeni · 50 geri dönen")).toBeTruthy();
    const sessions = screen.getByText("Oturum").closest("div")!.parentElement!.parentElement!;
    expect(within(sessions).getByText("Azalış")).toBeTruthy();
    expect(within(sessions).getByText("Oturum başına 2,5 sayfa")).toBeTruthy();
    // Önceki dönem sıfırken oran uydurulmaz.
    expect(screen.getAllByText("Önceki dönemde veri yok").length).toBeGreaterThan(0);
  });

  it("ısı haritası: verisi olmayan masalar nötr çizilir, tablo yine tüm masaları listeler", () => {
    const { container } = render(
      <TableHeatmap initialMetric="ilgi" report={report([table({ tableId: "t1", label: "A1" }), table({ tableId: "t2", label: "A2", x: 200 })])} />,
    );
    expect(fills(container)).toEqual([HEAT_NEUTRAL, HEAT_NEUTRAL]);
    expect(screen.getByText(/masa etkileşimi kaydı yok/)).toBeTruthy();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
  });

  it("ısı haritası: ölçüt değişince renkler, sıralama ve adres çubuğu güncellenir; satılan masa desenle işaretlenir", () => {
    const { container } = render(
      <TableHeatmap
        initialMetric="ilgi"
        report={report([
          table({ tableId: "t1", label: "A1", uniqueViewers: 10, views: 12, selects: 1 }),
          table({ tableId: "t2", label: "A2", x: 200, uniqueViewers: 2, views: 2, selects: 6, soldSeats: 8, saleState: "sold" }),
          table({ tableId: "t3", label: "A3", x: 300 }),
        ])}
      />,
    );
    const top = HEAT_COLORS.at(-1);
    expect(fills(container)).toEqual([top, HEAT_COLORS[0], HEAT_NEUTRAL]);
    // Satış durumu yalnız renkle anlatılmaz: satılan masanın üzerinde desen katmanı vardır.
    expect(container.querySelectorAll("svg[role='img'] > g circle[fill^='url(']")).toHaveLength(1);
    const firstRow = () => within(screen.getByRole("table")).getAllByRole("row")[1]!;
    expect(within(firstRow()).getByRole("button").textContent).toContain("A1");

    fireEvent.click(screen.getByRole("button", { name: "Seçim" }));
    expect(screen.getByRole("button", { name: "Seçim" }).getAttribute("aria-pressed")).toBe("true");
    expect(fills(container)).toEqual([HEAT_COLORS[0], top, HEAT_NEUTRAL]);
    expect(within(firstRow()).getByRole("button").textContent).toContain("A2");
    expect(window.location.search).toBe("?olcut=secim");

    fireEvent.click(screen.getByRole("button", { name: "Baktı ama almadı" }));
    // Satılan masa bu ölçütte nötrdür.
    expect(fills(container)).toEqual([top, HEAT_NEUTRAL, HEAT_NEUTRAL]);

    fireEvent.click(screen.getByRole("button", { name: "İlgi" }));
    expect(window.location.search).toBe("");
  });

  it("ısı haritası: tablodaki masa düğmesi odaklanınca masa vurgulanır ve sayıları gösterilir", () => {
    const { container } = render(
      <TableHeatmap
        initialMetric="ilgi"
        report={report([table({ tableId: "t1", label: "A1", uniqueViewers: 4, views: 5, avgEngagedMs: 2500, totalEngagedMs: 12_500 })])}
      />,
    );
    const button = within(screen.getByRole("table")).getByRole("button");
    fireEvent.focus(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("svg[role='img'] > g circle")?.getAttribute("stroke")).toBe("#facc15");
    expect(screen.getByText("1.500 / koltuk", { exact: false })).toBeTruthy();
  });
});
