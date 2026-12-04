import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { staff } from "@/db/schema";
import type { Actor } from "@/features/auth/session";
import { advanceEventLifecycle } from "@/features/events/auto-transition";
import { changeEventStatus, updateEvent } from "@/features/events/service";
import { cancelEvent } from "@/features/events/cancellation";
import { createFnbCost, deleteFnbCost, updateFnbCost } from "@/features/finance/fnb-costs-service";
import { createFinanceItem, deleteFinanceItem, updateFinanceItem } from "@/features/finance/items-service";
import { saveFinancePlan } from "@/features/finance/plan-service";
import { saveCoefficients, saveFinalPrices } from "@/features/finance/price-service";
import { createFinanceItemSchema, createFnbCostSchema, financePlanSchema, updateFinanceItemSchema, updateFnbCostSchema } from "@/features/finance/schemas";
import { transitionStage } from "@/features/planning/stage-service";
import { decodeRealtimeEvent, REALTIME_EVENT_TYPES } from "@/features/realtime/events";
import { keysToInvalidate } from "@/features/realtime/keys";
import { closeRealtime } from "@/features/realtime/listener";
import { HEARTBEAT_FRAME, HEARTBEAT_MS } from "@/features/realtime/stream";
import { saveAssignments } from "@/features/staffing/assignments-service";
import { saveLayout } from "@/features/venue/service";
import { managerActor, persistActor } from "../../helpers/actors";
import { deleteEventsById, deleteUsersById } from "../../helpers/cleanup";
import * as f from "../../helpers/factories";
import { setStage } from "../../helpers/planning";
import { watchEvents } from "../realtime/emitted";

const ID = "6f1c1d3e-0000-4000-8000-000000000001";
const NEW_TYPES = ["finance.changed", "stage.changed", "staffing.changed"] as const;

const eventIds: string[] = [];
const userIds: string[] = [];
const staffIds: string[] = [];

async function actorOf(department: "entertainment" | "fnb"): Promise<Actor> {
  const actor = await persistActor(db, managerActor(department));
  userIds.push(actor.id);
  return actor;
}

async function eventOf(o: Parameters<typeof f.createEvent>[1] = {}) {
  const event = await f.createEvent(db, o);
  eventIds.push(event.id);
  return event;
}

afterEach(async () => {
  await deleteEventsById(eventIds.splice(0));
  if (staffIds.length > 0) await db.delete(staff).where(inArray(staff.id, staffIds.splice(0)));
  await deleteUsersById(userIds.splice(0));
});

afterAll(async () => {
  await closeRealtime();
});

/** İşlemi çalıştırır ve yalnızca onun yaydığı olay türlerini döndürür. */
async function emitted(eventId: string, run: () => Promise<unknown>): Promise<string[]> {
  const watch = await watchEvents(eventId);
  try {
    await watch.discardSetup();
    await run();
    return await watch.settled();
  } finally {
    watch.stop();
  }
}

describe("sözleşme", () => {
  it("yeni türler şemada ve anahtarlar etkinlik kökünü geçersiz kılar", () => {
    for (const type of NEW_TYPES) {
      expect(REALTIME_EVENT_TYPES).toContain(type);
      expect(keysToInvalidate({ type, eventId: ID, at: new Date().toISOString() }, ID)).toEqual([["events", ID]]);
      const decoded = decodeRealtimeEvent(JSON.stringify({ type, eventId: ID, at: new Date().toISOString() }));
      expect(decoded).toMatchObject({ type, eventId: ID });
    }
  });

  it("yeni türler yalnızca etkinlik kimliği taşır; başka alan reddedilir", () => {
    const at = new Date().toISOString();
    expect(decodeRealtimeEvent(JSON.stringify({ type: "finance.changed", at }))).toBeNull();
    expect(decodeRealtimeEvent(JSON.stringify({ type: "finance.changed", eventId: ID, at, name: "x" }))).toBeNull();
  });

  it("kalp atışı adlandırılmış olaydır ve aralık korunur", () => {
    expect(HEARTBEAT_FRAME).toBe("event: ping\ndata: 1\n\n");
    expect(HEARTBEAT_FRAME.startsWith(":")).toBe(false);
    expect(HEARTBEAT_MS).toBe(25_000);
  });

  it("ping, istemcinin dinlediği olay türlerinden biri değildir (yok sayılır)", () => {
    expect((REALTIME_EVENT_TYPES as readonly string[]).includes("ping")).toBe(false);
    expect(decodeRealtimeEvent("1")).toBeNull();
  });
});

