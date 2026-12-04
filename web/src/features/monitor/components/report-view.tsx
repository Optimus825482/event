"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { formatMoney, isNegativeAmount } from "@/features/archive/format";
import { cn } from "@/lib/utils";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import { formatClock } from "../format";
import { monitorKeys } from "../keys";
import type { MonitorReport } from "../report";
import { monitorReportFileName } from "../report-file-name";
import {
  bucketClock,
  channelLabel,
  estimatesAvailable,
  fitGateFlow,
  formatFraction,
  formatMoment,
  groupSegments,
  INTERIM_NOTE,
  isTerminalSegment,
  kindLabel,
  NO_ESTIMATE,
  NO_RECORD,
  peakBucket,
  share,
} from "../report-format";
import { formatStageDuration } from "../stage-format";
import { BreakdownChart } from "./charts/breakdown-chart";
import { useEventMonitor } from "./monitor-event-provider";
import { ShareReportButton } from "./share-report-button";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";
/** Ara raporun JSON'u canlı güncellemelerle en çok bu sıklıkta yenilenir (arka plan); "Yenile" düğmesi anında çeker. */
export const REPORT_REFETCH_MS = 60_000;
/** Ekrana sığan en çok kapı dilimi (320 px'te ~135); fazlası birleştirilir. */
const GATE_MAX_SLOTS = 100;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={cn(CARD, "flex min-w-0 flex-col gap-3")}>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      {children}
    </section>
  );
}

const Missing = () => <p className="text-sm text-muted-foreground">{NO_RECORD}</p>;

function Stat({ label, value, hint, negative }: { label: string; value: string; hint?: string; negative?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg bg-white/5 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-lg font-semibold leading-tight tabular-nums [overflow-wrap:anywhere]", negative && "text-destructive")}>{value}</dd>
      {hint ? <dd className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{hint}</dd> : null}
    </div>
  );
}

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([label, value], i) => (
        <div key={`${i}:${label}`} className="col-span-2 grid grid-cols-subgrid">
          <dt className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">{label}</dt>
          <dd className="text-right tabular-nums [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function GateFlow({ flow }: { flow: NonNullable<MonitorReport["gateFlow"]> }) {
  if (flow.length === 0) return <p className="text-sm text-muted-foreground">Kapı girişi kaydı yok.</p>;
  const { buckets, minutes } = fitGateFlow(flow, GATE_MAX_SLOTS);
  const max = Math.max(1, ...buckets.map((b) => b.people));
  const peak = peakBucket(buckets);
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={`${minutes} dakikalık kapı girişleri`} className="flex h-24 items-end gap-px">
        {buckets.map((b) => (
          <li key={b.start} title={`${bucketClock(b.start)}: ${b.people} kişi`} className="flex h-full min-w-px flex-1 items-end">
            <span className="block w-full rounded-t-sm bg-gold" style={{ height: `${Math.max(b.people > 0 ? 2 : 0, share(b.people, max) * 100)}%` }} />
          </li>
        ))}
      </ul>
      <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{bucketClock(buckets[0]!.start)}</span>
        <span>Dilim: {minutes} dk</span>
        <span>{bucketClock(buckets[buckets.length - 1]!.start)}</span>
      </div>
      {peak ? <p className="text-sm text-muted-foreground">En yoğun {minutes} dakika: {bucketClock(peak.start)}, {peak.people} kişi.</p> : null}
    </div>
  );
}

