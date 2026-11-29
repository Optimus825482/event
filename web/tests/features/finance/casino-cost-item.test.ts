import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventFinanceItems, eventSeatPrices } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { CASINO_COST_ITEM_LABEL, CASINO_COST_ITEM_NOTE } from "@/features/finance/constants";
import { saveFinancePlan } from "@/features/finance/plan-service";
import { getFinanceSummary } from "@/features/finance/queries";
import { previewRecommendation } from "@/features/finance/recommendation-service";
import { financePlanSchema } from "@/features/finance/schemas";
import { managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";
import { createFinanceItem } from "../../helpers/finance";

beforeEach(async () => {
  await truncateAll();
});

function parsePlan(eventId: string, patch: Record<string, unknown> = {}) {
  return financePlanSchema.parse({
    eventId,
    targetProfit: "0",
    casinoCostMode: "transfer",
    casinoTransferPrice: "100",
    ...patch,
  });
}

async function casinoItems(eventId: string) {
  return db.select().from(eventFinanceItems).where(eq(eventFinanceItems.eventId, eventId));
}

describe("Casino maliyet payı otomatik kalemi", () => {
  it("transfer kipinde kapasite × transfer fiyatı gider kalemi oluşturur", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id, { casinoTransferPrice: "125.50" }));

    expect(await casinoItems(event.id)).toMatchObject([
      {
        direction: "expense",
        category: "other",
        label: CASINO_COST_ITEM_LABEL,
        note: CASINO_COST_ITEM_NOTE,
        estimatedAmount: "1255.00",
        createdBy: ent.id,
      },
    ]);
  });

  it("ikinci kayıt tek satırı günceller", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id));
    await saveFinancePlan(db, ent, parsePlan(event.id, { casinoTransferPrice: "200" }));

    const rows = await casinoItems(event.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.estimatedAmount).toBe("2000.00");
  });

  it("free kipine dönünce otomatik kalem silinir", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id));
    await saveFinancePlan(db, ent, parsePlan(event.id, { casinoCostMode: "free" }));

    expect(await casinoItems(event.id)).toHaveLength(0);
  });

  it("Casino tahsisli masa yoksa kalem oluşmaz", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "online", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id));

    expect(await casinoItems(event.id)).toHaveLength(0);
  });

  it("aynı etiketli elle girilmiş gider kalemini devralır, çift satır oluşturmaz", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));
    const manual = await createFinanceItem(db, event.id, {
      category: "production",
      label: CASINO_COST_ITEM_LABEL,
      estimatedAmount: "10.00",
      note: "elle girildi",
    });

    await saveFinancePlan(db, ent, parsePlan(event.id));

    const rows = await casinoItems(event.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: manual.id,
      estimatedAmount: "1000.00",
      note: CASINO_COST_ITEM_NOTE,
    });
  });

  it("gider özetine otomatik kalem dahildir", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    await createFinanceItem(db, event.id, { estimatedAmount: "500.00" });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id));

    expect((await getFinanceSummary(db, event.id)).estimatedExpense).toBe("1500.00");
  });

  it("tavsiye hesabında otomatik kalem çift sayılmaz", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { saleCategory: "standard", allocation: "online", capacity: 4 });
    await f.createTable(db, event.id, { saleCategory: "standard", allocation: "online", capacity: 4 });
    await f.createTable(db, event.id, { saleCategory: "premium", allocation: "pending", capacity: 4, sellableSeats: 2 });
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    await createFinanceItem(db, event.id, { category: "production", estimatedAmount: "100000.00" });
    await createFinanceItem(db, event.id, {
      direction: "income",
      category: "sponsorship",
      estimatedAmount: "20000.00",
    });
    await db.insert(eventSeatPrices).values({ eventId: event.id, category: "premium", coefficient: "2.000" });
    const ent = await persistActor(db, managerActor("entertainment"));

    await saveFinancePlan(db, ent, parsePlan(event.id, { targetProfit: "20000", casinoTransferPrice: "1000" }));

    expect((await getFinanceSummary(db, event.id)).estimatedExpense).toBe("110000.00");
    const view = await previewRecommendation(db, event.id);
    expect(view.assumptions).toMatchObject({
      estimatedExpense: "100000.00",
      casinoShare: "10000.00",
      distributable: "90000.00",
    });
    expect(view.prices.standard).toBe("7500.00");
  });

  it("Casino yöneticisi planı kaydedemez, kalem oluşmaz", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { allocation: "casino", capacity: 10 });
    const casino = await persistActor(db, managerActor("casino"));

    await expect(saveFinancePlan(db, casino, parsePlan(event.id))).rejects.toBeInstanceOf(ForbiddenError);
    expect(await casinoItems(event.id)).toHaveLength(0);
  });
});
