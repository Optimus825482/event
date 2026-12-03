"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NavAccent } from "@/features/auth/nav";
import { findActiveGroup, isItemActive } from "./active-module";
import { ACCENT_CLASSES } from "./module-accent";
import { SURFACE_INSET } from "@/components/ui/surface";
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
  /*
   * Simge lg'den (1024px) itibaren her öğede görünür. Etiketler sığmayan genişliklerde yalnızca etkin öğe simge+etiket
   * gösterir; diğerleri simge + ipucu (`title`) olur, etiket ekran okuyucuya kalır (bağlantı adı değişmez):
   * ≤5 kısa etiketli öğe: her zaman etiketli · 6–8 öğe ya da uzun etiketler: 1280px altında simgeli · >8 öğe: 1600px altında simgeli.
   * Marka satırı 6+ öğeli modüllerde yalnızca 1920px'ten sonra açılır.
   */
  const crowded = group.items.length > 8;
  // Etiketleri uzun az öğeli modül (ör. Sistem Yönetimi) 1280px'te marka satırıyla birlikte çubuğa sığmaz: marka 1440px'ten itibaren.
  const longLabels = group.items.length <= 5 && group.items.reduce((n, i) => n + i.label.length, group.label.length) > 70;
  // Tailwind sınıfları tam metin olarak bulunmalı (birleştirme yok).
  const many = group.items.length > 5;
  const brandFlex = many ? "hidden min-[1920px]:flex" : longLabels ? "hidden min-[1440px]:flex" : "hidden min-[1280px]:flex";
  const brandBlock = many ? "hidden min-[1920px]:block" : longLabels ? "hidden min-[1440px]:block" : "hidden min-[1280px]:block";
  const iconOnlyIdle = crowded
    ? "lg:max-[1599px]:sr-only"
    : many || longLabels
      ? "lg:max-[1279px]:sr-only"
      : "";
  const collapsible = iconOnlyIdle !== "";

  return (
    <nav aria-label="Ana menü" className="hidden min-w-0 md:flex">
      <div
        className={cn(
          SURFACE_INSET,
          "flex min-w-0 items-center rounded-xl p-2",
          crowded ? "gap-1" : "gap-1.5",
        )}
      >
        <Link
          href={group.items[0]?.href ?? "/"}
          aria-label={`${group.label} panosu`}
          className={cn(
            "shrink-0 items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-slate-800/60",
            brandFlex,
          )}
        >
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg border", accent.badge)}>
            <NavIcon name={group.icon} className="size-5" />
          </span>
          <span
            className={cn(
              "font-[family-name:var(--font-cinzel)] font-semibold tracking-[0.1em] whitespace-nowrap",
              crowded ? "text-lg" : "text-xl min-[1600px]:text-2xl",
              BRAND_WORD[group.accent],
            )}
          >
            {group.label.toUpperCase()}
          </span>
        </Link>
        <span
          aria-hidden
          className={cn(
            "mx-1.5 h-8 w-px shrink-0 bg-border",
            brandBlock,
          )}
        />

        <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
          {group.items.map((item) => {
            const active = isItemActive(pathname, item, group.items);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-2 rounded-lg py-3 text-sm font-medium whitespace-nowrap transition-colors",
                  crowded ? "px-2.5" : "px-2.5 min-[1600px]:px-3",
                  active ? accent.active : "bg-secondary/60 text-slate-300 hover:bg-secondary hover:text-white",
                )}
                title={collapsible && !active ? item.label : undefined}
              >
                <NavIcon name={item.icon} className="hidden size-[18px] shrink-0 lg:block" />
                <span className={active ? undefined : iconOnlyIdle}>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