function Stages({ segments }: { segments: NonNullable<MonitorReport["stageDurations"]> }) {
  const groups = groupSegments(segments);
  if (groups.length === 0) return <p className="text-sm text-muted-foreground">Aşama kaydı yok.</p>;
  const max = Math.max(0, ...segments.map((s) => s.durationMinutes ?? 0));
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.axis} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">{g.title}</h3>
          <ul className="flex flex-col gap-2">
            {g.items.map((s, i) => {
              const terminal = isTerminalSegment(s);
              const text = s.state === "pending" ? "Bekliyor" : terminal ? (s.enteredAt ? formatMoment(s.enteredAt) : "—") : formatStageDuration(s.durationMinutes);
              const fraction = terminal || s.state === "pending" ? 0 : share(s.durationMinutes ?? 0, max);
              return (
                <li key={`${s.key}-${i}`} className="flex min-w-0 flex-col gap-1">
                  <div className="flex min-w-0 justify-between gap-3 text-sm">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{s.label}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{text}</span>
                  </div>
                  <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${fraction * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Tahmin kayıtlı değilken kırılım: yalnızca gerçekleşen tutarlar, tahmin yerine açık not. */
function ActualOnlyBreakdown({ title, slices, currency }: { title: string; slices: MonitorReport["profitLoss"]["income"]; currency: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 p-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {slices.length === 0 ? (
        <p className="text-sm text-muted-foreground">Kalem yok.</p>
      ) : (
        <Rows rows={slices.map((s) => [s.label, s.actual === null ? "Girilmedi" : formatMoney(s.actual, currency)])} />
      )}
      <p className="text-xs text-muted-foreground">{NO_ESTIMATE}</p>
    </div>
  );
}

/** Raporun ekranı: modeli çizer; `null` bölümler "Kayıt yok" der. Ara raporda rakamların değişebileceği açıkça yazılır. */
export function ReportContent({ report, actions }: { report: MonitorReport; actions?: React.ReactNode }) {
  const { event, summary, attendance, sales, profitLoss, budgetVariance, casino } = report;
  const cur = event.currency;
  const m = (a: string) => formatMoney(a, cur);
  const interim = report.kind === "interim";
  const estimates = estimatesAvailable(report);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className={cn(CARD, "flex min-w-0 flex-col gap-3")}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-kind={report.kind}
            className={cn("rounded-md px-2 py-1 text-xs font-semibold", interim ? "bg-warning text-black" : "bg-action-primary text-white")}
          >
            {kindLabel(report.kind)}
          </span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {interim ? "Anlık görüntü" : "Arşivlenme"}: {formatMoment(report.generatedAt)}
          </span>
        </div>
        <h1 className="text-xl font-semibold leading-tight [overflow-wrap:anywhere]">{event.name}</h1>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {formatMoment(event.startsAt)}
          {event.venueName ? ` · ${event.venueName}` : ""}
        </p>
        {interim ? (
          <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            {INTERIM_NOTE}
          </p>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-start gap-3">
          <ShareReportButton eventId={event.id} fileName={monitorReportFileName(report)} title={event.name} version={report.generatedAt} generatedAt={report.generatedAt} />
          {actions}
        </div>
      </header>

      <Section title="Özet">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label="Satılan bilet" value={`${summary.ticketsSold} / ${summary.capacity}`} />
          <Stat label="Doluluk" value={formatFraction(summary.occupancyRate)} hint="Bilet + Casino misafiri" />
          <Stat label="Katılım" value={formatFraction(attendance.rate)} hint={`${attendance.checkedIn} / ${attendance.expected} kişi`} />
          <Stat label="Gelir" value={m(summary.incomeActual)} />
          <Stat label="Gider" value={m(summary.expenseActual)} />
          <Stat
            label="Net"
            value={m(summary.netActual)}
            hint={estimates ? `Tahmini ${m(summary.netEstimated)}` : NO_ESTIMATE}
            negative={isNegativeAmount(summary.netActual)}
          />
        </dl>
      </Section>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title="Satış ve kanallar">
          {sales.byCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Satış kaydı yok.</p>
          ) : (
            <Rows rows={sales.byCategory.map((c) => [`${c.label} (${c.issued} bilet)`, m(c.revenue)])} />
          )}
          <h3 className="text-sm font-medium text-muted-foreground">Kanallar</h3>
          {sales.channels === null ? (
            <Missing />
          ) : sales.channels.length === 0 ? (
            <p className="text-sm text-muted-foreground">Kanal satışı yok.</p>
          ) : (
            <Rows rows={sales.channels.map((c) => [`${channelLabel(c.channel)} (${c.seats} koltuk, ${c.checkedIn} giriş)`, m(c.revenue)])} />
          )}
        </Section>

        <Section title="Salon ve katılım">
          <dl className="grid grid-cols-3 gap-3">
            <Stat label="Beklenen" value={`${attendance.expected}`} />
            <Stat label="Giriş yapan" value={`${attendance.checkedIn}`} />
            <Stat label="Gelmeyen" value={`${attendance.noShow}`} />
          </dl>
          <h3 className="text-sm font-medium text-muted-foreground">Salon</h3>
          {report.floor === null ? <Missing /> : <p className="text-sm">{report.floor.tables.length} masa; ayrıntı PDF raporunda.</p>}
          <h3 className="text-sm font-medium text-muted-foreground">Kapı girişleri</h3>
          {report.gateFlow === null ? <Missing /> : <GateFlow flow={report.gateFlow} />}
        </Section>
      </div>

      <Section title="Finans">
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          {estimates ? (
            <>
              <BreakdownChart title="Gelir kırılımı" slices={profitLoss.income} currency={cur} color="income" />
              <BreakdownChart title="Gider kırılımı" slices={profitLoss.expense} currency={cur} color="expense" />
            </>
          ) : (
            <>
              <ActualOnlyBreakdown title="Gelir kırılımı" slices={profitLoss.income} currency={cur} />
              <ActualOnlyBreakdown title="Gider kırılımı" slices={profitLoss.expense} currency={cur} />
            </>
          )}
        </div>
        <Rows
          rows={[
            ["Net (gerçekleşen)", m(profitLoss.net)],
            ["Net (tahmini)", estimates ? m(summary.netEstimated) : NO_ESTIMATE],
            ["Casino payı", `${m(casino.share)} (${casino.seats} koltuk, ${casino.guests} misafir)`],
          ]}
        />
        <h3 className="text-sm font-medium text-muted-foreground">Bütçe sapması (gerçekleşen − tahmini)</h3>
        {budgetVariance.length === 0 ? (
          <p className="text-sm text-muted-foreground">Gider kalemi yok.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {budgetVariance.map((b, i) => (
              <li key={`${i}:${b.category}`} className="flex min-w-0 flex-col gap-0.5 border-b border-white/10 pb-2 last:border-0">
                <span className="font-medium [overflow-wrap:anywhere]">{b.label}</span>
                <span className="grid grid-cols-3 gap-2 text-xs tabular-nums text-muted-foreground">
                  <span className="[overflow-wrap:anywhere]">Tahmini: {estimates ? m(b.estimated) : NO_ESTIMATE}</span>
                  <span className="[overflow-wrap:anywhere]">Gerçekleşen: {b.actual === null ? "Girilmedi" : m(b.actual)}</span>
                  <span className="[overflow-wrap:anywhere]">Sapma: {estimates && b.variance !== null ? m(b.variance) : "—"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Aşama süreleri">{report.stageDurations === null ? <Missing /> : <Stages segments={report.stageDurations} />}</Section>
    </div>
  );
}

/**
 * Rapor ekranı: JSON `/api/oms/events/<id>/report`'tan istemcide gelir. Yenileme politikası: ara rapor canlı güncellemelerle
 * en çok 60 sn'de bir yenilenir (son güncelleme kaybolmaz: bekleyen tek bir zamanlayıcı kalan süre dolunca çeker);
 * kesin rapor canlı güncellemeyle hiç yenilenmez; "Yenile" anında çeker.
 */
export function ReportView({ eventId }: { eventId: string }) {
  const { lastUpdatedAt } = useEventMonitor();
  const query = useQuery({
    queryKey: monitorKeys.report(eventId),
    queryFn: () => fetchOmsJson<MonitorReport>(`${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/report`),
    refetchOnMount: "always",
    retry: (count, error) => !(error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 404)) && count < 1,
  });
  const { refetch, data, dataUpdatedAt } = query;
  const interim = data?.kind === "interim";
  const interimRef = useRef(interim);
  useEffect(() => {
    interimRef.current = interim;
  }, [interim]);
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
    if (!interimRef.current) return;
    const wait = REPORT_REFETCH_MS - (Date.now() - lastFetchAt.current);
    if (wait <= 0) return fetchNow();
    if (pending.current === null) {
      pending.current = setTimeout(() => {
        pending.current = null;
        if (interimRef.current) fetchNow();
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

  if (!data) {
    if (query.error instanceof OmsHttpError && query.error.status === 404) return <EmptyState title="Etkinlik bulunamadı" />;
    if (query.isError) {
      return (
        <div className="flex flex-col items-center gap-3 py-12">
          <p role="alert" className="text-sm text-destructive">
            Rapor yüklenemedi.
          </p>
          <Button type="button" onClick={() => void refetch()} disabled={query.isFetching}>
            <RefreshCw aria-hidden="true" />
            Yeniden dene
          </Button>
        </div>
      );
    }
    return (
      <p role="status" className="py-12 text-center text-sm text-muted-foreground">
        Rapor yükleniyor…
      </p>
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
      <ReportContent
        report={data}
        actions={
          <Button type="button" variant="neutral" onClick={fetchNow} disabled={query.isFetching} aria-busy={query.isFetching}>
            <RefreshCw className={cn(query.isFetching && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
            Yenile
          </Button>
        }
      />
    </div>
  );
}
