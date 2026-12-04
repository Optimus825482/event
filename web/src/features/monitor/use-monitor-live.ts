"use client";

import { useEffect, useRef, useState } from "react";
import { createLiveController, type LiveStatus, type SourceLike } from "./live-controller";

export type MonitorLiveOptions = {
  /** `false` iken akış açılmaz ve her şey durur (ör. 401/404 sonrası); durum `offline` döner. */
  enabled?: boolean;
  /** Son başarılı anlık görüntünün alındığı an (ms, ör. TanStack `dataUpdatedAt`). */
  lastFetchedAt?: number;
};

type LiveState = { eventId: string; status: LiveStatus; staleSince: number };

const INITIAL: Omit<LiveState, "eventId"> = { status: "connecting", staleSince: 0 };

/**
 * Etkinliğin canlı bağlantısını sayfa yaşam döngüsüne bağlar: gizlenince/`pagehide` → duraklat; görünür olunca,
 * bfcache'ten dönüşte (`pageshow` + `persisted`) ve `online` → hemen çek + yeniden bağlan (sayfa gizliyse hiçbir
 * şey açılmaz); `offline` → çevrimdışı. Tarayıcıda `EventSource` yoksa denetleyici yoklamaya düşer.
 *
 * "Canlı" yalnızca akış açıkken VE canlı olmayan durumda istenen son çekmeden sonra alınmış bir anlık görüntü varken
 * döner (denetleyici her açılışta "live"dan önce bir kez çeker); aksi halde "reconnecting". Eski veri canlı gösterilmez.
 */
export function useMonitorLive(eventId: string, refetch: () => void, options: MonitorLiveOptions = {}): LiveStatus {
  const { enabled = true, lastFetchedAt = 0 } = options;
  const [state, setState] = useState<LiveState>({ eventId, ...INITIAL });
  const refetchRef = useRef(refetch);

  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    if (!enabled) return;
    let current: LiveStatus | null = null;
    const controller = createLiveController(eventId, {
      open: (url) => {
        if (typeof EventSource === "undefined") throw new Error("EventSource desteklenmiyor");
        // EventSource'un olay işleyicileri olay nesnesi alır; denetleyici onları argümansız kullanır (çalışma anında uyumlu).
        return new EventSource(url, { withCredentials: true }) as unknown as SourceLike;
      },
      refetch: () => {
        // Canlı değilken istenen çekme, bağlantının ihtiyaç duyduğu taze veridir: gelene dek canlı denmez.
        if (current !== "live") setState((prev) => ({ ...prev, eventId, staleSince: Date.now() }));
        refetchRef.current();
      },
      onStatus: (status) => {
        current = status;
        setState((prev) => ({
          eventId,
          status,
          staleSince: status === "live" && prev.eventId === eventId ? prev.staleSince : Date.now(),
        }));
      },
      isOnline: () => navigator.onLine,
    });

    const hidden = () => document.visibilityState === "hidden";
    const onVisibility = () => (hidden() ? controller.pause() : controller.resume());
    const onPageShow = (event: PageTransitionEvent) => {
      // İlk yüklemedeki pageshow gereksiz bir yeniden açılış ve ikinci çekme olurdu; yalnızca bfcache dönüşü.
      if (event.persisted && !hidden()) controller.resume();
    };
    const onOnline = () => {
      if (!hidden()) controller.resume();
    };
    const onPause = () => controller.pause();
    const onOffline = () => controller.goOffline();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("pagehide", onPause);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    controller.start();
    if (hidden()) controller.pause();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("pagehide", onPause);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      controller.stop();
    };
  }, [eventId, enabled]);

  if (!enabled) return "offline";
  // Etkinlik değişti ama yeni denetleyici henüz durum yaymadı: öncekinin durumu taşınmaz.
  const { status, staleSince } = state.eventId === eventId ? state : INITIAL;
  if (status === "live" && lastFetchedAt < staleSince) return "reconnecting";
  return status;
}
