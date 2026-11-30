"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NavAccent } from "@/features/auth/nav";
import { findActiveGroup, isItemActive } from "./active-module";
import { ACCENT_CLASSES } from "./module-accent";
import { NavIcon } from "./nav-icons";
import type { ShellGroup } from "./shell-nav";

/** Modül adının marka satırındaki rengi; çubuk vurgusuyla aynı aileden gelir. */
const BRAND_WORD: Record<NavAccent, string> = {
  blue: "text-blue-300",
  purple: "text-purple-300",
  emerald: "text-emerald-300",
  amber: "text-amber-300",
  cyan: "text-cyan-300",
  slate: "text-slate-300",
};

/** Masaüstü menü: marka + etkin modülün öğeleri tek bir çubukta, modül rengiyle vurgulanır. */
export function NavLinks({ modules }: { modules: readonly ShellGroup[] }) {
  const pathname = usePathname();
  const group = findActiveGroup(modules, pathname);
  if (!group) return null;
  const accent = ACCENT_CLASSES[group.accent];
  /* Kalabalık modüllerde (F&B) simgeler çubuğa sığmadığı için yalnızca geniş ekranlarda açılır. */
  const crowded = group.items.length > 8;

  return (
    <nav aria-label="Ana menü" className="hidden min-w-0 md:flex">
      <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-slate-700/60 bg-slate-900/70 p-2 shadow-sm shadow-slate-950/30">
        <Link
          href={group.items[0]?.href ?? "/"}
          aria-label={`${group.label} panosu`}
          className="hidden shrink-0 items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-slate-800/60 min-[1600px]:flex"
        >
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg border", accent.badge)}>
            <NavIcon name={group.icon} className="size-5" />
          </span>
          <span className="text-lg font-black tracking-[0.08em] whitespace-nowrap text-white">
            MERIT <span className={cn("font-light tracking-[0.14em]", BRAND_WORD[group.accent])}>{group.label.toUpperCase()}</span>
          </span>
        </Link>
        <span aria-hidden className="mx-1.5 hidden h-8 w-px shrink-0 bg-slate-700/70 min-[1600px]:block" />

        <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
          {group.items.map((item) => {
            const active = isItemActive(pathname, item, group.items);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-3 text-sm font-medium whitespace-nowrap transition-colors min-[1600px]:px-3.5 min-[1600px]:text-[15px]",
                  active ? accent.active : "text-slate-400 hover:bg-slate-800 hover:text-white",
                )}
              >
                <NavIcon name={item.icon} className={cn("hidden size-[18px]", crowded ? "min-[2100px]:block" : "2xl:block", "min-[1600px]:size-5")} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
