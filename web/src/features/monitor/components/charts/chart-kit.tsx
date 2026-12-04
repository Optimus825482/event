"use client";

import { useId, useSyncExternalStore, type ReactNode } from "react";

/** Grafik renkleri: yalnızca tasarım belirteçleri (`globals.css`). Renk durumu/vurguyu söyler, miktar uzunluktur. */
export const CHART_COLORS = {
  income: "var(--chart-2)",
  expense: "var(--chart-5)",
  net: "var(--gold)",
  loss: "var(--destructive)",
  neutral: "var(--muted-foreground)",
  grid: "var(--border)",
  text: "var(--muted-foreground)",
} as const;
export type ChartColor = keyof typeof CHART_COLORS;

export const EMPTY_TEXT = "Henüz veri yok";
export const TICK_STYLE = { fill: CHART_COLORS.text, fontSize: 11 } as const;

const COMPACT_TICK = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

/** Yalnızca eksen ölçeği etiketi (geometri); gösterilen tutarlar biçimlendiriciden gelir. */
export function formatTick(value: number): string {
  return COMPACT_TICK.format(value);
}

/** Uzun kategori adı eksende kısalır; tam ad ipucunda ve rakam tablosunda durur. */
export function shortLabel(label: string, max = 14): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const reducedMotionSnapshot = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `prefers-reduced-motion: reduce` ise grafik animasyonu kapatılır. Sunucuda animasyonsuz varsayılır. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, reducedMotionSnapshot, () => true);
}

/** `url(#id)` için güvenli kimlik (`useId` iki nokta içerir). */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

export function hatchId(base: string, color: ChartColor): string {
  return `${base}-hatch-${color}`;
}

/** Tahmini dolgu deseni: soluk zemin + çapraz çizgi. Gerçekleşen dolu, tahmini taralı ve çerçeveli. */
export function HatchPattern({ base, color }: { base: string; color: ChartColor }) {
  const stroke = CHART_COLORS[color];
  return (
    <pattern id={hatchId(base, color)} patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
      <rect width="7" height="7" fill={stroke} fillOpacity="0.14" />
      <line x1="0" y1="0" x2="0" y2="7" stroke={stroke} strokeWidth="3" />
    </pattern>
  );
}

export type LegendKind = "actual" | "estimated" | "line" | "target";

/** Lejant imi: dolu = gerçekleşen, taralı + çerçeve = tahmini, düz çizgi = gerçekleşen eğri, kesikli = hedef. */
function Swatch({ kind, id }: { kind: LegendKind; id: string }) {
  const stroke = CHART_COLORS.net;
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" className="shrink-0">
      {kind === "estimated" ? (
        <>
          <defs>
            <pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--foreground)" fillOpacity="0.12" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--foreground)" strokeWidth="2.5" />
            </pattern>
          </defs>
          <rect x="1" y="1" width="16" height="10" rx="2" fill={`url(#${id})`} stroke="var(--foreground)" strokeWidth="1.5" />
        </>
      ) : null}
      {kind === "actual" ? <rect x="1" y="1" width="16" height="10" rx="2" fill="var(--foreground)" /> : null}
      {kind === "line" ? <line x1="1" y1="6" x2="17" y2="6" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" /> : null}
      {kind === "target" ? (
        <line x1="1" y1="6" x2="17" y2="6" stroke={CHART_COLORS.neutral} strokeWidth="2" strokeDasharray="4 3" />
      ) : null}
    </svg>
  );
}

export type LegendItem = { kind: LegendKind; label: string };

export function ChartLegend({ items }: { items: LegendItem[] }) {
  const base = useSvgId("legend");
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Lejant">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <Swatch kind={item.kind} id={`${base}-${item.kind}`} />
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export type TipRow = { kind: "estimated" | "actual" | "value"; label: string; text: string };
export type TipDatum = { tipTitle: string; tipRows: TipRow[] };

/** Ortak ipucu: değerler önceden biçimlenmiş dizgelerdir (grafik sayısından metin üretilmez). */
export function ChartTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }> }) {
  const datum = payload?.[0]?.payload as TipDatum | undefined;
  if (!active || !datum?.tipRows) return null;
  return (
    <div className="max-w-64 rounded-lg border border-white/15 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-surface">
      <p className="mb-1 font-semibold [overflow-wrap:anywhere]">{datum.tipTitle}</p>
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
        {datum.tipRows.map((row) => (
          <div key={row.label} className="col-span-2 grid grid-cols-subgrid">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right tabular-nums">{row.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export const TOOLTIP_PROPS = {
  cursor: { fill: "var(--accent)", fillOpacity: 0.35 },
  wrapperStyle: { outline: "none", zIndex: 10 },
  isAnimationActive: false,
} as const;

export type TableRow = { key: string; label: string; cells: string[] };

/** Metin alternatifi: tüm rakamlar ekran okuyucuya ve dokunmatik kullanıcıya açık bir tabloda durur. */
export function DataTable({ caption, headers, rows }: { caption: string; headers: string[]; rows: TableRow[] }) {
  return (
    <details className="group text-xs">
      <summary className="inline-flex min-h-11 cursor-pointer touch-manipulation select-none items-center rounded-lg bg-secondary px-3 text-secondary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-gold/70 [&::-webkit-details-marker]:hidden">
        Rakamları göster
      </summary>
      <div className="mt-2 overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-0 border-collapse text-left tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="text-muted-foreground">
              {headers.map((h, i) => (
                <th key={h} scope="col" className={`py-1 pr-2 font-medium ${i === 0 ? "" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-white/10">
                <th scope="row" className="py-1.5 pr-2 font-normal [overflow-wrap:anywhere]">
                  {row.label}
                </th>
                {row.cells.map((cell, i) => (
                  <td key={i} className="py-1.5 pl-2 text-right">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Grafik kartı: başlık, lejant, grafik (kesin yüksekli üst öğe: `ResponsiveContainer` için şart), metin alternatifi.
 * Veri yoksa eksen çizilmez, "Henüz veri yok" yazar. `summary` grafiğin erişilebilir adıdır.
 */
export function ChartCard({
  title,
  summary,
  empty,
  legend,
  height,
  table,
  children,
  controls,
}: {
  title: string;
  summary: string;
  empty: boolean;
  legend: LegendItem[];
  height: number;
  table: ReactNode;
  children: ReactNode;
  controls?: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/10 bg-card p-4 shadow-surface">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 text-base font-semibold text-white">{title}</h2>
        {controls}
      </header>
      {empty ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{EMPTY_TEXT}</p>
      ) : (
        <>
          <ChartLegend items={legend} />
          <div
            role="img"
            aria-label={summary}
            className="w-full min-w-0 touch-pan-y select-none"
            style={{ height }}
          >
            {children}
          </div>
          {table}
        </>
      )}
    </section>
  );
}
