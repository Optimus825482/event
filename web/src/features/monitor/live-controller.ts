import { REALTIME_EVENT_TYPES } from "@/features/realtime/events";

/**
 * OMS canlı bağlantı denetleyicisi: React'siz, zamanlayıcı mantığı. Akıştan gelen olaylar yalnızca "bir şey değişti"
 * sinyalidir; veri her zaman anlık görüntü yeniden çekilerek alınır (`deps.refetch`).
 *
 * iPhone dayanıklılığı: iOS arka plandaki sekmeyi askıya alır ve ölü bir `EventSource`'u açık gösterebilir. Bu yüzden
 * bekçi (`watchdogMs`) mesajsız geçen süreyi sayar, sayfa gizlenince akış kapatılır (`pause`) ve dönüşte hemen yeniden
 * çekilip kısa bir gecikmeyle yeniden açılır (`resume`). Akış kurulamıyorsa `pollMs` aralığıyla yoklamaya düşülür.
 */
export const LIVE_TIMINGS = { resumeDelayMs: 500, watchdogMs: 60_000, pollMs: 30_000, minRefetchGapMs: 2_000, maxOpenFailures: 3 } as const;

export type LiveStatus = "connecting" | "live" | "reconnecting" | "polling" | "offline";

export type SourceLike = {
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  readyState: number;
  addEventListener(type: string, listener: () => void): void;
  close(): void;
};

export type LiveDeps = { open(url: string): SourceLike; refetch(): void; onStatus(status: LiveStatus): void; isOnline(): boolean };

export type LiveController = { start(): void; pause(): void; resume(): void; goOffline(): void; stop(): void };

/** `EventSource.CLOSED`: sunucu bağlantıyı reddetti, tarayıcı kendisi yeniden denemeyecek. */
const CLOSED = 2;
/** Sunucunun kalp atışı olayı (`HEARTBEAT_FRAME`): yalnızca bekçiyi sıfırlar. */
const HEARTBEAT_EVENT = "ping";
/** Sunucu kaçan olayları telafi etmek için gönderir; iş olayı gibi yeniden çekme sinyalidir. */
const RESYNC_EVENT = "resync";

type Mode = "idle" | "running" | "paused" | "offline" | "stopped";
type Timer = ReturnType<typeof setTimeout>;

