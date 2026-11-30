import { ArrowRight, Search, Ticket, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
  "rounded-sm font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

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
        icon={<Users className="size-8 text-blue-400" aria-hidden />}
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
        <button type="submit" className={cn(buttonVariants({ variant: "secondary" }), "gap-2")}>
          <Search aria-hidden className="size-4" />
          Ara
        </button>
        {q ? (
          <Link href="/buyers" className={buttonVariants({ variant: "ghost" })}>
            Temizle
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Ticket aria-hidden />}
          title={q ? "Aramayla eşleşen müşteri yok" : "Henüz bilet alan müşteri yok"}
          description={
            q
              ? "Ad, e-posta ya da PNR'yi kontrol edip yeniden deneyin."
              : "Satış sitesinden ödemesi tamamlanan ilk siparişle birlikte alıcılar burada listelenir."
          }
          action={
            q ? (
              <Link href="/buyers" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Aramayı temizle
              </Link>
            ) : canSalesSite ? (
              <Link href="/sales-site" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Satış sitesine git
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {truncated
              ? `Son siparişi en yeni ${BUYER_LIST_LIMIT} müşteri gösteriliyor; diğerleri için arama yapın.`
              : `${rows.length} müşteri`}
          </p>

          {/* Dar ekran: kart listesi */}
          <ul className="space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.email} className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="truncate text-sm font-semibold text-foreground">{row.name || "—"}</p>
                <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                {row.phone ? <p className="truncate text-xs text-muted-foreground">{row.phone}</p> : null}
                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Sipariş</dt>
                    <dd className="font-medium text-foreground tabular-nums">{row.orderCount}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Bilet</dt>
                    <dd className="font-medium text-foreground tabular-nums">{row.ticketCount}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Toplam</dt>
                    <dd className="font-medium break-words text-foreground tabular-nums">{totalText(row)}</dd>
                  </div>
                </dl>
                <Link
                  href={orderHref(row)}
                  className={cn(linkClass, "mt-3 flex min-h-11 min-w-0 items-center gap-1 text-sm")}
                  aria-label={`${row.name || row.email} son siparişi: ${row.lastOrder.eventName}`}
                >
                  <span className="min-w-0 truncate">
                    Son sipariş: {row.lastOrder.eventName} · {formatDate(row.lastOrder.paidAt, "short")}
                  </span>
                  <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>

          {/* Geniş ekran: tablo */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <Table className="min-w-[56rem]">
              <caption className="sr-only">Bilet alan müşteriler</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Müşteri</TableHead>
                  <TableHead scope="col">Telefon</TableHead>
                  <TableHead scope="col" className="text-right">Sipariş</TableHead>
                  <TableHead scope="col" className="text-right">Bilet</TableHead>
                  <TableHead scope="col" className="text-right">Toplam tutar</TableHead>
                  <TableHead scope="col">Son sipariş</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.email}>
                    <TableCell className="max-w-64 whitespace-normal">
                      <p className="truncate font-medium text-foreground">{row.name || "—"}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-foreground">{row.phone ?? "—"}</TableCell>
                    <TableCell className="text-right text-foreground tabular-nums">{row.orderCount}</TableCell>
                    <TableCell className="text-right text-foreground tabular-nums">{row.ticketCount}</TableCell>
                    <TableCell className="text-right whitespace-nowrap text-foreground tabular-nums">{totalText(row)}</TableCell>
                    <TableCell className="max-w-72 whitespace-normal">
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
