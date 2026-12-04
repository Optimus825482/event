// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveStatus } from "@/features/monitor/live-controller";
import type { EventMonitor } from "@/features/monitor/snapshot";
import { emptyMonitorFixture, liveMonitorFixture, monitorFixture } from "../../helpers/monitor-fixtures";

const state = vi.hoisted(() => ({
  isError: false,
  refresh: undefined as unknown as () => void,
  monitor: undefined as EventMonitor | undefined,
  status: "live" as LiveStatus,
  pathname: "/oms/e/11111111-1111-4111-8111-111111111111",
}));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@/components/layout/use-sign-out", () => ({ useSignOut: () => ({ pending: false, signOut: vi.fn() }) }));
vi.mock("@/features/monitor/components/monitor-event-provider", () => ({
  useEventMonitor: () => ({
    monitor: state.monitor,
    status: state.status,
    lastUpdatedAt: state.monitor?.generatedAt ?? null,
    isError: state.isError,
    notFound: false,
    refresh: state.refresh,
  }),
}));

import { AttentionStrip } from "@/features/monitor/components/attention-strip";
import { OmsEventChrome, activeTabFor } from "@/features/monitor/components/oms-event-chrome";
import { StageLine } from "@/features/monitor/components/stage-line";
import { SummaryView } from "@/features/monitor/components/summary-view";

const ID = "11111111-1111-4111-8111-111111111111";

function renderPage() {
  return render(
    <OmsEventChrome eventId={ID}>
      <SummaryView />
    </OmsEventChrome>,
  );
}

let consoleSpy: { error: ReturnType<typeof vi.spyOn>; warn: ReturnType<typeof vi.spyOn> };
beforeEach(() => {
  consoleSpy = { error: vi.spyOn(console, "error"), warn: vi.spyOn(console, "warn") };
  state.isError = false;
  state.refresh = vi.fn();
  state.monitor = monitorFixture();
  state.status = "live";
  state.pathname = `/oms/e/${ID}`;
});
afterEach(() => {
  // Test çıktısı temiz: React uyarısı (yinelenen anahtar vb.) hiçbir testte çıkmamalı.
  expect(consoleSpy.error).not.toHaveBeenCalled();
  expect(consoleSpy.warn).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  cleanup();
});

