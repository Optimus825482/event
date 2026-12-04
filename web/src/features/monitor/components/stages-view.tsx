"use client";

import { Check, Circle, CircleDot, TriangleAlert } from "lucide-react";
import { PLANNING_STAGES } from "@/domain/planning-stage";
import type { StageSegment } from "@/domain/stage-segment";
import { DEPARTMENT_LABELS } from "@/features/auth/departments";
import { cn } from "@/lib/utils";
import { ATTENTION_THRESHOLDS } from "../attention";
import type { EventMonitor } from "../snapshot";
import { formatStageDuration, formatStageMoment } from "../stage-format";
import { departmentRows, type DepartmentRow } from "../stage-timeline";
import { useEventMonitor } from "./monitor-event-provider";

const CARD = "rounded-xl border border-white/10 bg-card p-4 shadow-surface";
const STALL_MINUTES = ATTENTION_THRESHOLDS.stageStallDays * 24 * 60;
const ON_SALE_INDEX = PLANNING_STAGES.indexOf("on_sale");

const STATE_TEXT = { done: "Tamamlandı", current: "Şu an", pending: "Bekliyor" } as const;
const MARKER = { done: Check, current: CircleDot, pending: Circle } as const;

/** Eski etkinlik: ulaşılmış bir parçanın girişi kayıtlı değil (ilk parça hariç). */
function hasGaps(segments: readonly StageSegment[]): boolean {
  return segments.some((s, i) => i > 0 && s.state !== "pending" && s.enteredAt === null);
}

/** Bitmiş durumda (tamamlandı/iptal) son parçanın "süresi" anlamsızdır; yalnızca giriş zamanı yazılır. */
const isTerminal = (s: StageSegment) => s.axis === "status" && (s.key === "completed" || s.key === "cancelled");

function SegmentTimes({ segment }: { segment: StageSegment }) {
  if (segment.state === "pending") return null;
  if (segment.enteredAt === null) {
    return <p className="mt-0.5 text-xs text-muted-foreground">Geçmiş kaydı yok</p>;
  }
  const showDuration = !isTerminal(segment);
  let duration: string | null = null;
  if (showDuration) {
    duration =
      segment.durationMinutes === null
        ? "Süre kaydı yok"
        : segment.state === "current"
          ? `${formatStageDuration(segment.durationMinutes)} süredir`
          : formatStageDuration(segment.durationMinutes);
  }
  return (
    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
      <time dateTime={segment.enteredAt}>{formatStageMoment(segment.enteredAt)}</time>
      {duration ? <span> · {duration}</span> : null}
    </p>
  );
}

function SegmentItem({ segment, stalled, last }: { segment: StageSegment; stalled: boolean; last: boolean }) {
  const Marker = MARKER[segment.state];
  const reached = segment.state !== "pending";
  return (
    <li aria-current={segment.state === "current" ? "step" : undefined} className={cn("relative flex min-w-0 gap-3", !last && "pb-5")}>
      {last ? null : <span aria-hidden="true" className="absolute bottom-0 left-3 top-7 w-px -translate-x-1/2 bg-white/15" />}
      <span
        aria-hidden="true"
        className={cn(
          "relative mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border",
          segment.state === "done" && "border-emerald-400/40 bg-emerald-500/20 text-emerald-300",
          segment.state === "current" && "border-gold bg-gold text-gold-foreground",
          segment.state === "pending" && "border-white/25 bg-card text-muted-foreground",
        )}
      >
        <Marker className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className={cn("min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]", reached ? "text-white" : "text-muted-foreground")}>
            {segment.label}
          </h3>
          <span
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
              segment.state === "current" ? "border-gold/50 bg-gold/15 text-gold" : "border-white/15 text-muted-foreground",
            )}
          >
            {STATE_TEXT[segment.state]}
          </span>
          {stalled ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/25 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">
              <TriangleAlert aria-hidden="true" className="size-3" />
              Uzun süredir bekliyor
            </span>
          ) : null}
        </div>
        {segment.department ? <p className="mt-0.5 text-xs text-muted-foreground">{DEPARTMENT_LABELS[segment.department]}</p> : null}
        <SegmentTimes segment={segment} />
        {segment.actorName ? (
          <p className="mt-0.5 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{segment.actorName} tarafından</p>
        ) : null}
      </div>
    </li>
  );
}

