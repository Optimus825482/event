"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH, omsHref } from "../constants";
import { formatClock } from "../format";
import { formatCount } from "../sales-site-format";
import type { MonitorSiteOverview, SiteLive, TicketTotals } from "../site-overview";
import {
  formatRevenue,
  monthLabel,
  SITE_LIVE_POLL_MS,
  SITE_OVERVIEW_REFETCH_MS,
  siteLiveKey,
  siteOverviewKey,
} from "../site-overview-format";
import { SiteTicketsChart, SiteVisitorsChart } from "./charts/site-overview-charts";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";
const EVENT_DATE = new Intl.DateTimeFormat("tr-TR", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long", year: "numeric" });

/** 401 ve 403 yeniden denenmez (oturum/yetki); diğer hatalar bir kez. */
const retry = (count: number, error: Error) =>
  !(error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 403)) && count < 1;

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn(CARD, "flex min-w-0 flex-col gap-3", className)}>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

function Metric({ label, value, detail, hint, className }: { label: string; value: string; detail?: string; hint?: string; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-lg bg-white/5 p-3", className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold leading-tight text-white tabular-nums [overflow-wrap:anywhere]">{value}</dd>
      {detail ? <dd className="text-sm font-medium text-slate-200 tabular-nums [overflow-wrap:anywhere]">{detail}</dd> : null}
      {hint ? <dd className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">{hint}</dd> : null}
    </div>
  );
}

const ticketsText = (t: TicketTotals) => `${formatCount(t.tickets)} bilet`;

function LiveCard({ live, liveError, liveStale }: { live: SiteLive | undefined; liveError: boolean; liveStale: boolean }) {
  const dim = liveStale || (!live && liveError);
  return (
    <section aria-label="Anlık ziyaretçi" className={cn(CARD, "relative flex min-w-0 flex-col justify-center gap-1 overflow-hidden lg:col-span-4")}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-gold/70 to-transparent" />
      <h2 className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <span
          aria-hidden="true"
          className={cn(
            "size-2 shrink-0 rounded-full transition-colors duration-200 ease-out",
            dim ? "bg-slate-500" : "bg-emerald-400 ring-4 ring-emerald-400/15",
          )}
        />
        Anlık ziyaretçi
      </h2>
      {live ? (
        <p aria-live="polite" aria-atomic="true" className="text-5xl font-semibold tracking-tight text-white tabular-nums">
          {formatCount(live.activeNow)}
          <span className="sr-only"> kişi şu an sitede</span>
        </p>
      ) : liveError ? (
        <p className="text-5xl font-semibold tracking-tight text-slate-500 tabular-nums">—</p>
      ) : (
        <Skeleton aria-hidden="true" className="h-12 w-24 rounded-lg" />
      )}
      <p role={dim ? "alert" : undefined} className={cn("text-xs", dim ? "text-warning" : "text-muted-foreground")}>
        {live
          ? liveStale
            ? `Güncellenemedi, son değer ${formatClock(live.updatedAt)}`
            : "Son 5 dakikada sitede olay üreten tekil ziyaretçi"
          : liveError
            ? "Anlık sayı alınamadı, yeniden deneniyor"
            : "Anlık sayı alınıyor"}
      </p>
    </section>
  );
}

function Headline({ data, live }: { data: MonitorSiteOverview; live: SiteLive | undefined }) {
  const { today, yesterday, month, previousMonth, currency } = data;
  // Bugünün tekil ziyaretçisi ve görüntülemesi canlı özetten (10 sn) gelir; yoksa genel görünümün bugünkü satırından.
  const visitorsToday = live?.visitorsToday ?? today.visits.visitors;
  const pageViewsToday = live?.pageViewsToday ?? today.visits.pageViews;
  return (
    <section aria-label="Bugün ve bu ay" className="min-w-0 lg:col-span-8">
      <dl className="grid h-full grid-cols-2 gap-2 sm:grid-cols-3">
        <Metric
          className="col-span-2 sm:col-span-1"
          label="Bugünkü ziyaretçi"
          value={formatCount(visitorsToday)}
          detail={`${formatCount(today.visits.sessions)} ziyaret (oturum) · ${formatCount(pageViewsToday)} görüntüleme`}
          hint={`Dün: ${formatCount(yesterday.visits.visitors)} ziyaretçi`}
        />
        <Metric
          label="Bugün satılan bilet"
          value={formatCount(today.sales.tickets)}
          detail={formatRevenue(today.sales.revenue, currency)}
          hint={`Dün: ${ticketsText(yesterday.sales)}`}
        />
        <Metric
          label="Bu ay satılan bilet"
          value={formatCount(month.sales.tickets)}
          detail={formatRevenue(month.sales.revenue, currency)}
          hint={`${monthLabel(previousMonth.month)} (tamamı): ${ticketsText(previousMonth.sales)}`}
        />
      </dl>
    </section>
  );
}

function TopEvents({ live }: { live: SiteLive | undefined }) {
  return (
    <Section title="Bugün en çok görüntülenen etkinlikler" className="lg:col-span-4">
      {!live ? (
        <p className="text-sm text-muted-foreground">Anlık özet bekleniyor.</p>
      ) : live.topEvents.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bugün henüz etkinlik sayfası görüntülenmedi.</p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {live.topEvents.map((event, i) => (
            <li key={event.eventId} className="flex min-w-0 items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5">
              <span aria-hidden="true" className="w-4 shrink-0 text-sm text-muted-foreground tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{event.name}</span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatCount(event.views)}
                <span className="sr-only"> görüntüleme</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-muted-foreground">Bugünkü etkinlik sayfası görüntüleme sayısı.</p>
    </Section>
  );
}

function EventSalesList({ data }: { data: MonitorSiteOverview }) {
  return (
    <Section title="Etkinliklere göre bilet satışı" className="lg:col-span-8">
      {data.events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu ay henüz bilet satılmadı.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
          {data.events.map((event) => {
            const starts = new Date(event.startsAt);
            return (
              <li key={event.eventId} className="min-w-0">
                <Link
                  href={omsHref(event.eventId, "satis")}
                  className="flex min-h-11 min-w-0 touch-manipulation items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5 outline-none transition-[background-color,transform] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 [@media(hover:hover)]:hover:bg-white/10"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-medium text-white [overflow-wrap:anywhere]">{event.name}</span>
                    {Number.isNaN(starts.getTime()) ? null : (
                      <span className="text-xs text-muted-foreground">{EVENT_DATE.format(starts)}</span>
                    )}
                    <span className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="block text-muted-foreground">Bugün</span>
                        {ticketsText(event.today)} · {formatRevenue(event.today.revenue, data.currency)}
                      </span>
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="block text-muted-foreground">Bu ay</span>
                        {ticketsText(event.month)} · {formatRevenue(event.month.revenue, data.currency)}
                      </span>
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function LoadingState() {
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-12">
      <p role="status" className="sr-only">
        Satış sitesi verisi yükleniyor
      </p>
      <Skeleton aria-hidden="true" className="h-36 rounded-xl lg:col-span-4" />
      <div aria-hidden="true" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:col-span-8">
        <Skeleton className="col-span-2 h-36 rounded-xl sm:col-span-1" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
      <Skeleton aria-hidden="true" className="h-64 rounded-xl lg:col-span-6" />
      <Skeleton aria-hidden="true" className="h-64 rounded-xl lg:col-span-6" />
    </div>
  );
}

/**
 * "Satış Sitesi" bölümü: site geneli ziyaret ve bilet satışı. Anlık sayı `/api/oms/sales-site/live`'tan sekme görünürken
 * 10 sn'de bir; genel görünüm `/api/oms/sales-site`'tan en çok 60 sn'de bir (ve "Yenile" ile) gelir. Başarısız
 * yenilemede son veri kalır ve uyarı gösterilir.
 */
export function SiteOverviewView() {
  const overview = useQuery({
    queryKey: siteOverviewKey,
    queryFn: () => fetchOmsJson<MonitorSiteOverview>(`${OMS_API_PATH}/sales-site`),
    refetchOnMount: "always",
    refetchInterval: SITE_OVERVIEW_REFETCH_MS,
    retry,
  });
  // Sekme gizliyken aralıklı çekim durur (TanStack varsayılanı); sekmeye dönünce hemen çekilir.
  const live = useQuery({
    queryKey: siteLiveKey,
    queryFn: () => fetchOmsJson<SiteLive>(`${OMS_API_PATH}/sales-site/live`),
    refetchInterval: SITE_LIVE_POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: 0,
    retry,
  });

  const auth = overview.error instanceof OmsAuthError || live.error instanceof OmsAuthError;
  useEffect(() => {
    if (auth) window.location.assign(loginUrlFor(window.location.pathname));
  }, [auth]);

  const { data, refetch, isFetching, dataUpdatedAt } = overview;
  const refreshAll = () => {
    void refetch();
    void live.refetch();
  };

  if (!data) {
    if (overview.isError && !auth) {
      return (
        <div className="flex flex-col items-center gap-3 py-12">
          <p role="alert" className="text-sm text-destructive">
            Satış sitesi verisi yüklenemedi.
          </p>
          <Button type="button" onClick={refreshAll} disabled={isFetching}>
            <RefreshCw aria-hidden="true" />
            Yeniden dene
          </Button>
        </div>
      );
    }
    return <LoadingState />;
  }

  const stale = overview.isError && !auth;
  const liveData = live.data;
  const liveStale = live.isError && liveData !== undefined;
  const noVisits = data.daily.every((d) => d.visitors === 0 && d.pageViews === 0) && (liveData?.visitorsToday ?? 0) === 0;
  const noSales = data.month.sales.tickets === 0 && data.previousMonth.sales.tickets === 0 && data.daily.every((d) => d.tickets === 0);

  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-12">
      <div className="flex flex-wrap items-center justify-between gap-2 lg:col-span-12">
        <p className="text-xs text-muted-foreground tabular-nums">
          Tüm etkinlikler · Kıbrıs saati · Güncelleme {formatClock(new Date(dataUpdatedAt).toISOString())}
        </p>
        <Button type="button" variant="neutral" onClick={refreshAll} disabled={isFetching} aria-busy={isFetching}>
          <RefreshCw className={cn(isFetching && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          Yenile
        </Button>
      </div>
      {stale ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 lg:col-span-12">
          <p className="text-sm text-destructive">Güncellenemedi, son başarılı: {formatClock(new Date(dataUpdatedAt).toISOString())}</p>
          <Button type="button" size="sm" onClick={refreshAll} disabled={isFetching}>
            Yeniden dene
          </Button>
        </div>
      ) : null}
      {noVisits || noSales ? (
        <p className="rounded-lg bg-white/5 px-3 py-2 text-sm text-muted-foreground lg:col-span-12">
          {noVisits && noSales
            ? "Henüz ziyaret ya da bilet satışı kaydı yok. Rakamlar ilk ziyaret ve ilk satışla birlikte burada görünür."
            : noVisits
              ? "Son 30 günde ziyaret kaydı yok."
              : "Son iki ayda bilet satışı yok."}
        </p>
      ) : null}
      <LiveCard live={liveData} liveError={live.isError} liveStale={liveStale} />
      <Headline data={data} live={liveData} />
      <div className="min-w-0 lg:col-span-6">
        <SiteVisitorsChart daily={data.daily} />
      </div>
      <div className="min-w-0 lg:col-span-6">
        <SiteTicketsChart daily={data.daily} />
      </div>
      <TopEvents live={liveData} />
      <EventSalesList data={data} />
    </div>
  );
}
