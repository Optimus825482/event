import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE_INTERACTIVE, SURFACE_PADDING } from "@/components/ui/surface";
import { db } from "@/db/client";
import { formatRate } from "@/features/archive/format";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { FINANCE_HUB_LIMIT, listFinanceHub } from "@/features/finance/hub";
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

/** Oranı 0–100 aralığına sıkıştırır; geçersiz ya da boş değer 0 olur. */
const clampPercent = (value: number | null) =>
  value === null || !Number.isFinite(value) ? 0 : Math.min(100, Math.max(0, value));

/** İnce ilerleme çubuğu; dolgu transform ile ölçeklenir. */
function Meter({ label, percent, tone }: { label: string; percent: number | null; tone: string }) {
  const value = clampPercent(percent);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800"
    >
      <div className={cn("h-full w-full origin-left rounded-full", tone)} style={{ transform: `scaleX(${value / 100})` }} />
    </div>
  );
}

function Indicator({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: ReactNode }) {
  const hasDetail = Boolean(children) || Boolean(sub);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="text-sm font-semibold text-slate-100 tabular-nums">{value}</dd>
      {hasDetail ? (
        <dd className="col-span-2 min-w-0">
          {children}
          {sub ? <p className="mt-1 text-xs text-slate-400 tabular-nums">{sub}</p> : null}
        </dd>
      ) : null}
    </div>
  );
}

/** Entertainment > Finans: etkinlik kartları (Casino tahsisi/kullanımı, bilet doluluğu); kartın tamamı etkinlik finansına gider. */
export default async function FinanceHubPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const past = first(params.tab) === "past";
  const q = first(params.q)?.trim().slice(0, 100) || undefined;
  const { rows, truncated } = await listFinanceHub(db, actor, { scope: past ? "past" : "upcoming", search: q });
  const tabQuery = q ? `&q=${encodeURIComponent(q)}` : "";

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        title="Finans"
        icon={<ENTITY_ICONS.finance className="text-blue-400" />}
        description="Etkinlik başına Casino tahsisi, Casino kullanımı ve bilet doluluğu."
        className="mb-0"
      />
      <SectionTabs
        label="Etkinlik dönemi"
        tone="blue"
        className="mb-4"
        tabs={[
          { href: q ? `/finance?q=${encodeURIComponent(q)}` : "/finance", label: "Gelecek Etkinlikler", active: !past, icon: <SECTION_ICONS.events /> },
          { href: `/finance?tab=past${tabQuery}`, label: "Tamamlananlar", active: past, icon: <STATUS_ICONS.completed /> },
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
        <ActionButton action="search" type="submit" className="h-11" />
        {q ? <ActionButton action="clear" href={past ? "/finance?tab=past" : "/finance"} className="h-11" /> : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.finance aria-hidden />}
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
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((row) => {
              const hasCasino = row.casinoCapacity > 0;
              const casinoShare = row.totalSeats > 0 ? (row.casinoCapacity / row.totalSeats) * 100 : null;
              return (
                <li key={row.eventId} className="min-w-0">
                  <Link
                    href={`/events/${row.eventId}/finance`}
                    aria-label={`${row.name} finans sayfası`}
                    className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "block h-full min-w-0")}
                  >
                    <h2 className="line-clamp-2 text-sm font-semibold break-words text-white" title={row.name}>
                      {row.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {dateFormat.format(new Date(row.startsAt))} · {EVENT_STATUS_LABELS[row.status]}
                    </p>
                    {row.overdueCount > 0 ? (
                      <p className="mt-2">
                        <Badge variant="destructive">
                          <STATUS_ICONS.warning aria-hidden />
                          {row.overdueCount} gecikmiş ödeme
                        </Badge>
                      </p>
                    ) : null}

                    <dl className="mt-4 space-y-3">
                      <Indicator label="Casino tahsisi" value={`${row.casinoCapacity} sandalye`}>
                        {casinoShare !== null ? (
                          <Meter label="Casino tahsisi payı" percent={casinoShare} tone="bg-amber-400/80" />
                        ) : null}
                      </Indicator>
                      <Indicator
                        label="Casino kullanımı"
                        value={
                          hasCasino
                            ? `${row.casinoReserved} / ${row.casinoCapacity} · ${formatRate(row.casinoFillRate)}`
                            : "Tahsis yok"
                        }
                        sub={hasCasino ? `${row.casinoArrived} geldi` : undefined}
                      >
                        {hasCasino ? <Meter label="Casino kullanımı" percent={row.casinoFillRate} tone="bg-blue-400/80" /> : null}
                      </Indicator>
                      <Indicator label="Bilet doluluğu" value={`${row.ticketsSold} / ${row.sellableSeats} · ${formatRate(row.sellThrough)}`}>
                        <Meter label="Bilet doluluğu" percent={row.sellThrough} tone="bg-emerald-400/80" />
                      </Indicator>
                    </dl>
                  </Link>
                </li>
              );
            })}
          </ul>
          {truncated ? (
            <p className="text-xs text-slate-400">
              {past ? "En yeni" : "En yakın"} {FINANCE_HUB_LIMIT} etkinlik gösteriliyor; diğerleri için arama yapın.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
