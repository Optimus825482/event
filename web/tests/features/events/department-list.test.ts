import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { teams } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { listDepartmentEvents } from "@/features/events/department-list";
import { managerActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

describe("listDepartmentEvents", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("yaklaşanları yakından uzağa listeler; yerleşimi ve ekibi olmayan etkinliği de gösterir", async () => {
    const ready = await f.createEvent(db, { name: "Hazır", startsAt: inDays(5) });
    await f.createTable(db, ready.id);
    await db.insert(teams).values({ eventId: ready.id, name: "A" });
    await f.createEvent(db, { name: "Yeni", startsAt: inDays(2) });
    await f.createEvent(db, { name: "Geçmiş", startsAt: inDays(-3) });

    const { rows, truncated } = await listDepartmentEvents(db, managerActor("casino"), { scope: "upcoming" });

    expect(rows.map((r) => [r.name, r.tableCount, r.teamCount])).toEqual([
      ["Yeni", 0, 0],
      ["Hazır", 1, 1],
    ]);
    expect(truncated).toBe(false);
  });

  it("geçmiş etkinlikleri yeniden eskiye listeler", async () => {
    await f.createEvent(db, { name: "Eski", startsAt: inDays(-10) });
    await f.createEvent(db, { name: "Dün", startsAt: inDays(-2) });
    await f.createEvent(db, { name: "Gelecek", startsAt: inDays(4) });

    const { rows } = await listDepartmentEvents(db, managerActor("fnb"), { scope: "past" });

    expect(rows.map((r) => r.name)).toEqual(["Dün", "Eski"]);
  });

  it("sınırı aşan listeyi keser ve bildirir", async () => {
    await f.createEvent(db, { name: "A", startsAt: inDays(1) });
    await f.createEvent(db, { name: "B", startsAt: inDays(2) });

    const { rows, truncated } = await listDepartmentEvents(db, managerActor("entertainment"), { scope: "upcoming", limit: 1 });

    expect(rows.map((r) => r.name)).toEqual(["A"]);
    expect(truncated).toBe(true);
  });

  it("etkinlik görüntüleme yetkisi olmayanı reddeder", async () => {
    await expect(listDepartmentEvents(db, noAccessActor(), { scope: "upcoming" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
