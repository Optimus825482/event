import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { CASINO_COST_ITEM_NOTE } from "@/features/finance/constants";
import { createFnbCost, deleteFnbCost, getFnbCosts, updateFnbCost } from "@/features/finance/fnb-costs-service";
import { getFinanceHeadcount } from "@/features/finance/headcount";
import { listFinanceHub } from "@/features/finance/hub";
import { createFinanceItem } from "@/features/finance/items-service";
import { getFinanceOverview } from "@/features/finance/overview";
import { getFinanceSummary } from "@/features/finance/queries";
import { createFinanceItemSchema, createFnbCostSchema, updateFnbCostSchema } from "@/features/finance/schemas";
import { DomainError } from "@/lib/action";
import { managerActor, memberActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

beforeEach(async () => {
  await truncateAll();
});

/** 10 satılabilir sandalye + 4 Casino koltuğu = 14 beklenen kişi. */
async function seedEvent(o: Parameters<typeof f.createEvent>[1] = {}) {
  const event = await f.createEvent(db, o);
  await f.createTable(db, event.id, { saleCategory: "standard", allocation: "online", capacity: 10 });
  const casinoTable = await f.createTable(db, event.id, { allocation: "casino", capacity: 4 });
  return { event, casinoTable };
}

const fnbCost = (eventId: string, patch: Record<string, unknown> = {}) =>
  createFnbCostSchema.parse({
    eventId,
    category: "fnb",
    label: "Akşam yemeği menüsü",
    basis: "per_guest",
    unitAmount: "100",
    estimatedAmount: "0",
    actualAmount: null,
    note: "",
    ...patch,
  });

describe("kişi başı F&B gideri", () => {
  it("tahmini beklenen kişiyle, gerçekleşen karşılanan misafirle hesaplanır ve Entertainment özetine akar", async () => {
    const { event, casinoTable } = await seedEvent();
    const fnb = await persistActor(db, managerActor("fnb"));
    const ent = await persistActor(db, managerActor("entertainment"));
    const row = await createFnbCost(db, fnb, fnbCost(event.id));
    expect(row).toMatchObject({ source: "fnb", basis: "per_guest", unitAmount: "100.00", estimatedAmount: "0.00", direction: "expense" });

    expect(await getFinanceHeadcount(db, event.id)).toMatchObject({ sellableSeats: 10, casinoCapacity: 4, expected: 14, attended: 0 });
    expect(await getFinanceSummary(db, event.id)).toMatchObject({ estimatedExpense: "1400.00", actualExpense: "0.00" });

    // Casino misafiri karşılanınca gerçekleşen tutar gelen kişiyle hesaplanır.
    const customer = await f.createCustomer(db);
    await f.createReservation(db, { eventId: event.id, tableId: casinoTable.id, customerId: customer.id, guestCount: 3, status: "checked_in" });
    expect(await getFinanceHeadcount(db, event.id)).toMatchObject({ casinoReserved: 3, casinoArrived: 3, attended: 3 });
    const overview = await getFinanceOverview(db, ent, event.id);
    expect(overview.items[0]).toMatchObject({
      source: "fnb",
      estimatedAmount: "1400.00",
      actualAmount: "300.00",
      actualIsAuto: true,
      enteredActual: null,
    });
    expect(overview.summary).toMatchObject({ estimatedExpense: "1400.00", actualExpense: "300.00" });
    expect(overview.metrics.fnbSourced).toEqual({ count: 1, estimated: "1400.00", actual: "300.00" });

    // Fatura kesinleşince elle girilen tutar hesabın önüne geçer; ödeme işaretlenir.
    const updated = await updateFnbCost(
      db,
      fnb,
      updateFnbCostSchema.parse({ ...fnbCost(event.id), id: row.id, actualAmount: "250", paid: true, vendor: " Lezzet A.Ş. ", dueDate: "2027-03-01" }),
    );
    expect(updated).toMatchObject({ actualAmount: "250.00", vendor: "Lezzet A.Ş.", dueDate: "2027-03-01" });
    expect(updated.paidAt).toBeInstanceOf(Date);
    expect((await getFinanceSummary(db, event.id)).actualExpense).toBe("250.00");
  });

  it("şema: kişi başı kalemde birim tutar zorunlu; F&B yalnızca F&B ve Personel kategorisi girebilir", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(createFnbCostSchema.safeParse({ ...fnbCost(id), unitAmount: null }).success).toBe(false);
    expect(createFnbCostSchema.safeParse({ ...fnbCost(id), category: "artist_fee" }).success).toBe(false);
    expect(createFnbCostSchema.safeParse({ ...fnbCost(id), category: "staff" }).success).toBe(true);
    expect(createFnbCostSchema.safeParse({ ...fnbCost(id), dueDate: "01.03.2027" }).success).toBe(false);
  });

  it("otomatik Casino payı kaleminin işaret notu elle yazılamaz (şema ve servis)", async () => {
    const { event } = await seedEvent();
    const fnb = await persistActor(db, managerActor("fnb"));
    expect(createFnbCostSchema.safeParse({ ...fnbCost(event.id), note: CASINO_COST_ITEM_NOTE }).success).toBe(false);
    expect(createFinanceItemSchema.safeParse({ ...fnbCost(event.id), direction: "expense", note: CASINO_COST_ITEM_NOTE }).success).toBe(false);
    // Şema atlansa da servis reddeder.
    await expect(createFnbCost(db, fnb, { ...fnbCost(event.id), note: CASINO_COST_ITEM_NOTE })).rejects.toMatchObject({ code: "invalid" });
    const row = await createFnbCost(db, fnb, fnbCost(event.id));
    await expect(
      updateFnbCost(db, fnb, { ...updateFnbCostSchema.parse({ ...fnbCost(event.id), id: row.id }), note: CASINO_COST_ITEM_NOTE }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("F&B gider yetkisi", () => {
  it("F&B yalnızca kendi kalemlerini görür ve değiştirir", async () => {
    const { event } = await seedEvent();
    const fnb = await persistActor(db, managerActor("fnb"));
    const ent = await persistActor(db, managerActor("entertainment"));
    const artist = await createFinanceItem(
      db,
      ent,
      createFinanceItemSchema.parse({
        eventId: event.id,
        direction: "expense",
        category: "artist_fee",
        label: "Sanatçı",
        estimatedAmount: "50000",
        actualAmount: null,
        note: "",
      }),
    );
    const own = await createFnbCost(db, fnb, fnbCost(event.id, { basis: "fixed", unitAmount: null, estimatedAmount: "900" }));

    const costs = await getFnbCosts(db, fnb, event.id);
    expect(costs.items.map((item) => item.id)).toEqual([own.id]);
    expect(costs.totals).toEqual({ estimated: "900.00", actual: "0.00" });
    expect(costs.people).toMatchObject({ expected: 14, sellableSeats: 10, casinoCapacity: 4 });

    // Entertainment kalemi F&B için "bulunamadı"dır: ne güncellenir ne silinir.
    const notFound = { code: "not_found", message: "Kalem bulunamadı" };
    await expect(updateFnbCost(db, fnb, updateFnbCostSchema.parse({ ...fnbCost(event.id), id: artist.id }))).rejects.toMatchObject(notFound);
    await expect(deleteFnbCost(db, fnb, { id: artist.id })).rejects.toBeInstanceOf(DomainError);
    expect((await getFinanceSummary(db, event.id)).artistFee).toBe("50000.00");

    await expect(deleteFnbCost(db, fnb, { id: own.id })).resolves.toMatchObject({ id: own.id });
  });

  it("F&B yöneticisi/asistanı dışındakiler ve diğer departmanlar F&B gider servisini kullanamaz", async () => {
    const { event } = await seedEvent();
    const member = await persistActor(db, memberActor("fnb", { events: "v---" }));
    const ent = await persistActor(db, managerActor("entertainment"));
    const casino = await persistActor(db, managerActor("casino"));
    for (const actor of [member, ent, casino]) {
      await expect(getFnbCosts(db, actor, event.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(createFnbCost(db, actor, fnbCost(event.id))).rejects.toBeInstanceOf(ForbiddenError);
    }
    // F&B finansın geri kalanını göremez.
    const fnb = await persistActor(db, managerActor("fnb"));
    await expect(getFinanceOverview(db, fnb, event.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listFinanceHub(db, fnb)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("finans listesi", () => {
  it("etkinlik başına gelir, gider ve net; demo ve iptal etkinlikler listelenmez, arama Türkçe karaktere duyarsızdır", async () => {
    const { event } = await seedEvent({ name: "Işık Gecesi" });
    await seedEvent({ name: "Demo Gala", isDemo: true });
    await seedEvent({ name: "İptal Konseri", status: "cancelled" });
    const done = await seedEvent({ name: "Bitmiş Gala", status: "completed" });
    const fnb = await persistActor(db, managerActor("fnb"));
    const ent = await persistActor(db, managerActor("entertainment"));
    await createFnbCost(db, fnb, fnbCost(event.id));

    const hub = await listFinanceHub(db, ent);
    expect(hub.rows.map((row) => row.name)).toEqual(["Işık Gecesi"]);
    expect(hub.rows[0]).toMatchObject({
      estimatedExpense: "1400.00",
      estimatedIncome: "0.00",
      estimatedNet: "-1400.00",
      sellableSeats: 10,
      ticketsSold: 0,
      priceStatus: "none",
      itemCount: 1,
      unpaid: "1400.00",
    });
    expect(hub.totals).toEqual([
      expect.objectContaining({ currency: "TRY", events: 1, estimatedExpense: "1400.00", estimatedNet: "-1400.00" }),
    ]);

    expect((await listFinanceHub(db, ent, { search: "isik" })).rows).toHaveLength(1);
    expect((await listFinanceHub(db, ent, { search: "yok" })).rows).toHaveLength(0);
    expect((await listFinanceHub(db, ent, { scope: "past" })).rows.map((row) => row.eventId)).toEqual([done.event.id]);
  });
});
