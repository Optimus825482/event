"use client";

import { useQuery } from "@tanstack/react-query";
import { ActionButton } from "@/components/ui/actions";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { realtimeKeys } from "@/features/realtime/keys";
import { recentCheckInsAction } from "../actions";
import { unwrap } from "./use-check-in";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const timeFormat = new Intl.DateTimeFormat("tr-TR", {
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

/** Geçmiş sekmesi: son girişler (en yeni önce); canlı olaylarla yenilenir. */
export function HistoryPanel({ eventId }: { eventId: string }) {
  const recent = useQuery({
    queryKey: [...realtimeKeys.checkIns(eventId), "recent"],
    queryFn: async () => unwrap(await recentCheckInsAction({ eventId })),
  });
  const rows = recent.data ?? [];
  return (
    <>
      <SimpleDataTable
        label="Son girişler"
        toolbar={
          <DataTableToolbar
            title="Son girişler"
            icon={<ENTITY_ICONS.checkIn />}
            count={rows.length}
          />
        }
        minWidth={420}
        rows={rows}
        rowKey="id"
        columns={[
          { key: "guest", header: "Misafir", cell: (r) => r.guestName },
          { key: "table", header: "Masa", cell: (r) => r.tableLabel },
          {
            key: "count",
            header: "Kişi",
            numeric: true,
            hideBelow: "sm",
            cell: (r) => r.guestCount,
          },
          {
            key: "time",
            header: "Saat",
            numeric: true,
            muted: true,
            cell: (r) =>
              r.checkedInAt ? timeFormat.format(new Date(r.checkedInAt)) : "",
          },
        ]}
        actionsLabel="Plan"
        actions={(r) => (
          <ActionButton
            action="view"
            size="sm"
            href={`/check-in/${eventId}/plan?masa=${encodeURIComponent(r.tableLabel)}`}
            aria-label={`${r.guestName} masasını planda göster`}
          >
            Plan
          </ActionButton>
        )}
        empty={{
          title: "Henüz giriş yapan yok.",
          icon: <ENTITY_ICONS.checkIn />,
        }}
      />
    </>
  );
}
