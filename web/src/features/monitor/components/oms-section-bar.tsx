import Link from "next/link";
import { NavIcon } from "@/components/layout/nav-icons";
import type { NavIconName } from "@/features/auth/nav";
import { OMS_BASE_PATH, OMS_SITE_PATH } from "../constants";

export type OmsSection = "events" | "site";

const SECTIONS: readonly { key: OmsSection; label: string; href: string; icon: NavIconName }[] = [
  { key: "events", label: "Etkinlikler", href: OMS_BASE_PATH, icon: "calendar" },
  { key: "site", label: "Satış Sitesi", href: OMS_SITE_PATH, icon: "activity" },
];

// `OmsTabBar` ile aynı görsel dil: dolu yüzeyler, etkin olan altın; basışta hafif küçülme, hover yalnızca fareyle.
const ITEM =
  "flex min-h-12 w-full touch-manipulation select-none items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium leading-none outline-none transition-[background-color,transform] duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 [-webkit-touch-callout:none]";
const ON = "bg-gold text-gold-foreground";
const OFF = "bg-secondary text-slate-300 [@media(hover:hover)]:hover:bg-surface-hover [@media(hover:hover)]:hover:text-white";

/** Üst düzey alt çubuk (`/oms` ve `/oms/satis-sitesi`): iki bölüm, ikisi de dolu yüzey; etkin olan `aria-current`. */
export function OmsSectionBar({ active }: { active: OmsSection }) {
  return (
    <nav
      aria-label="Bölümler"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-md gap-1.5 px-1.5 pt-2 pb-2">
        {SECTIONS.map((section) => {
          const isActive = section.key === active;
          return (
            <li key={section.key} className="min-w-0 flex-1">
              <Link href={section.href} aria-current={isActive ? "page" : undefined} className={`${ITEM} ${isActive ? ON : OFF}`}>
                <NavIcon name={section.icon} className="size-[1.125rem] shrink-0" />
                <span className="truncate">{section.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
