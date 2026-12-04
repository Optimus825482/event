// @vitest-environment jsdom
// Salon ekranı: özet satırı, lejant, masa ayrıntısı sayfası, tembel 3B ve bağlam kaybında 2B'ye dönüş.
// Konva (2B) ve three (3B) jsdom'da çizilemez: iki kroki bileşeni aldıkları özellikleri gösteren sahtelerle değiştirilir.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventMonitorValue } from "@/features/monitor/components/monitor-event-provider";
import type { MonitorTable } from "@/features/monitor/snapshot";
import type { FloorPlan3DProps } from "@/features/venue/components/floor-plan-3d";
import type { FloorPlanViewProps } from "@/features/venue/components/floor-plan-view";
import { emptyMonitorFixture, liveMonitorFixture, monitorFixture } from "../../helpers/monitor-fixtures";

const state = vi.hoisted(() => ({
  value: null as unknown as EventMonitorValue,
  loads3D: 0,
  throwOn3DRender: false,
  /** Gerçek R3F gibi: sökülürken (forceContextLoss) geç bir bağlam kaybı olayı gelir. */
  loseContextOnUnmount: false,
  last2D: null as FloorPlanViewProps | null,
  last3D: null as FloorPlan3DProps | null,
}));

vi.mock("@/features/monitor/components/monitor-event-provider", () => ({ useEventMonitor: () => state.value }));
// Rezervasyon sorgusu ayrı dosyada sınanır (salon-reservations.test.tsx); burada sorgu istemcisi gerekmez.
vi.mock("@/features/monitor/components/use-monitor-reservations", () => ({
  useMonitorReservations: () => ({ data: undefined, isPending: true, isError: false, isFetching: true, retry: () => {} }),
}));

vi.mock("@/features/venue/components/floor-plan-view", () => ({
  FloorPlanView: (props: FloorPlanViewProps) => {
    state.last2D = props;
    return (
      <div data-testid="plan-2d">
        {Object.keys(props.colorByTable ?? {}).map((id) => (
          <button key={id} type="button" disabled={props.disabledIds?.includes(id)} onClick={() => props.onSelect?.(id)}>
            {`masa ${id}`}
          </button>
        ))}
      </div>
    );
  },
}));

vi.mock("@/features/venue/components/floor-plan-3d", () => {
  state.loads3D += 1;
  return {
    FloorPlan3D: function Fake3D(props: FloorPlan3DProps) {
      state.last3D = props;
      const { onContextLost } = props;
      useEffect(
        () => () => {
          if (state.loseContextOnUnmount) onContextLost?.();
        },
        [onContextLost],
      );
      if (state.throwOn3DRender) throw new Error("WebGL çizilemedi");
      return (
        <div data-testid="venue-3d">
          <button type="button" onClick={() => props.onContextLost?.()}>
            bağlamı kaybet
          </button>
        </div>
      );
    },
  };
});

import { CONTEXT_LOST_NOTE, LOAD_FAILED_NOTE, NO_WEBGL_NOTE, SalonView } from "@/features/monitor/components/salon-view";

function provide(monitor: EventMonitorValue["monitor"], over: Partial<EventMonitorValue> = {}) {
  state.value = { monitor, status: "live", lastUpdatedAt: null, isError: false, notFound: false, refresh: vi.fn(), ...over };
}

function webgl(available: boolean) {
  const ctx = available ? { getExtension: () => ({ loseContext: vi.fn() }) } : null;
  return vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
}

function summaryValue(label: string): string | null {
  const summary = screen.getByTestId("salon-summary");
  const dt = within(summary).getByText(label, { selector: "dt" });
  return dt.nextElementSibling?.textContent ?? null;
}

function statValue(dialog: HTMLElement, label: string): string | null {
  return within(dialog).getByText(label, { selector: "dt" }).nextElementSibling?.textContent ?? null;
}

function table(id: string, over: Partial<MonitorTable> = {}): MonitorTable {
  return { id, label: id, capacity: 10, category: "standard", allocation: "online", isLoca: false, sold: 0, held: 0, casinoGuests: 0, checkedIn: 0, fill: 0, ...over };
}

