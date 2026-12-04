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
let openThrows: boolean;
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
const refetches = () => deps.refetch.mock.calls.length;
/** "live" yayınından önce en az bir yeniden çekme istendi mi (çağrı sırasına göre). */
function refetchedBeforeLastLive(since: number) {
  const liveOrder = deps.onStatus.mock.invocationCallOrder.filter((_, i) => deps.onStatus.mock.calls[i]![0] === "live").at(-1)!;
  return deps.refetch.mock.invocationCallOrder.some((order) => order > since && order < liveOrder);
}
const lastOrder = () => Math.max(0, ...deps.onStatus.mock.invocationCallOrder, ...deps.refetch.mock.invocationCallOrder, ...deps.open.mock.invocationCallOrder);

beforeEach(() => {
  vi.useFakeTimers();
  sources = [];
  online = true;
  openThrows = false;
  deps = {
    open: vi.fn((url: string) => {
      if (openThrows) throw new Error("EventSource yok");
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

/** Başlatır ve ilk akışı açar (açılıştaki eşitleme çekmesi dahil). */
function startLive() {
  c.start();
  src().onopen!();
}

describe("createLiveController", () => {
  it("açılış: akış açılınca canlıdan ÖNCE bir kez çeker (abonelikten önceki görüntü canlı sayılmaz)", () => {
    c.start();
    expect(deps.open).toHaveBeenCalledWith("/api/events/E/stream");
    expect(last()).toBe("connecting");
    expect(deps.refetch).not.toHaveBeenCalled();
    const before = lastOrder();
    src().onopen!();
    expect(last()).toBe("live");
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    expect(refetchedBeforeLastLive(before)).toBe(true);
  });

  it("sinyaller 2 sn'de bir birleşir", () => {
    startLive(); // açılış çekmesi: 1
    src().emit("finance.changed");
    src().emit("sales.changed");
    vi.advanceTimersByTime(500);
    src().emit("stage.changed");
    expect(deps.refetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_500);
    expect(deps.refetch).toHaveBeenCalledTimes(2);
  });

  it("patlamanın son olayı kaybolmaz; aralık sonrası ilk sinyal hemen çeker", () => {
    startLive();
    vi.advanceTimersByTime(5_000);
    const base = refetches();
    for (let t = 0; t < 1_900; t += 100) {
      src().emit("sales.changed");
      vi.advanceTimersByTime(100);
    }
    expect(refetches()).toBe(base + 1);
    vi.advanceTimersByTime(100);
    expect(refetches()).toBe(base + 2);
    vi.advanceTimersByTime(10_000);
    expect(refetches()).toBe(base + 2);
    src().emit("order.paid");
    expect(refetches()).toBe(base + 3);
  });

  it("her iş olayı türü ve resync yeniden çekme sinyalidir; ping değildir", () => {
    startLive();
    for (const type of [...REALTIME_EVENT_TYPES, "resync"]) {
      vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
      const before = refetches();
      src().emit(type);
      vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
      expect(refetches(), type).toBe(before + 1);
    }
    const before = refetches();
    src().emit("ping");
    vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
    expect(refetches()).toBe(before);
  });

  it("ping bekçiyi sıfırlar, sessizlik yeniden bağlar", () => {
    startLive();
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
    startLive();
    vi.advanceTimersByTime(59_000);
    src().emit("sales.changed");
    vi.advanceTimersByTime(59_000);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it("bekçi kopmasından sonra açılış kaçan olaylar için canlıdan önce çeker", () => {
    startLive();
    vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs);
    expect(last()).toBe("reconnecting");
    expect(refetches()).toBe(1);
    const before = lastOrder();
    src().onopen!();
    expect(refetches()).toBe(2);
    expect(last()).toBe("live");
    expect(refetchedBeforeLastLive(before)).toBe(true);
  });

  it("kapanan eski kaynağın olayları yok sayılır", () => {
    startLive();
    const old = src();
    vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs);
    old.emit("sales.changed");
    old.onopen?.();
    vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
    expect(refetches()).toBe(1);
    expect(last()).toBe("reconnecting");
  });

  it("arka plandan dönüş: hemen çek, 500 ms sonra aç, açılışta yeniden çekmeden canlı değil", () => {
    startLive();
    c.pause();
    expect(src().close).toHaveBeenCalled();
    vi.advanceTimersByTime(3 * 60 * 60_000);
    const base = refetches();
    c.resume();
    expect(refetches()).toBe(base + 1);
    expect(last()).toBe("reconnecting");
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(499);
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(deps.open).toHaveBeenCalledTimes(2);
    expect(last()).toBe("reconnecting");
    const before = lastOrder();
    src().onopen!();
    expect(last()).toBe("live");
    expect(refetches()).toBe(base + 2);
    expect(refetchedBeforeLastLive(before)).toBe(true);
  });

  it("duraklatma canlı olmayan durum yayar, tüm zamanlayıcıları durdurur; arkadaki olaylar yok sayılır", () => {
    startLive();
    src().emit("sales.changed"); // sondaki çağrı planlandı (açılış çekmesine 2 sn yok)
    const paused = src();
    c.pause();
    expect(last()).toBe("reconnecting");
    expect(vi.getTimerCount()).toBe(0);
    paused.emit("sales.changed");
    vi.advanceTimersByTime(2 * LIVE_TIMINGS.watchdogMs);
    expect(refetches()).toBe(1);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it("dönüşteki çekme daraltmayı beklemez", () => {
    startLive();
    c.pause();
    c.resume();
    expect(refetches()).toBe(2);
  });

  it("3 başarısız açılış → yoklama: girerken ve her başarısızlıkta hemen çeker, sonra 30 sn'de bir", () => {
    c.start();
    for (let i = 0; i < 3; i++) {
      const before = refetches();
      src().fail();
      expect(refetches(), `başarısızlık ${i + 1}`).toBe(before + 1);
      vi.runOnlyPendingTimers();
    }
    expect(last()).toBe("polling");
    const n = refetches();
    vi.advanceTimersByTime(30_000);
    expect(refetches()).toBe(n + 1);
    vi.advanceTimersByTime(30_000);
    expect(refetches()).toBe(n + 2);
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
    const base = refetches();
    src().onopen!();
    expect(last()).toBe("live");
    expect(refetches()).toBe(base + 1); // kaçanlar için bir kez
    vi.advanceTimersByTime(LIVE_TIMINGS.pollMs * 3);
    expect(refetches()).toBe(base + 1);
  });

  it("hiç açılmayan (CONNECTING'de takılan) akış başarısızlık sayılır ve yoklamaya düşer", () => {
    c.start();
    for (let i = 0; i < LIVE_TIMINGS.maxOpenFailures; i++) {
      vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs);
      if (i < LIVE_TIMINGS.maxOpenFailures - 1) {
        expect(last()).toBe("reconnecting");
        vi.advanceTimersByTime(LIVE_TIMINGS.resumeDelayMs * 4);
      }
    }
    expect(last()).toBe("polling");
    expect(sources.every((s) => s.onopen && s.close.mock.calls.length > 0)).toBe(true);
    const n = refetches();
    expect(n).toBeGreaterThan(0);
    vi.advanceTimersByTime(LIVE_TIMINGS.pollMs);
    expect(refetches()).toBe(n + 1);
  });

  it("tarayıcının kendi yeniden denemesi (readyState 0) hiç dönmezse de yoklamaya düşer", () => {
    startLive();
    src().readyState = 0;
    src().onerror!();
    expect(last()).toBe("reconnecting");
    for (let i = 0; i < LIVE_TIMINGS.maxOpenFailures; i++) {
      vi.advanceTimersByTime(LIVE_TIMINGS.watchdogMs + LIVE_TIMINGS.resumeDelayMs * 4);
    }
    expect(last()).toBe("polling");
  });

  it("açılmış akış başarısızlık sayacını sıfırlar", () => {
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
    startLive();
    src().readyState = 0;
    src().onerror!();
    expect(last()).toBe("reconnecting");
    expect(src().close).not.toHaveBeenCalled();
    expect(deps.open).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LIVE_TIMINGS.minRefetchGapMs);
    src().onopen!();
    expect(last()).toBe("live");
    expect(refetches()).toBe(2);
  });

  it("akış açılamıyorsa (EventSource yok) hemen yoklamaya düşer ve çeker", () => {
    openThrows = true;
    c.start();
    expect(last()).toBe("polling");
    expect(refetches()).toBe(1);
    vi.advanceTimersByTime(LIVE_TIMINGS.pollMs);
    expect(refetches()).toBe(2);
    expect(last()).toBe("polling");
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
    startLive();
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
    expect(refetches()).toBe(1);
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
