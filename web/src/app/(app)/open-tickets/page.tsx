import { ArrowRight, Search, TicketX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
  "rounded-sm font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";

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
      <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-amber-300">
        Talep bekliyor
      </span>
    ) : (
      <Link
        href={`/open-tickets/${row.orderId}/transfer`}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-9")}
        aria-label={`${row.buyerName || row.buyerEmail} açık biletlerini aktar`}
      >
        Aktar
      </Link>
    );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Açık Biletler"
        description="Etkinliği iptal edilen, başka bir etkinliğe aktarılmayı bekleyen biletler"
        icon={<TicketX className="size-8 text-blue-400" aria-hidden />}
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
        <button type="submit" className={cn(buttonVariants({ variant: "secondary" }), "gap-2")}>
          <Search aria-hidden className="size-4" />
          Ara
        </button>
        {q ? (
          <Link href="/open-tickets" className={buttonVariants({ variant: "ghost" })}>
            Temizle
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<TicketX aria-hidden />}
          title={q ? "Aramayla eşleşen açık bilet yok" : "Açık bilet yok"}
          description={
            q
              ? "Ad, e-posta, PNR ya da etkinlik adını kontrol edip yeniden deneyin."
              : "Satışı yapılmış bir etkinlik iptal edilip biletleri açığa alındığında burada listelenir."
          }
          action={
            q ? (
              <Link href="/open-tickets" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Aramayı temizle
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {truncated ? `En son açığa alınan ${OPEN_TICKET_LIST_LIMIT} sipariş gösteriliyor; diğerleri için arama yapın. ` : ""}
            {truncated
              ? `Toplam ${ticketCount} açık bilet · ${totalText}`
              : `${rows.length} sipariş · ${ticketCount} açık bilet · ${totalText}`}
          </p>

          {/* Dar ekran: kart listesi */}
          <ul className="space-y-3 md:hidden">
            {rows.map((row) => (
              <li key={row.orderId} className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="truncate text-sm font-semibold text-foreground">{row.buyerName || "—"}</p>
                <p className="truncate text-xs text-muted-foreground">{row.buyerEmail}</p>
                {row.buyerPhone ? <p className="truncate text-xs text-muted-foreground">{row.buyerPhone}</p> : null}
                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">PNR</dt>
                    <dd className="font-medium break-words text-foreground">{row.pnr || "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Bilet</dt>
                    <dd className="font-medium text-foreground tabular-nums">{row.ticketCount}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Tutar</dt>
                    <dd className="font-medium break-words text-foreground tabular-nums">{formatMoney(row.amount, row.currency)}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">Açığa alınma: {formatDate(row.openedAt, "datetime")}</p>
                <Link
                  href={orderHref(row)}
                  className={cn(linkClass, "mt-2 flex min-h-11 min-w-0 items-center gap-1 text-sm")}
                  aria-label={`${row.buyerName || row.buyerEmail} siparişi: ${row.eventName}`}
                >
                  <span className="min-w-0 truncate">
                    {row.eventName} · {formatDate(row.eventStartsAt, "short")}
                  </span>
                  <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                </Link>
                {canRequest ? <div className="mt-1">{transferCell(row)}</div> : null}
              </li>
            ))}
          </ul>

          {/* Geniş ekran: tablo */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <Table className="min-w-[60rem]">
              <caption className="sr-only">Açık biletler</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Müşteri</TableHead>
                  <TableHead scope="col">Telefon</TableHead>
                  <TableHead scope="col">PNR</TableHead>
                  <TableHead scope="col">İptal edilen etkinlik</TableHead>
                  <TableHead scope="col" className="text-right">Bilet</TableHead>
                  <TableHead scope="col" className="text-right">Tutar</TableHead>
                  <TableHead scope="col">Açığa alınma</TableHead>
                  {canRequest ? <TableHead scope="col">Aktarım</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.orderId}>
                    <TableCell className="max-w-64 whitespace-normal">
                      <p className="truncate font-medium text-foreground">{row.buyerName || "—"}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.buyerEmail}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-foreground">{row.buyerPhone ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap text-foreground">{row.pnr || "—"}</TableCell>
                    <TableCell className="max-w-72 whitespace-normal">
                      <Link
                        href={orderHref(row)}
                        className={cn(linkClass, "block truncate")}
                        aria-label={`${row.buyerName || row.buyerEmail} siparişi: ${row.eventName}`}
                      >
                        {row.eventName}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{formatDate(row.eventStartsAt, "datetime")}</p>
                    </TableCell>
                    <TableCell className="text-right text-foreground tabular-nums">{row.ticketCount}</TableCell>
                    <TableCell className="text-right whitespace-nowrap text-foreground tabular-nums">
                      {formatMoney(row.amount, row.currency)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-foreground">{formatDate(row.openedAt, "datetime")}</TableCell>
                    {canRequest ? <TableCell>{transferCell(row)}</TableCell> : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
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
