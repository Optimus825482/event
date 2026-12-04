"use client";

import { useEffect, useRef, useState } from "react";
import { createLiveController, type LiveStatus, type SourceLike } from "./live-controller";

export type MonitorLiveOptions = {
  /** `false` iken akış açılmaz ve her şey durur (ör. 401/404 sonrası); durum `offline` döner. */
  enabled?: boolean;
  /** Son başarılı anlık görüntünün alındığı an (ms, ör. TanStack `dataUpdatedAt`). */
  lastFetchedAt?: number;
};

type LiveState = { status: LiveStatus; staleSince: number };

/**
 * Etkinliğin canlı bağlantısını sayfa yaşam döngüsüne bağlar: gizlenince/`pagehide` → duraklat, görünür olunca,
 * `pageshow` ve `online` → hemen çek + yeniden bağlan, `offline` → çevrimdışı.
 *
 * "Canlı" yalnızca akış açıkken VE bağlantı koptuktan (ya da kopukken istenen son çekmeden) sonra alınmış bir anlık
 * görüntü varken döner; aksi halde "reconnecting". Eski veri asla canlı gösterilmez.
 */
export function useMonitorLive(eventId: string, refetch: () => void, options: MonitorLiveOptions = {}): LiveStatus {
  const { enabled = true, lastFetchedAt = 0 } = options;
  const [state, setState] = useState<LiveState>({ status: "connecting", staleSince: 0 });
  const refetchRef = useRef(refetch);

  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    let current: LiveStatus | null = null;
    const controller = createLiveController(eventId, {
      // EventSource'un olay işleyicileri olay nesnesi alır; denetleyici onları argümansız kullanır (çalışma anında uyumlu).
      open: (url) => new EventSource(url, { withCredentials: true }) as unknown as SourceLike,
      refetch: () => {
        // Canlı değilken istenen çekme, bağlantının ihtiyaç duyduğu taze veridir: gelene dek canlı denmez.
        if (current !== "live") setState((prev) => ({ ...prev, staleSince: Date.now() }));
        refetchRef.current();
      },
      onStatus: (status) => {
        current = status;
        setState((prev) => ({ status, staleSince: status === "live" ? prev.staleSince : Date.now() }));
      },
      isOnline: () => navigator.onLine,
    });

    const onVisibility = () => (document.visibilityState === "hidden" ? controller.pause() : controller.resume());
    const onResume = () => controller.resume();
    const onPause = () => controller.pause();
    const onOffline = () => controller.goOffline();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("pagehide", onPause);
    window.addEventListener("online", onResume);
    window.addEventListener("offline", onOffline);

    controller.start();
    if (document.visibilityState === "hidden") controller.pause();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("pagehide", onPause);
      window.removeEventListener("online", onResume);
      window.removeEventListener("offline", onOffline);
      controller.stop();
    };
  }, [eventId, enabled]);

  if (!enabled) return "offline";
  if (state.status === "live" && lastFetchedAt < state.staleSince) return "reconnecting";
  return state.status;
}
