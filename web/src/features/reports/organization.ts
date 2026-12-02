import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import {
  type ArchiveDetails,
  eventArchives,
  eventStaffAssignments,
  eventTables,
  events,
  reservations,
  servicePoints,
  staffPerformanceReviews,
  tableGroupTables,
  tableGroups,
  teamMembers,
  teams,
  tickets,
} from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import { getFinancePlan } from "@/features/finance/plan-service";
import { authorize, type Module } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { buildArchiveSnapshot, fnbStaffCount, gateBreakdown } from "@/features/archive/snapshot";
import { toArchiveSummary, type ArchiveSummary } from "@/features/archive/read";
import { getSaleSettings } from "@/features/seating/settings-service";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";

type Executor = Db | Tx;

export const ORGANIZATION_DEPARTMENTS = ["entertainment", "fnb", "casino"] as const;
export type OrganizationDepartment = (typeof ORGANIZATION_DEPARTMENTS)[number];

export const DEPARTMENT_LABELS: Record<OrganizationDepartment, string> = {
  entertainment: "Entertainment",
  fnb: "Food & Beverage",
  casino: "Casino",
};

/** Departman raporunun dayandığı modül: Entertainment arşiv, F&B personel, Casino rezervasyon izni. */
const ACCESS_MODULE: Record<OrganizationDepartment, Module> = {
  entertainment: "archive",
  fnb: "staff",
  casino: "reservations",
};

export function isOrganizationDepartment(value: string | null | undefined): value is OrganizationDepartment {
  return value !== null && value !== undefined && (ORGANIZATION_DEPARTMENTS as readonly string[]).includes(value);
}

export type OrganizationEventInfo = {
  id: string;
  name: string;
  startsAt: string;
  eventType: string | null;
  artistName: string | null;
  status: EventStatus;
  isArchived: boolean;
};

/** Ortak giriş/check-in bölümü; her departman raporunda bulunur. */
export type AttendanceReport = {
  expected: number;
  checkedIn: number;
  remaining: number;
  checkInPercentage: number;
  tickets: { issued: number; checkedIn: number };
  reservations: { expected: number; checkedIn: number; remaining: number; guestsExpected: number; guestsCheckedIn: number };
  gates: ArchiveDetails["gates"];
};

export type EntertainmentReport = {
  source: "archive" | "live";
  revision: number | null;
  archivedAt: string | null;
  summary: ArchiveSummary;
};

export type FnbReport = {
  staffCount: number;
  teamCount: number;
  groupCount: number;
  lodgeGroupCount: number;
  servicePointCount: number;
  assignmentCount: number;
  teams: { name: string; memberCount: number }[];
  groups: { name: string; groupType: string; tableCount: number; teamName: string | null }[];
  servicePoints: { name: string; requiredStaffCount: number; assignedCount: number }[];
  reviews: {
    count: number;
    completedCount: number;
    ratedCount: number;
    averageScore: number | null;
    distribution: { score: number; count: number }[];
  };
};

export type CasinoReport = {
  casinoTableCount: number;
  casinoSeatCount: number;
  reservedCount: number;
  checkedInCount: number;
  pendingCount: number;
  noShowCount: number;
  cancelledCount: number;
  reservedGuests: number;
  checkedInGuests: number;
  pendingGuests: number;
  noShowGuests: number;
  costMode: "free" | "transfer";
  transferPrice: string;
  currency: string;
};

export type OrganizationReport =
  | { department: "entertainment"; departmentLabel: string; event: OrganizationEventInfo; attendance: AttendanceReport; entertainment: EntertainmentReport }
  | { department: "fnb"; departmentLabel: string; event: OrganizationEventInfo; attendance: AttendanceReport; fnb: FnbReport }
  | { department: "casino"; departmentLabel: string; event: OrganizationEventInfo; attendance: AttendanceReport; casino: CasinoReport };

const NOT_FOUND = "Etkinlik bulunamadı";

/** Arşiv anlık görüntüsünden giriş özeti; eski kayıtlarda bekleyen/onaylı ayrımı yoktur. */
function attendanceFromArchive(summary: ArchiveSummary): AttendanceReport {
  const issued = summary.ticketsSold + summary.demoTicketsSold;
  const reservationCount = summary.reservationCount;
  const reservationRemaining = Math.max(
    0,
    reservationCount - summary.reservationsCheckedIn - summary.reservationsNoShow,
  );
  const expected = issued + reservationCount;
  const checkedIn = summary.ticketsCheckedIn + summary.reservationsCheckedIn;
  return {
    expected,
    checkedIn,
    remaining: Math.max(0, issued - summary.ticketsCheckedIn) + reservationRemaining,
    checkInPercentage: expected > 0 ? Math.round((checkedIn / expected) * 100) : 0,
    tickets: { issued, checkedIn: summary.ticketsCheckedIn },
    reservations: {
      expected: reservationCount,
      checkedIn: summary.reservationsCheckedIn,
      remaining: reservationRemaining,
      guestsExpected: summary.guestsExpected,
      guestsCheckedIn: summary.guestsCheckedIn,
    },
    gates: summary.details.gates,
  };
}

