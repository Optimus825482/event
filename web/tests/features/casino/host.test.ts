import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { systemSettings } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { HOST_RESULT_LIMIT, listHostEvents, searchHostGuests } from "@/features/casino/host";
import { managerActor, memberActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const CASINO = managerActor("casino");

async function seed() {
  const event = await f.createEvent(db, { name: "Gala", status: "published", startsAt: inDays(1) });
  const table = (label: string) => f.createTable(db, event.id, { label });
  const [a1, a2, a3, a4, a5] = [await table("A1"), await table("A2"), await table("A3"), await table("A4"), await table("A5")];
  const ayse = await f.createCustomer(db, { fullName: "Ayşe Yılmaz", phoneNormalized: "+905321112233" });
  const other = await f.createCustomer(db, { fullName: "Kayıtlı Kişi" });
  const base = { eventId: event.id, customerId: other.id };
  const waiting = await f.createReservation(db, {
    ...base,
    tableId: a1.id,
    guestName: "Mehmet Demir",
    status: "checked_in",
    checkedInAt: new Date("2027-01-10T18:10:00Z"),
    bookingCode: "RABC234",
  });
  const earlier = await f.createReservation(db, {
    ...base,
    tableId: a2.id,
    guestName: "Zehra Ak",
    status: "checked_in",
    checkedInAt: new Date("2027-01-10T18:00:00Z"),
  });
  const seated = await f.createReservation(db, {
    ...base,
    tableId: a3.id,
    guestName: "Can Er",
    status: "checked_in",
    checkedInAt: new Date("2027-01-10T17:00:00Z"),
    seatedAt: new Date("2027-01-10T17:05:00Z"),
  });
  const pending = await f.createReservation(db, {
    eventId: event.id,
    customerId: ayse.id,
    tableId: a4.id,
    status: "confirmed",
    guestCount: 4,
    guestPhone: "0555 444 33 22",
  });
  const cancelled = await f.createReservation(db, { ...base, tableId: a5.id, guestName: "Mehmet İptal", status: "cancelled" });
  return { event, waiting, earlier, seated, pending, cancelled };
}

describe("searchHostGuests", () => {
  beforeEach(truncateAll);

  it("sorgu boşken check-in yapmış, masaya ulaştırılmamış misafirleri giriş sırasıyla verir", async () => {
    const { event, waiting, earlier } = await seed();

    const result = await searchHostGuests(db, CASINO, { eventId: event.id });

    expect(result.mode).toBe("awaiting");
    expect(result.rows.map((r) => r.reservationId)).toEqual([earlier.id, waiting.id]);
    expect(result.rows[1]).toMatchObject({
      guestName: "Mehmet Demir",
      tableLabel: "A1",
      status: "checked_in",
      bookingCode: "RABC234",
      guestCount: 2,
      checkedInAt: "2027-01-10T18:10:00.000Z",
      seatedAt: null,
    });
    expect(result.truncated).toBe(false);
  });

  it("ada göre büyük/küçük harf duyarsız arar; her durumdaki rezervasyonu döndürür", async () => {
    const { event, waiting, cancelled } = await seed();

    const result = await searchHostGuests(db, CASINO, { eventId: event.id, q: "  mehmet " });

    expect(result.mode).toBe("search");
    expect(result.rows.map((r) => r.reservationId).sort()).toEqual([waiting.id, cancelled.id].sort());
  });

  it("kayıtlı misafir adı ve telefonuyla, rezervasyon telefonuyla bulur", async () => {
    const { event, pending } = await seed();

    for (const q of ["ayşe", "0532 111", "555 444"]) {
      const result = await searchHostGuests(db, CASINO, { eventId: event.id, q });
      expect(result.rows.map((r) => r.reservationId), q).toEqual([pending.id]);
    }
    const [row] = (await searchHostGuests(db, CASINO, { eventId: event.id, q: "ayşe" })).rows;
    expect(row).toMatchObject({ guestName: "Ayşe Yılmaz", guestCount: 4, tableLabel: "A4", status: "confirmed" });
  });

  it("rezervasyon koduyla bulur: küçük harf, tire ve boşluk fark etmez; parça kod da eşleşir", async () => {
    const { event, waiting } = await seed();

    for (const q of ["RABC234", "r-abc 234", "abc23"]) {
      const result = await searchHostGuests(db, CASINO, { eventId: event.id, q });
      expect(result.rows.map((r) => r.reservationId), q).toEqual([waiting.id]);
    }
  });

  it("eşleşme yoksa boş döner; LIKE jokerleri kaçırılır; başka etkinliğin kaydı gelmez", async () => {
    const { event } = await seed();
    const elsewhere = await f.createEvent(db, { startsAt: inDays(2) });
    const table = await f.createTable(db, elsewhere.id);
    const customer = await f.createCustomer(db);
    await f.createReservation(db, { eventId: elsewhere.id, tableId: table.id, customerId: customer.id, guestName: "Başka Yer" });

    expect((await searchHostGuests(db, CASINO, { eventId: event.id, q: "yok böyle biri" })).rows).toEqual([]);
    expect((await searchHostGuests(db, CASINO, { eventId: event.id, q: "%" })).rows).toEqual([]);
    expect((await searchHostGuests(db, CASINO, { eventId: event.id, q: "başka" })).rows).toEqual([]);
  });

  it("customers:view yoksa kayıtlı misafir adı ve telefonu aranmaz, ad gösterilmez", async () => {
    const { event, pending } = await seed();
    const host = memberActor("casino", { reservations: "v-e-" });

    expect((await searchHostGuests(db, host, { eventId: event.id, q: "ayşe" })).rows).toEqual([]);
    const byPhone = await searchHostGuests(db, host, { eventId: event.id, q: "555 444" });
    expect(byPhone.rows.map((r) => [r.reservationId, r.guestName])).toEqual([[pending.id, null]]);
  });

  it("sonuçları üst sınırla keser ve bildirir", async () => {
    const event = await f.createEvent(db, { startsAt: inDays(1) });
    const customer = await f.createCustomer(db);
    for (let i = 0; i < HOST_RESULT_LIMIT + 1; i += 1) {
      const table = await f.createTable(db, event.id);
      await f.createReservation(db, {
        eventId: event.id,
        tableId: table.id,
        customerId: customer.id,
        guestName: `Kalabalık ${i}`,
        status: "checked_in",
        checkedInAt: new Date(Date.UTC(2027, 0, 10, 18, 0, i)),
      });
    }

    const result = await searchHostGuests(db, CASINO, { eventId: event.id });

    expect(result.rows).toHaveLength(HOST_RESULT_LIMIT);
    expect(result.truncated).toBe(true);
  });

  it("rezervasyon görüntüleme yetkisi olmayanı reddeder", async () => {
    const { event } = await seed();
    await expect(searchHostGuests(db, noAccessActor(), { eventId: event.id })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("listHostEvents", () => {
  beforeEach(truncateAll);

  it("bugünden itibaren ve süren etkinlikleri yakından uzağa verir; iptal, bitmiş ve demo hariç", async () => {
    await f.createEvent(db, { name: "Haftaya", status: "published", startsAt: inDays(7) });
    await f.createEvent(db, { name: "Yarın", status: "draft", startsAt: inDays(1) });
    await f.createEvent(db, { name: "Süren", status: "active", startsAt: inDays(-2) });
    await f.createEvent(db, { name: "Bitmiş", status: "completed", startsAt: inDays(-3) });
    await f.createEvent(db, { name: "İptal", status: "cancelled", startsAt: inDays(2) });
    await f.createEvent(db, { name: "Demo", status: "published", startsAt: inDays(2), isDemo: true });

    const rows = await listHostEvents(db, CASINO);

    expect(rows.map((r) => r.name)).toEqual(["Süren", "Yarın", "Haftaya"]);
  });

  it("demo anahtarı açıkken satış sitesinde görünen demo etkinlik de listelenir", async () => {
    await f.createEvent(db, { name: "Gerçek", status: "published", startsAt: inDays(1) });
    await f.createEvent(db, { name: "Demo", status: "published", startsAt: inDays(2), isDemo: true });
    expect((await listHostEvents(db, CASINO)).map((r) => r.name)).toEqual(["Gerçek"]);

    await db.insert(systemSettings).values({ salesDemoEnabled: true });
    expect((await listHostEvents(db, CASINO)).map((r) => r.name)).toEqual(["Gerçek", "Demo"]);
  });

  it("rezervasyon görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(listHostEvents(db, noAccessActor())).rejects.toBeInstanceOf(ForbiddenError);
  });
});
