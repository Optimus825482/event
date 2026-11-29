import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { venueTemplates } from "@/db/schema";
import { listEventTables } from "@/features/events/service";
import type { TableInput } from "@/features/venue/schemas";
import { applyVenueTemplate, getVenueLayout, saveLayout, type EventTableRow } from "@/features/venue/service";
import { DomainError } from "@/lib/action";
import { managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";
import { setStage } from "../../helpers/planning";
import { openOnline, setAllocation } from "../../helpers/seating";
import { createPendingHold } from "../../helpers/ticketing";
import { saleEvent } from "../ticketing/fixtures";

const decor = { width: 1600, height: 900, elements: [] };

async function caught(promise: Promise<unknown>): Promise<DomainError> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DomainError);
  return err as DomainError;
}

function toInput(t: EventTableRow): TableInput {
  return {
    id: t.id,
    label: t.label,
    capacity: t.capacity,
    tableTypeId: t.tableTypeId,
    x: t.x,
    y: t.y,
    rotation: t.rotation,
    isLoca: t.isLoca,
    isVip: t.isVip,
    isPinned: t.isPinned,
    size: t.size,
    floor: t.floor,
    sortNumber: t.sortNumber,
  };
}

/** A1 (casino, 6 kişilik onaylı rezervasyon) ve B1 (taahhütsüz: açıkça `pending`). */
async function setup() {
  const actor = await persistActor(db, managerActor("fnb"));
  const event = await f.createEvent(db, { organizerId: actor.id });
  const saved = await saveLayout(db, actor, {
    eventId: event.id,
    tables: [
      { label: "A1", capacity: 8, x: 100, y: 100 },
      { label: "B1", capacity: 8, x: 200, y: 100 },
    ],
    decor,
  });
  const a1 = saved.tables.find((t) => t.label === "A1");
  const b1 = saved.tables.find((t) => t.label === "B1");
  if (!a1 || !b1) throw new Error("masa yok");
  const customer = await f.createCustomer(db);
  await setAllocation(db, [a1.id], "casino");
  await setAllocation(db, [b1.id], "pending");
  await f.createReservation(db, { eventId: event.id, tableId: a1.id, customerId: customer.id, guestCount: 6 });
  return { actor, event, a1, b1 };
}

async function templateFor(actorId: string) {
  const [template] = await db
    .insert(venueTemplates)
    .values({
      name: "Salon A",
      layoutData: { version: 1, tables: [{ label: "Y1", capacity: 8, x: 300, y: 300 }], decor },
      createdById: actorId,
    })
    .returning();
  if (!template) throw new Error("şablon yok");
  return template;
}

