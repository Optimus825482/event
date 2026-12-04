import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { eventArchives } from "@/db/schema";
import { toArchiveSummary } from "@/features/archive/read";
import { buildArchiveSnapshot } from "@/features/archive/snapshot";
import { changeEventStatus } from "@/features/events/service";
import { getMonitorReport } from "@/features/monitor/report";
import { managerActor, ownerActor, persistActor } from "../../helpers/actors";
import { seedScenario } from "../../helpers/archive";
import { inRollback } from "../../db/isolation";

describe("arşiv anlık görüntüsü: rapor alanları", () => {
  it("anlık görüntü masa, kanal, kapı akışı ve aşama sürelerini taşır", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const snap = await buildArchiveSnapshot(tx, s.event.id);
      expect(snap.details!.tables).toHaveLength(5);
      expect(snap.details!.channels?.map((c) => c.channel)).toEqual(["online", "casino"]);
      expect(snap.details!.channels?.find((c) => c.channel === "online")?.seats).toBe(snap.ticketsSold);
      expect(Array.isArray(snap.details!.gateFlow)).toBe(true);
      expect(snap.details!.stageDurations?.filter((x) => x.axis === "planning")).toHaveLength(8);
    }));

  it("masa satırları: tahsis, satılan, Casino misafiri, giriş; kanal ve tuval değerleri", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const snap = await buildArchiveSnapshot(tx, s.event.id);
      const byLabel = new Map(snap.details!.tables?.map((t) => [t.label, t]));
      expect(byLabel.get("O1")).toMatchObject({ capacity: 8, allocation: "online", sold: 3, casinoGuests: 0, checkedIn: 2 });
      expect(byLabel.get("O2")).toMatchObject({ allocation: "online", sold: 3, checkedIn: 0 });
      expect(byLabel.get("C1")).toMatchObject({ allocation: "casino", sold: 0, casinoGuests: 6, checkedIn: 6 });
      expect(byLabel.get("C2")).toMatchObject({ allocation: "casino", casinoGuests: 4, checkedIn: 0 });
      expect(byLabel.get("P1")).toMatchObject({ allocation: "pending", sold: 0, casinoGuests: 0 });
      expect(snap.details!.canvas).toEqual({ width: expect.any(Number), height: expect.any(Number) });
      expect(snap.details!.channels).toEqual([
        { channel: "online", seats: 6, checkedIn: 2, revenue: snap.ticketRevenue },
        { channel: "casino", seats: 10, checkedIn: 6, revenue: "0.00" },
      ]);
      expect(snap.details!.estimatedTicketRevenue).toMatch(/^-?\d+\.\d{2}$/);
    }));

  it("mevcut anlık görüntü alanları değişmez", () =>
    inRollback(async (tx) => {
      const s = await seedScenario(tx as unknown as Db);
      const snap = await buildArchiveSnapshot(tx, s.event.id);
      expect(snap.details!.categories).toHaveLength(3);
      expect(snap.details!.gates.length).toBeGreaterThan(0);
      expect(snap.ticketsSold).toBe(6);
    }));
});

describe("gerçek tamamlanma yolu", () => {
  it("changeEventStatus ile tamamlanan etkinliğin arşivinde yeni alanlar var; rapor arşivden ve kendi içinde tutarlı", () =>
    inRollback(async (tx) => {
      const ex = tx as unknown as Db;
      const s = await seedScenario(ex);
      const actor = await persistActor(ex, managerActor("entertainment"));
      await changeEventStatus(ex, actor, { id: s.event.id, status: "completed" });

      const [row] = await tx.select().from(eventArchives).where(eq(eventArchives.eventId, s.event.id));
      const details = row?.details;
      expect(details?.tables).toHaveLength(5);
      expect(details?.channels?.map((c) => c.channel)).toEqual(["online", "casino"]);
      expect(details?.canvas).not.toBeNull();
      expect(Array.isArray(details?.gateFlow)).toBe(true);
      const status = details?.stageDurations?.filter((x) => x.axis === "status") ?? [];
      expect(status.map((x) => x.key)).toContain("completed");
      expect(status.find((x) => x.key === "completed")?.state).toBe("current");
      expect(details?.stageDurations?.filter((x) => x.axis === "planning")).toHaveLength(8);

      // Tamamlanınca gelmeyen rezervasyonlar no_show olur; Casino misafiri yine "iptal dışı" tanımıyla sayılır.
      const c2 = details?.tables?.find((t) => t.label === "C2");
      expect(c2).toMatchObject({ allocation: "casino", casinoGuests: 4, checkedIn: 0 });

      const report = await getMonitorReport(tx, ownerActor(), s.event.id);
      expect(report.kind).toBe("final");
      expect(report.summary.netActual).toBe(toArchiveSummary(row!).netActual);
      expect(report.floor?.tables).toHaveLength(5);
      const tableGuests = report.floor!.tables.reduce((n, t) => n + t.casinoGuests, 0);
      const casinoChannel = report.sales.channels?.find((c) => c.channel === "casino");
      expect(tableGuests).toBe(10);
      expect(casinoChannel?.seats).toBe(tableGuests);
      expect(report.casino.guests).toBe(tableGuests);
      expect(report.attendance.expected).toBe(row!.ticketsSold + tableGuests);
      expect(report.stageDurations).not.toBeNull();
    }));
});