beforeEach(() => {
  state.throwOn3DRender = false;
  state.loseContextOnUnmount = false;
  state.last2D = null;
  state.last3D = null;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SalonView 3B", () => {
  // İlk test olmalı: 3B modülünün sahte fabrikası dosya başına bir kez çalışır; sayaç ilk yüklemeyi ölçer.
  it("varsayılan olarak 3B açılır (lowPower); yüklenirken 2B yer tutucudur; 2B kroki düğmesi notsuz 2B'ye döner", async () => {
    webgl(true);
    provide(monitorFixture());
    render(<SalonView />);
    // Modül yüklenene dek 2B kroki görünür, yükleme yer tutucusu yoktur.
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.queryByText("3B görünüm yükleniyor…")).toBeNull();

    expect(await screen.findByTestId("venue-3d")).toBeTruthy();
    expect(state.loads3D).toBe(1);
    expect(state.last3D).toMatchObject({ lowPower: true, outlinedIds: ["t5"], disabledIds: [], height: 380 });
    expect(typeof state.last3D?.onContextLost).toBe("function");
    expect(screen.queryByTestId("plan-2d")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "2B kroki" }));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("3B elle açıldıysa WebGL bağlamı kaybolunca 3B kapanır, 2B'ye dönülür ve not gösterilir", async () => {
    webgl(true);
    provide(monitorFixture());
    render(<SalonView />);
    await screen.findByTestId("venue-3d");
    fireEvent.click(screen.getByRole("button", { name: "2B kroki" }));
    fireEvent.click(screen.getByRole("button", { name: "3B görünüm" }));
    fireEvent.click(await screen.findByRole("button", { name: "bağlamı kaybet" }));

    expect(screen.queryByTestId("venue-3d")).toBeNull();
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(CONTEXT_LOST_NOTE);
    expect(CONTEXT_LOST_NOTE).toBe("3B görünüm kapatıldı, 2B krokiye dönüldü.");
    expect(screen.getByRole("button", { name: "3B görünüm" })).toBeTruthy();
  });

  it("bilinçli 2B dönüşünde, sökülürken gelen geç bağlam kaybı olayı not göstermez", async () => {
    webgl(true);
    state.loseContextOnUnmount = true;
    provide(monitorFixture());
    render(<SalonView />);
    await screen.findByTestId("venue-3d");
    fireEvent.click(screen.getByRole("button", { name: "2B kroki" }));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("açılışta WebGL yoksa 2B kalır ve hata notu gösterilmez", () => {
    webgl(false);
    provide(monitorFixture());
    render(<SalonView />);
    expect(screen.queryByTestId("venue-3d")).toBeNull();
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
    expect(screen.getByRole("button", { name: "3B görünüm" })).toBeTruthy();
  });

  it("WebGL yokken 3B düğmesine basılırsa not gösterilir", () => {
    webgl(false);
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "3B görünüm" }));
    expect(screen.queryByTestId("venue-3d")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(NO_WEBGL_NOTE);
  });

  it("3B kendiliğinden açıldıysa çizim hatası sessizce 2B'ye döner (not yok)", async () => {
    webgl(true);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.throwOn3DRender = true;
    provide(monitorFixture());
    render(<SalonView />);
    await waitFor(() => expect(screen.queryByTestId("venue-3d")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("plan-2d")).toBeTruthy());
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("3B kendiliğinden açıldıysa bağlam kaybı da notsuz 2B'ye döner; elle açılınca not gösterilir", async () => {
    webgl(true);
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(await screen.findByRole("button", { name: "bağlamı kaybet" }));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "3B görünüm" }));
    fireEvent.click(await screen.findByRole("button", { name: "bağlamı kaybet" }));
    expect(screen.getByRole("status").textContent).toBe(CONTEXT_LOST_NOTE);
  });

  it("3B elle açıldıysa çizim hatası not gösterir ve 2B'ye döner", async () => {
    webgl(true);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    provide(monitorFixture());
    render(<SalonView />);
    await screen.findByTestId("venue-3d");
    fireEvent.click(screen.getByRole("button", { name: "2B kroki" }));
    state.throwOn3DRender = true;
    fireEvent.click(screen.getByRole("button", { name: "3B görünüm" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(LOAD_FAILED_NOTE));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.queryByTestId("venue-3d")).toBeNull();
  });

  it("otomatik 3B yüklenirken başlık ve düğme ekrandaki 2B krokiyi anlatır", async () => {
    webgl(true);
    provide(monitorFixture());
    render(<SalonView />);
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Doluluk krokisi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3B görünüm" })).toBeTruthy();
    await screen.findByTestId("venue-3d");
    expect(screen.getByRole("heading", { name: "3B görünüm" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "2B kroki" })).toBeTruthy();
  });

  it("kullanıcı 2B'yi seçtiyse anlık görüntü yenilenince 3B'ye dönülmez", async () => {
    webgl(true);
    provide(monitorFixture());
    const view = render(<SalonView />);
    await screen.findByTestId("venue-3d");
    fireEvent.click(screen.getByRole("button", { name: "2B kroki" }));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();

    provide(monitorFixture(), { lastUpdatedAt: "2027-01-09T10:05:00.000Z" });
    view.rerender(<SalonView />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId("plan-2d")).toBeTruthy();
    expect(screen.queryByTestId("venue-3d")).toBeNull();
  });

  it("masasız etkinlikte 3B denenmez", () => {
    const probe = webgl(true);
    provide(emptyMonitorFixture());
    render(<SalonView />);
    expect(probe).not.toHaveBeenCalled();
    expect(screen.queryByTestId("venue-3d")).toBeNull();
  });
});

