import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DATA_TABLE_CELL_LINK, DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { SALE_MODE_LABELS } from "@/domain/seating";
import { formatMoney } from "@/features/ticketing/view-model";
import { formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { IMAGE_SLOT_LABELS } from "../image-status";
import { siteStateLabel } from "../labels";
import type { SalesSiteOverview, SalesSummaryRow } from "../overview";
import type { SaleState } from "@/features/sales-api/contract";

function SummaryGroup({ title, items }: { title: string; items: SalesSummaryRow[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((row) => (
          <div
            key={`${row.isDemo ? "demo" : "real"}-${row.currency}`}
            className={cn(SURFACE, SURFACE_PADDING.md, "grid grid-cols-2 gap-4")}
          >
            <div>
              <p className="text-xs text-muted-foreground">Bugün ({row.currency})</p>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(row.todayRevenue, row.currency)}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{row.todayTickets} bilet</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Toplam ({row.currency})</p>
              <p className="text-lg font-semibold tabular-nums">{formatMoney(row.totalRevenue, row.currency)}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{row.totalTickets} bilet</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const STATE_BADGE = {
  open: { variant: "success", Icon: STATUS_ICONS.live },
  not_started: { variant: "info", Icon: STATUS_ICONS.pending },
  ended: { variant: "warning", Icon: STATUS_ICONS.completed },
  closed: { variant: "secondary", Icon: STATUS_ICONS.locked },
} as const satisfies Record<NonNullable<SaleState>, { variant: "success" | "info" | "warning" | "secondary"; Icon: unknown }>;

function StateBadge({ state }: { state: SaleState | null }) {
  if (!state) {
    return (
      <Badge variant="outline" className="whitespace-nowrap text-muted-foreground">
        {siteStateLabel(state)}
      </Badge>
    );
  }
  const { variant, Icon } = STATE_BADGE[state];
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon aria-hidden />
      {siteStateLabel(state)}
    </Badge>
  );
}

function OccupancyCell({ percent }: { percent: number | null }) {
  if (percent === null) return <span className="text-muted-foreground">—</span>;
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className="flex min-w-32 items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", clamped >= 100 ? "bg-emerald-500" : clamped >= 60 ? "bg-blue-500" : "bg-amber-500")}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">%{percent}</span>
    </div>
  );
}

function ImagesCell({ status }: { status: SalesSiteOverview["rows"][number]["images"] }) {
  if (status.status === "complete") {
    return (
      <Badge variant="success">
        <STATUS_ICONS.success aria-hidden />
        Tam
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className="h-auto whitespace-normal text-left">
      <STATUS_ICONS.warning aria-hidden />
      Eksik: {status.missing.map((slot) => IMAGE_SLOT_LABELS[slot]).join(", ")}
    </Badge>
  );
}

export function SalesSiteList({ overview }: { overview: SalesSiteOverview }) {
  return (
    <div className="space-y-6">
      {overview.summary !== null ? (
        overview.summary.length === 0 ? (
          <p className="text-sm text-muted-foreground">Henüz satış yok</p>
        ) : (
          <SummaryGroup title="Satış özeti" items={overview.summary} />
        )
      ) : null}

      {overview.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Henüz etkinlik yok</p>
      ) : (
        <SimpleDataTable
          label="Satış sitesi etkinlikleri"
          toolbar={<DataTableToolbar title="Etkinlikler" icon={<ENTITY_ICONS.event />} count={overview.rows.length} />}
          minWidth={960}
          stickyFirst
          rows={overview.rows}
          rowKey="eventId"
          columns={[
            {
              key: "name",
              header: "Etkinlik",
              cell: (row) => (
                <Link href={`/sales-site/${row.eventId}`} className={DATA_TABLE_CELL_LINK}>
                  {row.name}
                </Link>
              ),
            },
            { key: "date", header: "Tarih", cell: (row) => <span className="whitespace-nowrap">{formatDate(row.startsAt)}</span> },
            { key: "state", header: "Sitedeki durum", cell: (row) => <StateBadge state={row.siteState} /> },
            { key: "occupancy", header: "Doluluk", hideBelow: "md", cell: (row) => <OccupancyCell percent={row.occupancyPercent} /> },
            { key: "sold", header: "Satılan", numeric: true, cell: (row) => (row.sold !== null ? String(row.sold) : "—") },
            { key: "mode", header: "Satış şekli", hideBelow: "lg", cell: (row) => <span className="whitespace-nowrap">{SALE_MODE_LABELS[row.saleMode]}</span> },
            { key: "images", header: "Görseller", hideBelow: "md", cell: (row) => <ImagesCell status={row.images} /> },
          ]}
        />
      )}
    </div>
  );
}