export function createLiveController(eventId: string, deps: LiveDeps): LiveController {
  const url = `/api/events/${encodeURIComponent(eventId)}/stream`;
  let mode: Mode = "idle";
  let status: LiveStatus | null = null;
  let source: SourceLike | null = null;
  /** Geçerli kaynak şu an açık mı (`onopen` geldi, ardından hata gelmedi). Açılmadan susan kaynak başarısızlıktır. */
  let sourceOpen = false;
  let failures = 0;
  let polling = false;
  /** Bağlantı koptuktan sonra açılınca kaçan olaylar için bir kez yeniden çekilir. */
  let resyncOnOpen = false;
  let lastRefetchAt = Number.NEGATIVE_INFINITY;
  let watchdogTimer: Timer | null = null;
  let reopenTimer: Timer | null = null;
  let trailingTimer: Timer | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  const setStatus = (next: LiveStatus) => {
    if (next === status) return;
    status = next;
    deps.onStatus(next);
  };

  const clearTimers = () => {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    if (reopenTimer) clearTimeout(reopenTimer);
    if (trailingTimer) clearTimeout(trailingTimer);
    if (pollTimer) clearInterval(pollTimer);
    watchdogTimer = reopenTimer = trailingTimer = pollTimer = null;
  };

  const closeSource = () => {
    const current = source;
    source = null;
    sourceOpen = false;
    current?.close();
  };

  const refetchNow = () => {
    if (trailingTimer) clearTimeout(trailingTimer);
    trailingTimer = null;
    lastRefetchAt = Date.now();
    deps.refetch();
  };

  /** Daraltılmış yeniden çekme: aralık dolmuşsa hemen, değilse aralık sonunda tek bir sondaki çağrı. */
  const signal = () => {
    if (mode !== "running" || trailingTimer) return;
    const wait = lastRefetchAt + LIVE_TIMINGS.minRefetchGapMs - Date.now();
    if (wait <= 0) refetchNow();
    else trailingTimer = setTimeout(refetchNow, wait);
  };

  const armWatchdog = () => {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    watchdogTimer = setTimeout(onSilence, LIVE_TIMINGS.watchdogMs);
  };

  function onSilence() {
    watchdogTimer = null;
    if (mode !== "running") return;
    // CONNECTING'de takılan ya da tarayıcının kendi yeniden denemesi hiç dönmeyen akış: kurulamamış sayılır ve
    // `maxOpenFailures` sonunda yoklamaya düşülür. Açık ama sessiz akış (iOS'ta ölü) hemen yeniden açılır.
    if (!sourceOpen) {
      onFailure();
      return;
    }
    resyncOnOpen = true;
    setStatus("reconnecting");
    open();
  }

  function onFailure() {
    closeSource();
    if (watchdogTimer) clearTimeout(watchdogTimer);
    watchdogTimer = null;
    resyncOnOpen = true;
    failures += 1;
    if (polling) return; // Bir sonraki yoklama turu yeniden dener.
    if (failures >= LIVE_TIMINGS.maxOpenFailures) {
      startPolling();
      return;
    }
    setStatus("reconnecting");
    // Akış yokken ekrandaki veri bayatlar; ayrıca süresi dolmuş oturum (401) hemen fark edilir.
    refetchNow();
    reopenTimer = setTimeout(() => {
      reopenTimer = null;
      open();
    }, LIVE_TIMINGS.resumeDelayMs * 2 ** (failures - 1));
  }

  function startPolling() {
    polling = true;
    setStatus("polling");
    refetchNow();
    pollTimer = setInterval(() => {
      if (mode !== "running") return;
      refetchNow();
      if (deps.isOnline()) open();
    }, LIVE_TIMINGS.pollMs);
  }

  function open() {
    closeSource();
    let current: SourceLike;
    try {
      current = deps.open(url);
    } catch {
      // Akış hiç kurulamaz (ör. EventSource yok): denemeye gerek yok, doğrudan yoklama.
      failures = Math.max(failures, LIVE_TIMINGS.maxOpenFailures - 1);
      onFailure();
      return;
    }
    source = current;
    const isCurrent = () => mode === "running" && source === current;

    current.onopen = () => {
      if (!isCurrent()) return;
      sourceOpen = true;
      failures = 0;
      if (polling) {
        polling = false;
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = null;
      }
      // Durum "live"a geçmeden önce çekilir: gösterge bu çekme tamamlanana dek canlı demez.
      if (resyncOnOpen) {
        resyncOnOpen = false;
        refetchNow();
      }
      setStatus("live");
      armWatchdog();
    };
    current.onerror = () => {
      if (!isCurrent()) return;
      if (current.readyState === CLOSED) {
        onFailure();
        return;
      }
      // Tarayıcı kendisi yeniden bağlanıyor; bekçi sürmeye devam eder ve dönmezse başarısızlık sayar.
      sourceOpen = false;
      resyncOnOpen = true;
      if (!polling) setStatus("reconnecting");
    };
    const onMessage = () => {
      if (!isCurrent()) return;
      armWatchdog();
      signal();
    };
    for (const type of REALTIME_EVENT_TYPES) current.addEventListener(type, onMessage);
    current.addEventListener(RESYNC_EVENT, onMessage);
    current.addEventListener(HEARTBEAT_EVENT, () => {
      if (isCurrent()) armWatchdog();
    });
    // Yoklamada askıda kalan açılışı bir sonraki tur yeniler; bekçi yalnızca normal akışı korur.
    if (!polling) armWatchdog();
  }

  /** Her şeyi durdurur ve kaynağı kapatır; `mode` çağıranca belirlenir. */
  const halt = () => {
    clearTimers();
    closeSource();
    polling = false;
    failures = 0;
  };

  const goOffline = () => {
    if (mode === "stopped") return;
    halt();
    mode = "offline";
    setStatus("offline");
  };

  return {
    start() {
      if (mode === "stopped") return;
      halt();
      if (!deps.isOnline()) {
        goOffline();
        return;
      }
      mode = "running";
      // Akış abone olmadan önce çekilen görüntü canlı sayılmaz: her açılış, "live"dan önce bir kez çeker.
      resyncOnOpen = true;
      setStatus("connecting");
      open();
    },
    pause() {
      if (mode === "stopped") return;
      halt();
      mode = "paused";
      // Askıdaki (ör. bfcache'teki) sayfa donmuş bir "Canlı" boyamasın.
      setStatus("reconnecting");
    },
    resume() {
      if (mode === "stopped") return;
      halt();
      if (!deps.isOnline()) {
        goOffline();
        return;
      }
      mode = "running";
      resyncOnOpen = true;
      // Önce durum, sonra çekme: gösterge bu taze anlık görüntü gelene dek canlı demez.
      setStatus("reconnecting");
      refetchNow();
      reopenTimer = setTimeout(() => {
        reopenTimer = null;
        open();
      }, LIVE_TIMINGS.resumeDelayMs);
    },
    goOffline,
    stop() {
      halt();
      mode = "stopped";
    },
  };
}