describe("SalonView özet ve kroki", () => {
  it("özet satırı occupancy'den; canlı değilken Giren yok", () => {
    provide(monitorFixture());
    render(<SalonView />);
    expect(summaryValue("Toplam koltuk")).toBe("200");
    expect(summaryValue("Satılan")).toBe("120");
    expect(summaryValue("Tutulan")).toBe("10");
    expect(summaryValue("Casino misafiri")).toBe("12");
    expect(within(screen.getByTestId("salon-summary")).queryByText("Casino")).toBeNull();
    expect(summaryValue("Boş koltuk")).toBe("58");
    expect(within(screen.getByTestId("salon-summary")).queryByText("Giren")).toBeNull();
    expect(screen.queryByText("Satılabilir")).toBeNull();
  });

  it("canlı modda Giren gösterilir", () => {
    provide(liveMonitorFixture());
    render(<SalonView />);
    expect(summaryValue("Giren")).toBe("78");
  });

  it("binlik ayırıcı Türkçe", () => {
    provide(monitorFixture({ occupancy: { capacity: 1284 } }));
    render(<SalonView />);
    expect(summaryValue("Toplam koltuk")).toBe("1.284");
  });

  it("lejant: doluluk adımları metinle, casino çerçeveli, kapalı soluk", () => {
    provide(monitorFixture());
    render(<SalonView />);
    const legend = screen.getByRole("list", { name: "Salon açıklaması" });
    expect(within(legend).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Boş",
      "%1–25",
      "%26–50",
      "%51–75",
      "%76–100",
      "Casino (çerçeveli)",
      "Kapalı (soluk)",
    ]);
  });

  it("2B krokiye doluluk renkleri ve tahsis ayrımı geçer", () => {
    provide(monitorFixture({ tables: [table("a", { allocation: "casino", fill: 1 }), table("b", { allocation: "closed" }), table("c", { fill: 0.5 })] }));
    render(<SalonView />);
    expect(state.last2D).toMatchObject({
      colorByTable: { a: "#f0d068", b: "#3a3220", c: "#8a7238" },
      outlinedIds: ["a"],
      disabledIds: ["b"],
      height: 380,
    });
    expect(screen.queryByText("Tüm masalar kapalı.")).toBeNull();
  });

  it("boş etkinlik: boş durum, kroki ve 3B düğmesi yok", () => {
    provide(emptyMonitorFixture());
    render(<SalonView />);
    expect(screen.getByText("Bu etkinlikte henüz masa yok")).toBeTruthy();
    expect(screen.queryByTestId("plan-2d")).toBeNull();
    expect(screen.queryByRole("button", { name: "3B görünüm" })).toBeNull();
    expect(summaryValue("Toplam koltuk")).toBe("0");
  });

  it("yüklenirken durum bildirilir", () => {
    provide(undefined);
    render(<SalonView />);
    expect(screen.getByRole("status").textContent).toBe("Salon yükleniyor");
    expect(screen.queryByTestId("salon-summary")).toBeNull();
  });

  it("ilk yükleme başarısızsa yeniden denenebilir", () => {
    provide(undefined, { isError: true });
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(state.value.refresh).toHaveBeenCalledTimes(1);
  });

  it("tüm masalar kapalı: hepsi soluk ve açıklanır", () => {
    provide(monitorFixture({ tables: [table("a", { allocation: "closed" }), table("b", { allocation: "closed" })] }));
    render(<SalonView />);
    expect(state.last2D?.disabledIds).toEqual(["a", "b"]);
    expect(screen.getByText("Tüm masalar kapalı.")).toBeTruthy();
  });

  it("300 masa: hepsi renklenir", () => {
    const tables = Array.from({ length: 300 }, (_, i) => table(`t${i}`, { fill: (i % 11) / 10 }));
    provide(monitorFixture({ tables }));
    render(<SalonView />);
    expect(Object.keys(state.last2D?.colorByTable ?? {})).toHaveLength(300);
  });
});

