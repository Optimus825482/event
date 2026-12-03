"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  activeLeaderSubsection,
  activeTeamSection,
  LEADER_SUBSECTIONS,
  type TeamSectionKey,
  type TeamSectionTab,
} from "../team-section-paths";
import { SectionTabs } from "./section-tabs";

/** Sekme anahtarına göre varsayılan simge (sekme `icon` vermediyse). */
const DEFAULT_TAB_ICONS = {
  people: <ENTITY_ICONS.staff />,
  teams: <ENTITY_ICONS.team />,
  mine: <SECTION_ICONS.team />,
  reviews: <SECTION_ICONS.reviews />,
} as const;

/**
 * F&B "Ekip" başlığının ortak sekme çubuğu (`/staff` ve `/fnb/team/*`). Görünür sekmeleri sunucu
 * (`teamSectionTabs`) belirler; etkin sekme yoldan bulunur, `/staff` içindeki `?tab=` için sayfa `active` verir.
 * "Ekibim" etkinken kaptan panelinin alt sayfaları ikinci satırda gösterilir.
 */
export function TeamSectionTabs({
  tabs,
  active,
  className,
}: {
  tabs: readonly TeamSectionTab[];
  active?: TeamSectionKey | null;
  className?: string;
}) {
  const pathname = usePathname();
  const current = active === undefined ? activeTeamSection(pathname) : active;
  if (tabs.length === 0) return null;
  const showLeaderSections = current === "mine" && tabs.some((tab) => tab.key === "mine");
  const leaderSection = activeLeaderSubsection(pathname);

  return (
    <div className={className}>
      <SectionTabs
        label="Ekip bölümleri"
        tabs={tabs.map((tab) => ({
          href: tab.href,
          label: tab.label,
          active: tab.key === current,
          icon: tab.icon ?? DEFAULT_TAB_ICONS[tab.key],
        }))}
        className={showLeaderSections ? "mb-3" : undefined}
      />
      {showLeaderSections ? (
        <nav aria-label="Ekibim" className="mb-6 flex gap-2 overflow-x-auto p-0.5">
          {LEADER_SUBSECTIONS.map((section) => {
            const isActive = section.href === leaderSection;
            return (
              <Link
                key={section.href}
                href={section.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-sm whitespace-nowrap transition-colors duration-200 ease-out-quint",
                  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-400",
                  isActive
                    ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                    : "border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200",
                )}
              >
                {section.label}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
