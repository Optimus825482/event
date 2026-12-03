import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { listFinanceHub } from "@/features/finance/hub";
import { managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

beforeEach(async () => {
  await truncateAll();
});

describe("finans listesi: Casino alanları", () => {
  it("Casino tahsisi, rezerve ve gelen misafirler ile doluluk oranı", async () => {
    const event = await f.createEvent(db, { name: "Casino Gecesi" });
    await f.createTable(db, event.id, { saleCategory: "standard", allocation: "online", capacity: 10 });
    const casinoA = await f.createTable(db, event.id, { allocation: "casino", capacity: 6 });
    const casinoB = await f.createTable(db, event.id, { allocation: "casino", capacity: 2 });
    const casinoC = await f.createTable(db, event.id, { allocation: "casino", capacity: 2 });
    const customer = await f.createCustomer(db);
    await f.createReservation(db, { eventId: event.id, tableId: casinoA.id, customerId: customer.id, guestCount: 4, status: "confirmed" });
    await f.createReservation(db, { eventId: event.id, tableId: casinoB.id, customerId: customer.id, guestCount: 2, status: "checked_in" });
    await f.createReservation(db, { eventId: event.id, tableId: casinoC.id, customerId: customer.id, guestCount: 5, status: "cancelled" });

    const ent = await persistActor(db, managerActor("entertainment"));
    const [row] = (await listFinanceHub(db, ent)).rows;
    expect(row).toMatchObject({
      casinoCapacity: 10,
      totalSeats: 20,
      casinoReserved: 6,
      casinoArrived: 2,
      casinoFillRate: 60,
    });
  });

  it("Casino tahsisi olmayan etkinlikte sıfırlar ve boş oran", async () => {
    const event = await f.createEvent(db);
    await f.createTable(db, event.id, { saleCategory: "standard", allocation: "online", capacity: 10 });
    const ent = await persistActor(db, managerActor("entertainment"));
    const [row] = (await listFinanceHub(db, ent)).rows;
    expect(row).toMatchObject({
      casinoCapacity: 0,
      totalSeats: 10,
      casinoReserved: 0,
      casinoArrived: 0,
      casinoFillRate: null,
    });
  });
});
