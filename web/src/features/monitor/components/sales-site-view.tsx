"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/features/archive/format";
import type { InsightDays } from "@/features/site-analytics/report-core";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import { formatClock } from "../format";
import type { MonitorSalesSite, SalesPriceRow, SalesTableRow } from "../sales-site";
import {
  formatCount,
  groupTablesByFloor,
  interestBars,
  SALES_PERIODS,
  salesSiteKey,
  STATUS_LABELS,
  STATUS_MARKS,
  statusCounts,
  visitorKpis,
  type KpiItem,
} from "../sales-site-format";
import { InterestChart, VisitorsChart } from "./charts/sales-site-charts";
import { useEventMonitor } from "./monitor-event-provider";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";
/** Canlı güncellemeyle en çok bu sıklıkta arka planda yenilenir; "Yenile" anında çeker. */
export const SALES_SITE_REFETCH_MS = 60_000;
/** Bu sayıdan uzun masa grubu kapalı açılır. */
export const LONG_GROUP = 12;
const NO_PRICE = "Fiyat girilmedi";

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-label={title} className={cn(CARD, "flex min-w-0 flex-col gap-3")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Kpis({ items }: { items: KpiItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="flex min-w-0 flex-col gap-1 rounded-lg bg-white/5 p-3">
          <dt className="text-xs text-muted-foreground">{k.label}</dt>
          <dd className="text-lg font-semibold leading-tight tabular-nums [overflow-wrap:anywhere]">{k.value}</dd>
          {k.hint ? <dd className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{k.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** Satış durumu null olan ama sitede "yayında değil" sayılmayacak etkinlik durumları. */
const ENDED_LABELS: Partial<Record<MonitorSalesSite["sale"]["eventStatus"], string>> = {
  completed: "Etkinlik tamamlandı",
  cancelled: "Etkinlik iptal edildi",
};

const money = (amount: string | null, currency: string) => (amount === null ? NO_PRICE : formatMoney(amount, currency));

function SaleHeader({ data }: { data: MonitorSalesSite }) {
  const { sale } = data;
  const ended = ENDED_LABELS[sale.eventStatus];
  if (!sale.published && !ended) {
    return (
      <EmptyState
        title="Satış sitesi henüz yayında değil"
        description="Etkinlik satış yüzeyinde görünmüyor; fiyatlar ve masalar aşağıda hazırlık durumuyla listelenir."
      />
    );
  }
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: APP_TIME_ZONE }) : null);
  const opens = when(sale.opensAt);
  const closes = when(sale.closesAt);
  return (
    <Section title="Satış durumu">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold",
            sale.open ? "bg-emerald-700 text-white" : "bg-slate-600 text-white",
          )}
        >
          <span aria-hidden="true">{sale.open ? "●" : "○"}</span>
          {ended ?? sale.stateLabel}
        </span>
        <span className="text-sm text-muted-foreground">Satış modu: {{ table: "Masa", quantity: "Adet", seat: "Koltuk" }[sale.mode]}</span>
      </div>
      {opens || closes ? (
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {opens ? `Açılış: ${opens}` : null}
          {opens && closes ? " · " : null}
          {closes ? `Kapanış: ${closes}` : null}
        </p>
      ) : null}
    </Section>
  );
}

