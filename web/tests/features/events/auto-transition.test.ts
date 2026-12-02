import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { customers, eventArchives, events, notifications, reservations, systemSettings } from "@/db/schema";
import { advanceEventLifecycle, remindCasinoRelease } from "@/features/events/auto-transition";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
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

  it("tamamlarken girişi yapılmamış rezervasyonları gelmedi işaretler; giriş yapmış ve iptal edilmişe dokunmaz", async () => {
    const ev = await f.createEvent(db, {
      status: "active",
      startsAt: new Date(NOW.getTime() - 4 * HOUR),
      endsAt: new Date(NOW.getTime() - 2 * HOUR),
    });
    const customer = await f.createCustomer(db);
    const mk = async (status: "confirmed" | "pending" | "checked_in" | "cancelled") => {
      const table = await f.createTable(db, ev.id);
      return f.createReservation(db, { eventId: ev.id, tableId: table.id, customerId: customer.id, status });
    };
    const confirmed = await mk("confirmed");
    const pending = await mk("pending");
    const checkedIn = await mk("checked_in");
    const cancelled = await mk("cancelled");

    expect(await advanceEventLifecycle(NOW)).toEqual({ started: 0, completed: 1 });

    const rows = await db.select({ id: reservations.id, status: reservations.status }).from(reservations);
    const status = (id: string) => rows.find((r) => r.id === id)?.status;
    expect(status(confirmed.id)).toBe("no_show");
    expect(status(pending.id)).toBe("no_show");
    expect(status(checkedIn.id)).toBe("checked_in");
    expect(status(cancelled.id)).toBe("cancelled");
    const [c] = await db.select({ n: customers.noShowCount }).from(customers).where(eq(customers.id, customer.id));
    expect(c?.n).toBe(2);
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

describe("remindCasinoRelease", () => {
  it("başlangıca 7 gün kalan etkinlikte rezervasyonsuz Casino masası için Casino kitlesine bildirim yazar", async () => {
    const now = new Date();
    const ev = await f.createEvent(db, {
      name: "Yaz Galası",
      status: "published",
      startsAt: new Date(now.getTime() + 6 * DAY),
    });
    await f.createTable(db, ev.id, { label: "M-1" });
    await f.createTable(db, ev.id, { label: "M-2" });

    expect(await remindCasinoRelease(now)).toBe(1);

    const rows = await db.select().from(notifications).where(eq(notifications.eventId, ev.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "casino_release_reminder",
      title: "Casino masası hatırlatması: Yaz Galası",
      message:
        "Yaz Galası etkinliğinde rezervasyon yapılmamış 2 Casino masası var; serbest bırakmayı değerlendirin.",
      priority: "medium",
      audience: "casino",
      eventId: ev.id,
      createdById: null,
      actionUrl: `/reservations/${ev.id}/allocation`,
      metadata: { kind: "casino_release_reminder", eventId: ev.id },
    });
  });

  it("7 gün eşiğini aşan, geçmiş veya kapanmış etkinlikler için bildirim yazmaz", async () => {
    const now = new Date();
    const far = await f.createEvent(db, { startsAt: new Date(now.getTime() + 8 * DAY) });
    await f.createTable(db, far.id);
    const past = await f.createEvent(db, { startsAt: new Date(now.getTime() - DAY) });
    await f.createTable(db, past.id);
    const completed = await f.createEvent(db, {
      status: "completed",
      startsAt: new Date(now.getTime() + 2 * DAY),
    });
    await f.createTable(db, completed.id);

    expect(await remindCasinoRelease(now)).toBe(0);
    expect(await db.select().from(notifications)).toHaveLength(0);
  });

  it("tam 7 gün sınırındaki etkinlik için bildirim yazar", async () => {
    const now = new Date();
    const ev = await f.createEvent(db, {
      status: "published",
      startsAt: new Date(now.getTime() + 7 * DAY),
    });
    await f.createTable(db, ev.id);

    expect(await remindCasinoRelease(now)).toBe(1);
  });

  it("aktif rezervasyonlu veya Casino dışı masalar hatırlatmaya girmez", async () => {
    const now = new Date();
    const ev = await f.createEvent(db, {
      status: "published",
      startsAt: new Date(now.getTime() + 3 * DAY),
    });
    const reserved = await f.createTable(db, ev.id);
    await f.createTable(db, ev.id, { allocation: "online" });
    const customer = await f.createCustomer(db);
    await f.createReservation(db, { eventId: ev.id, tableId: reserved.id, customerId: customer.id });

    expect(await remindCasinoRelease(now)).toBe(0);
    expect(await db.select().from(notifications)).toHaveLength(0);
  });

  it("aynı etkinlik için 24 saat içinde tekrar yazmaz, 24 saat sonra yeniden yazar", async () => {
    const now = new Date();
    const ev = await f.createEvent(db, {
      name: "Tekrar",
      status: "published",
      startsAt: new Date(now.getTime() + 6 * DAY),
    });
    await f.createTable(db, ev.id);

    expect(await remindCasinoRelease(now)).toBe(1);
    expect(await remindCasinoRelease(new Date(now.getTime() + HOUR))).toBe(0);

    expect(await remindCasinoRelease(new Date(now.getTime() + 25 * HOUR))).toBe(1);
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.type, "casino_release_reminder"));
    expect(rows).toHaveLength(2);
  });

  it("advanceEventLifecycle hatırlatmayı da çalıştırır", async () => {
    const now = new Date();
    const ev = await f.createEvent(db, {
      status: "published",
      startsAt: new Date(now.getTime() + 6 * DAY),
    });
    await f.createTable(db, ev.id);

    expect(await advanceEventLifecycle(now)).toEqual({ started: 0, completed: 0 });
    const [row] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.eventId, ev.id));
    expect(row?.type).toBe("casino_release_reminder");
  });
});