describe("yerleşim kilidi (saveLayout / applyVenueTemplate / getVenueLayout)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("satış açıkken taahhütsüz masa eklenir, taşınır ve decor düzenlenir", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "on_sale");

    const res = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput(a1), toInput({ ...b1, x: b1.x + 40 }), { label: "C1", capacity: 4, x: 400, y: 100 }],
      decor: { width: 1400, height: 800, elements: [] },
    });

    expect(res.tables.find((t) => t.id === b1.id)?.x).toBe(b1.x + 40);
    expect(res.tables.map((t) => t.label)).toEqual(["A1", "B1", "C1"]);
    expect((await getVenueLayout(db, actor, event.id)).decor.width).toBe(1400);
  });

  it("satış açıkken rezervasyonlu masa taşınırsa conflict döner ve hiçbir şey yazılmaz", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "on_sale");

    const err = await caught(
      saveLayout(db, actor, {
        eventId: event.id,
        tables: [toInput({ ...a1, x: a1.x + 40 }), toInput({ ...b1, x: b1.x + 40 })],
        decor: { width: 1400, height: 800, elements: [] },
      }),
    );

    expect(err.code).toBe("conflict");
    expect(err.message).toBe(
      "Satış başladı; rezervasyonlu, biletli ya da Casino'ya ayrılmış masalar değiştirilemez: A1. Hiçbir değişiklik kaydedilmedi.",
    );
    const after = await listEventTables(db, event.id);
    expect(after.find((t) => t.id === a1.id)?.x).toBe(a1.x);
    expect(after.find((t) => t.id === b1.id)?.x).toBe(b1.x);
    expect((await getVenueLayout(db, actor, event.id)).decor.width).toBe(1600);
  });

  it("satış açıkken biletli masa taşınırsa conflict döner ve hiçbir şey yazılmaz", async () => {
    const sale = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
    const actor = await persistActor(db, managerActor("fnb"));
    const a1 = sale.tables[0]!;
    const b1 = sale.tables[1]!;
    await createPendingHold(db, { eventId: sale.event.id, items: [{ tableId: a1.id, quantity: 2 }] });

    const err = await caught(
      saveLayout(db, actor, {
        eventId: sale.event.id,
        tables: [toInput({ ...a1, x: a1.x + 40 }), toInput({ ...b1, x: b1.x + 40 })],
        decor,
      }),
    );

    expect(err.code).toBe("conflict");
    expect(err.message).toContain("A1");
    const after = await listEventTables(db, sale.event.id);
    expect(after.find((t) => t.id === a1.id)?.x).toBe(a1.x);
    expect(after.find((t) => t.id === b1.id)?.x).toBe(b1.x);
  });

  it("satış kapalıyken taahhütsüz masa taşınır ve silinir", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "sales_closed");

    const moved = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput(a1), toInput({ ...b1, x: b1.x + 40 })],
      decor,
    });
    expect(moved.tables.find((t) => t.id === b1.id)?.x).toBe(b1.x + 40);

    const removed = await saveLayout(db, actor, { eventId: event.id, tables: [toInput(a1)], decor });
    expect(removed.tables.map((t) => t.label)).toEqual(["A1"]);
  });

  it("satış kapalıyken decor serbest düzenlenir; taahhütlü masalar aynı kalır", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "sales_closed");

    await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput(a1), toInput(b1)],
      decor: { width: 1400, height: 800, elements: [] },
    });

    const after = await getVenueLayout(db, actor, event.id);
    expect(after.decor.width).toBe(1400);
    expect(after.tables.find((t) => t.id === a1.id)?.x).toBe(a1.x);
    expect(after.tables.find((t) => t.id === b1.id)?.x).toBe(b1.x);
  });

  it("fiyatlandı aşamasında rezerve masa taşınabilir", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "priced");

    const res = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput({ ...a1, x: a1.x + 40 }), toInput(b1)],
      decor,
    });
    expect(res.tables.find((t) => t.id === a1.id)?.x).toBe(a1.x + 40);
  });

  it("satış kapalıyken rezerve masanın sabitlemesi değiştirilebilir", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "sales_closed");

    const res = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput({ ...a1, isPinned: true }), toInput(b1)],
      decor,
    });
    expect(res.tables.find((t) => t.id === a1.id)?.isPinned).toBe(true);
  });

  it("satış kapalıyken de kilit sürer", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setStage(db, event.id, "sales_closed");

    const err = await caught(
      saveLayout(db, actor, {
        eventId: event.id,
        tables: [toInput({ ...a1, label: "A9" }), toInput(b1)],
        decor,
      }),
    );
    expect(err.code).toBe("conflict");
    expect(err.message).toContain("değiştirilemez: A1.");
    const after = await listEventTables(db, event.id);
    expect(after.map((t) => t.label)).toEqual(["A1", "B1"]);
  });

  it("satış açıkken şablon uygulanabilir; rezervasyonlu ve Casino masaları korunur", async () => {
    const { actor, event, a1, b1 } = await setup();
    const casinoOnly = await f.createTable(db, event.id, { label: "C1", capacity: 8, x: 300, y: 100 });
    await setStage(db, event.id, "on_sale");
    const template = await templateFor(actor.id);

    const applied = await applyVenueTemplate(db, actor, { eventId: event.id, templateId: template.id });

    expect(applied.keptLabels.sort()).toEqual(["A1", "C1"]);
    expect(applied.tables.map((t) => t.label)).toEqual(["A1", "C1", "Y1"]);
    expect(applied.tables.find((t) => t.id === a1.id)?.x).toBe(a1.x);
    expect(applied.tables.find((t) => t.id === casinoOnly.id)?.x).toBe(casinoOnly.x);
    expect(applied.tables.some((t) => t.id === b1.id)).toBe(false);
  });

  it("satış kapalıyken taahhüt varsa şablon uygulanamaz", async () => {
    const { actor, event } = await setup();
    await setStage(db, event.id, "sales_closed");
    const template = await templateFor(actor.id);

    const err = await caught(applyVenueTemplate(db, actor, { eventId: event.id, templateId: template.id }));
    expect(err.code).toBe("conflict");
    expect(err.message).toBe("Rezervasyon, satılan bilet veya Casino tahsisi bulunan etkinlikte şablon uygulanamaz.");
  });

  it("satış kapalıyken taahhüt yoksa şablon uygulanabilir", async () => {
    const { actor } = await setup();
    const cleanEvent = await f.createEvent(db, { organizerId: actor.id });
    await saveLayout(db, actor, {
      eventId: cleanEvent.id,
      tables: [{ label: "X1", capacity: 8, x: 100, y: 100 }],
      decor,
    });
    await setStage(db, cleanEvent.id, "sales_closed");
    const template = await templateFor(actor.id);

    const applied = await applyVenueTemplate(db, actor, { eventId: cleanEvent.id, templateId: template.id });
    expect(applied.tables.map((t) => t.label)).toEqual(["Y1"]);
  });

  it("getVenueLayout kilit bilgisini döner", async () => {
    const { actor, event, a1 } = await setup();

    await setStage(db, event.id, "on_sale");
    const locked = await getVenueLayout(db, actor, event.id);
    expect(locked.layoutLocked).toBe(true);
    expect(locked.layoutReadOnly).toBe(false);
    expect(locked.frozenTableIds).toEqual([a1.id]);

    await setStage(db, event.id, "sales_closed");
    const closed = await getVenueLayout(db, actor, event.id);
    expect(closed.layoutLocked).toBe(true);
    expect(closed.layoutReadOnly).toBe(false);

    await setStage(db, event.id, "priced");
    const open = await getVenueLayout(db, actor, event.id);
    expect(open.layoutLocked).toBe(false);
    expect(open.layoutReadOnly).toBe(false);
    expect(open.frozenTableIds).toEqual([]);
  });

  it("satış kapalıyken Casino'ya ayrılmış rezervasyonsuz masa taşınamaz ve silinemez", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setAllocation(db, [b1.id], "casino");
    await setStage(db, event.id, "sales_closed");
    const message =
      "Satış başladı; rezervasyonlu, biletli ya da Casino'ya ayrılmış masalar değiştirilemez: B1. Hiçbir değişiklik kaydedilmedi.";

    const moved = await caught(
      saveLayout(db, actor, {
        eventId: event.id,
        tables: [toInput(a1), toInput({ ...b1, x: b1.x + 40 })],
        decor,
      }),
    );
    expect(moved.code).toBe("conflict");
    expect(moved.message).toBe(message);

    const removed = await caught(saveLayout(db, actor, { eventId: event.id, tables: [toInput(a1)], decor }));
    expect(removed.message).toBe(message);
    expect((await listEventTables(db, event.id)).find((t) => t.id === b1.id)?.x).toBe(b1.x);
  });

  it("satış kapalıyken serbest bırakılmış ve online masalar taşınır", async () => {
    const { actor, event, a1, b1 } = await setup();
    const online = await f.createTable(db, event.id, { label: "C1", capacity: 8, x: 300, y: 100 });
    await db.transaction((tx) => openOnline(tx, event.id, [online.id]));
    await setStage(db, event.id, "sales_closed");

    const res = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput(a1), toInput({ ...b1, x: b1.x + 40 }), toInput({ ...online, x: online.x + 40 })],
      decor,
    });
    expect(res.tables.find((t) => t.id === b1.id)?.x).toBe(b1.x + 40);
    expect(res.tables.find((t) => t.id === online.id)?.x).toBe(online.x + 40);
  });

  it("fiyatlandı aşamasında Casino masası taşınabilir", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setAllocation(db, [b1.id], "casino");
    await setStage(db, event.id, "priced");

    const res = await saveLayout(db, actor, {
      eventId: event.id,
      tables: [toInput(a1), toInput({ ...b1, x: b1.x + 40 })],
      decor,
    });
    expect(res.tables.find((t) => t.id === b1.id)?.x).toBe(b1.x + 40);
  });

  it("getVenueLayout dondurulmuş masalara Casino masalarını da katar", async () => {
    const { actor, event, a1, b1 } = await setup();
    await setAllocation(db, [b1.id], "casino");
    await setStage(db, event.id, "on_sale");

    const locked = await getVenueLayout(db, actor, event.id);
    expect(locked.frozenTableIds).toEqual(expect.arrayContaining([a1.id, b1.id]));
    expect(locked.frozenTableIds).toHaveLength(2);
  });
});