describe("finans yazımları finance.changed yayar", () => {
  const base = { direction: "expense", category: "production", label: "Sahne", estimatedAmount: "1500", actualAmount: null, note: "" };
  let ent: Actor;
  let fnb: Actor;

  beforeEach(async () => {
    ent = await actorOf("entertainment");
    fnb = await actorOf("fnb");
  });

  it("kalem ekle, güncelle, sil", async () => {
    const event = await eventOf({ organizerId: ent.id });
    let itemId = "";
    expect(
      await emitted(event.id, async () => {
        itemId = (await createFinanceItem(db, ent, createFinanceItemSchema.parse({ ...base, eventId: event.id }))).id;
      }),
    ).toEqual(["finance.changed"]);
    expect(
      await emitted(event.id, () =>
        updateFinanceItem(db, ent, updateFinanceItemSchema.parse({ id: itemId, category: "production", label: "Işık", estimatedAmount: "10", actualAmount: null, note: "" })),
      ),
    ).toEqual(["finance.changed"]);
    expect(await emitted(event.id, () => deleteFinanceItem(db, ent, { id: itemId }))).toEqual(["finance.changed"]);
  });

  it("olmayan kalemi silmek yayın yapmaz", async () => {
    const event = await eventOf({ organizerId: ent.id });
    expect(await emitted(event.id, () => deleteFinanceItem(db, ent, { id: "00000000-0000-4000-8000-000000000000" }).catch(() => null))).toEqual([]);
  });

  it("F&B gider kalemi ekle, güncelle, sil", async () => {
    const event = await eventOf({ organizerId: fnb.id });
    const input = { eventId: event.id, category: "fnb", label: "Menü", basis: "per_guest", unitAmount: "100", estimatedAmount: "0", actualAmount: null, note: "" };
    let id = "";
    expect(
      await emitted(event.id, async () => {
        id = (await createFnbCost(db, fnb, createFnbCostSchema.parse(input))).id;
      }),
    ).toEqual(["finance.changed"]);
    expect(
      await emitted(event.id, () => updateFnbCost(db, fnb, updateFnbCostSchema.parse({ ...input, id, label: "Menü 2" }))),
    ).toEqual(["finance.changed"]);
    expect(await emitted(event.id, () => deleteFnbCost(db, fnb, { id }))).toEqual(["finance.changed"]);
  });

  it("finans planı kaydı", async () => {
    const event = await eventOf({ organizerId: ent.id });
    expect(
      await emitted(event.id, () =>
        saveFinancePlan(db, ent, financePlanSchema.parse({ eventId: event.id, targetProfit: "100", casinoCostMode: "free", casinoTransferPrice: "0" })),
      ),
    ).toEqual(["finance.changed"]);
  });

  it("katsayı ve kesin fiyat kaydı", async () => {
    const event = await eventOf({ organizerId: ent.id });
    const coefficients = { standard: "1", premium: "1.5", vip: "2.25" };
    expect(await emitted(event.id, () => saveCoefficients(db, ent, { eventId: event.id, coefficients }))).toEqual(["finance.changed"]);
    expect(await emitted(event.id, () => saveFinalPrices(db, ent, { eventId: event.id, prices: { standard: "1500" } }))).toEqual([
      "sales.changed",
      "finance.changed",
    ]);
  });
});

