// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTO_REFRESH_MS, AutoRefresh } from "@/features/realtime/components/auto-refresh";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const EVENT_ID = "6f1c1d3e-0000-4000-8000-000000000001";

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, Set<() => void>>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: () => void) {
    const set = this.listeners.get(type) ?? new Set<() => void>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  close() {
    this.closed = true;
  }

  emit(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => state === "hidden" });
}

function changeVisibility(state: "visible" | "hidden") {
  setVisibility(state);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  refresh.mockReset();
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  setVisibility("visible");
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AutoRefresh (yoklama)", () => {
  it("görünmez çıktı üretmez", () => {
    const { container } = render(<AutoRefresh />);
    expect(container.innerHTML).toBe("");
  });

  it("görünür sekmede 20 sn'de bir sunucu bileşenlerini yeniler", () => {
    render(<AutoRefresh />);
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS - 1));
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS * 2));
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("arka planda açılan sekmede zamanlayıcı kurmaz", () => {
    setVisibility("hidden");
    render(<AutoRefresh />);
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS * 2));
    expect(refresh).not.toHaveBeenCalled();
    changeVisibility("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sekme gizlenince durur, görünür olunca hemen tazeler", () => {
    render(<AutoRefresh />);
    changeVisibility("hidden");
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS * 2));
    expect(refresh).not.toHaveBeenCalled();
    changeVisibility("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("kaldırılınca zamanlayıcıyı temizler", () => {
    const { unmount } = render(<AutoRefresh />);
    unmount();
    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS * 2));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("AutoRefresh (etkinlik akışı)", () => {
  it("etkinliğin SSE akışına bağlanır, olayları tek yenilemede birleştirir", () => {
    render(<AutoRefresh eventId={EVENT_ID} />);
    expect(FakeEventSource.instances).toHaveLength(1);
    const source = FakeEventSource.instances[0]!;
    expect(source.url).toBe(`/api/events/${EVENT_ID}/stream`);

    act(() => vi.advanceTimersByTime(AUTO_REFRESH_MS));
    expect(refresh).not.toHaveBeenCalled();

    act(() => {
      source.emit("reservation.changed");
      source.emit("guest.checked_in");
    });
    expect(refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1_000));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sekme gizlenince akışı kapatır, görünür olunca yeniden bağlanıp tazeler", () => {
    render(<AutoRefresh eventId={EVENT_ID} />);
    const first = FakeEventSource.instances[0]!;
    changeVisibility("hidden");
    expect(first.closed).toBe(true);
    changeVisibility("visible");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("bağlantı kopup yeniden açılınca kaçan olaylar için tazeler", () => {
    render(<AutoRefresh eventId={EVENT_ID} />);
    const source = FakeEventSource.instances[0]!;
    act(() => source.onerror?.());
    act(() => source.onopen?.());
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
