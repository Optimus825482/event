import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { getCasinoEventCounts } from "@/features/casino/dashboard";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

describe("getCasinoEventCounts", () => {
  beforeEach(truncateAll);

  it("etkinlik bazında ayrılan masa, aktif rezervasyon ve bırakılabilir masa sayar", async () => {
    const gala = await f.createEvent(db, { name: "Gala" });
    const t1 = await f.createTable(db, gala.id);
    const t2 = await f.createTable(db, gala.id);
    const t3 = await f.createTable(db, gala.id);
    await f.createTable(db, gala.id);
    await f.createTable(db, gala.id, { allocation: "online" });
    await f.createTable(db, gala.id, { allocation: "pending" });
    const customer = await f.createCustomer(db);
    const base = { eventId: gala.id, customerId: customer.id };
    await f.createReservation(db, { ...base, tableId: t1.id, status: "confirmed" });
    await f.createReservation(db, { ...base, tableId: t2.id, status: "checked_in" });
    await f.createReservation(db, { ...base, tableId: t3.id, status: "cancelled" });
    await f.createReservation(db, { ...base, tableId: t3.id, status: "no_show" });

    const empty = await f.createEvent(db, { name: "Yerleşimsiz" });
    const other = await f.createEvent(db, { name: "Diğer" });
    await f.createTable(db, other.id);

    const counts = await getCasinoEventCounts(db, managerActor("casino"), [gala.id, empty.id]);

    expect(counts.get(gala.id)).toEqual({ casinoTables: 4, activeReservations: 2, releasableTables: 2 });
    expect(counts.get(empty.id)).toEqual({ casinoTables: 0, activeReservations: 0, releasableTables: 0 });
    expect(counts.has(other.id)).toBe(false);
  });

  it("boş kimlik listesinde boş döner", async () => {
    expect((await getCasinoEventCounts(db, managerActor("casino"), [])).size).toBe(0);
  });

  it("rezervasyon görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(getCasinoEventCounts(db, noAccessActor(), [])).rejects.toBeInstanceOf(ForbiddenError);
  });
});
