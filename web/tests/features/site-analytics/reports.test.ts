import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { events } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { exportInsightsCsv } from "@/features/site-analytics/export";
import { getDaysOutCurve, getEventFunnels, listReportEvents } from "@/features/site-analytics/funnel";
import { getSiteOverview } from "@/features/site-analytics/overview";
import { getPageReport, getZoneHeatmap, getZoneReport } from "@/features/site-analytics/pages";
import { readSiteReport } from "@/features/site-analytics/report-core";
import { getTableHeatReport } from "@/features/site-analytics/tables";
import { getTrafficQuality } from "@/features/site-analytics/traffic";
import { adminActor, managerActor, memberActor, noAccessActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { createCustomer, createEvent, createReservation, createTable } from "../../helpers/factories";
import { createPaidOrder } from "../../helpers/ticketing";
import { saleEvent } from "../ticketing/fixtures";
import { firstSeen, NOW, track, type Track } from "./fixtures";

const admin = adminActor();
const week = { days: 7, now: NOW } as const;
const AT = "2027-06-15T08:00:00Z";

/** Ödenmiş sipariş yaratır ve ödeme anını verilen zamana çeker. */
async function paidAt(eventId: string, tableId: string, at: string, quantity = 1): Promise<void> {
  const order = await createPaidOrder(db, { eventId, items: [{ tableId, quantity }] });
  await db.execute(sql`update orders set paid_at = ${at}::timestamptz where id = ${order.orderId}`);
}

describe("site ölçüm raporları", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  describe("yetki", () => {
    it("her rapor Entertainment dışına ve etkinlik yetkisi olmayana kapalıdır", async () => {
      const id = randomUUID();
      const reads = [
        (actor: typeof admin) => getSiteOverview(db, actor, week),
        (actor: typeof admin) => getEventFunnels(db, actor, week),
        (actor: typeof admin) => listReportEvents(db, actor),
        (actor: typeof admin) => getDaysOutCurve(db, actor, { eventId: id }),
        (actor: typeof admin) => getPageReport(db, actor, week),
        (actor: typeof admin) => getZoneReport(db, actor, { ...week, path: "/" }),
        (actor: typeof admin) => getZoneHeatmap(db, actor, { ...week, path: "/", zone: "hero" }),
        (actor: typeof admin) => getTableHeatReport(db, actor, { ...week, eventId: id }),
        (actor: typeof admin) => getTrafficQuality(db, actor, week),
        (actor: typeof admin) => exportInsightsCsv(db, actor, new URLSearchParams({ gorunum: "genel" }), { now: NOW }),
      ];
      const denied = [managerActor("fnb"), managerActor("casino"), noAccessActor(), memberActor("entertainment", {})];
      for (const read of reads) {
        for (const actor of denied) await expect(read(actor)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(read(managerActor("entertainment"))).resolves.toBeDefined();
      }
    });

    it("okumalar salt okunur tek işlemde çalışır", async () => {
      const overview = await readSiteReport(db, (tx) => getSiteOverview(tx, admin, week));
      expect(overview.current.visitors).toBe(0);
      await expect(
        readSiteReport(db, (tx) => tx.execute(sql`insert into site_analytics_visitors (visitor_hash) values ('x')`)),
      ).rejects.toThrow();
    });
  });

  describe("getSiteOverview", () => {
    it("veri yokken sıfır döner; her gün için satır vardır", async () => {
      const overview = await getSiteOverview(db, admin, week);
      const zero = {
        visitors: 0,
        newVisitors: 0,
        returningVisitors: 0,
        sessions: 0,
        engagedSessions: 0,
        pageViews: 0,
        eventViews: 0,
        planOpens: 0,
        seatSelects: 0,
        checkoutStarts: 0,
        purchasers: 0,
        avgEngagedMs: null,
        avgScrollPct: null,
        paidOrders: 0,
      };
      expect(overview.current).toEqual(zero);
      expect(overview.previous).toEqual(zero);
      expect(overview.daily.map((row) => row.date)).toEqual([
        "2027-06-09",
        "2027-06-10",
        "2027-06-11",
        "2027-06-12",
        "2027-06-13",
        "2027-06-14",
        "2027-06-15",
      ]);
      expect(overview.daily[0]).toEqual({ date: "2027-06-09", visitors: 0, newVisitors: 0, returningVisitors: 0, sessions: 0, pageViews: 0 });
      expect(overview.quality).toEqual({ suspect: { events: 0, visitors: 0 }, bot: { events: 0, visitors: 0 }, reasons: [] });
      expect((await getSiteOverview(db, admin, { days: 90, now: NOW })).daily).toHaveLength(90);
    });

    it("yaz saati geçişini kapsayan dönemde her yerel gün bir kez yer alır", async () => {
      // Kıbrıs 28 Mart 2027'de yaz saatine geçer (gün 23 saat sürer).
      const overview = await getSiteOverview(db, admin, { days: 7, now: new Date("2027-03-30T10:00:00Z") });
      expect(overview.daily.map((row) => row.date)).toEqual([
        "2027-03-24",
        "2027-03-25",
        "2027-03-26",
        "2027-03-27",
        "2027-03-28",
        "2027-03-29",
        "2027-03-30",
      ]);
    });

    it("yalnız insan kayıtları sayılır; dışlananlar şüpheli/bot ve nedenleriyle ayrıca verilir", async () => {
      await track(
        { v: "h1", at: AT },
        { v: "h2", at: AT, bot: 39, reasons: ["no_languages"] },
        { v: "s1", at: AT, bot: 40, reasons: ["velocity"] },
        { v: "s1", at: AT, bot: 60, reasons: ["velocity", "no_languages"] },
        { v: "s2", at: AT, bot: 69, reasons: ["zero_viewport", "no_accept_language"] },
        { v: "b1", at: AT, bot: 70, reasons: ["velocity", "zero_viewport"] },
        { v: "b1", at: AT, bot: 100, reasons: ["ua_bot"] },
        { v: "b2", at: AT, bot: 100, reasons: ["ua_bot"] },
        { v: "b3", at: AT, bot: 100, reasons: ["ua_bot"] },
        // Dönem dışı bot kaydı dışlananlara da girmez.
        { v: "b9", at: "2027-06-01T08:00:00Z", bot: 100, reasons: ["webdriver"] },
      );
      const overview = await getSiteOverview(db, admin, week);
      expect(overview.current).toMatchObject({ visitors: 2, sessions: 2, pageViews: 2 });
      expect(overview.daily[6]).toMatchObject({ visitors: 2, pageViews: 2 });
      expect(overview.quality.suspect).toEqual({ events: 3, visitors: 2 });
      expect(overview.quality.bot).toEqual({ events: 4, visitors: 3 });
      expect(overview.quality.reasons).toEqual([
        { reason: "ua_bot", events: 3, visitors: 3 },
        { reason: "velocity", events: 3, visitors: 2 },
        { reason: "zero_viewport", events: 2, visitors: 2 },
        { reason: "no_accept_language", events: 1, visitors: 1 },
        { reason: "no_languages", events: 1, visitors: 1 },
      ]);
    });

    it("yeni ve geri dönen: ilk görülme dönem başından (günlük seride günden) önceyse geri dönendir", async () => {
      // 7 günlük dönem yerel 9 Haziran 00:00'da (8 Haziran 21:00Z) başlar.
      await firstSeen("old", "2027-06-08T20:59:59Z");
      await firstSeen("edge", "2027-06-08T21:00:00Z");
      await firstSeen("mid", "2027-06-14T09:00:00Z");
      await track(
        { v: "old", at: AT },
        { v: "edge", at: "2027-06-08T21:00:00Z" },
        { v: "edge", at: AT },
        { v: "mid", at: "2027-06-14T09:00:00Z" },
        { v: "mid", at: AT },
        // Ziyaretçi tablosunda satırı yok (v2 öncesi kayıt): yeni sayılır.
        { v: "legacy", at: AT },
      );
      const overview = await getSiteOverview(db, admin, week);
      expect(overview.current).toMatchObject({ visitors: 4, newVisitors: 3, returningVisitors: 1 });
      expect(overview.daily[0]).toMatchObject({ date: "2027-06-09", visitors: 1, newVisitors: 1, returningVisitors: 0 });
      expect(overview.daily[5]).toMatchObject({ date: "2027-06-14", visitors: 1, newVisitors: 1, returningVisitors: 0 });
      // 15 Haziran: old, edge ve mid o günden önce görülmüş; legacy yeni.
      expect(overview.daily[6]).toMatchObject({ date: "2027-06-15", visitors: 4, newVisitors: 1, returningVisitors: 3 });
    });

    it("etkileşim: oturumda en az bir görüntüleme etkileşimli ya da 5 sn görünür; ortalama süre ve kaydırma", async () => {
      const event = await createEvent(db);
      await track(
        { v: "v1", s: "s1", at: AT, engagedMs: 1000, scrollPct: 20 },
        { v: "v1", s: "s1", at: AT, interacted: true, engagedMs: 3000, scrollPct: 40 },
        { v: "v2", s: "s2", at: AT, kind: "event_view", eventId: event.id, engagedMs: 5000, scrollPct: 90 },
        { v: "v3", s: "s3", at: AT, engagedMs: 4999 },
        // Görüntüleme olmayan satırdaki süre (masa inceleme) sayfa ilgisine girmez.
        { v: "v4", s: "s4", at: AT, kind: "table_view", eventId: event.id, engagedMs: 60_000, tableId: randomUUID() },
        { v: "v5", s: "s5", at: AT },
      );
      const { current } = await getSiteOverview(db, admin, week);
      expect(current).toMatchObject({ sessions: 5, engagedSessions: 2, pageViews: 5, eventViews: 1 });
      expect(current.avgEngagedMs).toBeCloseTo((1000 + 3000 + 5000 + 4999) / 4);
      expect(current.avgScrollPct).toBe(50);
    });

    it("önceki dönem: hemen öncesindeki aynı uzunluktaki günler; sınırlar APP_TIME_ZONE'dadır", async () => {
      const real = await saleEvent();
      await firstSeen("p1", "2027-05-20T08:00:00Z");
      await track(
        // Bu dönem (9-15 Haziran yerel).
        { v: "c1", at: AT },
        { v: "c1", at: AT, kind: "event_view", eventId: real.event.id },
        { v: "c1", at: AT, kind: "purchase", eventId: real.event.id },
        { v: "c2", at: "2027-06-08T21:00:00Z" },
        // Önceki dönem (2-8 Haziran yerel): 1 Haziran 21:00Z dahil, 8 Haziran 20:59:59Z dahil.
        { v: "p1", at: "2027-06-01T21:00:00Z" },
        { v: "p2", at: "2027-06-08T20:59:59Z", kind: "checkout_start", eventId: real.event.id },
        { v: "p3", at: "2027-06-05T08:00:00Z", kind: "seat_select", eventId: real.event.id },
        { v: "p3", at: "2027-06-05T08:00:00Z", bot: 80 },
        // İki dönemin de dışında.
        { v: "x1", at: "2027-06-01T20:59:59Z" },
      );
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-15T09:00:00Z");
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-05T09:00:00Z");
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-06T09:00:00Z");
      await paidAt(real.event.id, real.tables[0]!.id, "2027-06-01T20:00:00Z");

      const overview = await getSiteOverview(db, admin, week);
      expect(overview.current).toMatchObject({ visitors: 2, pageViews: 3, eventViews: 1, purchasers: 1, paidOrders: 1 });
      expect(overview.previous).toMatchObject({
        visitors: 3,
        newVisitors: 2,
        returningVisitors: 1,
        pageViews: 1,
        checkoutStarts: 1,
        seatSelects: 1,
        purchasers: 0,
        paidOrders: 2,
      });

      const day = await getSiteOverview(db, admin, { days: 1, now: NOW });
      expect(day.current.visitors).toBe(1);
      expect(day.previous.visitors).toBe(0);
    });
  });

  describe("getEventFunnels", () => {
    it("her adımda tekil ziyaretçi; dönüşüm satın alan ÷ görüntüleyen; ödenen sipariş ayrı ölçüdür", async () => {
      const a = await saleEvent();
      const b = await createEvent(db, { name: "B" });
      await db.update(events).set({ name: "A", startsAt: new Date("2027-08-01T18:00:00Z") }).where(eq(events.id, a.event.id));
      const on = (v: string, kind: Track["kind"], eventId = a.event.id, extra: Partial<Track> = {}): Track => ({ v, at: AT, kind, eventId, ...extra });
      await track(
        // A: 4 görüntüleyen (v1 üç kez), 2 plan açan, 2 seçen (v1 üç seçim), 1 ödemeye başlayan, 1 satın alan.
        on("v1", "event_view"),
        on("v1", "event_view"),
        on("v1", "event_view", a.event.id, { at: "2027-06-14T08:00:00Z", s: "v1-s2" }),
        on("v2", "event_view"),
        on("v3", "event_view"),
        on("v4", "event_view"),
        on("v1", "plan_open"),
        on("v1", "plan_open"),
        on("v2", "plan_open"),
        on("v1", "seat_select"),
        on("v1", "seat_select"),
        on("v1", "seat_select"),
        on("v2", "seat_select"),
        on("v1", "checkout_start"),
        on("v1", "checkout_start"),
        on("v1", "purchase"),
        // Bot ve dönem dışı kayıtlar huniye girmez.
        on("bot", "event_view", a.event.id, { bot: 90 }),
        on("bot", "purchase", a.event.id, { bot: 90 }),
        on("old", "event_view", a.event.id, { at: "2027-06-01T08:00:00Z" }),
        // B: görüntüleme yok, yalnız plan açan.
        on("v9", "plan_open", b.id),
        // Masa olayları huni adımı değildir.
        on("v8", "table_view", b.id, { tableId: randomUUID() }),
      );
      await paidAt(a.event.id, a.tables[0]!.id, "2027-06-15T09:00:00Z");
      await paidAt(a.event.id, a.tables[0]!.id, "2027-06-15T09:10:00Z");

      expect(await getEventFunnels(db, admin, week)).toEqual([
        {
          eventId: a.event.id,
          name: "A",
          startsAt: "2027-08-01T18:00:00.000Z",
          viewers: 4,
          planOpeners: 2,
          selectors: 2,
          checkoutStarters: 1,
          purchasers: 1,
          conversionRate: 0.25,
          paidOrders: 2,
        },
        expect.objectContaining({ eventId: b.id, viewers: 0, planOpeners: 1, purchasers: 0, conversionRate: null, paidOrders: 0 }),
      ]);
    });
  });

  describe("getDaysOutCurve", () => {
    it("kalan gün APP_TIME_ZONE takvim günüyle hesaplanır; ziyaretçi ilk görüntülediği güne yazılır", async () => {
      // Etkinlik yerel 20 Haziran 21:00.
      const event = await createEvent(db, { name: "Konser", startsAt: new Date("2027-06-20T18:00:00Z") });
      const view = (v: string, at: string, extra: Partial<Track> = {}): Track => ({ v, at, kind: "event_view", eventId: event.id, ...extra });
      await track(
        view("v1", "2027-06-17T22:00:00Z"), // yerel 18 Haziran 01:00 → 2 gün kala
        view("v1", "2027-06-20T10:00:00Z"), // aynı ziyaretçi yeniden: sayılmaz
        view("v2", "2027-06-19T20:59:59Z"), // yerel 19 Haziran 23:59 → 1 gün kala
        view("v3", "2027-06-19T21:00:00Z"), // yerel 20 Haziran 00:00 → etkinlik günü
        view("bot", "2027-06-18T10:00:00Z", { bot: 70 }),
        view("late", "2027-06-21T10:00:00Z"), // etkinlikten sonra: eğriye girmez
        { v: "v2", at: "2027-06-20T09:00:00Z", kind: "purchase", eventId: event.id },
        { v: "v1", at: "2027-06-19T12:00:00Z", kind: "purchase", eventId: event.id },
      );
      const curve = await getDaysOutCurve(db, admin, { eventId: event.id });
      expect(curve).toEqual({
        eventId: event.id,
        name: "Konser",
        startsAt: "2027-06-20T18:00:00.000Z",
        points: [
          { daysOut: 2, viewers: 1, purchases: 0 },
          { daysOut: 1, viewers: 2, purchases: 1 },
          { daysOut: 0, viewers: 3, purchases: 2 },
        ],
      });
    });

    it("etkinlik gece yarısından hemen sonra başlıyorsa gün, etkinliğin yerel gününe göre sayılır", async () => {
      // Yerel 21 Haziran 00:30 (UTC'de hâlâ 20 Haziran).
      const event = await createEvent(db, { startsAt: new Date("2027-06-20T21:30:00Z") });
      await track({ v: "v1", at: "2027-06-20T20:30:00Z", kind: "event_view", eventId: event.id }); // yerel 20 Haziran 23:30
      const curve = await getDaysOutCurve(db, admin, { eventId: event.id });
      expect(curve?.points).toEqual([
        { daysOut: 1, viewers: 1, purchases: 0 },
        { daysOut: 0, viewers: 1, purchases: 0 },
      ]);
    });

    it("etkinlik yoksa ya da kimlik bozuksa null; veri yoksa boş eğri", async () => {
      expect(await getDaysOutCurve(db, admin, { eventId: randomUUID() })).toBeNull();
      expect(await getDaysOutCurve(db, admin, { eventId: "bozuk" })).toBeNull();
      const event = await createEvent(db);
      expect((await getDaysOutCurve(db, admin, { eventId: event.id }))?.points).toEqual([]);
    });
  });

  describe("sayfa ve bölge raporları", () => {
    it("sayfa raporu: görüntüleme, tekil ziyaretçi, ilgi, etkileşim oranı ve çıkış payı", async () => {
      const event = await createEvent(db);
      await track(
        // s1: /a → /b (çıkış /b). s2: yalnız /a (çıkış /a). s3: /a → etkinlik sayfası (çıkış etkinlik).
        { v: "v1", s: "s1", path: "/a", at: "2027-06-15T08:00:00Z", engagedMs: 2000, scrollPct: 10 },
        { v: "v1", s: "s1", path: "/b", at: "2027-06-15T08:01:00Z", engagedMs: 9000, scrollPct: 80 },
        { v: "v2", s: "s2", path: "/a", at: "2027-06-15T08:00:00Z", interacted: true, engagedMs: 4000, scrollPct: 30 },
        { v: "v2", s: "s3", path: "/a", at: "2027-06-14T08:00:00Z" },
        { v: "v2", s: "s3", path: "/etkinlik/:id", at: "2027-06-14T08:01:00Z", kind: "event_view", eventId: event.id },
        // Görüntüleme olmayan olaylar, botlar ve dönem dışı satırlar sayfa raporuna girmez.
        { v: "v2", s: "s3", path: "/etkinlik/:id", at: "2027-06-14T08:02:00Z", kind: "plan_open", eventId: event.id },
        { v: "bot", path: "/a", at: AT, bot: 70 },
        { v: "old", path: "/eski", at: "2027-06-01T08:00:00Z" },
      );
      expect(await getPageReport(db, admin, week)).toEqual([
        { path: "/a", views: 3, visitors: 2, avgEngagedMs: 3000, avgScrollPct: 20, engagedRate: 1 / 3, exitRate: 1 / 3 },
        { path: "/b", views: 1, visitors: 1, avgEngagedMs: 9000, avgScrollPct: 80, engagedRate: 1, exitRate: 1 },
        { path: "/etkinlik/:id", views: 1, visitors: 1, avgEngagedMs: null, avgScrollPct: null, engagedRate: 0, exitRate: 1 },
      ]);
    });

    it("bölge raporu: tıklama, tekil ziyaretçi, sayfa ziyaretçilerine oranı, ölü ve öfke tıklamaları", async () => {
      const click = (v: string, zone: string, extra: Partial<Track> = {}): Track => ({ v, at: AT, path: "/a", kind: "zone_click", zone, ...extra });
      await track(
        { v: "v1", path: "/a", at: AT },
        { v: "v2", path: "/a", at: AT },
        { v: "v3", path: "/a", at: AT },
        { v: "v4", path: "/a", at: AT },
        click("v1", "hero"),
        click("v1", "hero", { flag: "rage" }),
        click("v2", "hero", { flag: "dead" }),
        click("v3", "nav"),
        click("bot", "hero", { bot: 100 }),
        click("v1", "hero", { path: "/b" }),
        click("v1", "footer", { at: "2027-06-01T08:00:00Z" }),
      );
      expect(await getZoneReport(db, admin, { ...week, path: "/a" })).toEqual({
        path: "/a",
        pageVisitors: 4,
        zones: [
          { zone: "hero", clicks: 3, visitors: 2, visitorShare: 0.5, deadClicks: 1, rageClicks: 1 },
          { zone: "nav", clicks: 1, visitors: 1, visitorShare: 0.25, deadClicks: 0, rageClicks: 0 },
        ],
      });
      expect(await getZoneReport(db, admin, { ...week, path: "/yok" })).toEqual({ path: "/yok", pageVisitors: 0, zones: [] });
    });

    it("ısı haritası: konumlar SQL'de 20×20 hücreye indirgenir; cihaz süzgeci uygulanır", async () => {
      const click = (x: number, y: number, extra: Partial<Track> = {}): Track => ({
        v: "v1",
        at: AT,
        path: "/a",
        kind: "zone_click",
        zone: "hero",
        x,
        y,
        ...extra,
      });
      await track(
        click(0, 0),
        click(49, 49),
        click(50, 50),
        click(999, 1000),
        click(1000, 0, { device: "desktop" }),
        click(500, 500, { device: "desktop" }),
        // Başka bölge, bot ve konumsuz tıklama ızgaraya girmez.
        click(10, 10, { zone: "nav" }),
        click(10, 10, { bot: 100 }),
        { v: "v1", at: AT, path: "/a", kind: "zone_click", zone: "hero" },
      );
      const all = await getZoneHeatmap(db, admin, { ...week, path: "/a", zone: "hero" });
      expect(all).toMatchObject({ size: 20, total: 6, max: 2 });
      expect(all.rows[0]![0]).toBe(2);
      expect(all.rows[1]![1]).toBe(1);
      expect(all.rows[19]![19]).toBe(1);
      expect(all.rows[0]![19]).toBe(1);
      expect(all.rows[10]![10]).toBe(1);
      expect(all.rows.flat().filter((count) => count > 0)).toHaveLength(5);

      const desktop = await getZoneHeatmap(db, admin, { ...week, path: "/a", zone: "hero", device: "desktop" });
      expect(desktop).toMatchObject({ total: 2, max: 1 });
      expect(desktop.rows[0]![19]).toBe(1);
      expect((await getZoneHeatmap(db, admin, { ...week, path: "/a", zone: "hero", device: "tablet" })).total).toBe(0);
    });
  });

  describe("getTableHeatReport", () => {
    it("masa başına ilgi, güncel satış durumu ve fiyat; verisi olmayan masa sıfırlarla döner", async () => {
      const sale = await saleEvent({ tables: [{ label: "A1" }, { label: "A2", category: "vip" }, { label: "A3" }] });
      const [a1, a2, a3] = sale.tables as [(typeof sale.tables)[number], (typeof sale.tables)[number], (typeof sale.tables)[number]];
      const casino = await createTable(db, sale.event.id, { label: "C1", allocation: "casino", x: 120, y: 80, floor: 2 });
      const customer = await createCustomer(db);
      await createReservation(db, { eventId: sale.event.id, tableId: casino.id, customerId: customer.id });
      await paidAt(sale.event.id, a1.id, AT, 8);
      await paidAt(sale.event.id, a2.id, AT, 2);

      const on = (v: string, kind: Track["kind"], tableId: string, tableLabel: string, extra: Partial<Track> = {}): Track => ({
        v,
        at: AT,
        kind,
        eventId: sale.event.id,
        tableId,
        tableLabel,
        ...extra,
      });
      const gone = randomUUID();
      const lost = randomUUID();
      await track(
        on("v1", "table_view", a1.id, "A1", { engagedMs: 2000 }),
        on("v1", "table_view", a1.id, "A1", { engagedMs: 1000 }),
        on("v2", "table_view", a1.id, "A1", { engagedMs: 6000 }),
        on("v1", "table_select", a1.id, "A1"),
        on("v1", "table_select", a1.id, "A1"),
        on("v2", "table_select", a1.id, "A1"),
        on("v1", "table_deselect", a1.id, "A1"),
        // A2: bir olay güncel kimlikle, biri artık var olmayan kimlikle ama aynı etiketle (plan yeniden üretilmiş).
        on("v1", "table_view", a2.id, "A2", { engagedMs: 500 }),
        on("v3", "table_view", gone, "A2", { engagedMs: 1500 }),
        // Ne kimliği ne etiketi güncel planda var.
        on("v3", "table_view", lost, "ESKI-9", { engagedMs: 700 }),
        on("v3", "table_select", lost, "ESKI-9"),
        // Bot, dönem dışı ve başka etkinliğin olayları sayılmaz.
        on("bot", "table_view", a3.id, "A3", { bot: 70 }),
        on("old", "table_view", a3.id, "A3", { at: "2027-06-01T08:00:00Z" }),
      );

      const report = await getTableHeatReport(db, admin, { ...week, eventId: sale.event.id });
      expect(report?.event).toMatchObject({ eventId: sale.event.id });
      expect(report?.canvas).toEqual({ width: 1200, height: 800 });
      const byLabel = new Map(report!.tables.map((table) => [table.label, table]));
      expect([...byLabel.keys()].sort()).toEqual(["A1", "A2", "A3", "C1"]);

      expect(byLabel.get("A1")).toMatchObject({
        tableId: a1.id,
        views: 3,
        uniqueViewers: 2,
        totalEngagedMs: 9000,
        avgEngagedMs: 3000,
        selects: 3,
        deselects: 1,
        netSelects: 2,
        uniqueSelectors: 2,
        category: "standard",
        seatPrice: "1500.00",
        allocation: "online",
        sellableSeats: 8,
        soldSeats: 8,
        saleState: "sold",
        matchedByLabel: false,
        shape: "round",
      });
      expect(byLabel.get("A2")).toMatchObject({
        views: 2,
        uniqueViewers: 2,
        totalEngagedMs: 2000,
        avgEngagedMs: 1000,
        category: "vip",
        seatPrice: "4000.00",
        soldSeats: 2,
        saleState: "partial",
        matchedByLabel: true,
      });
      expect(byLabel.get("A3")).toMatchObject({
        views: 0,
        uniqueViewers: 0,
        totalEngagedMs: 0,
        avgEngagedMs: null,
        selects: 0,
        netSelects: 0,
        saleState: "available",
        matchedByLabel: false,
      });
      expect(byLabel.get("C1")).toMatchObject({ saleState: "reserved", soldSeats: 0, floor: 2, x: 120, y: 80, views: 0 });
      expect(report?.unmatched).toEqual([
        {
          label: "ESKI-9",
          views: 1,
          uniqueViewers: 1,
          totalEngagedMs: 700,
          avgEngagedMs: 700,
          selects: 1,
          deselects: 0,
          netSelects: 1,
          uniqueSelectors: 1,
        },
      ]);
    });

    it("etkinlik yoksa null; masasız etkinlikte boş liste", async () => {
      expect(await getTableHeatReport(db, admin, { ...week, eventId: randomUUID() })).toBeNull();
      expect(await getTableHeatReport(db, admin, { ...week, eventId: "bozuk" })).toBeNull();
      const event = await createEvent(db);
      expect(await getTableHeatReport(db, admin, { ...week, eventId: event.id })).toMatchObject({ tables: [], unmatched: [], decor: [] });
    });
  });

  describe("getTrafficQuality", () => {
    it("kaynak ve cihaz başına ziyaretçi, etkileşim oranı ve satın alma dönüşümü", async () => {
      const event = await createEvent(db);
      await track(
        { v: "v1", s: "s1", at: AT, ref: "instagram.com", device: "mobile", interacted: true },
        { v: "v1", s: "s1", at: AT, ref: "instagram.com", device: "mobile", kind: "purchase", eventId: event.id },
        { v: "v2", s: "s2", at: AT, ref: "instagram.com", device: "mobile" },
        { v: "v3", s: "s3", at: AT, ref: "instagram.com", device: "desktop", engagedMs: 8000 },
        { v: "v3", s: "s4", at: AT, ref: "instagram.com", device: "desktop" },
        { v: "v4", s: "s5", at: AT, ref: null, device: "desktop" },
        { v: "bot", at: AT, ref: "spam.example", device: "tablet", bot: 100 },
      );
      const traffic = await getTrafficQuality(db, admin, week);
      expect(traffic.referrers).toEqual([
        { key: "instagram.com", visitors: 3, sessions: 4, engagedRate: 0.5, purchasers: 1, conversionRate: 1 / 3 },
        { key: null, visitors: 1, sessions: 1, engagedRate: 0, purchasers: 0, conversionRate: 0 },
      ]);
      expect(traffic.devices).toEqual([
        { key: "desktop", visitors: 2, sessions: 3, engagedRate: 1 / 3, purchasers: 0, conversionRate: 0 },
        { key: "mobile", visitors: 2, sessions: 2, engagedRate: 0.5, purchasers: 1, conversionRate: 0.5 },
      ]);
    });
  });

  describe("exportInsightsCsv", () => {
    const run = (params: Record<string, string>) => exportInsightsCsv(db, admin, new URLSearchParams(params), { now: NOW });

    it("geçersiz görünüm ve eksik seçimler reddedilir", async () => {
      expect(await run({ gorunum: "yok" })).toEqual({ ok: false, status: 400, message: "Geçersiz görünüm" });
      expect(await run({ gorunum: "bolgeler" })).toMatchObject({ ok: false, status: 400 });
      expect(await run({ gorunum: "masalar" })).toMatchObject({ ok: false, status: 400 });
      expect(await run({ gorunum: "masalar", etkinlik: randomUUID() })).toMatchObject({ ok: false, status: 404 });
    });

    it("günlük seri, sayfalar, bölgeler ve masa raporu; formül görünümlü metin etkisizleştirilir", async () => {
      const sale = await saleEvent({ tables: [{ label: "=A1" }] });
      const table = sale.tables[0]!;
      await track(
        { v: "v1", at: AT, path: "/a", engagedMs: 2500, scrollPct: 40, interacted: true },
        { v: "v1", at: AT, path: "/a", kind: "zone_click", zone: "hero", flag: "dead" },
        { v: "v2", at: AT, kind: "table_view", eventId: sale.event.id, tableId: table.id, tableLabel: "=A1", engagedMs: 1500 },
      );
      const lines = (result: Awaited<ReturnType<typeof run>>) => {
        if (!result.ok) throw new Error(result.message);
        expect(result.body.startsWith("﻿")).toBe(true);
        return result.body.slice(1).trimEnd().split("\r\n");
      };

      const daily = await run({ gorunum: "genel", gun: "7" });
      expect(daily).toMatchObject({ ok: true, filename: "ziyaretci-gunluk-7gun.csv" });
      expect(lines(daily)).toHaveLength(8);
      expect(lines(daily).at(-1)).toBe("2027-06-15;2;2;0;2;1");

      expect(lines(await run({ gorunum: "sayfalar" }))[1]).toBe("/a;1;1;2.5;40;100;100");
      expect(lines(await run({ gorunum: "bolgeler", sayfa: "/a" }))[1]).toBe("/a;hero;1;1;100;1;0");

      const tables = await run({ gorunum: "masalar", etkinlik: sale.event.id, gun: "30" });
      expect(tables).toMatchObject({ ok: true, filename: "ziyaretci-masalar-30gun.csv" });
      expect(lines(tables)[1]).toBe("'=A1;standard;1500.00;Satışta;0;8;1;1;1.5;1.5;0;0;0;0;");
    });
  });
});