function PriceList({ rows, currency }: { rows: SalesPriceRow[]; currency: string }) {
  return (
    <Section title="Fiyat listesi">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Satışa açık masa yok.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.category} className="flex min-w-0 flex-col gap-1 rounded-lg bg-white/5 p-3">
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <span className="font-medium">{r.label}</span>
                  <span className="shrink-0 tabular-nums font-semibold">{money(r.seatPrice, currency)}</span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  Koltuk başı · {formatCount(r.tables)} masa · {formatCount(r.seats)} koltuk · {formatCount(r.sold)} satıldı · {formatCount(r.remaining)} kaldı
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm tabular-nums">
              <caption className="sr-only">Kategori başına koltuk fiyatı, masa ve koltuk sayıları</caption>
              <thead>
                <tr className="text-muted-foreground">
                  {["Kategori", "Koltuk fiyatı", "Masa", "Koltuk", "Satılan", "Kalan"].map((h, i) => (
                    <th key={h} scope="col" className={cn("py-1.5 pr-3 font-medium", i > 0 && "text-right")}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.category} className="border-t border-white/10">
                    <th scope="row" className="py-2 pr-3 font-medium">
                      {r.label}
                    </th>
                    <td className="py-2 pl-3 text-right">{money(r.seatPrice, currency)}</td>
                    <td className="py-2 pl-3 text-right">{formatCount(r.tables)}</td>
                    <td className="py-2 pl-3 text-right">{formatCount(r.seats)}</td>
                    <td className="py-2 pl-3 text-right">{formatCount(r.sold)}</td>
                    <td className="py-2 pl-3 text-right">{formatCount(r.remaining)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Section>
  );
}

function StatusBadge({ status }: { status: SalesTableRow["status"] }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-white/10 px-2 py-0.5 text-xs font-medium">
      <span aria-hidden="true">{STATUS_MARKS[status]}</span>
      {STATUS_LABELS[status]}
    </span>
  );
}

function TableRows({ rows, currency }: { rows: SalesTableRow[]; currency: string }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((t) => (
        <li key={t.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-white/5 px-3 py-2 text-sm">
          <div className="flex min-w-0 flex-col">
            <span className="font-medium [overflow-wrap:anywhere]">{t.label}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t.categoryLabel} · {formatCount(t.sold)}/{formatCount(t.sellableSeats)} koltuk
            </span>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="tabular-nums font-semibold">{money(t.tablePrice, currency)}</span>
            {t.seatPrice !== null ? <span className="text-xs text-muted-foreground tabular-nums">{formatMoney(t.seatPrice, currency)} / koltuk</span> : null}
            <StatusBadge status={t.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function TableList({ tables, currency }: { tables: SalesTableRow[]; currency: string }) {
  const groups = groupTablesByFloor(tables);
  return (
    <Section title="Masalar ve fiyatları">
      <p className="text-xs text-muted-foreground tabular-nums">
        {statusCounts(tables)
          .map((c) => `${c.label}: ${formatCount(c.count)}`)
          .join(" · ")}
      </p>
      <div className="flex flex-col gap-2">
        {groups.map((g) => (
          <details key={g.floor} open={g.rows.length <= LONG_GROUP} className="group rounded-lg border border-white/10">
            <summary className="flex min-h-11 cursor-pointer touch-manipulation select-none items-center justify-between gap-2 rounded-lg bg-secondary px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-gold/70 [&::-webkit-details-marker]:hidden">
              <span>{g.title}</span>
              <span className="tabular-nums text-muted-foreground">{formatCount(g.rows.length)} masa</span>
            </summary>
            <div className="p-2">
              <TableRows rows={g.rows} currency={currency} />
            </div>
          </details>
        ))}
      </div>
    </Section>
  );
}

function Visitors({ data }: { data: MonitorSalesSite }) {
  const kpis = visitorKpis(data);
  if (!kpis || !data.visitors) {
    return (
      <Section title="Ziyaretçi istatistikleri">
        <p className="text-sm text-muted-foreground">Henüz ziyaret kaydı yok.</p>
      </Section>
    );
  }
  return (
    <>
      <Section title="Ziyaretçi istatistikleri">
        <p className="text-xs text-muted-foreground">Satış sitesinin tamamı, {SALES_PERIODS.find((p) => p.days === data.days)?.description ?? `son ${data.days} gün`}.</p>
        <Kpis items={kpis.site} />
        <h3 className="text-sm font-medium text-muted-foreground">Bu etkinlik</h3>
        {kpis.event.length > 0 ? <Kpis items={kpis.event} /> : <p className="text-sm text-muted-foreground">Bu etkinlik için dönemde ziyaret kaydı yok.</p>}
      </Section>
      <VisitorsChart daily={data.visitors.site.daily} />
    </>
  );
}

function Interest({ data }: { data: MonitorSalesSite }) {
  if (!data.interest) {
    return (
      <Section title="Ziyaretçi ilgisi">
        <p className="text-sm text-muted-foreground">Bu dönemde masa görüntüleme kaydı yok.</p>
      </Section>
    );
  }
  const { interest } = data;
  return (
    <>
      <Section title="Ziyaretçi ilgisi">
        <Kpis
          items={[
            { label: "Masa görüntüleme", value: formatCount(interest.totalViews) },
            { label: "Masa seçilme", value: formatCount(interest.totalSelects) },
          ]}
        />
      </Section>
      <InterestChart title="İlgi ve satış: kategori" rows={interestBars(interest.byCategory)} />
      <InterestChart title="En çok ilgi gören masalar" rows={interestBars(interest.topTables)} />
    </>
  );
}

/**
 * Satış ekranı: JSON `/api/oms/events/<id>/sales-site`'tan istemcide gelir. Canlı güncellemeyle en çok 60 sn'de bir
 * yenilenir (bekleyen tek zamanlayıcı kalan süre dolunca çeker); "Yenile" anında çeker.
 */
export function SalesSiteView({ eventId }: { eventId: string }) {
  const { lastUpdatedAt } = useEventMonitor();
  const [days, setDays] = useState<InsightDays>(7);
  const query = useQuery({
    queryKey: salesSiteKey(eventId, days),
    queryFn: () => fetchOmsJson<MonitorSalesSite>(`${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/sales-site?days=${days}`),
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    retry: (count, error) => !(error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 404)) && count < 1,
  });
  const { refetch, data, dataUpdatedAt } = query;
  const switching = query.isPlaceholderData;
  const lastFetchAt = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seen = useRef(lastUpdatedAt);

  useEffect(() => {
    lastFetchAt.current = Math.max(lastFetchAt.current, dataUpdatedAt);
  }, [dataUpdatedAt]);

  const fetchNow = useCallback(() => {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }
    lastFetchAt.current = Date.now();
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (seen.current === lastUpdatedAt) return;
    seen.current = lastUpdatedAt;
    const wait = SALES_SITE_REFETCH_MS - (Date.now() - lastFetchAt.current);
    if (wait <= 0) return fetchNow();
    if (pending.current === null) {
      pending.current = setTimeout(() => {
        pending.current = null;
        fetchNow();
      }, wait);
    }
  }, [lastUpdatedAt, fetchNow]);

  useEffect(
    () => () => {
      if (pending.current !== null) clearTimeout(pending.current);
    },
    [],
  );

  const auth = query.error instanceof OmsAuthError;
  useEffect(() => {
    if (auth) window.location.assign(loginUrlFor(window.location.pathname));
  }, [auth]);

  const periodGroup = (
    <div role="group" aria-label="Dönem" className="flex flex-wrap gap-1.5">
      {SALES_PERIODS.map((p) => (
        <Button
          key={p.days}
          type="button"
          size="sm"
          variant={p.days === days ? "default" : "neutral"}
          aria-pressed={p.days === days}
          className="min-h-11 lg:min-h-0"
          onClick={() => setDays(p.days)}
        >
          {p.label}
        </Button>
      ))}
    </div>
  );

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {periodGroup}
      <div className="flex items-center gap-2">
        {switching ? (
          <span role="status" className="text-xs text-muted-foreground">
            Dönem yükleniyor…
          </span>
        ) : null}
        <Button type="button" variant="neutral" className="min-h-11 lg:min-h-0" onClick={fetchNow} disabled={query.isFetching} aria-busy={query.isFetching}>
          <RefreshCw className={cn(query.isFetching && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          Yenile
        </Button>
      </div>
    </div>
  );

  if (!data) {
    if (query.error instanceof OmsHttpError && query.error.status === 404) return <EmptyState title="Etkinlik bulunamadı" />;
    if (query.isError) {
      return (
        <div className="flex min-w-0 flex-col gap-3">
          {periodGroup}
          <div className="flex flex-col items-center gap-3 py-12">
            <p role="alert" className="text-sm text-destructive">
              Satış verisi yüklenemedi.
            </p>
            <Button type="button" onClick={() => void refetch()} disabled={query.isFetching}>
              <RefreshCw aria-hidden="true" />
              Yeniden dene
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {toolbar}
        <p role="status" className="py-12 text-center text-sm text-muted-foreground">
          Satış verisi yükleniyor…
        </p>
      </div>
    );
  }

  const stale = query.isError && !auth;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {stale ? (
        <p role="alert" className="text-xs text-destructive">
          Güncellenemedi, son başarılı: {formatClock(new Date(dataUpdatedAt).toISOString())}
        </p>
      ) : null}
      {toolbar}
      <div aria-busy={switching} className={cn("flex min-w-0 flex-col gap-3 transition-opacity duration-150 motion-reduce:transition-none", switching && "opacity-60")}>
        <SaleHeader data={data} />
        <PriceList rows={data.priceList} currency={data.currency} />
        {data.tables ? <TableList tables={data.tables} currency={data.currency} /> : null}
        <Visitors data={data} />
        <Interest data={data} />
      </div>
    </div>
  );
}
