/** Ekip sekmelerinin yol mantığı. Sunucu bağımlılığı yoktur; istemci bileşeni de kullanır. */

import type { ReactNode } from "react";

export type TeamSectionKey = "people" | "teams" | "mine" | "reviews";
export type TeamSectionTab = {
  key: TeamSectionKey;
  href: string;
  label: string;
  /** İsteğe bağlı simge (öğe); verilmezse sekme çubuğu anahtara göre varsayılan simgeyi kullanır. */
  icon?: ReactNode;
};

/** Kaptan panelinin alt sayfaları; menüde ayrı öğeleri yoktur, "Ekibim" sekmesinin altında gösterilir. */
export const LEADER_SUBSECTIONS = [
  { href: "/fnb/team", label: "Genel bakış" },
  { href: "/fnb/team/events", label: "Etkinliklerim" },
  { href: "/fnb/team/members", label: "Ekip üyeleri" },
] as const;

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Yola göre etkin sekme. `/staff` içindeki `?tab=` ayrımını sayfa kendisi bildirir. */
export function activeTeamSection(pathname: string): TeamSectionKey | null {
  if (under(pathname, "/fnb/team/reviews")) return "reviews";
  if (under(pathname, "/fnb/team")) return "mine";
  if (under(pathname, "/staff")) return "people";
  return null;
}

/** Kaptan alt sayfalarından etkin olanın adresi; eşleşme yoksa genel bakış. */
export function activeLeaderSubsection(pathname: string): string {
  const match = LEADER_SUBSECTIONS.find((section) => section.href !== "/fnb/team" && under(pathname, section.href));
  return match?.href ?? "/fnb/team";
}
