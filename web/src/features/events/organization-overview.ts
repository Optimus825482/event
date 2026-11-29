import { and, asc, count, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import {
  eventExtraStaff,
  eventStaffAssignments,
  servicePointRoleRequirements,
  staff,
  tableGroups,
  teams,
} from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import { getEvent } from "./service";

/**
 * Organizasyon alanı sayfası için salt okunur özet: etkinlik, ekip listesi ve kadro sayıları.
 * Kimlik geçersizse ya da etkinlik görünmüyorsa 404.
 */
export async function loadOrganizationOverview(eventId: string) {
  const actor = await requirePolicyActor();
  authorize(actor, "events", "view");
  if (!isUuid(eventId)) notFound();
  try {
    const event = await getEvent(db, actor, eventId);
    const [teamRows, groupCount, assignmentCount, roleRequirementCount, extraStaffCount] = await Promise.all([
      db
        .select({ id: teams.id, name: teams.name, leaderName: staff.fullName })
        .from(teams)
        .leftJoin(staff, eq(staff.id, teams.leaderStaffId))
        .where(and(eq(teams.eventId, eventId), eq(teams.isActive, true)))
        .orderBy(asc(teams.sortOrder), asc(teams.name)),
      db.select({ n: count() }).from(tableGroups).where(eq(tableGroups.eventId, eventId)),
      db.select({ n: count() }).from(eventStaffAssignments).where(eq(eventStaffAssignments.eventId, eventId)),
      db
        .select({ n: count() })
        .from(servicePointRoleRequirements)
        .where(eq(servicePointRoleRequirements.eventId, eventId)),
      db
        .select({ n: count() })
        .from(eventExtraStaff)
        .where(and(eq(eventExtraStaff.eventId, eventId), eq(eventExtraStaff.isActive, true))),
    ]);
    return {
      event,
      teams: teamRows,
      teamCount: teamRows.length,
      groupCount: groupCount[0]?.n ?? 0,
      assignmentCount: assignmentCount[0]?.n ?? 0,
      roleRequirementCount: roleRequirementCount[0]?.n ?? 0,
      extraStaffCount: extraStaffCount[0]?.n ?? 0,
    };
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  }
}
