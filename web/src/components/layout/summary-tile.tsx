import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SummaryTone = "blue" | "emerald" | "amber" | "purple" | "cyan";

const TONES: Record<SummaryTone, { line: string; box: string }> = {
  blue: { line: "via-blue-400/70", box: "bg-blue-500/15 text-blue-300 ring-blue-400/25" },
  emerald: { line: "via-emerald-400/70", box: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/25" },
  amber: { line: "via-amber-400/70", box: "bg-amber-500/15 text-amber-300 ring-amber-400/25" },
  purple: { line: "via-purple-400/70", box: "bg-purple-500/15 text-purple-300 ring-purple-400/25" },
  cyan: { line: "via-cyan-400/70", box: "bg-cyan-500/15 text-cyan-300 ring-cyan-400/25" },
};

type SummaryTileProps = {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: SummaryTone;
  hint?: string;
  className?: string;
};

/** Pano özet kartı: üst çizgisi renkli, büyük sayı, sağda simge ve altta kısa açıklama. */
export function SummaryTile({ label, value, icon, tone = "blue", hint, className }: SummaryTileProps) {
  const accent = TONES[tone];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 transition-colors duration-200 ease-out-quint hover:border-slate-500/70",
        className,
      )}
    >
      <div aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent to-transparent", accent.line)} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
          <p className="mt-0.5 truncate text-xs font-medium tracking-wide text-slate-400 uppercase">{label}</p>
        </div>
        <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg ring-1", accent.box)}>{icon}</div>
      </div>
      {hint && <p className="mt-3 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