describe("aşama ve durum geçişleri stage.changed yayar", () => {
  it("aşama geri alma", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id });
    await setStage(db, event.id, "staffing_ready");
    expect(
      await emitted(event.id, () => transitionStage(db, fnb, { eventId: event.id, expected: "staffing_ready", kind: "revert", note: "Masa sayısı değişti" })),
    ).toContain("stage.changed");
  });

  it("aşama geçişi başarısızsa yayın yok", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id });
    expect(
      await emitted(event.id, () => transitionStage(db, fnb, { eventId: event.id, expected: "priced", kind: "advance" }).catch(() => null)),
    ).toEqual([]);
  });

  it("etkinlik durumu: yayınla, başlat, tamamla", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id, status: "draft", startsAt: new Date(Date.now() - 60_000) });
    expect(await emitted(event.id, () => changeEventStatus(db, fnb, { id: event.id, status: "published" }))).toEqual(["stage.changed"]);
    expect(await emitted(event.id, () => changeEventStatus(db, fnb, { id: event.id, status: "active" }))).toEqual(["stage.changed"]);
    expect(await emitted(event.id, () => changeEventStatus(db, fnb, { id: event.id, status: "completed" }))).toContain("stage.changed");
  });

  it("etkinlik iptali", async () => {
    const ent = await actorOf("entertainment");
    const event = await eventOf({ organizerId: ent.id, status: "published" });
    expect(await emitted(event.id, () => cancelEvent(db, ent, { id: event.id }))).toContain("stage.changed");
  });

  it("geçersiz durum geçişinde yayın yok", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id, status: "draft" });
    expect(await emitted(event.id, () => changeEventStatus(db, fnb, { id: event.id, status: "completed" }).catch(() => null))).toEqual([]);
  });

  it("etkinlik bilgisi güncelleme", async () => {
    const fnb = await actorOf("fnb");
    const event = await eventOf({ organizerId: fnb.id, status: "draft" });
    expect(
      await emitted(event.id, () => updateEvent(db, fnb, { id: event.id, name: "Yeni ad", startsAt: event.startsAt } as never)),
    ).toEqual(["stage.changed"]);
  });

  it("otomatik başlatma ve tamamlama", async () => {
    const now = new Date("2027-01-10T20:00:00Z");
    const starting = await eventOf({ status: "published", startsAt: new Date(now.getTime() + 60 * 60_000) });
    const finishing = await eventOf({ status: "active", startsAt: new Date(now.getTime() - 3 * 24 * 3_600_000), endsAt: new Date(now.getTime() - 2 * 24 * 3_600_000) });
    const a = await watchEvents(starting.id);
    const b = await watchEvents(finishing.id);
    try {
      await a.discardSetup();
      await b.discardSetup();
      const result = await advanceEventLifecycle(now);
      expect(result.started).toBeGreaterThanOrEqual(1);
      expect(result.completed).toBeGreaterThanOrEqual(1);
      expect(await a.settled()).toContain("stage.changed");
      expect(await b.settled()).toContain("stage.changed");
    } finally {
      a.stop();
      b.stop();
    }
  });
});

describe("personel yazımları staffing.changed yayar", () => {
  it("atama kaydı: table.updated ve staffing.changed", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id });
    const table = await f.createTable(db, event.id, { label: "M01" });
    const person = await f.createStaff(db, { fullName: "Personel 1" });
    staffIds.push(person.id);
    expect(
      await emitted(event.id, () =>
        saveAssignments(db, actor, { eventId: event.id, assignments: [{ staffId: person.id, assignmentType: "table", tableIds: [table.id] }] }),
      ),
    ).toEqual(["table.updated", "staffing.changed"]);
  });

  it("geçersiz atamada yayın yok", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id });
    const person = await f.createStaff(db, { fullName: "Personel 2" });
    staffIds.push(person.id);
    const dup = { staffId: person.id, assignmentType: "table" as const, tableIds: [] as string[] };
    expect(await emitted(event.id, () => saveAssignments(db, actor, { eventId: event.id, assignments: [dup, dup] }).catch(() => null))).toEqual([]);
  });

  it("plandaki bar servis noktası eşitlemesi staffing.changed yayar", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id });
    const decor = { width: 1600, height: 900, elements: [{ id: "b1", kind: "bar" as const, x: 100, y: 40, width: 120, height: 40, label: "Bar 1" }] };
    expect(await emitted(event.id, () => saveLayout(db, actor, { eventId: event.id, tables: [], decor }))).toContain("staffing.changed");
  });

  it("barsız plan kaydı staffing.changed yaymaz", async () => {
    const actor = await actorOf("fnb");
    const event = await eventOf({ organizerId: actor.id });
    const decor = { width: 1600, height: 900, elements: [] };
    expect(await emitted(event.id, () => saveLayout(db, actor, { eventId: event.id, tables: [], decor }))).not.toContain("staffing.changed");
  });
});
