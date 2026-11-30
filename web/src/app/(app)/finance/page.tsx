import { ArrowRight, Search, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { formatMoney, formatRate, isNegativeAmount } from "@/features/archive/format";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { FINANCE_HUB_LIMIT, type FinanceHubRow, type FinanceHubTotals, listFinanceHub } from "@/features/finance/hub";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finans | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});

const PRICE_STATUS: Record<FinanceHubRow["priceStatus"], { label: string; className: string }> = {
  final: { label: "Fiyatlar kesin", className: "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" },
  mixed: { label: "Fiyat eksik", className: "border-amber-400/40 bg-amber-500/10 text-amber-300" },
  recommended: { label: "Önerilen fiyat", className: "border-blue-400/40 bg-blue-500/10 text-blue-300" },
  none: { label: "Fiyat girilmedi", className: "border-slate-600 bg-slate-800/60 text-slate-300" },
};

const netClass = (amount: string) => (isNegativeAmount(amount) ? "text-red-300" : "text-emerald-300");

function Figure({ label, value, sub, valueClass }: { label: string; value: string; sub: string; valueClass?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className={cn("mt-0.5 text-sm font-semibold break-words text-slate-100 tabular-nums", valueClass)}>{value}</dd>
      <dd className="text-xs break-words text-slate-400 tabular-nums">{sub}</dd>
    </div>
  );
}

