import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { DataTableToolbar, SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { formatMoney } from "@/features/archive/format";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { BUYER_LIST_LIMIT, listBuyers, type BuyerRow } from "@/features/ticketing/buyers";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Müşteriler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const linkClass =
  "rounded-sm font-medium text-blue-400 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

function totalText(row: BuyerRow) {
  return row.totals.length === 0 ? "—" : row.totals.map((t) => formatMoney(t.amount, t.currency)).join(" + ");
}

function orderHref(row: BuyerRow) {
  return `/events/${row.lastOrder.eventId}/orders/${row.lastOrder.orderId}`;
}

export default async function BuyersPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 100) || undefined;
  // Sorgu `ticketing:view` ister; yetkisiz kullanıcıda 403 üretir.
  const { rows, truncated } = await listBuyers(db, actor, { search: q });
  const canSalesSite = can(actor, "ticketing", "view");

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Müşteriler"
        description="Satış sitesinden bilet alan kişiler"
        icon={<ENTITY_ICONS.guest className="text-blue-400" />}
      />

      <form action="/buyers" method="get" role="search" className="flex flex-wrap gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Ad, e-posta veya PNR ara"
          aria-label="Müşterilerde ara"
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-500 bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 sm:max-w-md"
        />
        <ActionButton action="search" type="submit" />
        {q ? <ActionButton action="clear" href="/buyers" /> : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.ticket aria-hidden />}
          title={q ? "Aramayla eşleşen müşteri yok" : "Henüz bilet alan müşteri yok"}
          description={
            q
              ? "Ad, e-posta ya da PNR'yi kontrol edip yeniden deneyin."
              : "Satış sitesinden ödemesi tamamlanan ilk siparişle birlikte alıcılar burada listelenir."
          }
          action={
            q ? (
              <ActionButton action="clear" href="/buyers" size="sm">
                Aramayı temizle
              </ActionButton>
            ) : canSalesSite ? (
              <ActionButton action="open" href="/sales-site" size="sm">
                Satış sitesine git
              </ActionButton>
            ) : undefined
          }
        />
      ) : (
        <SimpleDataTable
          label="Bilet alan müşteriler"
          toolbar={
            <DataTableToolbar title="Bilet alan müşteriler" icon={<ENTITY_ICONS.guest />} count={rows.length}>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {truncated ? `Son siparişi en yeni ${BUYER_LIST_LIMIT} müşteri gösteriliyor; diğerleri için arama yapın.` : null}
              </p>
            </DataTableToolbar>
          }
          minWidth={896}
          stickyFirst
          rows={rows}
          rowKey="email"
          columns={[
            {
              key: "buyer",
              header: "Müşteri",
              cell: (row) => (
                <div className="max-w-64 min-w-0">
                  <p className="truncate font-medium text-foreground">{row.name || "—"}</p>
                  <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                </div>
              ),
            },
            { key: "phone", header: "Telefon", hideBelow: "md", cell: (row) => <span className="whitespace-nowrap">{row.phone ?? "—"}</span> },
            { key: "orders", header: "Sipariş", numeric: true, cell: (row) => row.orderCount },
            { key: "tickets", header: "Bilet", numeric: true, cell: (row) => row.ticketCount },
            { key: "total", header: "Toplam tutar", numeric: true, cell: (row) => <span className="whitespace-nowrap">{totalText(row)}</span> },
            {
              key: "last",
              header: "Son sipariş",
              cell: (row) => (
                <div className="max-w-72 min-w-0">
                  <Link
                    href={orderHref(row)}
                    className={cn(linkClass, "block truncate")}
                    aria-label={`${row.name || row.email} son siparişi: ${row.lastOrder.eventName}`}
                  >
                    {row.lastOrder.eventName}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(row.lastOrder.paidAt, "datetime")} · PNR {row.lastOrder.pnr}
                  </p>
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
