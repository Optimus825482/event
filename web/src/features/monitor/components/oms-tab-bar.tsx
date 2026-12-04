import Link from "next/link";
import { NavIcon } from "@/components/layout/nav-icons";
import { OMS_TABS, omsHref, type OmsTab } from "../constants";
import { OMS_TAB_ICONS } from "./oms-tabs";

/**
 * Telefonda alt sekme çubuğu (başparmak erişimi). Her sekme dolu bir yüzeydir: etkin olan altın, diğerleri
 * kart tonunda. Hedefler en az 44 px; basınca %3 küçülür (azaltılmış harekette kapalı). Masaüstünde ray kullanılır.
 */
export function OmsTabBar({ eventId, active }: { eventId: string; active: OmsTab }) {
  return (
    <nav
      aria-label="Etkinlik sekmeleri"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl gap-1.5 px-2 pt-2 pb-2">
        {OMS_TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <li key={tab.key} className="min-w-0 flex-1">
              <Link
                href={omsHref(eventId, tab.key)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-11 touch-manipulation select-none flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[0.6875rem] font-medium leading-none outline-none transition-[background-color,transform] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  isActive
                    ? "bg-gold text-gold-foreground"
                    : "bg-secondary text-slate-300 hover:bg-surface-hover hover:text-white"
                }`}
              >
                <NavIcon name={OMS_TAB_ICONS[tab.key]} className="size-[1.125rem]" />
                <span className="truncate">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
