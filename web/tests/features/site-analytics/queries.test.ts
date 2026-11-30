import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { events, siteAnalyticsEvents, type SiteDevice, type SiteEventKind } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { getSiteInsights, getSiteLiveSummary } from "@/features/site-analytics/queries";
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
      await expect(getSiteInsights(db, managerActor("entertainment"), { days: 7, now: NOW })).resolves.toBeDefined();
    });

    it("diğer departmanlar, üyeliksizler ve etkinlik yetkisi olmayan üyeler reddedilir", async () => {
      const denied = [managerActor("fnb"), managerActor("casino"), managerActor("checkin"), noAccessActor()];
      denied.push(memberActor("entertainment", {}));
      for (const actor of denied) {
        await expect(getSiteLiveSummary(db, actor, { now: NOW })).rejects.toBeInstanceOf(ForbiddenError);
        await expect(getSiteInsights(db, actor, { days: 1, now: NOW })).rejects.toBeInstanceOf(ForbiddenError);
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
        { eventId: a.id, name: "A Konseri", views: 2 },
        { eventId: b.id, name: "B Konseri", views: 1 },
      ]);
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

  describe("getSiteInsights", () => {
    it("boş dönemde her gün için sıfır satırı döner", async () => {
      const insights = await getSiteInsights(db, admin, { days: 7, now: NOW });
      expect(insights.daily).toEqual(
        ["2027-06-09", "2027-06-10", "2027-06-11", "2027-06-12", "2027-06-13", "2027-06-14", "2027-06-15"].map(
          (date) => ({ date, visitors: 0, pageViews: 0 }),
        ),
      );
      expect(insights.totals).toEqual({
        visitors: 0,
        sessions: 0,
        pageViews: 0,
        eventViews: 0,
        planOpens: 0,
        seatSelects: 0,
        checkoutStarts: 0,
        paidOrders: 0,
      });
      expect(insights.events).toEqual([]);
      expect(insights.devices).toEqual([]);
      expect(insights.referrers).toEqual([]);
      expect((await getSiteInsights(db, admin, { days: 30, now: NOW })).daily).toHaveLength(30);
    });

    it("gün sınırı APP_TIME_ZONE'dadır: dönem dışı olaylar sayılmaz, günlük dağılım yerel güne göredir", async () => {
      await track(
        { v: "v1", at: "2027-06-15T09:00:00Z" },
        { v: "v1", at: "2027-06-15T09:01:00Z" },
        { v: "v2", at: "2027-06-14T21:30:00Z" }, // yerel 15 Haziran
        { v: "v2", at: "2027-06-14T20:30:00Z" }, // yerel 14 Haziran
        { v: "v3", at: "2027-06-08T21:00:00Z" }, // yerel 9 Haziran 00:00: 7 günlük dönemin ilk anı
        { v: "v4", at: "2027-06-08T20:59:59Z" }, // yerel 8 Haziran: dönem dışı
      );

      const day = await getSiteInsights(db, admin, { days: 1, now: NOW });
      expect(day.daily).toEqual([{ date: "2027-06-15", visitors: 2, pageViews: 3 }]);
      expect(day.totals).toMatchObject({ visitors: 2, pageViews: 3 });

      const week = await getSiteInsights(db, admin, { days: 7, now: NOW });
      expect(week.totals).toMatchObject({ visitors: 3, pageViews: 5 });
      expect(week.daily[0]).toEqual({ date: "2027-06-09", visitors: 1, pageViews: 1 });
      expect(week.daily[5]).toEqual({ date: "2027-06-14", visitors: 1, pageViews: 1 });
      expect(week.daily[6]).toEqual({ date: "2027-06-15", visitors: 2, pageViews: 3 });

      const month = await getSiteInsights(db, admin, { days: 30, now: NOW });
      expect(month.totals.visitors).toBe(4);
      expect(month.daily[0]!.date).toBe("2027-05-17");
    });

    it("yaz saati geçişini kapsayan dönemde her yerel gün bir kez yer alır", async () => {
      // Kıbrıs 28 Mart 2027'de yaz saatine geçer (gün 23 saat sürer).
      const insights = await getSiteInsights(db, admin, { days: 7, now: new Date("2027-03-30T10:00:00Z") });
      expect(insights.daily.map((row) => row.date)).toEqual([
        "2027-03-24",
        "2027-03-25",
        "2027-03-26",
        "2027-03-27",
        "2027-03-28",
        "2027-03-29",
        "2027-03-30",
      ]);
    });

    it("toplamlar: farklı ziyaretçi ve oturum, tür bazında sayım", async () => {
      const a = await createEvent(db);
      await track(
        { v: "v1", s: "s1", at: "2027-06-15T08:00:00Z" },
        { v: "v1", s: "s1", at: "2027-06-15T08:01:00Z", kind: "event_view", eventId: a.id },
        { v: "v1", s: "s2", at: "2027-06-14T08:01:00Z", kind: "event_view", eventId: a.id },
        { v: "v1", s: "s2", at: "2027-06-14T08:02:00Z", kind: "plan_open", eventId: a.id },
        { v: "v2", s: "s3", at: "2027-06-13T08:02:00Z", kind: "plan_open", eventId: a.id },
        { v: "v2", s: "s3", at: "2027-06-13T08:03:00Z", kind: "seat_select", eventId: a.id },
        { v: "v2", s: "s3", at: "2027-06-13T08:04:00Z", kind: "seat_select", eventId: a.id },
        { v: "v2", s: "s3", at: "2027-06-13T08:05:00Z", kind: "checkout_start", eventId: a.id },
      );
      expect((await getSiteInsights(db, admin, { days: 7, now: NOW })).totals).toEqual({
        visitors: 2,
        sessions: 3,
        pageViews: 3,
        eventViews: 2,
        planOpens: 2,
        seatSelects: 2,
        checkoutStarts: 1,
        paidOrders: 0,
      });
    });

    it("etkinlik hunisi: sayılar, satış ve dönüşüm oranı; görüntüleyen yoksa oran null", async () => {
      const a = await saleEvent();
      const b = await saleEvent();
      const c = await createEvent(db, { name: "Yalnız Plan" });
      const demo = await saleEvent();
      await db.update(events).set({ name: "A", startsAt: new Date("2027-08-01T18:00:00Z") }).where(eq(events.id, a.event.id));
      await db.update(events).set({ name: "B" }).where(eq(events.id, b.event.id));

      const view = (v: string, eventId: string, at = "2027-06-15T08:00:00Z"): Track => ({ v, at, kind: "event_view", eventId });
      await track(
        // A: 4 farklı görüntüleyen (v1 iki kez), 2 plan, 3 seçim, 2 ödemeye başlama.
        view("v1", a.event.id),
        view("v1", a.event.id, "2027-06-14T08:00:00Z"),
        view("v2", a.event.id),
        view("v3", a.event.id),
        view("v4", a.event.id),
        { v: "v1", at: "2027-06-15T08:01:00Z", kind: "plan_open", eventId: a.event.id },
        { v: "v2", at: "2027-06-15T08:01:00Z", kind: "plan_open", eventId: a.event.id },
        { v: "v1", at: "2027-06-15T08:02:00Z", kind: "seat_select", eventId: a.event.id },
        { v: "v1", at: "2027-06-15T08:03:00Z", kind: "seat_select", eventId: a.event.id },
        { v: "v2", at: "2027-06-15T08:02:00Z", kind: "seat_select", eventId: a.event.id },
        { v: "v1", at: "2027-06-15T08:04:00Z", kind: "checkout_start", eventId: a.event.id },
        { v: "v2", at: "2027-06-15T08:04:00Z", kind: "checkout_start", eventId: a.event.id },
        // B: tek görüntüleyen, iki satış (oran 1'i aşamaz).
        view("v1", b.event.id),
        // C: görüntüleme yok, yalnız plan.
        { v: "v9", at: "2027-06-15T08:00:00Z", kind: "plan_open", eventId: c.id },
        // Dönem dışı görüntüleme sayılmaz.
        view("v8", a.event.id, "2027-06-01T08:00:00Z"),
        view("v7", demo.event.id),
      );
      await paidAt(a.event.id, a.tables[0]!.id, "2027-06-15T09:00:00Z");
      await paidAt(a.event.id, a.tables[0]!.id, "2027-06-01T09:00:00Z"); // dönem dışı
      await paidAt(b.event.id, b.tables[0]!.id, "2027-06-14T09:00:00Z");
      await paidAt(b.event.id, b.tables[0]!.id, "2027-06-15T09:00:00Z");
      await paidAt(demo.event.id, demo.tables[0]!.id, "2027-06-15T09:00:00Z");
      await db.update(events).set({ name: "Demo", isDemo: true }).where(eq(events.id, demo.event.id));

      const insights = await getSiteInsights(db, admin, { days: 7, now: NOW });
      expect(insights.events).toEqual([
        {
          eventId: a.event.id,
          name: "A",
          startsAt: "2027-08-01T18:00:00.000Z",
          visitors: 4,
          eventViews: 5,
          planOpens: 2,
          seatSelects: 3,
          checkoutStarts: 2,
          paidOrders: 1,
          conversionRate: 0.25,
        },
        expect.objectContaining({ eventId: b.event.id, name: "B", visitors: 1, eventViews: 1, paidOrders: 2, conversionRate: 1 }),
        // Demo etkinliğin ziyaretleri görünür, satışı sayılmaz.
        expect.objectContaining({ eventId: demo.event.id, visitors: 1, paidOrders: 0, conversionRate: 0 }),
        expect.objectContaining({ eventId: c.id, visitors: 0, eventViews: 0, planOpens: 1, conversionRate: null }),
      ]);
      expect(insights.totals.paidOrders).toBe(3);
    });

    it("cihaz dağılımı ve geliş kaynakları farklı ziyaretçiyle sayılır; kaynaklar ilk 10", async () => {
      const at = "2027-06-15T08:00:00Z";
      await track(
        { v: "v1", at, device: "mobile", ref: "instagram.com" },
        { v: "v1", at, device: "mobile", ref: "instagram.com" },
        { v: "v2", at, device: "mobile", ref: "instagram.com" },
        { v: "v3", at, device: "desktop", ref: null },
        { v: "v4", at, device: "desktop", ref: null },
        { v: "v5", at, device: "desktop", ref: null },
        { v: "v6", at, device: "tablet", ref: "google.com" },
      );
      const insights = await getSiteInsights(db, admin, { days: 1, now: NOW });
      expect(insights.devices).toEqual([
        { device: "desktop", visitors: 3 },
        { device: "mobile", visitors: 2 },
        { device: "tablet", visitors: 1 },
      ]);
      expect(insights.referrers).toEqual([
        { host: null, visitors: 3 },
        { host: "instagram.com", visitors: 2 },
        { host: "google.com", visitors: 1 },
      ]);

      await track(...Array.from({ length: 12 }, (_, i) => ({ v: `x${i}`, at, ref: `site${i}.example` })));
      expect((await getSiteInsights(db, admin, { days: 1, now: NOW })).referrers).toHaveLength(10);
    });
  });
});
