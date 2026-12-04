import Link from "next/link";
import { NavIcon } from "@/components/layout/nav-icons";
import { OMS_BASE_PATH, OMS_TABS, omsHref, type OmsTab } from "../constants";
import { OMS_TAB_ICONS } from "./oms-tabs";

const ITEM =
  "flex min-h-11 touch-manipulation select-none items-center gap-2.5 rounded-lg px-3 text-sm font-medium outline-none transition-[background-color,transform] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";
const ON = "bg-gold text-gold-foreground";
const OFF = "bg-secondary text-slate-300 hover:bg-surface-hover hover:text-white";

/** Masaüstü sol rayı: Etkinlikler + (etkinlik seçiliyse) aynı altı sekme. Telefonda gizlidir; orada alt çubuk vardır. */
export function OmsRail({ eventId, active }: { eventId: string | null; active: OmsTab | null }) {
  const onList = eventId === null || active === null;
  return (
    <aside className="hidden border-r border-white/10 bg-card lg:flex lg:flex-col">
      <nav aria-label="OMS gezinmesi" className="sticky top-0 flex flex-col gap-1.5 p-3 pt-5">
        <Link href={OMS_BASE_PATH} aria-current={onList ? "page" : undefined} className={`${ITEM} ${onList ? ON : OFF}`}>
          <NavIcon name="calendar" className="size-4" />
          Etkinlikler
        </Link>
        {eventId !== null &&
          OMS_TABS.map((tab) => {
            const isActive = tab.key === active;
            return (
              <Link
                key={tab.key}
                href={omsHref(eventId, tab.key)}
                aria-current={isActive ? "page" : undefined}
                className={`${ITEM} ${isActive ? ON : OFF}`}
              >
                <NavIcon name={OMS_TAB_ICONS[tab.key]} className="size-4" />
                {tab.label}
              </Link>
            );
          })}
      </nav>
    </aside>
  );
}
