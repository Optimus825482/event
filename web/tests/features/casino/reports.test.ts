import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { CASINO_SUMMARY_LIMIT, getCasinoReportSummaries } from "@/features/casino/reports";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const CASINO = managerActor("casino");

describe("getCasinoReportSummaries", () => {
  beforeEach(truncateAll);

  it("rapordaki ayrımla özetler: rezerve, giriş yapan, bekleyen, gelmedi, iptal", async () => {
    const event = await f.createEvent(db, { status: "completed" });
    const customer = await f.createCustomer(db);
    const statuses = ["pending", "confirmed", "checked_in", "no_show", "cancelled"] as const;
    for (const status of statuses) {
      const table = await f.createTable(db, event.id);
      await f.createReservation(db, { eventId: event.id, tableId: table.id, customerId: customer.id, status });
    }
    await f.createTable(db, event.id, { allocation: "online" });

    const summaries = await getCasinoReportSummaries(db, CASINO, [event.id]);

    expect(summaries.get(event.id)).toEqual({
      casinoTableCount: 5,
      reservedCount: 3,
      checkedInCount: 1,
      pendingCount: 2,
      noShowCount: 1,
      cancelledCount: 1,
    });
  });

  it("yalnızca ilk N etkinliği hesaplar; bulunmayan etkinliği atlar", async () => {
    const ids: string[] = [];
    for (let i = 0; i < CASINO_SUMMARY_LIMIT + 1; i += 1) ids.push((await f.createEvent(db)).id);
    const missing = "00000000-0000-4000-8000-00000000dead";

    const summaries = await getCasinoReportSummaries(db, CASINO, [missing, ...ids]);

    expect([...summaries.keys()]).toEqual(ids.slice(0, CASINO_SUMMARY_LIMIT - 1));
  });

  it("rezervasyon görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(getCasinoReportSummaries(db, noAccessActor(), [])).rejects.toBeInstanceOf(ForbiddenError);
  });
});
