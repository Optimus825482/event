import { Download } from "lucide-react";
import type { ReactNode } from "react";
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
export const panelClass = "min-w-0 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 sm:p-5";
export const panelTitleClass = "text-sm font-semibold tracking-wide text-slate-200 uppercase";
export const thClass = "px-3 py-2 text-right text-xs font-medium tracking-wide whitespace-nowrap text-slate-400 uppercase";
export const tdClass = "px-3 py-2.5 text-right whitespace-nowrap text-slate-200 tabular-nums";
export const firstColClass = "pl-4 text-left sm:pl-5";
export const lastColClass = "pr-4 sm:pr-5";
export const rowClass = "border-b border-slate-800 last:border-b-0";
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
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={panelClass}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className={panelTitleClass}>
            {title}
          </h2>
          {description && <p className="mt-1 max-w-prose text-xs text-pretty text-slate-400">{description}</p>}
        </div>
        {aside}
      </div>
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

/** Panel içinde kenardan kenara, kendi içinde yatay kayan tablo kabı: sayfa hiçbir genişlikte taşmaz. */
export function TableScroll({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn("relative -mx-4 overflow-x-auto sm:-mx-5", focusRing)}>
      {children}
    </div>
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
    <a
      href={href}
      download
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-700 px-3 text-xs font-medium text-slate-300 transition-[color,border-color,transform] duration-150 ease-out-quint hover:border-slate-500 hover:text-slate-100 active:scale-[0.97] motion-reduce:transform-none max-sm:min-h-11",
        focusRing,
      )}
    >
      <Download aria-hidden="true" className="size-3.5" />
      {label}
    </a>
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
    <div className="relative min-w-0 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 transition-colors duration-200 ease-out-quint hover:border-slate-500/70">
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
      <button
        type="submit"
        className={cn(
          "inline-flex h-11 shrink-0 items-center rounded-md bg-blue-500/20 px-4 text-sm font-medium text-blue-200 transition-[background-color,transform] duration-150 ease-out-quint hover:bg-blue-500/30 active:scale-[0.97] motion-reduce:transform-none sm:h-9",
          focusRing,
        )}
      >
        Göster
      </button>
    </form>
  );
}
