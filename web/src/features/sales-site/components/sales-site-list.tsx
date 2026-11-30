import Link from "next/link";
import { ArrowRight, ImageIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
            className="grid grid-cols-2 gap-4 rounded-lg border bg-card p-4"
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

const STATE_BADGE: Record<NonNullable<SaleState>, string> = {
  open: "border-emerald-500/30 bg-emerald-500/15 text-emerald-400",
  not_started: "border-blue-500/30 bg-blue-500/15 text-blue-400",
  ended: "border-amber-500/30 bg-amber-500/15 text-amber-400",
  closed: "border-slate-500/30 bg-slate-500/15 text-slate-400",
};

function StateBadge({ state }: { state: SaleState | null }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", state ? STATE_BADGE[state] : "border-border text-muted-foreground")}>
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
      <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
        Tam
      </Badge>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-400">
      <ImageIcon aria-hidden className="size-3" />
      Eksik: {status.missing.map((slot) => IMAGE_SLOT_LABELS[slot]).join(", ")}
    </span>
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
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Etkinlik</TableHead>
                <TableHead>Tarih</TableHead>
                <TableHead>Sitedeki durum</TableHead>
                <TableHead>Doluluk</TableHead>
                <TableHead>Satılan</TableHead>
                <TableHead>Satış şekli</TableHead>
                <TableHead>Görseller</TableHead>
                <TableHead aria-label="İşlem" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.rows.map((row) => (
                <TableRow key={row.eventId}>
                  <TableCell className="font-medium">
                    <Link href={`/sales-site/${row.eventId}`} className="hover:underline">
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(row.startsAt)}</TableCell>
                  <TableCell>
                    <StateBadge state={row.siteState} />
                  </TableCell>
                  <TableCell>
                    <OccupancyCell percent={row.occupancyPercent} />
                  </TableCell>
                  <TableCell className="tabular-nums">{row.sold !== null ? String(row.sold) : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{SALE_MODE_LABELS[row.saleMode]}</TableCell>
                  <TableCell>
                    <ImagesCell status={row.images} />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/sales-site/${row.eventId}`}
                      aria-label={`${row.name} satış sitesini yönet`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:border-slate-500/60 hover:text-foreground"
                    >
                      Yönet
                      <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
