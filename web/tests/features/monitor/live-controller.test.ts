import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLiveController, LIVE_TIMINGS, type LiveController, type LiveStatus, type SourceLike } from "@/features/monitor/live-controller";
import { REALTIME_EVENT_TYPES } from "@/features/realtime/events";

class FakeSource implements SourceLike {
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  readonly listeners = new Map<string, (() => void)[]>();
  readonly close = vi.fn(() => {
    this.readyState = 2;
  });
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
  /** Sunucu reddetti: EventSource kapandı ve kendisi yeniden denemeyecek. */
  fail() {
    this.readyState = 2;
    this.onerror?.();
  }
}

let sources: FakeSource[];
let online: boolean;
let deps: {
  open: ReturnType<typeof vi.fn<(url: string) => SourceLike>>;
  refetch: ReturnType<typeof vi.fn<() => void>>;
  onStatus: ReturnType<typeof vi.fn<(status: LiveStatus) => void>>;
  isOnline: () => boolean;
};
let c: LiveController;

const src = () => sources[sources.length - 1]!;
const statuses = () => deps.onStatus.mock.calls.map(([s]) => s);
const last = () => statuses().at(-1);

beforeEach(() => {
  vi.useFakeTimers();
  sources = [];
  online = true;
  deps = {
    open: vi.fn((url: string) => {
      const s = new FakeSource(url);
      sources.push(s);
      return s;
    }),
    refetch: vi.fn(),
    onStatus: vi.fn(),
    isOnline: () => online,
  };
  c = createLiveController("E", deps);
});

afterEach(() => {
  c.stop();
  vi.useRealTimers();
});

