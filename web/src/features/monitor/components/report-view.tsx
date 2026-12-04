"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { formatMoney, isNegativeAmount } from "@/features/archive/format";
import { cn } from "@/lib/utils";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "../client-fetch";
import { OMS_API_PATH } from "../constants";
import { monitorKeys } from "../keys";
import type { MonitorReport } from "../report";
import { bucketClock, channelLabel, formatFraction, formatMoment, groupSegments, INTERIM_NOTE, isTerminalSegment, kindLabel, NO_RECORD, peakBucket, share } from "../report-format";
import { monitorReportFileName } from "../report-file-name";
import { formatStageDuration } from "../stage-format";
import { BreakdownChart } from "./charts/breakdown-chart";
import { useEventMonitor } from "./monitor-event-provider";
import { ShareReportButton } from "./share-report-button";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";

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
      {rows.map(([label, value]) => (
        <div key={label} className="col-span-2 grid grid-cols-subgrid">
          <dt className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">{label}</dt>
          <dd className="text-right tabular-nums [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function GateFlow({ flow }: { flow: NonNullable<MonitorReport["gateFlow"]> }) {
  if (flow.length === 0) return <p className="text-sm text-muted-foreground">Kapı girişi kaydı yok.</p>;
  const max = Math.max(1, ...flow.map((b) => b.people));
  const peak = peakBucket(flow);
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="15 dakikalık kapı girişleri" className="flex h-24 items-end gap-px">
        {flow.map((b) => (
          <li key={b.start} title={`${bucketClock(b.start)}: ${b.people} kişi`} className="flex h-full min-w-px flex-1 items-end">
            <span className="block w-full rounded-t-sm bg-gold" style={{ height: `${Math.max(b.people > 0 ? 2 : 0, share(b.people, max) * 100)}%` }} />
          </li>
        ))}
      </ul>
      <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{bucketClock(flow[0]!.start)}</span>
        <span>{bucketClock(flow[flow.length - 1]!.start)}</span>
      </div>
      {peak ? <p className="text-sm text-muted-foreground">En yoğun 15 dakika: {bucketClock(peak.start)}, {peak.people} kişi.</p> : null}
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

/** Raporun ekranı: modeli çizer; `null` bölümler "Kayıt yok" der. Ara raporda rakamların değişebileceği açıkça yazılır. */
export function ReportContent({ report }: { report: MonitorReport }) {
  const { event, summary, attendance, sales, profitLoss, budgetVariance, casino } = report;
  const cur = event.currency;
  const m = (a: string) => formatMoney(a, cur);
  const interim = report.kind === "interim";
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
        <ShareReportButton eventId={event.id} fileName={monitorReportFileName(report)} title={event.name} version={report.generatedAt} />
      </header>

      <Section title="Özet">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label="Satılan bilet" value={`${summary.ticketsSold} / ${summary.capacity}`} />
          <Stat label="Doluluk" value={formatFraction(summary.occupancyRate)} hint="Bilet + Casino misafiri" />
          <Stat label="Katılım" value={formatFraction(attendance.rate)} hint={`${attendance.checkedIn} / ${attendance.expected} kişi`} />
          <Stat label="Gelir" value={m(summary.incomeActual)} />
          <Stat label="Gider" value={m(summary.expenseActual)} />
          <Stat label="Net" value={m(summary.netActual)} hint={`Tahmini ${m(summary.netEstimated)}`} negative={isNegativeAmount(summary.netActual)} />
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
          <BreakdownChart title="Gelir kırılımı" slices={profitLoss.income} currency={cur} color="income" />
          <BreakdownChart title="Gider kırılımı" slices={profitLoss.expense} currency={cur} color="expense" />
        </div>
        <Rows
          rows={[
            ["Net (gerçekleşen)", m(profitLoss.net)],
            ["Net (tahmini)", m(summary.netEstimated)],
            ["Casino payı", `${m(casino.share)} (${casino.seats} koltuk, ${casino.guests} misafir)`],
          ]}
        />
        <h3 className="text-sm font-medium text-muted-foreground">Bütçe sapması (gerçekleşen − tahmini)</h3>
        {budgetVariance.length === 0 ? (
          <p className="text-sm text-muted-foreground">Gider kalemi yok.</p>
        ) : (
          <Rows
            rows={budgetVariance.map((b) => [
              b.label,
              b.variance === null ? "Girilmedi" : `${m(b.variance)} (tahmini ${m(b.estimated)})`,
            ])}
          />
        )}
      </Section>

      <Section title="Aşama süreleri">{report.stageDurations === null ? <Missing /> : <Stages segments={report.stageDurations} />}</Section>
    </div>
  );
}

/** Rapor ekranı: JSON `/api/oms/events/<id>/report`'tan istemcide gelir; ara raporda canlı anlık görüntü her tazelendiğinde yenilenir. */
export function ReportView({ eventId }: { eventId: string }) {
  const { lastUpdatedAt } = useEventMonitor();
  const query = useQuery({
    queryKey: monitorKeys.report(eventId),
    queryFn: () => fetchOmsJson<MonitorReport>(`${OMS_API_PATH}/events/${encodeURIComponent(eventId)}/report`),
    refetchOnMount: "always",
    retry: (count, error) => !(error instanceof OmsAuthError || (error instanceof OmsHttpError && error.status === 404)) && count < 1,
  });
  const { refetch, data } = query;
  const interim = data?.kind === "interim";
  const seen = useRef(lastUpdatedAt);
  useEffect(() => {
    if (seen.current === lastUpdatedAt) return;
    seen.current = lastUpdatedAt;
    if (interim) void refetch();
  }, [lastUpdatedAt, interim, refetch]);
  const auth = query.error instanceof OmsAuthError;
  useEffect(() => {
    if (auth) window.location.assign(loginUrlFor(window.location.pathname));
  }, [auth]);

  if (query.error instanceof OmsHttpError && query.error.status === 404) {
    return <EmptyState title="Etkinlik bulunamadı" />;
  }
  if (query.isError) {
    return (
      <p role="alert" className="py-12 text-center text-sm text-destructive">
        Rapor yüklenemedi.
      </p>
    );
  }
  if (!data) {
    return (
      <p role="status" className="py-12 text-center text-sm text-muted-foreground">
        Rapor yükleniyor…
      </p>
    );
  }
  return <ReportContent report={data} />;
}
