import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { events, siteAnalyticsEvents, type SiteDevice, type SiteEventKind } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { getSiteLiveSummary } from "@/features/site-analytics/queries";
import { adminActor, managerActor, memberActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { createEvent } from "../../helpers/factories";
import { createPaidOrder } from "../../helpers/ticketing";
import { saleEvent } from "../ticketing/fixtures";

// Kıbrıs yazın UTC+3: yerel 15 Haziran 13:00. Yerel gün 14 Haziran 21:00Z'de başlar.
const NOW = new Date("2027-06-15T10:00:00Z");
const admin = adminActor();

type Track = {
  v: string;
  s?: string;
  kind?: SiteEventKind;
  eventId?: string;
  at: string;
  device?: SiteDevice;
  ref?: string | null;
};

async function track(...items: Track[]): Promise<void> {
  await db.insert(siteAnalyticsEvents).values(
    items.map((item) => ({
      visitorHash: item.v,
      sessionHash: item.s ?? `${item.v}-s1`,
      kind: item.kind ?? "page_view",
      eventId: item.eventId ?? null,
      path: "/",
      device: item.device ?? "mobile",
      referrerHost: item.ref ?? null,
      occurredAt: new Date(item.at),
    })),
  );
}

/** Ödenmiş sipariş yaratır ve ödeme anını verilen zamana çeker. */
async function paidAt(eventId: string, tableId: string, at: string): Promise<void> {
  const order = await createPaidOrder(db, { eventId, items: [{ tableId, quantity: 1 }] });
  await db.execute(sql`update orders set paid_at = ${at}::timestamptz where id = ${order.orderId}`);
}

describe("site ölçüm sorguları", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  describe("yetki", () => {
    it("admin ve Entertainment yöneticisi okuyabilir", async () => {
      await expect(getSiteLiveSummary(db, admin, { now: NOW })).resolves.toMatchObject({ activeNow: 0 });
      await expect(getSiteLiveSummary(db, managerActor("entertainment"), { now: NOW })).resolves.toBeDefined();
    });

    it("diğer departmanlar, üyeliksizler ve etkinlik yetkisi olmayan üyeler reddedilir", async () => {
      const denied = [managerActor("fnb"), managerActor("casino"), managerActor("checkin"), noAccessActor()];
      denied.push(memberActor("entertainment", {}));
      for (const actor of denied) {
        await expect(getSiteLiveSummary(db, actor, { now: NOW })).rejects.toBeInstanceOf(ForbiddenError);
      }
    });
  });

  describe("getSiteLiveSummary", () => {
    it("veri yokken sıfır döner", async () => {
      expect(await getSiteLiveSummary(db, admin, { now: NOW })).toEqual({
        activeNow: 0,
        visitorsToday: 0,
        pageViewsToday: 0,
        checkoutStartsToday: 0,
        paidOrdersToday: 0,
        topEvents: [],
        updatedAt: NOW.toISOString(),
      });
    });

    it("son 5 dakikayı ve bugünü (APP_TIME_ZONE) farklı ziyaretçiyle sayar", async () => {
      const a = await createEvent(db, { name: "A Konseri" });
      const b = await createEvent(db, { name: "B Konseri" });
      await track(
        // Şu an sitede: v1 (iki olay, tek ziyaretçi) ve v2.
        { v: "v1", at: "2027-06-15T09:58:00Z" },
        { v: "v1", at: "2027-06-15T09:59:00Z", kind: "event_view", eventId: a.id },
        { v: "v2", at: "2027-06-15T09:55:30Z", kind: "checkout_start", eventId: a.id },
        // Bugün ama 5 dakikadan eski.
        { v: "v3", at: "2027-06-15T09:54:00Z", kind: "event_view", eventId: b.id },
        { v: "v3", at: "2027-06-15T08:00:00Z", kind: "event_view", eventId: a.id },
        { v: "v3", at: "2027-06-15T08:01:00Z", kind: "plan_open", eventId: a.id },
        { v: "v3", at: "2027-06-15T08:02:00Z", kind: "seat_select", eventId: a.id },
        // UTC'de 14 Haziran, yerelde 15 Haziran 00:30: bugün.
        { v: "v4", at: "2027-06-14T21:30:00Z" },
        // Yerelde 14 Haziran 23:30: dün.
        { v: "v5", at: "2027-06-14T20:30:00Z", kind: "event_view", eventId: b.id },
        { v: "v5", at: "2027-06-14T20:31:00Z", kind: "checkout_start", eventId: b.id },
      );

      const summary = await getSiteLiveSummary(db, admin, { now: NOW });
      expect(summary).toMatchObject({
        activeNow: 2,
        visitorsToday: 4,
        pageViewsToday: 5,
        checkoutStartsToday: 1,
        paidOrdersToday: 0,
      });
      expect(summary.topEvents).toEqual([
        { eventId: a.id, name: "A Konseri", coverImage: null, views: 2 },
        { eventId: b.id, name: "B Konseri", coverImage: null, views: 1 },
      ]);
    });

    it("şüpheli ve bot kayıtları (puan ≥ 40) canlı özete girmez", async () => {
      const a = await createEvent(db, { name: "A Konseri" });
      await db.insert(siteAnalyticsEvents).values(
        [0, 39, 40, 100].map((botScore, index) => ({
          visitorHash: `b${index}`,
          sessionHash: `b${index}-s`,
          kind: "event_view" as const,
          eventId: a.id,
          path: "/",
          device: "mobile" as const,
          occurredAt: new Date("2027-06-15T09:58:00Z"),
          botScore,
        })),
      );
      const summary = await getSiteLiveSummary(db, admin, { now: NOW });
      expect(summary).toMatchObject({ activeNow: 2, visitorsToday: 2, pageViewsToday: 2 });
      expect(summary.topEvents).toEqual([{ eventId: a.id, name: "A Konseri", coverImage: null, views: 2 }]);
    });

    it("gece yarısından hemen sonra dünün son dakikaları da 'şu an' sayılır, bugüne sayılmaz", async () => {
      const justAfterMidnight = new Date("2027-06-14T21:02:00Z");
      await track({ v: "v1", at: "2027-06-14T20:59:00Z" }, { v: "v2", at: "2027-06-14T21:01:00Z" });
      expect(await getSiteLiveSummary(db, admin, { now: justAfterMidnight })).toMatchObject({
        activeNow: 2,
        visitorsToday: 1,
        pageViewsToday: 1,
      });
    });

    it("en çok ilgi gören etkinlik kapak görselini döndürür", async () => {
      const a = await createEvent(db, { name: "A Konseri", coverImage: "event/poster.webp" });
      await track({ v: "v1", at: "2027-06-15T07:00:00Z", kind: "event_view", eventId: a.id });
      const { topEvents } = await getSiteLiveSummary(db, admin, { now: NOW });
      expect(topEvents).toEqual([{ eventId: a.id, name: "A Konseri", coverImage: "event/poster.webp", views: 1 }]);
    });

    it("en çok ilgi gören etkinlikler ilk 5 ile sınırlıdır", async () => {
      for (let i = 0; i < 6; i += 1) {
        const event = await createEvent(db, { name: `Etkinlik ${i}` });
        await track(
          ...Array.from({ length: i + 1 }, (_, n) => ({
            v: `v${n}`,
            at: "2027-06-15T07:00:00Z",
            kind: "event_view" as const,
            eventId: event.id,
          })),
        );
      }
      const { topEvents } = await getSiteLiveSummary(db, admin, { now: NOW });
      expect(topEvents.map((row) => [row.name, row.views])).toEqual([
        ["Etkinlik 5", 6],
        ["Etkinlik 4", 5],
        ["Etkinlik 3", 4],
        ["Etkinlik 2", 3],
        ["Etkinlik 1", 2],
      ]);
    });

    it("bugün ödenen siparişleri sayar; dünkü ödeme ve demo etkinlik hariç", async () => {
      const real = await saleEvent();
      const demo = await saleEvent();
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-15T09:00:00Z");
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-14T21:10:00Z");
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-14T20:50:00Z");
      await paidAt(demo.event.id, demo.tables[0]!.id, "2027-06-15T09:00:00Z");
      // Demo etkinlik demo kipi kapalıyken satılamaz: sipariş yaratıldıktan sonra işaretlenir.
      await db.update(events).set({ isDemo: true }).where(eq(events.id, demo.event.id));
      expect((await getSiteLiveSummary(db, admin, { now: NOW })).paidOrdersToday).toBe(2);
    });
  });
});
