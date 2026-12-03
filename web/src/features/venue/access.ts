import { can, type PolicyActor } from "@/features/auth/policy";

/**
 * `/events/[id]/venue` sayfasının girişiyle aynı koşul (`loadVenueEditor`: `events:view` + `venues:view`).
 * Bağlantı yalnızca açılabilecek kullanıcıya gösterilir; düzenleme yetkisi sayfanın kendi içinde ayrıca denetlenir.
 */
export function canOpenVenueEditor(actor: PolicyActor): boolean {
  return can(actor, "events", "view") && can(actor, "venues", "view");
}
