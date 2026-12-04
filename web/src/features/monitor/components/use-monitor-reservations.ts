"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { fetchOmsJson, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import { monitorKeys } from "../keys";
import type { MonitorReservations } from "../reservations-model";

/** Canlı güncellemeler rezervasyon listesini en çok bu sıklıkta yeniler; "Yenile / Yeniden dene" anında çeker. */
export const RESERVATIONS_REFETCH_MS = 60_000;

export type ReservationsQuery = {
  data: MonitorReservations | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  retry: () => void;
};

/**
 * Salon rezervasyonları (`/api/oms/events/<id>/reservations`). Canlı anlık görüntü her yenilendiğinde (`lastUpdatedAt`)
 * en çok 60 saniyede bir arka planda tazelenir; bekleyen tek bir zamanlayıcı vardır.
 */
export function useMonitorReservations(eventId: string, lastUpdatedAt: string | null): ReservationsQuery {
  const query = useQuery({
    queryKey: monitorKeys.reservations(eventId),
    queryFn: () => fetchOmsJson<MonitorReservations>(`${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/reservations`),
    refetchOnMount: "always",
    retry: (count, error) => !(error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 404)) && count < 1,
  });
  const { refetch, dataUpdatedAt } = query;
  const lastFetchAt = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seen = useRef(lastUpdatedAt);

  // Açılışta tohumlanır: ilk getirme sürerken gelen ilk anlık görüntü tiki yinelenen bir istek atmaz.
  useEffect(() => {
    lastFetchAt.current = Math.max(lastFetchAt.current, Date.now());
  }, []);

  useEffect(() => {
    lastFetchAt.current = Math.max(lastFetchAt.current, dataUpdatedAt);
  }, [dataUpdatedAt]);

  const fetchNow = useCallback(() => {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }
    lastFetchAt.current = Date.now();
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (seen.current === lastUpdatedAt) return;
    seen.current = lastUpdatedAt;
    const wait = RESERVATIONS_REFETCH_MS - (Date.now() - lastFetchAt.current);
    if (wait <= 0) return fetchNow();
    if (pending.current === null) {
      pending.current = setTimeout(() => {
        pending.current = null;
        fetchNow();
      }, wait);
    }
  }, [lastUpdatedAt, fetchNow]);

  useEffect(
    () => () => {
      if (pending.current !== null) clearTimeout(pending.current);
    },
    [],
  );

  return { data: query.data, isPending: query.isPending, isError: query.isError, isFetching: query.isFetching, retry: fetchNow };
}
