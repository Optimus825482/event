import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { servicePoints } from "@/db/schema";
import { archiveEvent } from "@/features/archive/snapshot";
import { ForbiddenError } from "@/features/auth/errors";
import { getOrganizationReport } from "@/features/reports/organization";
import { adminActor, managerActor, persistActor } from "../../helpers/actors";
import { seedScenario } from "../../helpers/archive";
import { truncateAll } from "../../helpers/db";
import { createStaff, createTableGroup } from "../../helpers/factories";
import { addTeamMember, createShortReview, createTeam } from "../../helpers/fnb";

beforeEach(truncateAll);

describe("departman organizasyon raporu", () => {
  it("her departman yalnız kendi izniyle açılır; admin hepsini görür", async () => {
    const s = await seedScenario(db);
    const cases = [
      ["entertainment", managerActor("entertainment")],
      ["fnb", managerActor("fnb")],
      ["casino", managerActor("casino")],
    ] as const;
    for (const [department, actor] of cases) {
      const report = await getOrganizationReport(db, actor, s.event.id, department);
      expect(report.department).toBe(department);
      expect(report.attendance.expected).toBe(8);
    }

    await expect(getOrganizationReport(db, managerActor("entertainment"), s.event.id, "fnb")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(getOrganizationReport(db, managerActor("fnb"), s.event.id, "entertainment")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(getOrganizationReport(db, managerActor("casino"), s.event.id, "entertainment")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    for (const department of ["entertainment", "fnb", "casino"] as const) {
      expect((await getOrganizationReport(db, adminActor(), s.event.id, department)).department).toBe(department);
    }
  });

  it("Entertainment: arşiv yoksa canlı, arşiv varsa anlık görüntü; yalnız Entertainment bölümü", async () => {
    const s = await seedScenario(db);
    const live = await getOrganizationReport(db, managerActor("entertainment"), s.event.id, "entertainment");
    if (live.department !== "entertainment") throw new Error("departman yanlış");
    expect(live.entertainment.source).toBe("live");
    expect(live.entertainment.summary).toMatchObject({
      eventName: "Gala",
      artistName: "Sezen Aksu",
      tableCount: 5,
      totalCapacity: 40,
      ticketsSold: 6,
      ticketsCheckedIn: 2,
      reservationCount: 2,
      fnbStaffCount: 4,
      netActual: "-378.25",
      rates: { occupancy: 42.9, attendance: 50, noShow: 50 },
    });
    expect(live).not.toHaveProperty("fnb");
    expect(live).not.toHaveProperty("casino");
    expect(live.attendance).toMatchObject({
      expected: 8,
      checkedIn: 3,
      remaining: 5,
      checkInPercentage: 38,
      tickets: { issued: 6, checkedIn: 2 },
      reservations: { expected: 2, checkedIn: 1, remaining: 1, guestsExpected: 10, guestsCheckedIn: 6 },
    });
    expect(live.attendance.gates).toEqual([
      { gate: 1, tickets: 2, reservations: 0 },
      { gate: 2, tickets: 0, reservations: 1 },
    ]);

    await createTeam(db, { eventId: s.event.id, name: "Ekip A" });
    await db.transaction((tx) => archiveEvent(tx, s.event.id, null));
    const archived = await getOrganizationReport(db, managerActor("entertainment"), s.event.id, "entertainment");
    if (archived.department !== "entertainment") throw new Error("departman yanlış");
    expect(archived.entertainment.source).toBe("archive");
    expect(archived.entertainment.revision).toBe(1);
    expect(archived.entertainment.summary.details.teamCount).toBe(1);
    // Arşivde bekleyen/onaylı rezervasyon "gelmeyen" sayılır; kalan yalnız biletlerdir.
    expect(archived.attendance).toMatchObject({ expected: 8, checkedIn: 3, remaining: 4 });
  });

  it("F&B: personel, ekip/grup/servis noktası ve 1-5 değerlendirme dağılımı", async () => {
    const s = await seedScenario(db);
    const reviewer = await persistActor(db, managerActor("fnb"));
    const [a, b, c] = [await createStaff(db), await createStaff(db), await createStaff(db)];
    const team = await createTeam(db, { eventId: s.event.id, name: "Servis A" });
    await addTeamMember(db, team.id, a.id);
    await addTeamMember(db, team.id, b.id);
    await createTableGroup(db, s.event.id, { name: "Loca 1", groupType: "loca" });
    await db.insert(servicePoints).values({
      eventId: s.event.id,
      name: "Bar 1",
      requiredStaffCount: 2,
    });
    await createShortReview(db, {
      eventId: s.event.id,
      staffId: a.id,
      reviewerId: reviewer.id,
      overallRating: 4,
    });
    await createShortReview(db, {
      eventId: s.event.id,
      staffId: b.id,
      reviewerId: reviewer.id,
      overallRating: 2,
    });
    await createShortReview(db, {
      eventId: s.event.id,
      staffId: c.id,
      reviewerId: reviewer.id,
      overallRating: null,
      isCompleted: false,
    });

    const report = await getOrganizationReport(db, managerActor("fnb"), s.event.id, "fnb");
    if (report.department !== "fnb") throw new Error("departman yanlış");
    expect(report).not.toHaveProperty("entertainment");
    expect(report).not.toHaveProperty("casino");
    expect(report.fnb).toMatchObject({
      staffCount: 4,
      teamCount: 1,
      groupCount: 1,
      lodgeGroupCount: 1,
      servicePointCount: 1,
      assignmentCount: 3,
      teams: [{ name: "Servis A", memberCount: 2 }],
      groups: [{ name: "Loca 1", groupType: "loca", tableCount: 0, teamName: null }],
      servicePoints: [{ name: "Bar 1", requiredStaffCount: 2, assignedCount: 0 }],
    });
    expect(report.fnb.reviews).toEqual({
      count: 3,
      completedCount: 2,
      ratedCount: 2,
      averageScore: 3,
      distribution: [
        { score: 1, count: 0 },
        { score: 2, count: 1 },
        { score: 3, count: 0 },
        { score: 4, count: 1 },
        { score: 5, count: 0 },
      ],
    });
    expect(report.attendance.gates).toHaveLength(2);
  });

  it("F&B: değerlendirme yoksa ortalama boş ve dağılım sıfır", async () => {
    const s = await seedScenario(db);
    const report = await getOrganizationReport(db, managerActor("fnb"), s.event.id, "fnb");
    if (report.department !== "fnb") throw new Error("departman yanlış");
    expect(report.fnb.reviews).toMatchObject({ count: 0, completedCount: 0, ratedCount: 0, averageScore: null });
    expect(report.fnb.reviews.distribution.map((d) => d.count)).toEqual([0, 0, 0, 0, 0]);
  });

  it("Casino: ayrılan masa, rezervasyon ve misafir giriş ayrımı", async () => {
    const s = await seedScenario(db);
    const report = await getOrganizationReport(db, managerActor("casino"), s.event.id, "casino");
    if (report.department !== "casino") throw new Error("departman yanlış");
    expect(report).not.toHaveProperty("entertainment");
    expect(report).not.toHaveProperty("fnb");
    expect(report.casino).toMatchObject({
      casinoTableCount: 2,
      casinoSeatCount: 20,
      reservedCount: 2,
      checkedInCount: 1,
      pendingCount: 1,
      noShowCount: 0,
      cancelledCount: 1,
      reservedGuests: 10,
      checkedInGuests: 6,
      pendingGuests: 4,
      costMode: "free",
      currency: "TRY",
    });
    expect(report.attendance.gates).toEqual([
      { gate: 1, tickets: 2, reservations: 0 },
      { gate: 2, tickets: 0, reservations: 1 },
    ]);
  });

  it("olmayan etkinlik ve geçersiz kimlik 404", async () => {
    const actor = managerActor("entertainment");
    await expect(
      getOrganizationReport(db, actor, "00000000-0000-4000-8000-000000000000", "entertainment"),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(getOrganizationReport(db, actor, "abc", "entertainment")).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
