import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import type { Actor } from "@/features/auth/session";
import { markReservationSeated } from "@/features/reservations/service";
import { truncateAll } from "../../helpers/db";
import { createEvent, createReservation as seedReservation } from "../../helpers/factories";
import { adminActor, memberActor } from "../../helpers/actors";
import { actorOf, bookable, expectDomain, rejection, reservationRow } from "./fixtures";

describe("markReservationSeated", () => {
  let admin: Actor;

  beforeEach(async () => {
    await truncateAll();
    admin = await actorOf(adminActor());
  });

  it("check-in yapılmamış rezervasyonda conflict döner, alanlar değişmez", async () => {
    const { event, table, customer } = await bookable();
    const row = await seedReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "confirmed",
    });

    await expectDomain(
      markReservationSeated(db, admin, { eventId: event.id, reservationId: row.id }),
      "conflict",
      "Misafir masaya ulaştırılmadan önce check-in yapılmalı.",
    );
    expect((await reservationRow(row.id)).seatedAt).toBeNull();
  });

  it("check-in sonrası seatedAt ve seatedBy yazılır", async () => {
    const { event, table, customer } = await bookable();
    const row = await seedReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt: new Date(),
    });

    const seated = await markReservationSeated(db, admin, { eventId: event.id, reservationId: row.id });
    expect(seated.seatedAt).toBeInstanceOf(Date);
    expect(seated.seatedBy).toBe(admin.id);

    const stored = await reservationRow(row.id);
    expect(stored.seatedAt?.getTime()).toBe(seated.seatedAt?.getTime());
    expect(stored.seatedBy).toBe(admin.id);
  });

  it("ikinci çağrı idempotent: ilk zaman damgası korunur", async () => {
    const { event, table, customer } = await bookable();
    const row = await seedReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt: new Date(),
    });

    const first = await markReservationSeated(db, admin, { eventId: event.id, reservationId: row.id });
    const second = await markReservationSeated(db, admin, { eventId: event.id, reservationId: row.id });
    expect(second.id).toBe(first.id);
    expect(second.seatedAt?.getTime()).toBe(first.seatedAt?.getTime());
    expect((await reservationRow(row.id)).seatedAt?.getTime()).toBe(first.seatedAt?.getTime());
  });

  it("düzenleme yetkisi olmayan aktör reddedilir", async () => {
    const viewer = await actorOf(memberActor("casino", { reservations: "v---" }));
    const { event, table, customer } = await bookable();
    const row = await seedReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt: new Date(),
    });

    const error = await rejection(markReservationSeated(db, viewer, { eventId: event.id, reservationId: row.id }));
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((await reservationRow(row.id)).seatedAt).toBeNull();
  });

  it("başka etkinliğin kimliğiyle çağrı rezervasyonu bulamaz", async () => {
    const { event, table, customer } = await bookable();
    const other = await createEvent(db);
    const row = await seedReservation(db, {
      eventId: event.id,
      tableId: table.id,
      customerId: customer.id,
      status: "checked_in",
      checkedInAt: new Date(),
    });

    await expectDomain(
      markReservationSeated(db, admin, { eventId: other.id, reservationId: row.id }),
      "not_found",
      "Rezervasyon bulunamadı",
    );
  });
});
