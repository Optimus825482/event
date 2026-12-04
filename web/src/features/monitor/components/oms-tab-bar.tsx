"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { NavIcon } from "@/components/layout/nav-icons";
import { OMS_BASE_PATH, OMS_TABS, omsHref, type OmsTab } from "../constants";
import { OMS_TAB_ICONS } from "./oms-tabs";

const ITEM =
  "flex min-h-11 w-full touch-manipulation select-none flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[0.6875rem] font-medium leading-none outline-none transition-[background-color,transform] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 lg:min-h-12 lg:flex-row lg:gap-2 lg:text-sm";
const ON = "bg-gold text-gold-foreground";
const OFF = "bg-secondary text-slate-300 [@media(hover:hover)]:hover:bg-surface-hover [@media(hover:hover)]:hover:text-white";

/**
 * Alt sekme çubuğu: her genişlikte tek gezinme. Etkinlikler + altı sekme yedi dolu yüzeydir (etkin olan altın, diğerleri
 * kart tonu). Dar ekranda sığmazsa yatay kayar ve etkin sekme görünür alana getirilir; hedefler en az 44 px.
 */
export function OmsTabBar({ eventId, active }: { eventId: string; active: OmsTab }) {
  const activeRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [active]);
  return (
    <nav
      aria-label="Etkinlik sekmeleri"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-3xl gap-1 overflow-x-auto overscroll-x-contain px-1.5 pt-2 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li className="min-w-16 flex-1">
          <Link href={OMS_BASE_PATH} className={`${ITEM} ${OFF}`}>
            <NavIcon name="calendar" className="size-[1.125rem]" />
            <span className="max-w-full truncate">Etkinlikler</span>
          </Link>
        </li>
        {OMS_TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <li key={tab.key} ref={isActive ? activeRef : undefined} className="min-w-16 flex-1">
              <Link href={omsHref(eventId, tab.key)} aria-current={isActive ? "page" : undefined} className={`${ITEM} ${isActive ? ON : OFF}`}>
                <NavIcon name={OMS_TAB_ICONS[tab.key]} className="size-[1.125rem]" />
                <span className="max-w-full truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
