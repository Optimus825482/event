import Link from "next/link";
import { cn } from "@/lib/utils";

export type SectionTabItem = { href: string; label: string; active: boolean };

/**
 * Bölüm sekme çubuğu (F&B: Şablonlar, Ekip, Etkinlikler; Entertainment: Bilet Satış). Sekmeler bağlantıdır; etkin olan
 * `aria-current="page"` taşır. Dar ekranda satır kaymaz, çubuk yatay kaydırılır.
 */
export function SectionTabs({
  label,
  tabs,
  className,
  tone = "cyan",
}: {
  label: string;
  tabs: readonly SectionTabItem[];
  className?: string;
  /** Modül vurgu rengi: F&B `cyan`, Entertainment `blue`. */
  tone?: "cyan" | "blue";
}) {
  if (tabs.length === 0) return null;
  return (
    <nav aria-label={label} className={cn("mb-6 flex gap-1 overflow-x-auto border-b border-slate-700", className)}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center border-b-2 px-4 text-sm whitespace-nowrap transition-colors duration-200 ease-out-quint",
            "focus-visible:outline-2 focus-visible:-outline-offset-2",
            tone === "blue" ? "focus-visible:outline-blue-400" : "focus-visible:outline-cyan-400",
            tab.active
              ? tone === "blue"
                ? "border-blue-400 font-medium text-blue-300"
                : "border-cyan-400 font-medium text-cyan-300"
              : "border-transparent text-slate-400 hover:text-slate-200",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
