"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import { monitorKeys } from "../keys";
import { LIVE_TIMINGS, type LiveStatus } from "../live-controller";
import type { EventMonitor } from "../snapshot";
import { useMonitorLive } from "../use-monitor-live";

export type EventMonitorValue = {
  monitor: EventMonitor | undefined;
  status: LiveStatus;
  /** Son başarılı anlık görüntünün sunucu zamanı (`generatedAt`, ISO). */
  lastUpdatedAt: string | null;
  isError: boolean;
  /** Etkinlik yok, demo ya da kimlik geçersiz (404): canlı güncelleme durdu. */
  notFound: boolean;
  refresh: () => void;
};

const EventMonitorContext = createContext<EventMonitorValue | null>(null);

/** Yeniden denemenin anlamsız olduğu yanıtlar: oturum yok (401) ya da etkinlik bulunamadı (404). */
function isTerminal(error: unknown): boolean {
  return error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 404);
}

/**
 * Etkinliğin anlık görüntüsünü (`/api/oms/events/<id>/snapshot`) bir kez çeker ve canlı akışın sinyalleriyle tazeler.
 * 401 → canlı bağlantı durur ve tek bir giriş yönlendirmesi yapılır; 404 → canlı bağlantı durur, "bulunamadı" gösterilir.
 */
export function MonitorEventProvider({ eventId, children }: { eventId: string; children: ReactNode }) {
  const queryClient = useQueryClient();
  const queryKey = monitorKeys.snapshot(eventId);
  const query = useQuery({
    queryKey,
    queryFn: () => fetchOmsJson<EventMonitor>(`${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/snapshot`),
    // Önbellekteki eski görüntü canlı sayılmasın diye her açılışta tazelenir.
    refetchOnMount: "always",
    retry: (failureCount, error) => !isTerminal(error) && failureCount < 1,
    // Çekme başarısız kaldıysa (akış açık olsa da) yoklama aralığıyla yeniden denenir; 401/404'te denenmez.
    refetchInterval: (q) => (q.state.status === "error" && !isTerminal(q.state.error) ? LIVE_TIMINGS.pollMs : false),
  });

  const authError = query.error instanceof OmsAuthError;
  const notFound = query.error instanceof OmsHttpError && query.error.status === 404;

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: monitorKeys.snapshot(eventId) });
  }, [queryClient, eventId]);

  const liveStatus = useMonitorLive(eventId, refresh, { enabled: !authError && !notFound, lastFetchedAt: query.dataUpdatedAt });
  // Son çekme başarısızsa ekrandaki veri eskidir: bağlantı açık olsa da canlı denmez, son güncelleme saati gösterilir.
  const status: LiveStatus = liveStatus === "live" && query.isError ? "polling" : liveStatus;

  useEffect(() => {
    if (authError) window.location.assign(loginUrlFor(window.location.pathname));
  }, [authError]);

  const monitor = query.data;
  const isError = query.isError;
  const value = useMemo<EventMonitorValue>(
    () => ({ monitor, status, lastUpdatedAt: monitor?.generatedAt ?? null, isError, notFound, refresh }),
    [monitor, status, isError, notFound, refresh],
  );

  if (notFound) {
    return <EmptyState title="Etkinlik bulunamadı" description="Etkinlik kaldırılmış ya da adres hatalı olabilir." />;
  }
  return <EventMonitorContext.Provider value={value}>{children}</EventMonitorContext.Provider>;
}

/** Ekranların anlık görüntüyü ve canlı durumu okuduğu kanca; `MonitorEventProvider` altında kullanılır. */
export function useEventMonitor(): EventMonitorValue {
  const value = useContext(EventMonitorContext);
  if (!value) throw new Error("useEventMonitor, MonitorEventProvider altında kullanılmalıdır");
  return value;
}
