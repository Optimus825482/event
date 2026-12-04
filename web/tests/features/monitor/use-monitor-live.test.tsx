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

const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));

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

type Props = { eventId: string; lastFetchedAt: number };

function setup(lastFetchedAt = 0) {
  const refetch = vi.fn();
  const hook = renderHook((props: Props) => useMonitorLive(props.eventId, refetch, { lastFetchedAt: props.lastFetchedAt }), {
    initialProps: { eventId: "E", lastFetchedAt },
  });
  /** Şu anki zamanda tamamlanmış bir çekmeyi bildirir. */
  const fetched = (eventId = "E") => hook.rerender({ eventId, lastFetchedAt: Date.now() });
  return { refetch, hook, fetched };
}

/** Başlat, ilk görüntü gelsin, akış açılsın, açılış çekmesi gelsin: canlı. */
function goLive() {
  const ctx = setup();
  tick(100);
  ctx.fetched();
  tick(100);
  act(() => es().onopen!());
  tick(100);
  ctx.fetched();
  expect(ctx.hook.result.current).toBe("live");
  return ctx;
}

describe("useMonitorLive", () => {
  it("ilk açılış: abonelikten ÖNCE gelen görüntüyle canlı değil; açılışta istenen çekme gelince canlı", () => {
    const { refetch, hook, fetched } = setup();
    expect(es().url).toBe("/api/events/E/stream");
    expect(es().init).toEqual({ withCredentials: true });
    expect(hook.result.current).toBe("connecting");
    tick(100);
    fetched(); // sayfanın ilk çekmesi, akıştan önce tamamlandı
    tick(200);
    act(() => es().onopen!());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(hook.result.current).toBe("reconnecting");
    tick(150);
    fetched();
    expect(hook.result.current).toBe("live");
  });

  it("dönüş: hemen çeker; o çekme açılıştan önce gelse de açılıştaki çekme gelene dek canlı değil", () => {
    const { refetch, hook, fetched } = goLive();
    const base = refetch.mock.calls.length;

    setVisibility("hidden");
    expect(es().close).toHaveBeenCalled();
    expect(hook.result.current).toBe("reconnecting"); // bfcache'ten dönen sayfa donmuş "Canlı" boyamaz
    tick(3 * 60 * 60_000);
    expect(FakeEventSource.instances).toHaveLength(1);

    setVisibility("visible");
    expect(refetch).toHaveBeenCalledTimes(base + 1);
    expect(hook.result.current).toBe("reconnecting");
    tick(100);
    fetched(); // dönüş çekmesi tamamlandı, akış henüz açık değil
    expect(hook.result.current).toBe("reconnecting");
    tick(LIVE_TIMINGS.resumeDelayMs - 100);
    expect(FakeEventSource.instances).toHaveLength(2);
    tick(300); // bağlanma süresi
    act(() => es().onopen!());
    expect(refetch).toHaveBeenCalledTimes(base + 2);
    expect(hook.result.current).toBe("reconnecting");
    tick(120);
    fetched();
    expect(hook.result.current).toBe("live");
  });

  it.each([
    ["pageshow (persisted)", () => pageshow(true)],
    ["online", () => new Event("online")],
  ])("%s → hemen çek ve 500 ms sonra yeniden bağlan", (_, make) => {
    const { refetch, hook } = goLive();
    const base = refetch.mock.calls.length;
    const first = es();
    fire(window, make());
    expect(first.close).toHaveBeenCalled();
    expect(refetch).toHaveBeenCalledTimes(base + 1);
    expect(hook.result.current).toBe("reconnecting");
    tick(LIVE_TIMINGS.resumeDelayMs);
    expect(FakeEventSource.instances).toHaveLength(2);
  });

  it("ilk yüklemedeki pageshow (persisted değil) yeniden bağlamaz", () => {
    const { refetch, hook } = goLive();
    const base = refetch.mock.calls.length;
    fire(window, pageshow(false));
    tick(LIVE_TIMINGS.resumeDelayMs);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(es().close).not.toHaveBeenCalled();
    expect(refetch).toHaveBeenCalledTimes(base);
    expect(hook.result.current).toBe("live");
  });

  it.each([
    ["online", () => new Event("online")],
    ["pageshow (persisted)", () => pageshow(true)],
  ])("sayfa gizliyken %s akış açmaz", (_, make) => {
    const { refetch } = goLive();
    setVisibility("hidden");
    const base = refetch.mock.calls.length;
    fire(window, make());
    tick(LIVE_TIMINGS.watchdogMs);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(refetch).toHaveBeenCalledTimes(base);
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
    const { refetch } = goLive();
    tick(LIVE_TIMINGS.minRefetchGapMs);
    const base = refetch.mock.calls.length;
    act(() => {
      es().emit("sales.changed");
      es().emit("finance.changed");
    });
    expect(refetch).toHaveBeenCalledTimes(base + 1);
    tick(LIVE_TIMINGS.minRefetchGapMs);
    expect(refetch).toHaveBeenCalledTimes(base + 2);
  });

  it("etkinlik değişince durum sıfırlanır ve yeni akış açılır", () => {
    const { hook } = goLive();
    const old = es();
    hook.rerender({ eventId: "F", lastFetchedAt: Date.now() });
    expect(hook.result.current).toBe("connecting");
    expect(old.close).toHaveBeenCalled();
    expect(es().url).toBe("/api/events/F/stream");
  });

  it("EventSource yoksa yoklamaya düşer ve hemen çeker", () => {
    vi.stubGlobal("EventSource", undefined);
    const { refetch, hook } = setup();
    expect(hook.result.current).toBe("polling");
    expect(refetch).toHaveBeenCalledTimes(1);
    tick(LIVE_TIMINGS.pollMs);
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
    act(() => es().emit("sales.changed")); // sondaki çekme planlandı
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    const calls = refetch.mock.calls.length;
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
    tick(LIVE_TIMINGS.watchdogMs);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(refetch).toHaveBeenCalledTimes(calls);
  });
});