describe("createLiveController", () => {
  it("açılış ve canlı", () => {
    c.start();
    expect(deps.open).toHaveBeenCalledWith("/api/events/E/stream");
    expect(last()).toBe("connecting");
    src().onopen!();
    expect(last()).toBe("live");
    expect(deps.refetch).not.toHaveBeenCalled();
  });

  it("sinyaller 2 sn'de bir birleşir", () => {
    c.start();
    src().onopen!();
    src().emit("finance.changed");
    src().emit("sales.changed");
    vi.advanceTimersByTime(500);
    src().emit("stage.changed");
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_500);
    expect(deps.refetch).toHaveBeenCalledTimes(2);
  });

  it("patlamanın son olayı kaybolmaz; aralık sonrası ilk sinyal hemen çeker", () => {
    c.start();
    src().onopen!();
    for (let t = 0; t < 1_900; t += 100) {
      src().emit("sales.changed");
      vi.advanceTimersByTime(100);
    }
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(deps.refetch).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(10_000);
    expect(deps.refetch).toHaveBeenCalledTimes(2);
    src().emit("order.paid");
    expect(deps.refetch).toHaveBeenCalledTimes(3);
  });

  it("her iş olayı türü ve resync yeniden çekme sinyalidir; ping değildir", () => {
    c.start();
    src().onopen!();
    for (const type of [...REALTIME_EVENT_TYPES, "resync"]) {
      const before = deps.refetch.mock.calls.length;
      src().emit(type);
      vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
      expect(deps.refetch.mock.calls.length, type).toBe(before + 1);
    }
    const before = deps.refetch.mock.calls.length;
    src().emit("ping");
    vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
    expect(deps.refetch.mock.calls.length).toBe(before);
  });

  it("ping bekçiyi sıfırlar, sessizlik yeniden bağlar", () => {
    c.start();
    src().onopen!();
    vi.advanceTimersByTime(59_000);
    src().emit("ping");
    vi.advanceTimersByTime(59_000);
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2_000);
    expect(deps.open).toHaveBeenCalledTimes(2);
    expect(statuses()).toContain("reconnecting");
    expect(sources[0]!.close).toHaveBeenCalled();
  });

  it("iş olayı da bekçiyi sıfırlar", () => {
    c.start();
    src().onopen!();
    vi.advanceTimersByTime(59_000);
    src().emit("sales.changed");
    vi.advanceTimersByTime(59_000);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it("bekçi kopmasından sonra açılış kaçan olaylar için hemen çeker", () => {
    c.start();
    src().onopen!();
    vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs);
    expect(last()).toBe("reconnecting");
    expect(deps.refetch).not.toHaveBeenCalled();
    src().onopen!();
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    expect(last()).toBe("live");
  });

  it("kapanan eski kaynağın olayları yok sayılır", () => {
    c.start();
    src().onopen!();
    const old = src();
    vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs);
    old.emit("sales.changed");
    old.onopen?.();
    expect(deps.refetch).not.toHaveBeenCalled();
    expect(last()).toBe("reconnecting");
  });

  it("arka plandan dönüş: hemen çek, 500 ms sonra aç, canlı değil", () => {
    c.start();
    src().onopen!();
    c.pause();
    expect(src().close).toHaveBeenCalled();
    vi.advanceTimersByTime(3 * 60 * 60_000);
    c.resume();
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    expect(last()).toBe("reconnecting");
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(499);
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(deps.open).toHaveBeenCalledTimes(2);
    expect(last()).toBe("reconnecting");
    src().onopen!();
    expect(last()).toBe("live");
  });

  it("duraklatma tüm zamanlayıcıları durdurur; arkadaki olaylar yok sayılır", () => {
    c.start();
    src().onopen!();
    src().emit("sales.changed");
    src().emit("sales.changed"); // sondaki çağrı planlandı
    const paused = src();
    c.pause();
    expect(vi.getTimerCount()).toBe(0);
    paused.emit("sales.changed");
    vi.advanceTimersByTime(2 * LIVE_TIMINGS.watchdogMs);
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it("dönüşteki çekme daraltmayı beklemez", () => {
    c.start();
    src().onopen!();
    src().emit("sales.changed");
    c.pause();
    c.resume();
    expect(deps.refetch).toHaveBeenCalledTimes(2);
  });

  it("3 başarısız açılış → 30 sn yoklama", () => {
    c.start();
    for (let i = 0; i < 3; i++) {
      src().fail();
      vi.runOnlyPendingTimers();
    }
    expect(last()).toBe("polling");
    const n = deps.refetch.mock.calls.length;
    vi.advanceTimersByTime(30_000);
    expect(deps.refetch.mock.calls.length).toBe(n + 1);
    vi.advanceTimersByTime(30_000);
    expect(deps.refetch.mock.calls.length).toBe(n + 2);
  });

  it("yoklamada her turda akış yeniden denenir; açılırsa canlı olur ve yoklama durur", () => {
    c.start();
    for (let i = 0; i < 3; i++) {
      src().fail();
      vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs * 4);
    }
    expect(last()).toBe("polling");
    const opens = deps.open.mock.calls.length;
    vi.advanceTimersByTime(LIVE_TIMINGS.pollMs);
    expect(deps.open.mock.calls.length).toBe(opens + 1);
    expect(last()).toBe("polling");
    const refetches = deps.refetch.mock.calls.length;
    src().onopen!();
    expect(last()).toBe("live");
    expect(deps.refetch.mock.calls.length).toBe(refetches + 1); // kaçanlar için bir kez
    vi.advanceTimersByTime(LIVE_TIMINGS.pollMs * 3);
    expect(deps.refetch.mock.calls.length).toBe(refetches + 1);
  });

  it("açılmış akış bir başarısızlık sonrası sayacı sıfırlar", () => {
    c.start();
    src().fail();
    vi.runOnlyPendingTimers();
    src().fail();
    vi.runOnlyPendingTimers();
    src().onopen!();
    src().fail();
    vi.runOnlyPendingTimers();
    src().fail();
    vi.runOnlyPendingTimers();
    expect(last()).toBe("reconnecting");
  });

  it("geçici hata (EventSource kendisi yeniden deniyor) yeniden bağlanıyor gösterir, kaynağı kapatmaz", () => {
    c.start();
    src().onopen!();
    src().readyState = 0;
    src().onerror!();
    expect(last()).toBe("reconnecting");
    expect(src().close).not.toHaveBeenCalled();
    expect(deps.open).toHaveBeenCalledTimes(1);
    src().onopen!();
    expect(last()).toBe("live");
    expect(deps.refetch).toHaveBeenCalledTimes(1);
  });

  it("çevrimdışı", () => {
    c.start();
    c.goOffline();
    expect(last()).toBe("offline");
    expect(src().close).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ağ yokken başlarsa açmaz; dönüşte ağ yoksa çevrimdışı kalır", () => {
    online = false;
    c.start();
    expect(deps.open).not.toHaveBeenCalled();
    expect(last()).toBe("offline");
    c.resume();
    expect(last()).toBe("offline");
    vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs);
    expect(deps.open).not.toHaveBeenCalled();
    online = true;
    c.resume();
    expect(last()).toBe("reconnecting");
    vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it("stop her şeyi temizler ve sonrasında hiçbir şey yapmaz", () => {
    c.start();
    src().onopen!();
    src().emit("sales.changed");
    src().emit("sales.changed");
    const s = src();
    c.stop();
    expect(s.close).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    s.emit("sales.changed");
    s.onopen?.();
    c.resume();
    c.goOffline();
    vi.advanceTimersByTime(10 * LIVE_TIMINGS.watchdogMs);
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    expect(deps.open).toHaveBeenCalledTimes(1);
    expect(last()).toBe("live");
  });

  it("yoklamada stop zamanlayıcı bırakmaz", () => {
    c.start();
    for (let i = 0; i < 3; i++) {
      src().fail();
      vi.runOnlyPendingTimers();
    }
    c.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
