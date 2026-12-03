import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { formatMoney } from "@/features/archive/format";
import { requirePolicyActor } from "@/features/auth/permissions";
import { TransferRequests } from "@/features/ticketing/components/transfer-requests";
import { listOpenTickets, OPEN_TICKET_LIST_LIMIT, type OpenTicketRow } from "@/features/ticketing/open-tickets";
import { canApproveTransfer, canRequestTransfer, listTransferRequests } from "@/features/ticketing/transfers";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Açık Biletler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const linkClass =
  "rounded-sm font-medium text-blue-400 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

function orderHref(row: OpenTicketRow) {
  return `/events/${row.eventId}/orders/${row.orderId}`;
}

export default async function OpenTicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 100) || undefined;
  // Sorgu `ticketing:view` ister; yetkisiz kullanıcıda 403 üretir.
  const { rows, truncated, totals, ticketCount } = await listOpenTickets(db, actor, { search: q });
  const totalText = totals.length === 0 ? "—" : totals.map((t) => formatMoney(t.amount, t.currency)).join(" + ");
  const canRequest = canRequestTransfer(actor);
  const requests = canRequest ? await listTransferRequests(db, actor) : [];
  // PNR'lar benzersizdir: bekleyen talebi olan siparişler kaynak PNR'ından bulunur.
  const pendingPnrs = new Set(requests.filter((r) => r.status === "pending" && r.sourcePnr).map((r) => r.sourcePnr));
  const transferCell = (row: OpenTicketRow) =>
    pendingPnrs.has(row.pnr) ? (
      <Badge variant="warning" className="whitespace-nowrap">
        <STATUS_ICONS.pending aria-hidden />
        Talep bekliyor
      </Badge>
    ) : (
      <ActionButton
        action="open"
        size="sm"
        href={`/open-tickets/${row.orderId}/transfer`}
        aria-label={`${row.buyerName || row.buyerEmail} açık biletlerini aktar`}
      >
        Aktar
      </ActionButton>
    );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Açık Biletler"
        description="Etkinliği iptal edilen, başka bir etkinliğe aktarılmayı bekleyen biletler"
        icon={<SECTION_ICONS.openTickets className="text-blue-400" />}
      />

      <form action="/open-tickets" method="get" role="search" className="flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Ad, e-posta, PNR veya etkinlik ara"
          aria-label="Açık biletlerde ara"
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-500 bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 sm:max-w-md"
        />
        <ActionButton action="search" type="submit" />
        {q ? <ActionButton action="clear" href="/open-tickets" /> : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<SECTION_ICONS.openTickets aria-hidden />}
          title={q ? "Aramayla eşleşen açık bilet yok" : "Açık bilet yok"}
          description={
            q
              ? "Ad, e-posta, PNR ya da etkinlik adını kontrol edip yeniden deneyin."
              : "Satışı yapılmış bir etkinlik iptal edilip biletleri açığa alındığında burada listelenir."
          }
          action={
            q ? (
              <ActionButton action="clear" href="/open-tickets" size="sm">
                Aramayı temizle
              </ActionButton>
            ) : undefined
          }
        />
      ) : (
        <SimpleDataTable
          label="Açık biletler"
          toolbar={
            <DataTableToolbar title="Açık biletler" icon={<SECTION_ICONS.openTickets />} count={rows.length}>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {truncated ? `En son açığa alınan ${OPEN_TICKET_LIST_LIMIT} sipariş gösteriliyor; diğerleri için arama yapın. ` : ""}
                {truncated
                  ? `Toplam ${ticketCount} açık bilet · ${totalText}`
                  : `${rows.length} sipariş · ${ticketCount} açık bilet · ${totalText}`}
              </p>
            </DataTableToolbar>
          }
          minWidth={960}
          stickyFirst
          rows={rows}
          rowKey="orderId"
          columns={[
            {
              key: "buyer",
              header: "Müşteri",
              cell: (row) => (
                <div className="max-w-64 min-w-0">
                  <p className="truncate font-medium text-foreground">{row.buyerName || "—"}</p>
                  <p className="truncate text-xs text-muted-foreground">{row.buyerEmail}</p>
                </div>
              ),
            },
            { key: "phone", header: "Telefon", hideBelow: "lg", cell: (row) => <span className="whitespace-nowrap">{row.buyerPhone ?? "—"}</span> },
            { key: "pnr", header: "PNR", cell: (row) => <span className="whitespace-nowrap">{row.pnr || "—"}</span> },
            {
              key: "event",
              header: "İptal edilen etkinlik",
              cell: (row) => (
                <div className="max-w-72 min-w-0">
                  <Link
                    href={orderHref(row)}
                    className={cn(linkClass, "block truncate")}
                    aria-label={`${row.buyerName || row.buyerEmail} siparişi: ${row.eventName}`}
                  >
                    {row.eventName}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{formatDate(row.eventStartsAt, "datetime")}</p>
                </div>
              ),
            },
            { key: "tickets", header: "Bilet", numeric: true, cell: (row) => row.ticketCount },
            { key: "amount", header: "Tutar", numeric: true, cell: (row) => <span className="whitespace-nowrap">{formatMoney(row.amount, row.currency)}</span> },
            { key: "opened", header: "Açığa alınma", hideBelow: "md", cell: (row) => <span className="whitespace-nowrap">{formatDate(row.openedAt, "datetime")}</span> },
            ...(canRequest ? [{ key: "transfer", header: "Aktarım", cell: transferCell }] : []),
          ]}
        />
      )}

      {canRequest ? (
        <TransferRequests
          canApprove={canApproveTransfer(actor)}
          canRequest={canRequest}
          rows={requests.map((r) => ({
            ...r,
            targetStartsAt: r.targetStartsAt.toISOString(),
            createdAt: r.createdAt.toISOString(),
            decidedAt: r.decidedAt?.toISOString() ?? null,
          }))}
        />
      ) : null}
    </div>
  );
}
