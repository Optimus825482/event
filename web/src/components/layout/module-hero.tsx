import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ModuleAccent = "amber" | "cyan" | "purple" | "emerald";

const ACCENTS: Record<ModuleAccent, { glow: string; line: string; iconBox: string; icon: string; word: string }> = {
  amber: {
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(251,191,36,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(16,185,129,0.12),transparent_55%)]",
    line: "via-amber-300/70",
    iconBox: "bg-linear-to-br from-amber-400/25 to-amber-300/5 ring-amber-300/30",
    icon: "text-amber-300",
    word: "text-amber-200/90",
  },
  cyan: {
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(34,211,238,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(59,130,246,0.12),transparent_55%)]",
    line: "via-cyan-300/70",
    iconBox: "bg-linear-to-br from-cyan-400/25 to-cyan-300/5 ring-cyan-300/30",
    icon: "text-cyan-300",
    word: "text-cyan-200/90",
  },
  purple: {
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(168,85,247,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(236,72,153,0.10),transparent_55%)]",
    line: "via-purple-300/70",
    iconBox: "bg-linear-to-br from-purple-400/25 to-fuchsia-300/5 ring-purple-300/30",
    icon: "text-purple-300",
    word: "text-purple-200/90",
  },
  emerald: {
    glow: "bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(20,184,166,0.12),transparent_55%)]",
    line: "via-emerald-300/70",
    iconBox: "bg-linear-to-br from-emerald-400/25 to-teal-300/5 ring-emerald-300/30",
    icon: "text-emerald-300",
    word: "text-emerald-200/90",
  },
};

type ModuleHeroProps = {
  /** İnce ve geniş harf aralıklı modül adı, örn. "ENTERTAINMENT". */
  title: string;
  icon: ReactNode;
  accent?: ModuleAccent;
  /** Sağdaki ana eylem (örn. "Yeni Etkinlik"). */
  action?: ReactNode;
  brand?: string;
  className?: string;
};

/** Modül panosu başlığı: marka adı + modül adı, renkli ışıma ve isteğe bağlı ana eylem. */
export function ModuleHero({ title, icon, accent = "amber", action, brand = "MERIT", className }: ModuleHeroProps) {
  const tone = ACCENTS[accent];
  return (
    <header className={cn("relative overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/70 px-5 py-6 sm:px-7", className)}>
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0", tone.glow)} />
      <div aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent to-transparent", tone.line)} />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl ring-1", tone.iconBox, tone.icon)}>{icon}</div>
          <h1 className="min-w-0 text-xl font-black tracking-[0.08em] text-white sm:text-2xl">
            {brand} <span className={cn("font-light tracking-[0.16em]", tone.word)}>{title}</span>
          </h1>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </header>
  );
}
