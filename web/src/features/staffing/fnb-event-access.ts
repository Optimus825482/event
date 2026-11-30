import { canManageFnbCosts } from "@/features/finance/fnb-costs-service";
import type { Db, Tx } from "@/db/client";
import { can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { listReviewableEvents, type ReviewableEvent } from "@/features/reviews/queries";
import type { FnbEventAccess } from "./components/fnb-event-row";
import { canOpenTeamOrganization } from "./team-organization-access";
import { canOpenLeaderSection } from "./team-sections";

/**
 * F&B etkinlik satırı kısayollarının yetkileri; her bayrak hedef sayfanın sunucudaki denetimiyle aynıdır.
 * Değerlendirilebilir etkinlikler de döner (panodaki "bekleyen değerlendirme" sayısı için); aktör
 * değerlendirme bölümünü açamıyorsa `null`.
 */
export async function loadFnbEventAccess(
  executor: Db | Tx,
  actor: Actor,
): Promise<{ access: FnbEventAccess; reviewable: ReviewableEvent[] | null }> {
  const reviewable = canOpenLeaderSection(actor) ? await listReviewableEvents(executor, actor) : null;
  return {
    access: {
      canLayout: can(actor, "events", "view") && can(actor, "venues", "view"),
      canCosts: canManageFnbCosts(actor),
      canTeams: canOpenTeamOrganization(actor),
      canImport: can(actor, "staff", "edit") && can(actor, "events", "view"),
      canReport: can(actor, "staff", "view"),
      reviewableEventIds: new Set((reviewable ?? []).map((event) => event.id)),
    },
    reviewable,
  };
}
