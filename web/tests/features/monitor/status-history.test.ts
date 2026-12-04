import { eq } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventArchives, eventStatusTransitions, events } from "@/db/schema";
import { advanceEventLifecycle } from "@/features/events/auto-transition";
import { cancelEvent } from "@/features/events/cancellation";
import { changeEventStatus } from "@/features/events/service";
import { listStatusTransitions, recordStatusTransition } from "@/features/events/status-history";
import { transitionStage } from "@/features/planning/stage-service";
import { closeRealtime } from "@/features/realtime/listener";
import { adminActor, managerActor, persistActor } from "../../helpers/actors";
import { deleteEventsById, deleteUsersById } from "../../helpers/cleanup";
import * as f from "../../helpers/factories";
import { inRollback } from "../../db/isolation";
import { watchEvents } from "../realtime/emitted";

const eventIds: string[] = [];
const userIds: string[] = [];

async function actorOf(kind: "admin" | "fnb") {
  const actor = await persistActor(db, kind === "admin" ? adminActor() : managerActor("fnb"));
  userIds.push(actor.id);
  return actor;
}

async function eventOf(o: Parameters<typeof f.createEvent>[1] = {}) {
  const event = await f.createEvent(db, o);
  eventIds.push(event.id);
  return event;
}

const statusRows = (eventId: string) =>
  db.select().from(eventStatusTransitions).where(eq(eventStatusTransitions.eventId, eventId)).orderBy(eventStatusTransitions.createdAt, eventStatusTransitions.id);

afterEach(async () => {
  await deleteEventsById(eventIds.splice(0));
  await deleteUsersById(userIds.splice(0));
});

afterAll(async () => {
  await closeRealtime();
});

describe("durum geçmişi yazımı", () => {
  it("recordStatusTransition satır yazar ve okuma işlevi sırayla döndürür", () =>
    inRollback(async (tx) => {
      const e = await f.createEvent(tx);
      await recordStatusTransition(tx, { eventId: e.id, from: "draft", to: "published", actorId: null });
      await recordStatusTransition(tx, { eventId: e.id, from: "published", to: "active", actorId: null });
      const rows = await tx.select().from(eventStatusTransitions).where(eq(eventStatusTransitions.eventId, e.id));
      expect(rows).toHaveLength(2);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ fromStatus: "draft", toStatus: "published", actorId: null }),
          expect.objectContaining({ fromStatus: "published", toStatus: "active", actorId: null }),
        ]),
      );
      const items = await listStatusTransitions(tx, e.id);
      expect(items.map((i) => [i.from, i.to])).toEqual([
        ["draft", "published"],
        ["published", "active"],
      ]);
      expect(items[0]?.at).toBeInstanceOf(Date);
      expect(await listStatusTransitions(tx, "00000000-0000-4000-8000-000000000000")).toEqual([]);
    }));

  it("yayınlama geçmişe yazılır ve stage.changed tam bir kez yayılır", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id, status: "draft" });
    const w = await watchEvents(event.id);
    try {
      await w.discardSetup();
      await changeEventStatus(db, actor, { id: event.id, status: "published" });
      expect(await w.settled()).toEqual(["stage.changed"]);
    } finally {
      w.stop();
    }
    expect(await statusRows(event.id)).toMatchObject([{ fromStatus: "draft", toStatus: "published", actorId: actor.id }]);
  });

  it("geçersiz geçiş geçmişe satır yazmaz", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id, status: "draft" });
    await expect(changeEventStatus(db, actor, { id: event.id, status: "completed" })).rejects.toBeDefined();
    expect(await statusRows(event.id)).toEqual([]);
  });

  it("elle başlatma ve tamamlama aktörlü yazılır, tamamlanma arşive girer", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id, status: "published", startsAt: new Date(Date.now() - 60_000) });
    await changeEventStatus(db, actor, { id: event.id, status: "active" });
    await changeEventStatus(db, actor, { id: event.id, status: "completed" });
    expect(await statusRows(event.id)).toMatchObject([
      { fromStatus: "published", toStatus: "active", actorId: actor.id },
      { fromStatus: "active", toStatus: "completed", actorId: actor.id },
    ]);
    const archives = await db.select().from(eventArchives).where(eq(eventArchives.eventId, event.id));
    expect(archives).toHaveLength(1);
  });

  it("iptal geçmişe yazılır", async () => {
    const admin = await actorOf("admin");
    const event = await eventOf({ status: "draft" });
    await cancelEvent(db, admin, { id: event.id });
    expect(await statusRows(event.id)).toMatchObject([{ fromStatus: "draft", toStatus: "cancelled", actorId: admin.id }]);
  });

  it("yayınlanmış etkinliğin iptali önceki durumu from olarak yazar", async () => {
    const admin = await actorOf("admin");
    const event = await eventOf({ status: "published" });
    await cancelEvent(db, admin, { id: event.id });
    expect(await statusRows(event.id)).toMatchObject([{ fromStatus: "published", toStatus: "cancelled", actorId: admin.id }]);
  });

  it("otomatik başlatma ve tamamlama aktörsüz yazılır", async () => {
    const startsAt = new Date("2027-01-10T18:00:00Z");
    const event = await eventOf({ status: "published", startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000) });
    await advanceEventLifecycle(new Date(startsAt.getTime() + 60_000));
    expect((await statusRows(event.id)).map((r) => [r.fromStatus, r.toStatus, r.actorId])).toEqual([["published", "active", null]]);
    await advanceEventLifecycle(new Date(startsAt.getTime() + 2 * 24 * 3_600_000));
    expect((await statusRows(event.id)).map((r) => [r.fromStatus, r.toStatus, r.actorId])).toEqual([
      ["published", "active", null],
      ["active", "completed", null],
    ]);
    const [row] = await db.select({ status: events.status }).from(events).where(eq(events.id, event.id));
    expect(row?.status).toBe("completed");
    const archives = await db.select().from(eventArchives).where(eq(eventArchives.eventId, event.id));
    expect(archives).toHaveLength(1);
  });

  it("etkinlik silinince geçmişi de silinir (cascade)", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id, status: "draft" });
    await changeEventStatus(db, actor, { id: event.id, status: "published" });
    await deleteEventsById(eventIds.splice(0));
    expect(await statusRows(event.id)).toEqual([]);
  });

  it("planlama geçişi stage.changed yayar ve durum geçmişine yazmaz", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id });
    await f.createTable(db, event.id, { label: "M01" });
    const w = await watchEvents(event.id);
    try {
      await w.discardSetup();
      await transitionStage(db, fnb, { eventId: event.id, expected: "defined", kind: "advance" });
      expect(await w.settled()).toEqual(["stage.changed"]);
    } finally {
      w.stop();
    }
    expect(await statusRows(event.id)).toEqual([]);
  });
});
