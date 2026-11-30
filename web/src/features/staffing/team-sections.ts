import { can, type PolicyActor } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { canUseLeaderPanel } from "@/features/reviews/leader-scope";
import type { TeamSectionTab } from "./team-section-paths";

export { activeLeaderSubsection, activeTeamSection, LEADER_SUBSECTIONS } from "./team-section-paths";
export type { TeamSectionKey, TeamSectionTab } from "./team-section-paths";

/** Aktör `/fnb/team` altındaki kaptan panelini açabilir mi? (`/fnb/*` düzeni F&B üyesi olmayanı 404'e düşürür.) */
export function canOpenLeaderSection(actor: PolicyActor): boolean {
  return (isAdmin(actor) || inDepartment(actor, "fnb")) && canUseLeaderPanel(actor);
}

/**
 * F&B "Ekip" başlığının sekmeleri. Personel ve Ekipler `/staff` sayfasındadır (`staff:view`);
 * Ekibim (kaptan paneli) ve Değerlendirmeler `/fnb/team` altındadır ve yalnızca F&B üyesine/admine açıktır.
 */
export function teamSectionTabs(actor: PolicyActor): TeamSectionTab[] {
  const tabs: TeamSectionTab[] = [];
  if (can(actor, "staff", "view")) {
    tabs.push({ key: "people", href: "/staff", label: "Personel" });
    tabs.push({ key: "teams", href: "/staff?tab=teams", label: "Ekipler" });
  }
  if (canOpenLeaderSection(actor)) {
    tabs.push({ key: "mine", href: "/fnb/team", label: "Ekibim" });
    tabs.push({ key: "reviews", href: "/fnb/team/reviews", label: "Değerlendirmeler" });
  }
  return tabs;
}