describe("SalonView masa ayrıntısı", () => {
  it("dokununca alttan açılır, doğru rakamlar; Kapat ile kapanır ve odak geri döner", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    const trigger = screen.getByRole("button", { name: "masa t1" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "A1" })).toBeTruthy();
    expect(within(dialog).getByText("Standart")).toBeTruthy();
    expect(statValue(dialog, "Kapasite")).toBe("10");
    expect(statValue(dialog, "Satılan")).toBe("8");
    expect(statValue(dialog, "Tutulan")).toBe("1");
    expect(statValue(dialog, "Giren")).toBe("0");
    expect(statValue(dialog, "Boş koltuk")).toBe("1");
    expect(state.last2D?.selectedId).toBe("t1");
    // Odak sayfanın içinde (tuzak).
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    // Tek seviye: içinde ikinci bir dialog yok.
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(dialog.className).toContain("safe-area-inset-bottom");

    fireEvent.click(within(dialog).getByRole("button", { name: "Kapat" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.last2D?.selectedId).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("rezervasyon sorgusu sürerken masa sayfasında yükleme satırı görünür", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t1" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Rezervasyonlar yükleniyor…")).toBeTruthy();
    expect(within(dialog).queryByTestId("table-reservations")).toBeNull();
  });

  it("kategori ve casino: VIP loca, casino misafiri", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t5" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Casino", { selector: "span" })).toBeTruthy();
    expect(statValue(dialog, "Casino misafiri")).toBe("6");
    expect(statValue(dialog, "Boş koltuk")).toBe("4");
  });

  it("seçili masa görüntüden kalkınca sayfa kapanır; masa geri gelince kendiliğinden açılmaz", async () => {
    const withT1 = monitorFixture();
    provide(withT1);
    const view = render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t1" }));
    await screen.findByRole("dialog");

    provide(monitorFixture({ tables: withT1.tables.filter((t) => t.id !== "t1") }));
    view.rerender(<SalonView />);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.last2D?.selectedId).toBeNull();

    provide(withT1);
    view.rerender(<SalonView />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(state.last2D?.selectedId).toBeNull();
  });

  it("Esc ile kapanır", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t2" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("arka plana dokununca kapanır", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t2" }));
    await screen.findByRole("dialog");
    const overlay = document.querySelector<HTMLElement>("[data-slot=sheet-overlay]");
    expect(overlay).toBeTruthy();
    fireEvent.pointerDown(overlay!);
    fireEvent.click(overlay!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("tutamaçtan aşağı sürükleyince kapanır, kısa sürüklemede yerine döner", async () => {
    provide(monitorFixture());
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa t2" }));
    const dialog = await screen.findByRole("dialog");
    const handle = within(dialog).getByTestId("table-sheet-handle");

    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 120 });
    expect(dialog.style.transform).toBe("translateY(20px)");
    // Yavaş, kısa sürükleme: zaman damgası jsdom'da gerçek; hız eşiği için bekleme yerine mesafe küçük tutulur.
    await act(() => new Promise((r) => setTimeout(r, 400)));
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 120 });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(dialog.style.transform).toBe("");

    fireEvent.pointerDown(handle, { pointerId: 2, clientY: 100 });
    fireEvent.pointerMove(handle, { pointerId: 2, clientY: 220 });
    fireEvent.pointerUp(handle, { pointerId: 2, clientY: 220 });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("60 karakterlik masa adı kesilmeden sarılır", async () => {
    const label = "Ana Salon Sahne Önü Büyük Yuvarlak Masa Numara Kırk İki Orta";
    expect(label.length).toBe(60);
    provide(monitorFixture({ tables: [table("long", { label })] }));
    render(<SalonView />);
    fireEvent.click(screen.getByRole("button", { name: "masa long" }));
    const dialog = await screen.findByRole("dialog");
    const heading = within(dialog).getByRole("heading", { name: label });
    expect(heading.className).toContain("break-words");
    expect(heading.className).not.toContain("truncate");
  });
});
