// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_TIMINGS } from "@/features/monitor/live-controller";
import { useMonitorLive } from "@/features/monitor/use-monitor-live";

class FakeEventSource {
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  readonly listeners = new Map<string, (() => void)[]>();
  readonly close = vi.fn(() => {
    this.readyState = 2;
  });
  constructor(
    readonly url: string,
    readonly init?: EventSourceInit,
  ) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

const es = () => FakeEventSource.instances[FakeEventSource.instances.length - 1]!;
let visibility: DocumentVisibilityState;

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function fire(target: EventTarget, event: Event) {
  act(() => {
    target.dispatchEvent(event);
  });
}

function pageshow(persisted: boolean) {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: persisted });
  return event;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(lastFetchedAt = 0) {
  const refetch = vi.fn();
  const hook = renderHook((props: { lastFetchedAt: number }) => useMonitorLive("E", refetch, { lastFetchedAt: props.lastFetchedAt }), {
    initialProps: { lastFetchedAt },
  });
  return { refetch, hook };
}

describe("useMonitorLive", () => {
  it("akışı çerezle açar; açılınca ve taze veri gelince canlı", () => {
    const { hook } = setup();
    expect(es().url).toBe("/api/events/E/stream");
    expect(es().init).toEqual({ withCredentials: true });
    expect(hook.result.current).toBe("connecting");
    act(() => es().onopen!());
    // Veri bağlantı kurulmadan önce çekilmişti: canlı değil.
    expect(hook.result.current).toBe("reconnecting");
    hook.rerender({ lastFetchedAt: Date.now() });
    expect(hook.result.current).toBe("live");
  });

  it("sayfa gizlenince akış kapanır; görünür olunca hemen çeker, 500 ms sonra açar, taze veri gelene dek canlı değil", () => {
    const { refetch, hook } = setup();
    act(() => es().onopen!());
    hook.rerender({ lastFetchedAt: Date.now() });
    expect(hook.result.current).toBe("live");

    setVisibility("hidden");
    expect(es().close).toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3 * 60 * 60_000));
    expect(FakeEventSource.instances).toHaveLength(1);

    setVisibility("visible");
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBe("reconnecting");
    act(() => vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs));
    expect(FakeEventSource.instances).toHaveLength(2);
    act(() => es().onopen!());
    // Akış açık ama dönüşten sonra henüz veri gelmedi.
    expect(hook.result.current).toBe("reconnecting");
    hook.rerender({ lastFetchedAt: Date.now() });
    expect(hook.result.current).toBe("live");
  });

  it.each([
    ["pageshow (persisted)", () => pageshow(true)],
    ["pageshow", () => pageshow(false)],
    ["online", () => new Event("online")],
  ])("%s → hemen çek ve 500 ms sonra yeniden bağlan", (_, make) => {
    const { refetch, hook } = setup();
    act(() => es().onopen!());
    hook.rerender({ lastFetchedAt: Date.now() });
    const first = es();
    fire(window, make());
    expect(first.close).toHaveBeenCalled();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBe("reconnecting");
    act(() => vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs));
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("pagehide akışı kapatır", () => {
    setup();
    fire(window, new Event("pagehide"));
    expect(es().close).toHaveBeenCalled();
  });

  it("offline → çevrimdışı", () => {
    const { hook } = setup();
    fire(window, new Event("offline"));
    expect(hook.result.current).toBe("offline");
    expect(es().close).toHaveBeenCalled();
  });

  it("iş olayı daraltılmış yeniden çekme ister", () => {
    const { refetch } = setup();
    act(() => es().onopen!());
    act(() => {
      es().emit("sales.changed");
      es().emit("finance.changed");
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs));
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("enabled=false: akış açılmaz, çevrimdışı döner", () => {
    const refetch = vi.fn();
    const hook = renderHook(() => useMonitorLive("E", refetch, { enabled: false }));
    expect(FakeEventSource.instances).toHaveLength(0);
    expect(hook.result.current).toBe("offline");
  });

  it("unmount her zamanlayıcıyı, dinleyiciyi ve EventSource'u temizler", () => {
    const winAdd = vi.spyOn(window, "addEventListener");
    const winRemove = vi.spyOn(window, "removeEventListener");
    const docAdd = vi.spyOn(document, "addEventListener");
    const docRemove = vi.spyOn(document, "removeEventListener");
    const { refetch, hook } = setup();
    act(() => es().onopen!());
    act(() => {
      es().emit("sales.changed");
      es().emit("sales.changed"); // sondaki çekme planlandı
    });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    const source = es();
    hook.unmount();
    expect(source.close).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    for (const [add, remove] of [
      [winAdd, winRemove],
      [docAdd, docRemove],
    ] as const) {
      const added = add.mock.calls.map(([type, fn]) => [type, fn]);
      const removed = remove.mock.calls.map(([type, fn]) => [type, fn]);
      expect(added.length).toBeGreaterThan(0);
      expect(removed).toEqual(expect.arrayContaining(added));
    }
    // Sonradan gelen tarayıcı olayları hiçbir şey başlatmaz.
    setVisibility("visible");
    fire(window, new Event("online"));
    act(() => vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs));
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
