import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventTables, reservations } from "@/db/schema";
import { getCasinoDashboard } from "@/features/casino/dashboard";
import { adminActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const STARTS_AT = new Date("2027-01-10T18:00:00Z");

describe("getCasinoDashboard bırakılabilir masalar", () => {
  beforeEach(truncateAll);

  it("etkinlik bazında gruplar; rezerveli, Casino dışı ve kapanmış etkinlik masalarını dışlar", async () => {
    const event = await f.createEvent(db, {
      name: "Gala",
      status: "published",
      startsAt: STARTS_AT,
    });
    await f.createTable(db, event.id, { label: "M-1" });
    await f.createTable(db, event.id, { label: "M-2" });
    const reserved = await f.createTable(db, event.id, { label: "M-3" });
    const customer = await f.createCustomer(db);
    await f.createReservation(db, {
      eventId: event.id,
      tableId: reserved.id,
      customerId: customer.id,
      status: "confirmed",
    });
    await f.createTable(db, event.id, { label: "M-4", allocation: "online" });
    const completed = await f.createEvent(db, { name: "Bitmiş", status: "completed" });
    await f.createTable(db, completed.id, { label: "X-1" });
    const cancelled = await f.createEvent(db, { name: "İptal", status: "cancelled" });
    await f.createTable(db, cancelled.id, { label: "X-2" });

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.releasableTables).toBe(2);
    expect(data.releasable).toEqual([
      {
        eventId: event.id,
        eventName: "Gala",
        startsAt: STARTS_AT.toISOString(),
        tables: ["M-1", "M-2"],
      },
    ]);
  });

  it("iptal edilmiş rezervasyonlu masa serbest sayılır", async () => {
    const event = await f.createEvent(db, { status: "draft", startsAt: STARTS_AT });
    const table = await f.createTable(db, event.id, { label: "C-1" });
    const customer = await f.createCustomer(db);
    await f.createReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "cancelled",
    });

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.releasableTables).toBe(1);
    expect(data.releasable.map((row) => row.tables)).toEqual([["C-1"]]);
  });

  it("bırakılabilir masa yoksa liste boş döner", async () => {
    const event = await f.createEvent(db, { status: "published", startsAt: STARTS_AT });
    await f.createTable(db, event.id, { allocation: "pending" });
    const reserved = await f.createTable(db, event.id);
    const customer = await f.createCustomer(db);
    await f.createReservation(db, {
      eventId: event.id,
      tableId: reserved.id,
      customerId: customer.id,
      status: "pending",
    });

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.releasableTables).toBe(0);
    expect(data.releasable).toEqual([]);
  });

  it("listeyi 50 masa ile sınırlar, sayaç toplamı verir", async () => {
    const event = await f.createEvent(db, { name: "Kalabalık", status: "published", startsAt: STARTS_AT });
    await db.insert(eventTables).values(
      Array.from({ length: 51 }, (_, index) => ({
        eventId: event.id,
        label: `M-${index + 1}`,
        capacity: 4,
        x: 0,
        y: 0,
        allocation: "casino" as const,
      })),
    );

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.releasableTables).toBe(51);
    expect(data.releasable).toHaveLength(1);
    expect(data.releasable[0]?.tables).toHaveLength(50);
  });
});

describe("getCasinoDashboard karşılama", () => {
  beforeEach(truncateAll);

  it("yalnızca check-in yapılmış ve masaya ulaştırılmamış misafirleri gruplar", async () => {
    const event = await f.createEvent(db, { name: "Gala", status: "active", startsAt: STARTS_AT });
    const waitingTable = await f.createTable(db, event.id, { label: "M-1" });
    const seatedTable = await f.createTable(db, event.id, { label: "M-2" });
    const confirmedTable = await f.createTable(db, event.id, { label: "M-3" });
    const customer = await f.createCustomer(db, { fullName: "Ayşe Yılmaz" });
    const checkedInAt = new Date("2027-01-10T18:30:00Z");
    const waiting = await f.createReservation(db, {
      eventId: event.id,
      tableId: waitingTable.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt,
    });
    await f.createReservation(db, {
      eventId: event.id,
      tableId: seatedTable.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt,
      seatedAt: new Date("2027-01-10T18:40:00Z"),
    });
    await f.createReservation(db, {
      eventId: event.id,
      tableId: confirmedTable.id,
      customerId: customer.id,
      status: "confirmed",
    });
    // Tamamlanmış etkinlikteki karşılama bekleyen misafir listelenmez.
    const completed = await f.createEvent(db, { status: "completed" });
    const completedTable = await f.createTable(db, completed.id);
    await f.createReservation(db, {
      eventId: completed.id,
      tableId: completedTable.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt,
    });

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.awaitingSeating).toEqual([
      {
        eventId: event.id,
        eventName: "Gala",
        startsAt: STARTS_AT.toISOString(),
        rows: [
          {
            reservationId: waiting.id,
            guestName: "Ayşe Yılmaz",
            tableLabel: "M-1",
            checkedInAt: checkedInAt.toISOString(),
          },
        ],
      },
    ]);
  });

  it("etkinlik başına karşılama listesini 50 satırla sınırlar", async () => {
    const event = await f.createEvent(db, { name: "Kalabalık", status: "active", startsAt: STARTS_AT });
    const customer = await f.createCustomer(db);
    const tables = await db
      .insert(eventTables)
      .values(
        Array.from({ length: 51 }, (_, index) => ({
          eventId: event.id,
          label: `K-${index + 1}`,
          capacity: 4,
          x: 0,
          y: 0,
          allocation: "casino" as const,
        })),
      )
      .returning({ id: eventTables.id });
    await db.insert(reservations).values(
      tables.map((table, index) => ({
        eventId: event.id,
        tableId: table.id,
        customerId: customer.id,
        guestCount: 2,
        status: "checked_in" as const,
        qrToken: `qr-seating-${index}-${event.id}`,
        checkedInAt: new Date(STARTS_AT.getTime() + index * 60_000),
      })),
    );

    const data = await getCasinoDashboard(db, adminActor());
    expect(data.awaitingSeating).toHaveLength(1);
    expect(data.awaitingSeating[0]?.rows).toHaveLength(50);
  });
});
