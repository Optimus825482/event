import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { listReservationEvents } from "@/features/reservations/queries";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const CASINO = managerActor("casino");

describe("listReservationEvents", () => {
  beforeEach(truncateAll);

  it("yaklaşan: ekibi ve yerleşimi olmayan etkinliği de yakından uzağa listeler; iptal hariç", async () => {
    const soon = await f.createEvent(db, { name: "Yakın", startsAt: inDays(2) });
    const table = await f.createTable(db, soon.id, { capacity: 6 });
    const customer = await f.createCustomer(db);
    await f.createReservation(db, { eventId: soon.id, tableId: table.id, customerId: customer.id, status: "checked_in" });
    await f.createEvent(db, { name: "Uzak", startsAt: inDays(9) });
    await f.createEvent(db, { name: "İptal", startsAt: inDays(3), status: "cancelled" });
    await f.createEvent(db, { name: "Geçmiş", startsAt: inDays(-4) });

    const items = await listReservationEvents(db, CASINO, { scope: "upcoming" });

    expect(items.map((e) => [e.name, e.reservationCount, e.checkedInCount, e.tableCount, e.capacity])).toEqual([
      ["Yakın", 1, 1, 1, 6],
      ["Uzak", 0, 0, 0, 0],
    ]);
  });

  it("geçmiş: bugünden önceki etkinlikleri yeniden eskiye listeler", async () => {
    await f.createEvent(db, { name: "Eski", startsAt: inDays(-20), status: "completed" });
    await f.createEvent(db, { name: "Dün", startsAt: inDays(-2), status: "completed" });
    await f.createEvent(db, { name: "Gelecek", startsAt: inDays(4) });

    const items = await listReservationEvents(db, CASINO, { scope: "past" });

    expect(items.map((e) => e.name)).toEqual(["Dün", "Eski"]);
  });

  it("ada göre arar; LIKE jokeri kaçırılır", async () => {
    await f.createEvent(db, { name: "Yılbaşı Galası", startsAt: inDays(3) });
    await f.createEvent(db, { name: "Konser", startsAt: inDays(4) });

    expect((await listReservationEvents(db, CASINO, { scope: "upcoming", search: "gala" })).map((e) => e.name)).toEqual([
      "Yılbaşı Galası",
    ]);
    expect(await listReservationEvents(db, CASINO, { scope: "upcoming", search: "%" })).toEqual([]);
  });

  it("rezervasyon görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(listReservationEvents(db, noAccessActor(), { scope: "upcoming" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