function Line({
  title,
  id,
  segments,
  stalledKey,
}: {
  title: string;
  id: string;
  segments: readonly StageSegment[];
  stalledKey: string | null;
}) {
  return (
    <section aria-labelledby={id} className={CARD}>
      <h2 id={id} className="text-base font-semibold text-white">
        {title}
      </h2>
      {hasGaps(segments) ? (
        <p className="mt-1 text-xs text-muted-foreground">Bu etkinliğin geçiş geçmişi eksik kaydedilmiş; bilinmeyen zamanlar boş bırakıldı.</p>
      ) : null}
      <ol className="mt-4 flex flex-col">
        {segments.map((s, i) => (
          <SegmentItem key={`${s.key}-${i}`} segment={s} stalled={s.key === stalledKey && s.state === "current"} last={i === segments.length - 1} />
        ))}
      </ol>
    </section>
  );
}

function DepartmentItem({ row }: { row: DepartmentRow }) {
  const waiting = row.pending.length > 0;
  return (
    <li className="min-w-0 border-t border-white/10 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="min-w-0 break-words text-sm font-semibold text-white [overflow-wrap:anywhere]">{row.label}</h3>
        {row.overdue ? (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/25 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">
            <TriangleAlert aria-hidden="true" className="size-3" />
            Gecikmiş
          </span>
        ) : null}
      </div>
      {waiting ? (
        <>
          <ul className="mt-1 flex flex-col gap-0.5 text-sm text-foreground">
            {row.pending.map((s) => (
              <li key={s.key} className="break-words [overflow-wrap:anywhere]">
                Bekleyen: {s.label}
              </li>
            ))}
          </ul>
          {row.done > 0 ? <p className="mt-0.5 text-xs text-muted-foreground">Tamamlanan {row.done} aşama</p> : null}
        </>
      ) : (
        <p className="mt-0.5 text-sm text-muted-foreground">Tamamlanan {row.done} aşama</p>
      )}
    </li>
  );
}

function Readiness({ monitor, now }: { monitor: EventMonitor; now: Date }) {
  const rows = departmentRows(monitor.timeline, now);
  const { servicePoints, staffedPoints } = monitor.readiness.staffing;
  // Bekleyeni olan (gecikmiş önce) açık; hepsi tamamlanan departmanlar sonda tek satıra iner.
  const sorted = [...rows].sort((a, b) => Number(b.overdue) - Number(a.overdue) || Number(b.pending.length > 0) - Number(a.pending.length > 0));
  return (
    <section aria-labelledby="oms-dept-readiness" className={CARD}>
      <h2 id="oms-dept-readiness" className="text-base font-semibold text-white">
        Departman hazırlığı
      </h2>
      <ul className="mt-4 flex flex-col">
        {sorted.map((row) => (
          <DepartmentItem key={row.department} row={row} />
        ))}
      </ul>
      <p className="mt-3 border-t border-white/10 pt-3 text-sm tabular-nums text-foreground">
        Personel: {staffedPoints}/{servicePoints} nokta hazır
      </p>
    </section>
  );
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Aşamalar yükleniyor" className="flex flex-col gap-4">
      {[0, 1].map((i) => (
        <div key={i} className={cn(CARD, "flex flex-col gap-4")}>
          <div className="h-5 w-40 animate-pulse rounded-md bg-white/10 motion-reduce:animate-none" />
          {[0, 1, 2].map((j) => (
            <div key={j} className="h-10 animate-pulse rounded-md bg-white/5 motion-reduce:animate-none" />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Aşamalar ekranı: planlama çizgisi, durum çizgisi ve departman hazırlığı (telefonda dikey, geniş ekranda yan yana). */
export function StagesView() {
  const { monitor } = useEventMonitor();
  if (!monitor) return <Loading />;

  const now = new Date(monitor.generatedAt);
  const { event, timeline } = monitor;
  const closed = event.status === "completed" || event.status === "cancelled";
  const current = timeline.planning.find((s) => s.state === "current");
  const stalled =
    !closed &&
    current !== undefined &&
    PLANNING_STAGES.indexOf(event.stage) < ON_SALE_INDEX &&
    (current.durationMinutes ?? 0) > STALL_MINUTES;

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">
      <Line title="Planlama aşamaları" id="oms-planning-line" segments={timeline.planning} stalledKey={stalled ? current.key : null} />
      <div className="flex min-w-0 flex-col gap-4">
        <Line title="Etkinlik durumu" id="oms-status-line" segments={timeline.status} stalledKey={null} />
        <Readiness monitor={monitor} now={now} />
      </div>
    </div>
  );
}
