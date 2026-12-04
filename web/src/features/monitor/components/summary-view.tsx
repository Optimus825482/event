"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { summaryIndicators, type IndicatorTone, type SummaryIndicator } from "../summary";
import { AttentionStrip } from "./attention-strip";
import { useEventMonitor } from "./monitor-event-provider";
import { StageLine } from "./stage-line";

const BAR: Record<IndicatorTone, string> = { good: "bg-success", warn: "bg-warning", bad: "bg-destructive", neutral: "bg-gold" };
const DELTA: Record<IndicatorTone, string> = {
  good: "text-muted-foreground",
  warn: "text-warning",
  bad: "text-destructive",
  neutral: "text-muted-foreground",
};

/**
 * Değer değişince kısa bir yumuşama (200 ms, yalnızca opaklık): yeni değer %35'ten tam opaklığa gelir. Web Animations
 * yeni değişimde öncekini keser (kesilebilir). İlk çizimde ve azaltılmış harekette çalışmaz.
 */
function Value({ value }: { value: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    const el = ref.current;
    if (!el || typeof el.animate !== "function") return;
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.getAnimations?.().forEach((a) => a.cancel());
    el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }, [value]);
  return (
    <p ref={ref} className="min-w-0 break-words text-3xl font-semibold leading-none tracking-tight tabular-nums lg:text-4xl">
      {value}
    </p>
  );
}

function IndicatorCard({ indicator, className }: { indicator: SummaryIndicator; className?: string }) {
  const { label, value, delta, tone, progress } = indicator;
  return (
    <article
      data-indicator={indicator.key}
      data-tone={tone}
      className={cn("flex min-w-0 flex-col justify-between gap-3 rounded-xl bg-card p-4 ring-1 ring-white/10", className)}
    >
      <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
      <Value value={value} />
      <div className="flex min-w-0 flex-col gap-2">
        {progress !== null && (
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className={cn("h-full rounded-full motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out", BAR[tone])} style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {/* Alan her zaman yer tutar: fark olmayan kart komşusundan kısa kalmaz. */}
        <p className={cn("min-h-4 break-words text-xs leading-4 tabular-nums", DELTA[tone])}>{delta ?? " "}</p>
      </div>
    </article>
  );
}

const BUCKET_MS = 15 * 60_000;

/**
 * Canlı kapı akışı. "son 15 dk" = bitmiş son 15 dakikalık dilim (içinde olunan kısmi dilim her sınırdan sonra
 * ~0 görünürdü). Henüz bitmiş dilim yoksa sıfır yerine tire. Çubuklar son 8 dilimi (kısmi dahil) çizer.
 */
function GateFlow({ flow, now }: { flow: { start: string; people: number }[]; now: string }) {
  const recent = flow.slice(-8);
  const max = Math.max(1, ...recent.map((b) => b.people));
  const nowMs = Date.parse(now);
  const complete = flow.filter((b) => Date.parse(b.start) + BUCKET_MS <= nowMs).at(-1);
  const last = complete ? `${complete.people} kişi` : "—";
  return (
    <div data-testid="oms-gate-flow" className="flex min-w-0 items-end justify-between gap-4 rounded-xl bg-card p-4 ring-1 ring-white/10">
      <p className="text-sm tabular-nums">
        <span className="text-muted-foreground">son 15 dk: </span>
        <span className="font-semibold">{last}</span>
      </p>
      <div role="img" aria-label={`Son ${recent.length} dilimde girişler`} className="flex h-10 items-end gap-1">
        {recent.map((b) => (
          <span key={b.start} className="block w-2 rounded-sm bg-gold" style={{ height: `${Math.max(8, Math.round((b.people / max) * 100))}%` }} />
        ))}
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-12 lg:grid lg:grid-cols-12 lg:gap-6">
      <p role="status" className="sr-only">
        Özet yükleniyor
      </p>
      <div aria-hidden="true" className="contents">
        <Skeleton className="h-14 rounded-xl lg:col-span-4" />
        <div className="grid grid-cols-2 gap-3 lg:col-span-8 lg:grid-cols-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-10 rounded-xl lg:col-span-12" />
      </div>
    </div>
  );
}

const NOTICE: Partial<Record<string, string>> = { cancelled: "Etkinlik iptal edildi", completed: "Etkinlik tamamlandı" };

/** Özet ekranı: dikkat → beş gösterge → planlama aşaması. Masaüstünde 12 kolon (4 + 8, aşama çizgisi tam satır). */
export function SummaryView() {
  const { monitor, isError, refresh } = useEventMonitor();
  if (!monitor && isError) {
    return (
      <div className="lg:col-span-12">
        <EmptyState
          title="Özet alınamadı"
          description="Bağlantı kurulamadı. Birazdan yeniden deneyin."
          action={
            <Button variant="neutral" onClick={refresh}>
              Yeniden dene
            </Button>
          }
        />
      </div>
    );
  }
  if (!monitor) return <Loading />;
  const indicators = summaryIndicators(monitor);
  const notice = NOTICE[monitor.event.status];
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-12 lg:grid lg:grid-cols-12 lg:content-start lg:gap-6">
      <h2 className="min-w-0 break-words text-xl font-semibold leading-tight lg:col-span-12">{monitor.event.name}</h2>
      <div className="min-w-0 lg:col-span-4">
        {notice ? (
          <section aria-label="Durum" className="flex min-h-14 items-center rounded-xl bg-secondary px-4 py-3">
            <p className="text-base font-semibold">{notice}</p>
          </section>
        ) : (
          <AttentionStrip items={monitor.attention} eventId={monitor.event.id} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
        {/* Beş gösterge: telefonda 2 kolon; lg'de 6 kolon, ilk satır 3 x 2, ikinci satır 2 x 3 (boş yuva kalmaz). */}
        <div data-testid="oms-indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {indicators.map((i, index) => (
            <IndicatorCard key={i.key} indicator={i} className={index < 3 ? "lg:col-span-2" : "lg:col-span-3"} />
          ))}
        </div>
        {monitor.event.isLive && <GateFlow flow={monitor.gate.flow} now={monitor.generatedAt} />}
      </div>
      <section aria-label="Planlama" className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-white/10 lg:col-span-12">
        <StageLine stage={monitor.event.stage} />
      </section>
    </div>
  );
}
