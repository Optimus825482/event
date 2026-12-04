import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db, type Db } from "@/db/client";
import { artists, eventArchives, orders, paymentAttempts } from "@/db/schema";
import { toArchiveSummary } from "@/features/archive/read";
import { buildArchiveSnapshot } from "@/features/archive/snapshot";
import { changeEventStatus } from "@/features/events/service";
import { getMonitorReport } from "@/features/monitor/report";
import { managerActor, ownerActor, persistActor } from "../../helpers/actors";
import { seedScenario } from "../../helpers/archive";
import { deleteEventsById } from "../../helpers/cleanup";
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
  const created: string[] = [];
  const createdArtists: string[] = [];
  afterEach(async () => {
    const ids = created.splice(0);
    if (ids.length === 0) return;
    // `deleteEventsById` ödeme denemelerini bilmez; yalnızca bu testin siparişlerinin denemeleri kimlikle silinir.
    const orderIds = (await db.select({ id: orders.id }).from(orders).where(inArray(orders.eventId, ids))).map((o) => o.id);
    if (orderIds.length > 0) await db.delete(paymentAttempts).where(inArray(paymentAttempts.orderId, orderIds));
    await deleteEventsById(ids);
    const artistIds = createdArtists.splice(0);
    if (artistIds.length > 0) await db.delete(artists).where(inArray(artists.id, artistIds));
  });

  it("changeEventStatus ile tamamlanan etkinliğin arşivinde yeni alanlar var; rapor arşivden", async () => {
    const s = await seedScenario(db);
    created.push(s.event.id);
    createdArtists.push(s.artist.id);
    const actor = await persistActor(db, managerActor("entertainment"));
    await changeEventStatus(db, actor, { id: s.event.id, status: "completed" });

    const [row] = await db.select().from(eventArchives).where(eq(eventArchives.eventId, s.event.id));
    const details = row?.details;
    expect(details?.tables).toHaveLength(5);
    expect(details?.channels?.map((c) => c.channel)).toEqual(["online", "casino"]);
    expect(details?.canvas).not.toBeNull();
    expect(Array.isArray(details?.gateFlow)).toBe(true);
    const status = details?.stageDurations?.filter((x) => x.axis === "status") ?? [];
    expect(status.map((x) => x.key)).toContain("completed");
    expect(status.find((x) => x.key === "completed")?.state).toBe("current");
    expect(details?.stageDurations?.filter((x) => x.axis === "planning")).toHaveLength(8);

    const report = await getMonitorReport(db, ownerActor(), s.event.id);
    expect(report.kind).toBe("final");
    expect(report.summary.netActual).toBe(toArchiveSummary(row!).netActual);
    expect(report.floor?.tables).toHaveLength(5);
    expect(report.sales.channels).toHaveLength(2);
    expect(report.stageDurations).not.toBeNull();
  });
});