describe("SummaryView", () => {
  it("normal: beş gösterge etiketi ve uyarı", () => {
    renderPage();
    const grid = screen.getByTestId("oms-indicators");
    for (const label of ["Doluluk", "Satış hızı", "Gelir", "Tahmini kâr", "Hazırlık"]) {
      expect(within(grid).getByRole("heading", { name: label })).toBeTruthy();
    }
    expect(within(grid).getAllByRole("article")).toHaveLength(5);
    expect(screen.getByText("3 hizmet noktasına personel atanmadı")).toBeTruthy();
    expect(screen.queryByTestId("oms-gate-flow")).toBeNull();
  });

  it("dikkat şeridi gösterge ızgarasından önce gelir (telefonda ilk)", () => {
    renderPage();
    const strip = screen.getByRole("region", { name: "Dikkat" });
    const grid = screen.getByTestId("oms-indicators");
    expect(strip.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("rakamlar tabular figürlüdür", () => {
    renderPage();
    const value = screen.getByText("%66");
    expect(value.className).toContain("tabular-nums");
  });

  it("boş etkinlik: tireler, her şey yolunda, sıfır değil", () => {
    state.monitor = emptyMonitorFixture();
    renderPage();
    expect(screen.getByText("Her şey yolunda")).toBeTruthy();
    const grid = screen.getByTestId("oms-indicators");
    expect(within(grid).getAllByText("—").length).toBeGreaterThanOrEqual(2);
    expect(within(grid).queryByText("NaN")).toBeNull();
    expect(within(grid).queryByText(/undefined/)).toBeNull();
  });

  it("canlı: kapı ve no-show, kapı akışı son 15 dk", () => {
    state.monitor = liveMonitorFixture();
    renderPage();
    const grid = screen.getByTestId("oms-indicators");
    expect(within(grid).getByRole("heading", { name: "Kapı girişi" })).toBeTruthy();
    expect(within(grid).getByRole("heading", { name: "No-show beklentisi" })).toBeTruthy();
    expect(within(grid).queryByRole("heading", { name: "Hazırlık" })).toBeNull();
    expect(within(grid).queryByRole("heading", { name: "Satış hızı" })).toBeNull();
    expect(within(grid).getByText("78 / 132")).toBeTruthy();
    const flow = screen.getByTestId("oms-gate-flow");
    expect(flow.textContent).toContain("son 15 dk: 15 kişi");
  });

  it("canlı, geçmiş oran yok: no-show tire", () => {
    state.monitor = liveMonitorFixture({ gate: { noShow: { historicalRate: null, projected: null } } });
    renderPage();
    const card = screen.getByRole("heading", { name: "No-show beklentisi" }).closest("article")!;
    expect(within(card).getByText("—")).toBeTruthy();
    expect(within(card).queryByText("0")).toBeNull();
  });

  it("iptal: dikkat maddesi yok, 'her şey yolunda' denmez", () => {
    state.monitor = monitorFixture({ event: { status: "cancelled" }, attention: [] });
    renderPage();
    expect(screen.getByText("Etkinlik iptal edildi")).toBeTruthy();
    expect(screen.queryByText("Her şey yolunda")).toBeNull();
  });

  it("yükleniyor: monitor yok, iskelet ve durum metni, veri yok", () => {
    state.monitor = undefined;
    renderPage();
    expect(screen.getByText("Özet yükleniyor")).toBeTruthy();
    expect(screen.queryByTestId("oms-indicators")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Etkinlik yükleniyor");
  });

  it("sınır: 120 karakterlik ad, 8 dikkat maddesi, yedi haneli para, boş oranlar", () => {
    const name = "Çok Uzun Adlı Büyük Yılbaşı Kutlaması ve Hayır Gecesi ".repeat(3).slice(0, 120);
    const items = Array.from({ length: 8 }, (_, i) => ({
      code: "unassigned_points" as const,
      level: i % 2 ? ("critical" as const) : ("warning" as const),
      message: `Madde ${i + 1}: ` + "uzun açıklama ".repeat(6),
      tab: "asamalar" as const,
    }));
    state.monitor = monitorFixture({
      event: { name },
      attention: items,
      finance: { revenue: { actualIncome: "1234567.89", estimatedIncome: "9876543.21", estimatedNet: "-1234567.89" } },
      sales: { curve: { pace: null } },
    });
    renderPage();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(name);
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("truncate");
    expect(within(screen.getByRole("region", { name: "Dikkat" })).getAllByRole("link")).toHaveLength(8);
    // Kritik maddeler önde.
    const first = within(screen.getByRole("region", { name: "Dikkat" })).getAllByRole("link")[0]!;
    expect(first.textContent).toContain("Kritik");
    const profit = screen.getByRole("heading", { name: "Tahmini kâr" }).closest("article")!;
    expect(profit.getAttribute("data-tone")).toBe("bad");
    expect(profit.textContent).toMatch(/-₺1,23\s?Mn/);
    const pace = screen.getByRole("heading", { name: "Satış hızı" }).closest("article")!;
    expect(within(pace).getByText("—")).toBeTruthy();
  });
});

describe("SummaryView düzeltmeleri", () => {
  it("hata durumu: monitor yok ve hata var -> mesaj ve Yeniden dene", () => {
    state.monitor = undefined;
    state.isError = true;
    renderPage();
    expect(screen.queryByText("Özet yükleniyor")).toBeNull();
    expect(screen.getByText("Özet alınamadı")).toBeTruthy();
    screen.getByRole("button", { name: "Yeniden dene" }).click();
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it("tam etkinlik adı özet içeriğinde sarılarak gösterilir", () => {
    const name = "Çok Uzun Adlı Büyük Yılbaşı Kutlaması ve Hayır Gecesi Gala Yemeği Konseri Özel Gösterisi Finali Programı";
    state.monitor = monitorFixture({ event: { name } });
    renderPage();
    const heading = screen.getByRole("heading", { level: 2, name });
    expect(heading.className).toContain("break-words");
    expect(heading.className).not.toContain("truncate");
  });

  it("son 15 dk: son TAMAMLANMIŞ dilim (kısmi dilim değil)", () => {
    // 18:05'te 18:00 dilimi henüz bitmedi; son tamamlanan 17:45 dilimidir (22 kişi).
    state.monitor = liveMonitorFixture({ generatedAt: "2026-12-31T18:05:00.000Z" });
    renderPage();
    expect(screen.getByTestId("oms-gate-flow").textContent).toContain("son 15 dk: 22 kişi");
  });

  it("tamamlanmış dilim yoksa 0 denmez, tire", () => {
    state.monitor = liveMonitorFixture({
      generatedAt: "2026-12-31T17:05:00.000Z",
      gate: { flow: [{ start: "2026-12-31T17:00:00.000Z", people: 3 }] },
    });
    renderPage();
    expect(screen.getByTestId("oms-gate-flow").textContent).toContain("son 15 dk: —");
  });

  it("geri sayım anlık görüntü güncellenince yeniden hesaplanır", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
      state.monitor = monitorFixture({ generatedAt: "2026-12-04T10:00:00.000Z" });
      const view = renderPage();
      expect(screen.getByText(/27 gün kaldı/)).toBeTruthy();
      vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
      state.monitor = monitorFixture({ generatedAt: "2026-12-05T10:00:00.000Z" });
      view.rerender(
        <OmsEventChrome eventId={ID}>
          <SummaryView />
        </OmsEventChrome>,
      );
      expect(screen.getByText(/26 gün kaldı/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("AttentionStrip", () => {
  it("aynı kod ve sekmeli iki madde (iki gider aşımı) yinelenen anahtar üretmez", () => {
    render(
      <AttentionStrip
        eventId={ID}
        items={[
          { code: "expense_overrun", level: "warning", message: "Sanatçı ücreti aştı", tab: "finans" },
          { code: "expense_overrun", level: "warning", message: "Yiyecek içecek aştı", tab: "finans" },
          { code: "expense_overrun", level: "warning", message: "Yiyecek içecek aştı", tab: "finans" },
        ]}
      />,
    );
    expect(screen.getAllByRole("link")).toHaveLength(3);
    // afterEach: console.error/warn çağrılmadı.
  });
  it("her madde kendi sekmesine bağlanır", () => {
    render(
      <AttentionStrip
        eventId={ID}
        items={[
          { code: "sales_pace", level: "warning", message: "Satış yavaş", tab: "finans" },
          { code: "loss", level: "critical", message: "Zarar", tab: "finans" },
          { code: "stage_stalled", level: "warning", message: "Aşama bekliyor", tab: "asamalar" },
        ]}
      />,
    );
    expect(screen.getByText("Zarar").closest("a")!.getAttribute("href")).toBe(`/oms/e/${ID}/finans`);
    expect(screen.getByText("Aşama bekliyor").closest("a")!.getAttribute("href")).toBe(`/oms/e/${ID}/asamalar`);
    // İkon yanında metin etiketi var: renk tek başına anlam taşımaz.
    expect(screen.getByText("Zarar").closest("a")!.textContent).toContain("Kritik");
    expect(screen.getByText("Satış yavaş").closest("a")!.textContent).toContain("Uyarı");
  });
  it("boşsa Her şey yolunda", () => {
    render(<AttentionStrip eventId={ID} items={[]} />);
    expect(screen.getByText("Her şey yolunda")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});

describe("StageLine", () => {
  it("8 nokta, ulaşılanlar dolu, erişilebilir ad", () => {
    render(<StageLine stage="tables_classified" />);
    const line = screen.getByRole("img", { name: "Planlama aşaması 4/8: Masalar sınıflandı" });
    const dots = line.querySelectorAll("[data-reached]");
    expect(dots).toHaveLength(8);
    expect([...dots].filter((d) => d.getAttribute("data-reached") === "true")).toHaveLength(4);
  });
  it("kompakt: etiket metni yok", () => {
    render(<StageLine stage="defined" compact />);
    expect(screen.queryByText("Tanımlandı")).toBeNull();
    expect(screen.getByRole("img", { name: "Planlama aşaması 1/8: Tanımlandı" })).toBeTruthy();
  });
});

describe("OmsEventChrome", () => {
  it("Etkinlikler + altı sekme doğru adreslerle, etkin sekme işaretli (alt çubuk)", () => {
    renderPage();
    const bar = screen.getByRole("navigation", { name: "Etkinlik sekmeleri" });
    const links = within(bar).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Etkinlikler", "Özet", "Salon", "Finans", "Satış", "Aşamalar", "Rapor"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/oms",
      `/oms/e/${ID}`,
      `/oms/e/${ID}/salon`,
      `/oms/e/${ID}/finans`,
      `/oms/e/${ID}/satis`,
      `/oms/e/${ID}/asamalar`,
      `/oms/e/${ID}/rapor`,
    ]);
    expect(links.filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Özet"]);
  });

  it("etkin sekme yola göre değişir", () => {
    state.pathname = `/oms/e/${ID}/finans`;
    renderPage();
    const bar = screen.getByRole("navigation", { name: "Etkinlik sekmeleri" });
    expect(within(bar).getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent)).toEqual(["Finans"]);
    expect(activeTabFor(`/oms/e/${ID}/salon/`, ID)).toBe("salon");
    expect(activeTabFor(`/oms/e/${ID}`, ID)).toBe("ozet");
    expect(activeTabFor(null, ID)).toBe("ozet");
  });

  it("içerik sabit alt çubuğun arkasında kalmaz: alttan dolgu + güvenli alan", () => {
    const { container } = renderPage();
    expect(container.innerHTML).toContain("pb-[calc(4.5rem+env(safe-area-inset-bottom))]");
    const bar = screen.getByRole("navigation", { name: "Etkinlik sekmeleri" });
    expect(bar.className).toContain("fixed");
    expect(bar.className).toContain("pb-[env(safe-area-inset-bottom)]");
  });

  it("üst çubuk: ad, tarih + geri sayım, canlı durum, geri bağlantısı", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Yılbaşı Gala Gecesi");
    expect(screen.getByRole("status", { name: "" }).textContent).toBe("Canlı");
    expect(screen.getByText("Geri").closest("a")!.getAttribute("href")).toBe("/oms");
    expect(screen.getByText(/31 Aralık 2026/)).toBeTruthy();
  });
});