function Totals({ total, past }: { total: FinanceHubTotals; past: boolean }) {
  const c = total.currency;
  const tiles = [
    { label: past ? "Gerçekleşen gelir" : "Öngörülen gelir", value: past ? total.actualIncome : total.estimatedIncome, className: "text-slate-100" },
    { label: past ? "Gerçekleşen gider" : "Tahmini gider", value: past ? total.actualExpense : total.estimatedExpense, className: "text-slate-100" },
    { label: past ? "Gerçekleşen net" : "Tahmini net", value: past ? total.actualNet : total.estimatedNet, className: netClass(past ? total.actualNet : total.estimatedNet) },
    { label: "Ödenecek", value: total.unpaid, className: "text-slate-100" },
  ];
  return (
    <dl aria-label={`${c} toplamları, ${total.events} etkinlik`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4">
          <dt className="text-xs text-slate-400">{tile.label}</dt>
          <dd className={cn("mt-1 text-lg font-semibold break-words tabular-nums", tile.className)}>{formatMoney(tile.value, c)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Entertainment > Finans: etkinliklerin gelir, gider, net ve doluluk özeti; satırdan etkinlik finansına gidilir. */
export default async function FinanceHubPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const past = first(params.tab) === "past";
  const q = first(params.q)?.trim().slice(0, 100) || undefined;
  const { rows, totals, truncated } = await listFinanceHub(db, actor, { scope: past ? "past" : "upcoming", search: q });
  const tabQuery = q ? `&q=${encodeURIComponent(q)}` : "";

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <SectionTabs
        label="Etkinlik dönemi"
        tone="blue"
        className="mb-0"
        tabs={[
          { href: q ? `/finance?q=${encodeURIComponent(q)}` : "/finance", label: "Yaklaşan", active: !past },
          { href: `/finance?tab=past${tabQuery}`, label: "Geçmiş", active: past },
        ]}
      />

      <form action="/finance" method="get" role="search" className="flex flex-wrap gap-2">
        {past ? <input type="hidden" name="tab" value="past" /> : null}
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Etkinlik adı ara"
          aria-label="Etkinliklerde ara"
          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-500 bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40 sm:max-w-md"
        />
        <button type="submit" className={cn(buttonVariants({ variant: "secondary" }), "h-11 gap-2")}>
          <Search aria-hidden className="size-4" />
          Ara
        </button>
        {q ? (
          <Link href={past ? "/finance?tab=past" : "/finance"} className={cn(buttonVariants({ variant: "ghost" }), "h-11")}>
            Temizle
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Wallet aria-hidden />}
          title={q ? "Aramayla eşleşen etkinlik yok" : past ? "Tamamlanan etkinlik yok" : "Yaklaşan etkinlik yok"}
          description={
            q
              ? "Etkinlik adını kontrol edip yeniden deneyin."
              : past
                ? "Tamamlanan etkinliklerin finans sonuçları burada listelenir."
                : "Finansal parametreleri girmek için önce bir etkinlik oluşturun."
          }
        />
      ) : (
        <>
          {totals.map((total) => (
            <section key={total.currency} aria-label={`Toplamlar (${total.currency})`} className="space-y-2">
              {totals.length > 1 ? <h2 className="text-xs font-semibold text-slate-400">{total.currency} toplamları</h2> : null}
              <Totals total={total} past={past} />
            </section>
          ))}

          <section aria-labelledby="finance-events-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="finance-events-heading" className="text-sm font-semibold tracking-wide text-slate-200 uppercase">
                Etkinlik finansmanı
              </h2>
              <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2.5 py-0.5 text-xs text-slate-300 tabular-nums">
                {rows.length} etkinlik
              </span>
            </div>
            <ul className="space-y-3">
              {rows.map((row) => {
                const price = PRICE_STATUS[row.priceStatus];
                const net = past ? row.actualNet : row.estimatedNet;
                return (
                  <li
                    key={row.eventId}
                    className="min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 transition-colors duration-200 ease-out-quint hover:border-emerald-400/40"
                  >
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold break-words text-white" title={row.name}>
                          {row.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {dateFormat.format(new Date(row.startsAt))} · {EVENT_STATUS_LABELS[row.status]} · {row.itemCount} kalem
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs">
                          <span className={cn("rounded-full border px-2 py-0.5", price.className)}>{price.label}</span>
                          {row.overdueCount > 0 ? (
                            <span className="rounded-full border border-red-400/40 bg-red-500/10 px-2 py-0.5 text-red-300">
                              {row.overdueCount} gecikmiş ödeme
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <Link
                        href={`/events/${row.eventId}/finance`}
                        className={cn(buttonVariants({ size: "sm" }), "h-10 shrink-0 gap-1.5")}
                        aria-label={`${row.name} finans sayfası`}
                      >
                        Finansı aç
                        <ArrowRight aria-hidden className="size-3.5" />
                      </Link>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 md:grid-cols-4">
                      <Figure
                        label="Gelir"
                        value={formatMoney(row.actualIncome, row.currency)}
                        sub={`Öngörülen ${formatMoney(row.estimatedIncome, row.currency)}`}
                      />
                      <Figure
                        label="Gider"
                        value={formatMoney(row.actualExpense, row.currency)}
                        sub={`Tahmini ${formatMoney(row.estimatedExpense, row.currency)}`}
                      />
                      <Figure
                        label={past ? "Gerçekleşen net" : "Tahmini net"}
                        value={formatMoney(net, row.currency)}
                        sub={`Hedef ${formatMoney(row.targetProfit, row.currency)}`}
                        valueClass={netClass(net)}
                      />
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-400">Bilet doluluğu</dt>
                        <dd className="mt-0.5 text-sm font-semibold text-slate-100 tabular-nums">{formatRate(row.sellThrough)}</dd>
                        <dd className="text-xs text-slate-400 tabular-nums">
                          {row.ticketsSold} / {row.sellableSeats} sandalye
                        </dd>
                        <dd className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800" aria-hidden>
                          <div className="h-full rounded-full bg-emerald-400/80" style={{ width: `${Math.min(row.sellThrough ?? 0, 100)}%` }} />
                        </dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
            {truncated ? (
              <p className="text-xs text-slate-400">
                {past ? "En yeni" : "En yakın"} {FINANCE_HUB_LIMIT} etkinlik gösteriliyor; diğerleri için arama yapın.
              </p>
            ) : null}
            <p className="text-xs text-slate-400">
              Gelir bilet satışını, diğer gelirleri ve Casino iç transferini içerir. Kalemler, hedef kâr ve bilet fiyatları
              etkinliğin Finans sayfasında girilir.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
