// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StagesView } from "@/features/monitor/components/stages-view";
import { buildStageTimeline } from "@/features/monitor/stage-timeline";
import type { EventMonitor } from "@/features/monitor/snapshot";
import { emptyMonitorFixture, monitorFixture } from "../../helpers/monitor-fixtures";

const state = vi.hoisted(() => ({ monitor: undefined as EventMonitor | undefined }));
vi.mock("@/features/monitor/components/monitor-event-provider", () => ({
  useEventMonitor: () => ({ monitor: state.monitor, status: "live", lastUpdatedAt: null, isError: false, notFound: false, refresh: () => {} }),
}));

afterEach(() => {
  cleanup();
  state.monitor = undefined;
});

const at = (s: string) => new Date(s);
const region = (name: string) => screen.getByRole("region", { name });

describe("StagesView", () => {
  it("anlık görüntü yokken yükleme durumu gösterir", () => {
    render(<StagesView />);
    expect(screen.getByRole("status", { name: "Aşamalar yükleniyor" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("planlama çizgisi 8 aşamayı mevcut aşama işaretli (renge bağlı olmadan) gösterir", () => {
    state.monitor = monitorFixture();
    render(<StagesView />);
    const items = within(region("Planlama aşamaları")).getAllByRole("listitem");
    expect(items).toHaveLength(8);
    const current = items.filter((li) => li.getAttribute("aria-current") === "step");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Masalar sınıflandı");
    expect(current[0]).toHaveTextContent("Şu an");
    expect(current[0]).toHaveTextContent("Entertainment");
    expect(current[0]).toHaveTextContent("3 gün");
    expect(items[0]).toHaveTextContent("Tamamlandı");
    expect(items[7]).toHaveTextContent("Bekliyor");
    expect(items[1]).toHaveTextContent("Ayşe Kaya tarafından");
    expect(items[1]).toHaveTextContent("10 Kas 2026 11:00");
  });

  it("durum çizgisi ve departman hazırlığı ile personel satırı", () => {
    state.monitor = monitorFixture();
    render(<StagesView />);
    const status = within(region("Etkinlik durumu")).getAllByRole("listitem");
    expect(status.map((li) => li.querySelector("h3")?.textContent)).toEqual(["Taslak", "Yayında", "Devam ediyor", "Tamamlandı"]);
    const dept = region("Departman hazırlığı");
    expect(within(dept).getByText("Food & Beverage")).toBeInTheDocument();
    expect(dept).toHaveTextContent(/Personel: \d+\/\d+ nokta hazır/);
  });

  it("departmanın bekleyen işi açık, tamamlananı tek satırda sayılı", () => {
    state.monitor = monitorFixture();
    render(<StagesView />);
    const dept = region("Departman hazırlığı");
    expect(dept).toHaveTextContent("Bekleyen: Casino tahsisi tamam");
    expect(dept).toHaveTextContent("Tamamlanan 2 aşama");
  });

  it("uzun süredir bekleyen aşama metinle işaretlenir; gecikmiş departman da", () => {
    const base = monitorFixture();
    state.monitor = {
      ...base,
      generatedAt: "2026-12-20T09:00:00.000Z",
      timeline: buildStageTimeline({
        createdAt: at("2026-11-01T00:00:00Z"),
        now: at("2026-12-20T09:00:00Z"),
        stage: "layout_ready",
        status: "published",
        stageChangedAt: at("2026-12-01T09:00:00Z"),
        planningTransitions: [{ from: "defined", to: "layout_ready", at: at("2026-12-01T09:00:00Z") }],
        statusTransitions: [],
      }),
      event: { ...base.event, stage: "layout_ready" },
    };
    render(<StagesView />);
    expect(region("Planlama aşamaları")).toHaveTextContent("Uzun süredir bekliyor");
    expect(region("Planlama aşamaları")).toHaveTextContent("19 gün");
    expect(region("Departman hazırlığı")).toHaveTextContent("Gecikmiş");
  });

  it("geçmişi olmayan etkinlik: açık durum, süre uydurulmaz", () => {
    state.monitor = monitorFixture({
      timeline: buildStageTimeline({
        createdAt: at("2026-11-01T00:00:00Z"),
        now: at("2026-12-04T10:00:00Z"),
        stage: "priced",
        status: "published",
        stageChangedAt: null,
        planningTransitions: [],
        statusTransitions: [],
      }),
    });
    render(<StagesView />);
    expect(region("Planlama aşamaları")).toHaveTextContent("geçiş geçmişi eksik");
    expect(within(region("Planlama aşamaları")).getAllByText("Geçmiş kaydı yok").length).toBeGreaterThan(0);
    expect(within(region("Etkinlik durumu")).getAllByText("Geçmiş kaydı yok")).toHaveLength(1);
    expect(screen.queryByText("—")).toBeNull();
  });

  it("iptal edilen etkinlik: iptal son parça, sonrasında bekleyen yok, süre yazılmaz", () => {
    const base = monitorFixture();
    state.monitor = {
      ...base,
      event: { ...base.event, status: "cancelled" },
      timeline: buildStageTimeline({
        createdAt: at("2026-11-01T00:00:00Z"),
        now: at("2026-12-04T10:00:00Z"),
        stage: "tables_classified",
        status: "cancelled",
        stageChangedAt: at("2026-12-01T09:00:00Z"),
        planningTransitions: [],
        statusTransitions: [
          { from: "draft", to: "published", at: at("2026-11-02T00:00:00Z") },
          { from: "published", to: "cancelled", at: at("2026-12-02T00:00:00Z"), actorName: "Ayşe Kaya" },
        ],
      }),
    };
    render(<StagesView />);
    const items = within(region("Etkinlik durumu")).getAllByRole("listitem");
    expect(items.map((li) => li.querySelector("h3")?.textContent)).toEqual(["Taslak", "Yayında", "İptal edildi"]);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[2]).not.toHaveTextContent("süredir");
    expect(items[2]).toHaveTextContent("Ayşe Kaya tarafından");
  });

  it("boş etkinlik çökmeden çizilir", () => {
    state.monitor = emptyMonitorFixture();
    render(<StagesView />);
    expect(within(region("Planlama aşamaları")).getAllByRole("listitem")).toHaveLength(8);
  });
});

describe("StagesView: en kötü veri", () => {
  it("40 parça, 400 günlük ve 1 saniyelik parça, çok uzun ve bilinmeyen kullanıcı adı", () => {
    const longName = "Aleksandra Wiśniewska-Kowalczyk-Montgomery ".repeat(5).trim();
    const transitions: { from: "draft" | "published"; to: "draft" | "published"; at: Date; actorName: string | null }[] = [];
    let from: "draft" | "published" = "draft";
    const start = at("2025-01-01T00:00:00Z").getTime();
    for (let i = 0; i < 39; i++) {
      const to: "draft" | "published" = from === "draft" ? "published" : "draft";
      // İlk iki geçiş arası 1 sn, ikincisi 400 gün; sonrası günlük.
      const offset = i === 0 ? 1000 : i === 1 ? 1000 + 400 * 86_400_000 : 1000 + 400 * 86_400_000 + i * 3_600_000;
      transitions.push({ from, to, at: new Date(start + offset), actorName: i % 3 === 0 ? longName : i % 3 === 1 ? null : "Jo" });
      from = to;
    }
    state.monitor = monitorFixture({
      timeline: buildStageTimeline({
        createdAt: new Date(start),
        now: at("2027-03-01T00:00:00Z"),
        stage: "defined",
        status: from,
        stageChangedAt: null,
        planningTransitions: [],
        statusTransitions: transitions,
      }),
    });
    render(<StagesView />);
    const items = within(region("Etkinlik durumu")).getAllByRole("listitem");
    expect(items.length).toBeGreaterThanOrEqual(40);
    expect(within(region("Etkinlik durumu")).getAllByText(`${longName} tarafından`).length).toBeGreaterThan(0);
    expect(items[0]).toHaveTextContent("1 dk'dan az");
    expect(items[1]).toHaveTextContent("400 gün");
    expect(items.filter((li) => li.getAttribute("aria-current") === "step")).toHaveLength(1);
  });
});
