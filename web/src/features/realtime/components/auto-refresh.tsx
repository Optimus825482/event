"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { REALTIME_EVENT_TYPES } from "../events";

/** Görünür sekmede yoklama aralığı. */
export const AUTO_REFRESH_MS = 20_000;
/** SSE olay yağmurunu tek yenilemeye indirir. */
const REFRESH_DEBOUNCE_MS = 250;

type AutoRefreshProps = {
  /**
   * Etkinlik kimliği verilirse yoklama yerine etkinliğin SSE akışı dinlenir
   * (`/api/events/[eventId]/stream`). Verilmezse tüm etkinlikleri kapsayan genel
   * bir kanal olmadığından 20 sn'de bir yoklanır.
   */
  eventId?: string;
};

/**
 * Görünür sekmede sunucu bileşenlerini `router.refresh()` ile tazeler; sekme
 * arka plana geçince çalışmayı durdurur. Görünmez çıktı üretmez.
 */
export function AutoRefresh({ eventId }: AutoRefreshProps) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;
    let running = false;
    let disconnected = false;

    const visible = () => document.visibilityState === "visible";

    const refresh = () => {
      if (visible()) router.refresh();
    };

    const scheduleRefresh = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = undefined;
        refresh();
      }, REFRESH_DEBOUNCE_MS);
    };

    const start = () => {
      if (running) return;
      running = true;
      if (!eventId) {
        timer = setInterval(refresh, AUTO_REFRESH_MS);
        return;
      }
      const es = new EventSource(`/api/events/${encodeURIComponent(eventId)}/stream`, { withCredentials: true });
      source = es;
      // Bağlantı koptuysa kaçan olayları açılışta bir kez tazeleyerek yakala.
      es.onopen = () => {
        if (!disconnected) return;
        disconnected = false;
        refresh();
      };
      es.onerror = () => {
        disconnected = true;
      };
      for (const type of REALTIME_EVENT_TYPES) es.addEventListener(type, scheduleRefresh);
      es.addEventListener("resync", scheduleRefresh);
    };

    const stop = () => {
      if (!running) return;
      running = false;
      if (timer) clearInterval(timer);
      if (debounce) clearTimeout(debounce);
      timer = undefined;
      debounce = undefined;
      source?.close();
      source = null;
      disconnected = false;
    };

    const onVisibilityChange = () => {
      if (!visible()) {
        stop();
        return;
      }
      start();
      refresh(); // Arka planda kaçan değişiklikleri yakala.
    };

    if (visible()) start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stop();
    };
  }, [eventId, router]);

  return null;
}
