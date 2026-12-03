"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { buildCrumbs, findActiveGroup } from "./active-module";
import { ACCENT_CLASSES } from "./module-accent";
import { NavIcon } from "./nav-icons";
import type { ShellGroup } from "./shell-nav";

/** Navbar altındaki kırıntı satırı: modül rozeti → sayfa yolu pilleri. */
export function Breadcrumbs({ modules, linkable }: { modules: readonly ShellGroup[]; linkable: readonly string[] }) {
  const pathname = usePathname();
  const group = findActiveGroup(modules, pathname);
  const crumbs = buildCrumbs(pathname, new Set(linkable));
  if (!group) return null;
  const accent = ACCENT_CLASSES[group.accent];

  return (
    <nav aria-label="Sayfa yolu" className="flex h-10 items-center">
      <ol className="flex min-w-0 items-center gap-2 overflow-x-auto text-sm">
        <li>
          <span className={cn("flex max-w-[12rem] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", accent.badge)}>
            <NavIcon name={group.icon} className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{group.label}</span>
          </span>
        </li>
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${index}-${crumb.label}`} className="flex items-center gap-2">
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              {crumb.href ? (
                <Link
                  href={crumb.href}
                  className="max-w-[12rem] truncate rounded-full border border-white/[0.07] bg-secondary/70 px-3 py-1 text-xs text-slate-300 transition-colors hover:bg-secondary hover:text-white"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={last ? "page" : undefined}
                  className={cn("max-w-[12rem] truncate rounded-full px-3 py-1 text-xs", last ? "border border-white/10 bg-secondary text-white" : "border border-white/[0.07] bg-secondary/70 text-slate-400")}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
