import type { ReactNode } from "react";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton } from "@/components/ui/actions";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { percentChange } from "../report-math";
import { INSIGHTS_PATH, insightsQuery, type InsightDays, type InsightsState } from "../view-params";

// Rapor sekmelerinin ortak yapı taşları: panel, tablo, kart ve biçimlendiriciler.

export const numberFormat = new Intl.NumberFormat("tr-TR");
export const percentFormat = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 });
const decimalFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
export const eventDateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: APP_TIME_ZONE,
});

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
export const panelClass = cn(SURFACE, SURFACE_PADDING.md, "min-w-0");
export const linkClass = cn(
  "rounded-sm font-medium text-slate-100 underline-offset-2 transition-colors duration-200 ease-out-quint hover:text-blue-300 hover:underline",
  focusRing,
);

export const PERIOD_LABELS: Record<InsightDays, string> = { 1: "Bugün", 7: "Son 7 gün", 30: "Son 30 gün", 90: "Son 90 gün" };
const PREVIOUS_LABELS: Record<InsightDays, string> = {
  1: "düne göre",
  7: "önceki 7 güne göre",
  30: "önceki 30 güne göre",
  90: "önceki 90 güne göre",
};

export const DEVICE_LABELS = { mobile: "Telefon", tablet: "Tablet", desktop: "Bilgisayar" } as const;

export function formatPercent(value: number | null): string {
  return value === null ? "—" : percentFormat.format(value);
}

/** Süre: 60 sn altı "8,4 sn", üstü "2 dk 05 sn". */
export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) return `${decimalFormat.format(totalSeconds)} sn`;
  const whole = Math.round(totalSeconds);
  return `${numberFormat.format(Math.floor(whole / 60))} dk ${String(whole % 60).padStart(2, "0")} sn`;
}

export function formatScroll(value: number | null): string {
  return value === null ? "—" : `%${decimalFormat.format(value)}`;
}

export function Panel({
  id,
  title,
  description,
  aside,
  icon,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  /** Başlığın önündeki simge (`<ENTITY_ICONS.chart />` gibi eleman). */
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={panelClass}>
      <SectionHeading id={id} title={title} icon={icon} description={description} actions={aside} className="mb-4 sm:items-start" />
      {children}
    </section>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-700 px-4 py-8 text-center text-sm text-pretty text-slate-400">
      {children}
    </p>
  );
}

/** Hesaplanamayan hücre: görselde tire, ekran okuyucuda açıklama. */
export function Dash() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Veri yok</span>
    </>
  );
}

export function ExportLink({ href, label = "CSV indir" }: { href: string; label?: string }) {
  return (
    <ActionButton action="download" size="sm" asChild label={label}>
      <a href={href} download />
    </ActionButton>
  );
}

/** Önceki döneme göre değişim: yön oku + yüzde; renk tek başına anlam taşımaz. */
export function Delta({ current, previous, days }: { current: number; previous: number; days: InsightDays }) {
  const change = percentChange(current, previous);
  const basis = PREVIOUS_LABELS[days];
  if (change === null) {
    return <span className="text-slate-500">Önceki dönemde veri yok</span>;
  }
  if (change === 0) return <span className="text-slate-500">Değişim yok · {basis}</span>;
  const up = change > 0;
  return (
    <span className={up ? "text-emerald-300" : "text-rose-300"}>
      <span aria-hidden="true">{up ? "▲" : "▼"} </span>
      <span className="sr-only">{up ? "Artış" : "Azalış"} </span>
      <span className="tabular-nums">{percentFormat.format(Math.abs(change))}</span>
      <span className="text-slate-500"> · {basis}</span>
    </span>
  );
}

const TONES = {
  blue: { line: "via-blue-400/70", box: "bg-blue-500/15 text-blue-300 ring-blue-400/25" },
  emerald: { line: "via-emerald-400/70", box: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/25" },
  amber: { line: "via-amber-400/70", box: "bg-amber-500/15 text-amber-300 ring-amber-400/25" },
  purple: { line: "via-purple-400/70", box: "bg-purple-500/15 text-purple-300 ring-purple-400/25" },
  cyan: { line: "via-cyan-400/70", box: "bg-cyan-500/15 text-cyan-300 ring-cyan-400/25" },
} as const;

/**
 * Pano özet kartının (`SummaryTile`) karşılaştırmalı biçimi: aynı görünüm, altta önceki döneme göre değişim satırı.
 * `delta` verilmezse yalnız açıklama gösterilir (oran ve ortalama kartları).
 */
export function MetricTile({
  label,
  value,
  icon,
  tone = "blue",
  hint,
  delta,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: keyof typeof TONES;
  hint?: string;
  delta?: ReactNode;
}) {
  const accent = TONES[tone];
  return (
    <div className={cn(SURFACE, "relative min-w-0 overflow-hidden p-4")}>
      <div aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent to-transparent", accent.line)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-3xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
          <p className="mt-0.5 text-xs font-medium tracking-wide text-slate-400 uppercase">{label}</p>
        </div>
        <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg ring-1", accent.box)}>{icon}</div>
      </div>
      {hint && <p className="mt-3 text-xs text-slate-500">{hint}</p>}
      {delta && <p className={cn("text-xs", hint ? "mt-1" : "mt-3")}>{delta}</p>}
    </div>
  );
}

export type PickerOption = { value: string; label: string };

/**
 * Seçim formu (etkinlik, kıyas): JavaScript olmadan da çalışır, seçim adres çubuğuna yazılır.
 * `state` içindeki diğer alanlar gizli alan olarak taşınır; `name` alanı seçimle değişir.
 */
export function PickerForm({
  state,
  name,
  label,
  options,
  value,
  placeholder,
}: {
  state: InsightsState;
  name: "etkinlik" | "kiyas";
  label: string;
  options: readonly PickerOption[];
  value: string | null;
  placeholder: string;
}) {
  const carried = [...insightsQuery(state)].filter(([key]) => key !== name && (name !== "etkinlik" || key !== "kiyas"));
  const id = `picker-${name}`;
  return (
    <form action={INSIGHTS_PATH} method="get" className="flex min-w-0 flex-wrap items-end gap-2">
      {carried.map(([key, fieldValue]) => (
        <input key={key} type="hidden" name={key} value={fieldValue} />
      ))}
      <div className="min-w-0 flex-1 basis-56">
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-400">
          {label}
        </label>
        <select
          id={id}
          name={name}
          defaultValue={value ?? ""}
          className={cn(
            "h-11 w-full min-w-0 rounded-md border border-slate-700 bg-slate-900 px-3 text-base text-slate-100 sm:h-9 sm:text-sm",
            focusRing,
          )}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <ActionButton action="view" type="submit">
        Göster
      </ActionButton>
    </form>
  );
}
