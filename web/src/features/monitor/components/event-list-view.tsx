"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/layout/empty-state";
import { fetchOmsJson, loginUrlFor, OmsAuthError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import type { MonitorEventGroup, MonitorEventGroups } from "../event-list";
import { monitorKeys } from "../keys";
import { EventCard } from "./event-card";

const GROUPS: { key: MonitorEventGroup; title: string; small?: boolean }[] = [
  { key: "live", title: "Şu an canlı" },
  { key: "upcoming", title: "Yaklaşan" },
  { key: "completed", title: "Tamamlanan" },
  { key: "cancelled", title: "İptal edilenler", small: true },
];

const GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3";

/** Etkinlik listesi: istemcide `/api/oms/events`'ten 30 sn'de bir yenilenir; oturum biterse girişe gider. */
export function EventListView() {
  const query = useQuery({
    queryKey: monitorKeys.events(),
    queryFn: () => fetchOmsJson<{ groups: MonitorEventGroups }>(`${OMS_API_PATH}/events`).then((r) => r.groups),
    refetchInterval: 30_000,
  });

  const authError = query.error instanceof OmsAuthError;
  useEffect(() => {
    if (authError) window.location.assign(loginUrlFor(window.location.pathname));
  }, [authError]);

  if (query.isPending || authError) {
    return (
      <div className="lg:col-span-12">
        <p role="status" className="sr-only">
          Etkinlikler yükleniyor
        </p>
        <div aria-hidden="true" className={GRID}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="lg:col-span-12">
        <EmptyState
          title="Etkinlikler alınamadı"
          description={query.error.message}
          action={
            <Button variant="neutral" onClick={() => void query.refetch()} disabled={query.isFetching}>
              Yeniden dene
            </Button>
          }
        />
      </div>
    );
  }

  const groups = query.data;
  const visible = GROUPS.filter((g) => groups[g.key].length > 0);
  if (visible.length === 0) {
    return (
      <div className="lg:col-span-12">
        <EmptyState title="Henüz etkinlik yok" />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:col-span-12">
      {visible.map((g) => (
        <section key={g.key} aria-labelledby={`oms-group-${g.key}`}>
          <h2
            id={`oms-group-${g.key}`}
            className={g.small ? "mb-2 text-sm font-medium text-muted-foreground" : "mb-3 text-lg font-semibold text-white"}
          >
            {g.title}
            <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{groups[g.key].length}</span>
          </h2>
          <div className={GRID}>
            {groups[g.key].map((card) => (
              <EventCard key={card.id} card={card} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
