"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { realtimeKeys } from "@/features/realtime/keys";
import { useEventStream } from "@/features/realtime/use-event-stream";
import { DEMO_NOTICE } from "@/features/sales-api/contract";
import { cn, formatDate } from "@/lib/utils";
import { ordersOverviewAction } from "../actions";
import { formatPnr } from "../pnr";
import type { OrderListRow, OrdersOverview } from "../queries";
import { formatMoney } from "../view-model";
import { DemoBadge, DemoNotice, OrderStatusBadge } from "./badges";
import { OccupancyList } from "./occupancy-list";

const linkClass =
  "inline-flex min-h-11 items-center font-mono font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function OrdersTable({ eventId, rows }: { eventId: string; rows: OrderListRow[] }) {
  return (
    <DataTable
      label="Siparişler"
      toolbar={<DataTableToolbar title="Siparişler" icon={<SECTION_ICONS.orders />} count={rows.length} />}
      minWidth={860}
      stickyFirst
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>PNR</DataTableHead>
          <DataTableHead>Alıcı</DataTableHead>
          <DataTableHead hideBelow="md">Masalar</DataTableHead>
          <DataTableHead numeric>Adet</DataTableHead>
          <DataTableHead numeric>Tutar</DataTableHead>
          <DataTableHead>Durum</DataTableHead>
          <DataTableHead hideBelow="md">E-bilet</DataTableHead>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {rows.length === 0 ? (
          <DataTableEmpty colSpan={7} title="Henüz sipariş yok" />
        ) : (
          rows.map((row) => (
            <DataTableRow key={row.orderId} className="align-top">
              <DataTableCell primary>
                <Link href={`/events/${eventId}/orders/${row.orderId}`} className={linkClass}>
                  {row.pnr ? formatPnr(row.pnr) : "Ayrıntı"}
                </Link>
                {row.isDemo ? <DemoNotice text={DEMO_NOTICE} className="mt-1 max-w-[16rem] px-2 py-1 text-xs" /> : null}
              </DataTableCell>
              <DataTableCell>
                {row.buyerName ?? <span className="text-muted-foreground">—</span>}
                {row.buyerEmail ? <p className="text-xs text-muted-foreground">{row.buyerEmail}</p> : null}
              </DataTableCell>
              <DataTableCell hideBelow="md">{row.tableLabels.join(", ") || "—"}</DataTableCell>
              <DataTableCell numeric>{row.seatCount}</DataTableCell>
              <DataTableCell numeric>{formatMoney(row.total, row.currency)}</DataTableCell>
              <DataTableCell>
                <div className="flex flex-wrap items-center gap-1">
                  <OrderStatusBadge status={row.status} />
                  {row.isDemo ? <DemoBadge /> : null}
                </div>
                {row.status === "pending" ? (
                  <p className="mt-1 text-xs text-muted-foreground">Süre: {formatDate(row.holdExpiresAt, "time")}</p>
                ) : null}
              </DataTableCell>
              <DataTableCell hideBelow="md" muted>
                {row.eticketSentAt ? formatDate(row.eticketSentAt, "datetime") : "—"}
              </DataTableCell>
            </DataTableRow>
          ))
        )}
      </DataTableBody>
    </DataTable>
  );
}

/** Özet kartları + doluluk + sipariş tablosu; `order.paid` / `seats.changed` olaylarında yenilenir. */
export function OrdersLive({ initial, search }: { initial: OrdersOverview; search?: string }) {
  const { eventId } = initial;
  useEventStream(eventId);
  const query = useQuery({
    // Arama önbellek anahtarına girer: süzgeç değişince sunucudan gelen filtreli liste kullanılır.
    queryKey: [...realtimeKeys.orders(eventId), search ?? ""],
    queryFn: async (): Promise<OrdersOverview> => {
      const result = await ordersOverviewAction({ eventId, search });
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    initialData: initial,
    staleTime: 30_000,
  });
  const view = query.data;
  const cards = [
    { key: "issued", label: "Satılan bilet", value: String(view.totals.issued) },
    { key: "revenue", label: "Gelir", value: formatMoney(view.totals.revenue, view.currency) },
    ...(view.totals.demoIssued > 0
      ? [
          { key: "demoIssued", label: "Demo bilet", value: String(view.totals.demoIssued) },
          { key: "demoRevenue", label: "Demo gelir", value: formatMoney(view.totals.demoRevenue, view.currency) },
        ]
      : []),
  ];

  return (
    <div className="min-w-0 space-y-6">
      <section aria-label="Özet" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <div key={card.key} className={cn(SURFACE, SURFACE_PADDING.md)}>
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{card.value}</p>
          </div>
        ))}
      </section>
      <OccupancyList rows={view.occupancy} />
      <OrdersTable eventId={eventId} rows={view.orders} />
    </div>
  );
}
