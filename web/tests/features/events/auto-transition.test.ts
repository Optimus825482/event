import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventArchives, events, notifications, systemSettings } from "@/db/schema";
import { advanceEventLifecycle } from "@/features/events/auto-transition";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = new Date("2027-01-10T20:00:00Z");

beforeEach(truncateAll);

describe("advanceEventLifecycle", () => {
  it("başlangıç penceresindeki yayınlanmış etkinliği başlatır ve bildirir", async () => {
    const ev = await f.createEvent(db, {
      name: "Bahar Galası",
      status: "published",
      startsAt: new Date(NOW.getTime() + 2 * HOUR),
    });
    // Varsayılan 180 dk: başlangıca 2 saat kala pencere açılmıştır.
    const result = await advanceEventLifecycle(NOW);
    expect(result).toEqual({ started: 1, completed: 0 });

    const [row] = await db.select().from(events).where(eq(events.id, ev.id));
    expect(row?.status).toBe("active");

    const rows = await db.select().from(notifications).where(eq(notifications.eventId, ev.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "event_started",
      title: "Etkinlik başladı: Bahar Galası",
      audience: "all",
      createdById: null,
      eventId: ev.id,
      actionUrl: `/events/${ev.id}`,
    });
  });

  it("başlangıç penceresi gelmemiş etkinliğe dokunmaz", async () => {
    const ev = await f.createEvent(db, {
      status: "published",
      startsAt: new Date(NOW.getTime() + 4 * HOUR),
    });
    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 0 });
    const [row] = await db.select().from(events).where(eq(events.id, ev.id));
    expect(row?.status).toBe("published");
    expect(await db.select().from(notifications)).toHaveLength(0);
  });

  it("bitiş gecikmesi geçen aktif etkinliği tamamlar, arşivler ve bildirir", async () => {
    const ev = await f.createEvent(db, {
      name: "Kış Balosu",
      status: "active",
      startsAt: new Date(NOW.getTime() - 4 * HOUR),
      endsAt: new Date(NOW.getTime() - 2 * HOUR),
    });
    const result = await advanceEventLifecycle(NOW);
    expect(result).toEqual({ started: 0, completed: 1 });

    const [row] = await db.select().from(events).where(eq(events.id, ev.id));
    expect(row?.status).toBe("completed");

    const [archive] = await db.select().from(eventArchives).where(eq(eventArchives.eventId, ev.id));
    expect(archive).toMatchObject({ revision: 1, archivedBy: null });

    const rows = await db.select().from(notifications).where(eq(notifications.eventId, ev.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "event_completed",
      title: "Etkinlik tamamlandı: Kış Balosu",
      audience: "all",
      createdById: null,
    });
  });

  it("bitişi olmayan etkinlikte başlangıç + gecikme esas alınır", async () => {
    const ev = await f.createEvent(db, {
      status: "active",
      startsAt: new Date(NOW.getTime() - 2 * HOUR),
    });
    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 1 });
    const [row] = await db.select().from(events).where(eq(events.id, ev.id));
    expect(row?.status).toBe("completed");
  });

  it("idempotenttir: ikinci tarama geçiş ve bildirim üretmez", async () => {
    const ev = await f.createEvent(db, {
      status: "active",
      startsAt: new Date(NOW.getTime() - 4 * HOUR),
      endsAt: new Date(NOW.getTime() - 2 * HOUR),
    });
    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 1 });
    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 0 });

    expect(await db.select().from(notifications)).toHaveLength(1);
    const [archive] = await db.select().from(eventArchives).where(eq(eventArchives.eventId, ev.id));
    expect(archive?.revision).toBe(1);
  });

  it("lead ve gecikme değerlerini system_settings'ten okur", async () => {
    await db.insert(systemSettings).values({ eventStartLeadMinutes: 30, eventCompleteDelayMinutes: 10 });
    const early = await f.createEvent(db, {
      status: "published",
      startsAt: new Date(NOW.getTime() + 60 * MINUTE),
    });
    const recent = await f.createEvent(db, {
      status: "active",
      startsAt: new Date(NOW.getTime() - 2 * HOUR),
      endsAt: new Date(NOW.getTime() - 5 * MINUTE),
    });

    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 0 });
    const [earlyRow] = await db.select().from(events).where(eq(events.id, early.id));
    const [recentRow] = await db.select().from(events).where(eq(events.id, recent.id));
    expect(earlyRow?.status).toBe("published");
    expect(recentRow?.status).toBe("active");
  });
});