/** Canlı tablolardan giriş özeti: bilet + rezervasyon, kapı dağılımı. */
async function attendanceFromLive(ex: Executor, eventId: string): Promise<AttendanceReport> {
  const rows = await ex
    .select({
      status: reservations.status,
      n: sql<number>`count(*)::int`,
      guests: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int`,
    })
    .from(reservations)
    .where(eq(reservations.eventId, eventId))
    .groupBy(reservations.status);
  const statusRow = (status: string) => rows.find((r) => r.status === status) ?? { n: 0, guests: 0 };
  const pending = statusRow("pending");
  const confirmed = statusRow("confirmed");
  const checkedIn = statusRow("checked_in");

  const [ticketRow] = await ex
    .select({
      issued: sql<number>`count(*) filter (where ${tickets.status} = 'issued')::int`,
      checkedIn: sql<number>`count(*) filter (where ${tickets.status} = 'issued' and ${tickets.checkedInAt} is not null)::int`,
    })
    .from(tickets)
    .where(eq(tickets.eventId, eventId));
  const gates = await gateBreakdown(ex, eventId);

  const reservationExpected = pending.n + confirmed.n + checkedIn.n;
  const reservationRemaining = pending.n + confirmed.n;
  const expected = reservationExpected + (ticketRow?.issued ?? 0);
  const checkedInTotal = checkedIn.n + (ticketRow?.checkedIn ?? 0);
  return {
    expected,
    checkedIn: checkedInTotal,
    remaining: Math.max(0, (ticketRow?.issued ?? 0) - (ticketRow?.checkedIn ?? 0)) + reservationRemaining,
    checkInPercentage: expected > 0 ? Math.round((checkedInTotal / expected) * 100) : 0,
    tickets: { issued: ticketRow?.issued ?? 0, checkedIn: ticketRow?.checkedIn ?? 0 },
    reservations: {
      expected: reservationExpected,
      checkedIn: checkedIn.n,
      remaining: reservationRemaining,
      guestsExpected: pending.guests + confirmed.guests + checkedIn.guests,
      guestsCheckedIn: checkedIn.guests,
    },
    gates,
  };
}

/** Canlı arşiv görünümü: `buildArchiveSnapshot` yalnızca okur; satır biçimine çevrilir. */
async function liveArchiveSummary(ex: Executor, eventId: string): Promise<ArchiveSummary> {
  const snap = await buildArchiveSnapshot(ex, eventId);
  return toArchiveSummary({
    eventId: snap.eventId,
    revision: 0,
    archivedAt: new Date(),
    archivedBy: null,
    eventName: snap.eventName,
    startsAt: snap.startsAt,
    eventType: snap.eventType ?? null,
    artistId: snap.artistId ?? null,
    artistName: snap.artistName ?? null,
    artistFee: snap.artistFee ?? null,
    currency: snap.currency ?? "TRY",
    tableCount: snap.tableCount ?? 0,
    totalCapacity: snap.totalCapacity ?? 0,
    casinoTableCount: snap.casinoTableCount ?? 0,
    casinoSeatCount: snap.casinoSeatCount ?? 0,
    onlineTableCount: snap.onlineTableCount ?? 0,
    sellableSeatCount: snap.sellableSeatCount ?? 0,
    ticketsSold: snap.ticketsSold ?? 0,
    demoTicketsSold: snap.demoTicketsSold ?? 0,
    ticketsCheckedIn: snap.ticketsCheckedIn ?? 0,
    reservationCount: snap.reservationCount ?? 0,
    reservationsCheckedIn: snap.reservationsCheckedIn ?? 0,
    reservationsNoShow: snap.reservationsNoShow ?? 0,
    guestsExpected: snap.guestsExpected ?? 0,
    guestsCheckedIn: snap.guestsCheckedIn ?? 0,
    fnbStaffCount: snap.fnbStaffCount ?? 0,
    ticketRevenue: snap.ticketRevenue ?? "0.00",
    demoTicketRevenue: snap.demoTicketRevenue ?? "0.00",
    estimatedExpense: snap.estimatedExpense ?? "0.00",
    actualExpense: snap.actualExpense ?? "0.00",
    estimatedOtherIncome: snap.estimatedOtherIncome ?? "0.00",
    actualOtherIncome: snap.actualOtherIncome ?? "0.00",
    casinoShare: snap.casinoShare ?? "0.00",
    details: snap.details ?? { categories: [], financeItems: [], gates: [], teamCount: null },
  });
}

/** F&B: personel/ekip/grup/servis noktası atamaları ve tamamlanmış değerlendirme özeti. */
async function loadFnbReport(ex: Executor, eventId: string): Promise<FnbReport> {
  const staffCount = await fnbStaffCount(ex, eventId);

  const teamRows = await ex
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(eq(teams.eventId, eventId), eq(teams.isActive, true)))
    .orderBy(asc(teams.sortOrder), asc(teams.name));
  const teamIds = teamRows.map((t) => t.id);
  const memberRows =
    teamIds.length > 0
      ? await ex.select({ teamId: teamMembers.teamId }).from(teamMembers).where(inArray(teamMembers.teamId, teamIds))
      : [];

  const groupRows = await ex
    .select({ id: tableGroups.id, name: tableGroups.name, groupType: tableGroups.groupType, teamId: tableGroups.teamId })
    .from(tableGroups)
    .where(eq(tableGroups.eventId, eventId))
    .orderBy(asc(tableGroups.sortOrder), asc(tableGroups.name));
  const groupIds = groupRows.map((g) => g.id);
  const groupTableRows =
    groupIds.length > 0
      ? await ex
          .select({ groupId: tableGroupTables.tableGroupId })
          .from(tableGroupTables)
          .where(eq(tableGroupTables.eventId, eventId))
      : [];

  const serviceRows = await ex
    .select({ id: servicePoints.id, name: servicePoints.name, requiredStaffCount: servicePoints.requiredStaffCount })
    .from(servicePoints)
    .where(and(eq(servicePoints.eventId, eventId), eq(servicePoints.isActive, true)))
    .orderBy(asc(servicePoints.sortOrder), asc(servicePoints.name));
  const assignedRows = await ex
    .select({ servicePointId: eventStaffAssignments.servicePointId, n: sql<number>`count(*)::int` })
    .from(eventStaffAssignments)
    .where(
      and(
        eq(eventStaffAssignments.eventId, eventId),
        eq(eventStaffAssignments.isActive, true),
        isNotNull(eventStaffAssignments.servicePointId),
      ),
    )
    .groupBy(eventStaffAssignments.servicePointId);
  const [assignmentTotal] = await ex
    .select({ n: sql<number>`count(*)::int` })
    .from(eventStaffAssignments)
    .where(and(eq(eventStaffAssignments.eventId, eventId), eq(eventStaffAssignments.isActive, true)));

  const reviewRows = await ex
    .select({ overallRating: staffPerformanceReviews.overallRating, isCompleted: staffPerformanceReviews.isCompleted })
    .from(staffPerformanceReviews)
    .where(eq(staffPerformanceReviews.eventId, eventId));
  const completed = reviewRows.filter((r) => r.isCompleted);
  const rated = completed.filter((r) => r.overallRating !== null);
  const ratingSum = rated.reduce((sum, r) => sum + (r.overallRating ?? 0), 0);
  const distribution = [1, 2, 3, 4, 5].map((score) => ({
    score,
    count: rated.filter((r) => r.overallRating === score).length,
  }));

  const teamName = new Map(teamRows.map((t) => [t.id, t.name]));
  const memberCount = (id: string) => memberRows.filter((m) => m.teamId === id).length;
  const tableCount = (id: string) => groupTableRows.filter((t) => t.groupId === id).length;

  return {
    staffCount,
    teamCount: teamRows.length,
    groupCount: groupRows.length,
    lodgeGroupCount: groupRows.filter((g) => g.groupType === "loca").length,
    servicePointCount: serviceRows.length,
    assignmentCount: assignmentTotal?.n ?? 0,
    teams: teamRows.map((t) => ({ name: t.name, memberCount: memberCount(t.id) })),
    groups: groupRows.map((g) => ({
      name: g.name,
      groupType: g.groupType,
      tableCount: tableCount(g.id),
      teamName: g.teamId ? (teamName.get(g.teamId) ?? null) : null,
    })),
    servicePoints: serviceRows.map((s) => ({
      name: s.name,
      requiredStaffCount: s.requiredStaffCount,
      assignedCount: assignedRows.find((a) => a.servicePointId === s.id)?.n ?? 0,
    })),
    reviews: {
      count: reviewRows.length,
      completedCount: completed.length,
      ratedCount: rated.length,
      averageScore: rated.length > 0 ? Math.round((ratingSum / rated.length) * 10) / 10 : null,
      distribution,
    },
  };
}

/** Casino: ayrılan masa, rezervasyon durumları, misafir girişi ve iç transfer bilgisi. */
async function loadCasinoReport(ex: Executor, eventId: string, archivedCurrency: string | null): Promise<CasinoReport> {
  const tableRows = await ex
    .select({ capacity: eventTables.capacity })
    .from(eventTables)
    .where(and(eq(eventTables.eventId, eventId), eq(eventTables.allocation, "casino")));

  const statusRows = await ex
    .select({
      status: reservations.status,
      n: sql<number>`count(*)::int`,
      guests: sql<number>`coalesce(sum(${reservations.guestCount}), 0)::int`,
    })
    .from(reservations)
    .where(eq(reservations.eventId, eventId))
    .groupBy(reservations.status);
  const row = (status: string) => statusRows.find((r) => r.status === status) ?? { n: 0, guests: 0 };
  const pending = row("pending");
  const confirmed = row("confirmed");
  const checkedIn = row("checked_in");
  const noShow = row("no_show");
  const cancelled = row("cancelled");

  const plan = await getFinancePlan(ex, eventId);
  const settings = await getSaleSettings(ex, eventId);
  return {
    casinoTableCount: tableRows.length,
    casinoSeatCount: tableRows.reduce((sum, t) => sum + t.capacity, 0),
    reservedCount: pending.n + confirmed.n + checkedIn.n,
    checkedInCount: checkedIn.n,
    pendingCount: pending.n + confirmed.n,
    noShowCount: noShow.n,
    cancelledCount: cancelled.n,
    reservedGuests: pending.guests + confirmed.guests + checkedIn.guests,
    checkedInGuests: checkedIn.guests,
    pendingGuests: pending.guests + confirmed.guests,
    noShowGuests: noShow.guests,
    costMode: plan.casinoCostMode,
    transferPrice: plan.casinoTransferPrice,
    currency: archivedCurrency ?? settings.currency,
  };
}

/**
 * Departman organizasyon raporu. Arşiv varsa etkinlik başlığı ve Entertainment rakamları arşivden,
 * diğer departmanlar canlı tablolardan okunur. Yetki departmana göre kapıda denetlenir.
 */
export async function getOrganizationReport(
  ex: Executor,
  actor: Actor,
  eventId: string,
  department: OrganizationDepartment,
): Promise<OrganizationReport> {
  authorize(actor, ACCESS_MODULE[department], "view");
  if (!isUuid(eventId)) throw new DomainError("not_found", NOT_FOUND);

  const [event] = await ex.select().from(events).where(eq(events.id, eventId));
  if (!event) throw new DomainError("not_found", NOT_FOUND);
  const [archive] = await ex.select().from(eventArchives).where(eq(eventArchives.eventId, eventId));

  const eventInfo: OrganizationEventInfo = {
    id: event.id,
    name: archive?.eventName ?? event.name,
    startsAt: (archive?.startsAt ?? event.startsAt).toISOString(),
    eventType: archive?.eventType ?? event.eventType,
    artistName: archive?.artistName ?? event.artistName,
    status: event.status,
    isArchived: archive !== undefined,
  };
  const label = DEPARTMENT_LABELS[department];

  if (department === "entertainment") {
    const summary = archive ? toArchiveSummary(archive) : await liveArchiveSummary(ex, eventId);
    return {
      department,
      departmentLabel: label,
      event: eventInfo,
      attendance: archive ? attendanceFromArchive(summary) : await attendanceFromLive(ex, eventId),
      entertainment: {
        source: archive ? "archive" : "live",
        revision: archive?.revision ?? null,
        archivedAt: archive ? archive.archivedAt.toISOString() : null,
        summary,
      },
    };
  }

  const attendance = await attendanceFromLive(ex, eventId);
  if (department === "fnb") {
    return {
      department,
      departmentLabel: label,
      event: eventInfo,
      attendance,
      fnb: await loadFnbReport(ex, eventId),
    };
  }
  return {
    department,
    departmentLabel: label,
    event: eventInfo,
    attendance,
    casino: await loadCasinoReport(ex, eventId, archive?.currency ?? null),
  };
}
