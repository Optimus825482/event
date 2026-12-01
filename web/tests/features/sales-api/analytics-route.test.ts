import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { siteAnalyticsEvents, siteAnalyticsVisitors } from "@/db/schema";
import { analyticsResponseSchema, errorBodySchema } from "@/features/sales-api/contract";
import { createSalesLimiters } from "@/features/sales-api/rate-limits";
import { hashAnalyticsId, normalizeAnalyticsPath } from "@/features/site-analytics/ingest";
import { truncateAll } from "../../helpers/db";
import { createEvent, createTable } from "../../helpers/factories";
import { allowAllLimiters, countingLimiter, denyLimiter, makeApi, req, TEST_ANALYTICS_SALT } from "./fixtures";

const PATH = "/api/sales/v1/analytics";
const VISITOR = "visitor_AAAAAAAAAAAAAAAA";
const SESSION = "session-BBBBBBBBBBBBBBBB";
const IP = "203.0.113.9";

function body(o: Record<string, unknown> = {}) {
  return {
    visitorId: VISITOR,
    sessionId: SESSION,
    device: "mobile",
    referrerHost: "instagram.com",
    events: [{ kind: "page_view", path: "/" }],
    ...o,
  };
}

async function rows() {
  return db.select().from(siteAnalyticsEvents).orderBy(siteAnalyticsEvents.id);
}

async function errorCode(res: Response): Promise<string> {
  return errorBodySchema.parse(await res.json()).error.code;
}

describe("satış API ölçüm ucu", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("kimlik doğrulamasız istek 401 döner, hız sınırına bakılmaz ve kayıt yazılmaz", async () => {
    const limiter = countingLimiter();
    const api = makeApi({ limiters: { ...allowAllLimiters(), sales_analytics: limiter } });
    for (const auth of [null, "Bearer yanlis"]) {
      const res = await api.recordAnalytics(req("POST", PATH, { body: body(), auth }));
      expect(res.status).toBe(401);
      expect(await errorCode(res)).toBe("unauthorized");
    }
    expect(limiter.keys).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  it("sır tanımlı değilse 503 sales_api_disabled", async () => {
    const res = await makeApi({ secret: undefined }).recordAnalytics(req("POST", PATH, { body: body() }));
    expect(res.status).toBe(503);
  });

  it("geçersiz gövdeler 400 invalid döner ve kayıt yazılmaz", async () => {
    const event = await createEvent(db);
    const api = makeApi();
    const bad: unknown[] = [
      body({ visitorId: "kisa" }),
      body({ sessionId: "bosluk var bosluk var" }),
      body({ device: "tv" }),
      body({ referrerHost: "Instagram.com" }),
      body({ referrerHost: "a".repeat(101) }),
      body({ referrerHost: undefined }),
      body({ events: [] }),
      body({ events: Array.from({ length: 21 }, () => ({ kind: "page_view", path: "/" })) }),
      body({ events: [{ kind: "refund", path: "/" }] }),
      body({ events: [{ kind: "purchase", path: "/" }] }),
      body({ events: [{ kind: "page_view", path: "etkinlikler" }] }),
      body({ events: [{ kind: "page_view", path: `/${"a".repeat(200)}` }] }),
      body({ events: [{ kind: "event_view", path: "/etkinlik/x" }] }),
      body({ events: [{ kind: "event_view", eventId: "uuid-degil", path: "/etkinlik/x" }] }),
      body({ events: [{ kind: "page_view", path: "/", userAgent: "Mozilla" }] }),
      body({ ip: IP }),
      body({ events: [{ kind: "plan_open", eventId: event.id, path: "/", occurredAt: "2020-01-01T00:00:00Z" }] }),
    ];
    for (const item of bad) {
      const res = await api.recordAnalytics(req("POST", PATH, { body: item }));
      expect(res.status, JSON.stringify(item)).toBe(400);
      expect(await errorCode(res)).toBe("invalid");
    }
    const broken = await api.recordAnalytics(req("POST", PATH, { raw: "{" }));
    expect(broken.status).toBe(400);
    expect(await rows()).toEqual([]);
  });

  it("geçerli olayları 202 ile kaydeder; zaman sunucu saatidir", async () => {
    const event = await createEvent(db);
    const before = Date.now();
    const res = await makeApi().recordAnalytics(
      req("POST", PATH, {
        ip: IP,
        body: body({
          device: "desktop",
          referrerHost: null,
          events: [
            { kind: "page_view", path: "/" },
            { kind: "event_view", eventId: event.id, path: `/etkinlik/${event.id}` },
            { kind: "plan_open", eventId: event.id.toUpperCase(), path: `/etkinlik/${event.id}` },
            { kind: "seat_select", eventId: event.id, path: `/etkinlik/${event.id}` },
            { kind: "checkout_start", eventId: event.id, path: "/odeme/abc" },
          ],
        }),
      }),
    );
    expect(res.status).toBe(202);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(analyticsResponseSchema.parse(await res.json())).toEqual({ accepted: 5 });

    const saved = await rows();
    expect(saved.map((r) => [r.kind, r.eventId, r.path])).toEqual([
      ["page_view", null, "/"],
      ["event_view", event.id, "/etkinlik/:id"],
      ["plan_open", event.id, "/etkinlik/:id"],
      ["seat_select", event.id, "/etkinlik/:id"],
      ["checkout_start", event.id, "/odeme/:id"],
    ]);
    for (const row of saved) {
      expect(row.device).toBe("desktop");
      expect(row.referrerHost).toBeNull();
      expect(Math.abs(row.occurredAt.getTime() - before)).toBeLessThan(60_000);
    }
  });

  it("bilinmeyen etkinliğe ait olay sessizce atlanır ve accepted'a sayılmaz", async () => {
    const event = await createEvent(db);
    const api = makeApi();
    const mixed = await api.recordAnalytics(
      req("POST", PATH, {
        body: body({
          events: [
            { kind: "event_view", eventId: randomUUID(), path: "/etkinlik/yok" },
            { kind: "event_view", eventId: event.id, path: `/etkinlik/${event.id}` },
            { kind: "page_view", eventId: randomUUID(), path: "/" },
          ],
        }),
      }),
    );
    expect(mixed.status).toBe(202);
    expect(await mixed.json()).toEqual({ accepted: 1 });

    const none = await api.recordAnalytics(
      req("POST", PATH, { body: body({ events: [{ kind: "plan_open", eventId: randomUUID(), path: "/" }] }) }),
    );
    expect(none.status).toBe(202);
    expect(await none.json()).toEqual({ accepted: 0 });
    expect((await rows()).map((r) => r.eventId)).toEqual([event.id]);
  });

  it("ham ziyaretçi/oturum kimliği ve IP tabloya yazılmaz; özet tuzludur ve 32 karakterdir", async () => {
    await makeApi().recordAnalytics(req("POST", PATH, { ip: IP, body: body() }));
    const [row] = await rows();
    expect(row).toBeDefined();
    expect(row!.visitorHash).toBe(hashAnalyticsId(TEST_ANALYTICS_SALT, VISITOR));
    expect(row!.sessionHash).toBe(hashAnalyticsId(TEST_ANALYTICS_SALT, SESSION));
    expect(row!.visitorHash).toMatch(/^[0-9a-f]{32}$/);
    expect(row!.visitorHash).not.toBe(hashAnalyticsId("baska-tuz", VISITOR));
    expect(Object.keys(row!).sort()).toEqual(
      [
        "botReasons",
        "botScore",
        "clientEventId",
        "device",
        "engagedMs",
        "eventId",
        "flag",
        "id",
        "interacted",
        "kind",
        "occurredAt",
        "pageviewId",
        "path",
        "referrerHost",
        "relX",
        "relY",
        "scrollPct",
        "sessionHash",
        "tableId",
        "tableLabel",
        "visitorHash",
        "zone",
      ].sort(),
    );
    const dump = JSON.stringify(row);
    for (const secret of [VISITOR, SESSION, IP]) expect(dump).not.toContain(secret);
  });

  it("yol normalize edilir: sorgu dizesi atılır, kimlik ve belirteç parçaları :id olur", async () => {
    const id = randomUUID();
    const token = "eyJvIjoiMTIzIn0.c2lnbmF0dXJlLXNpZ25hdHVyZQ";
    expect(normalizeAnalyticsPath("/")).toBe("/");
    expect(normalizeAnalyticsPath("/etkinlikler")).toBe("/etkinlikler");
    expect(normalizeAnalyticsPath(`/etkinlik/${id}`)).toBe("/etkinlik/:id");
    expect(normalizeAnalyticsPath(`/etkinlik/${id.toUpperCase()}/plan`)).toBe("/etkinlik/:id/plan");
    expect(normalizeAnalyticsPath(`/odeme/${token}`)).toBe("/odeme/:id");
    expect(normalizeAnalyticsPath("/odeme/kisa")).toBe("/odeme/:id");
    expect(normalizeAnalyticsPath(`/bilet/${token}/`)).toBe("/bilet/:id");
    expect(normalizeAnalyticsPath(`/siparis/${token}`)).toBe("/siparis/:id");
    expect(normalizeAnalyticsPath(`/baska/${id}/alt`)).toBe("/baska/:id/alt");
    expect(normalizeAnalyticsPath("/sorgula?pnr=ABC123&soyad=Yilmaz#x")).toBe("/sorgula");
    expect(normalizeAnalyticsPath("//etkinlikler//")).toBe("/etkinlikler");

    await makeApi().recordAnalytics(
      req("POST", PATH, {
        body: body({
          events: [
            { kind: "page_view", path: `/bilet/${token}` },
            { kind: "page_view", path: `/odeme/${token}?durum=ok` },
          ],
        }),
      }),
    );
    const saved = await rows();
    expect(saved.map((r) => r.path)).toEqual(["/bilet/:id", "/odeme/:id"]);
    expect(JSON.stringify(saved)).not.toContain(token);
  });

  it("ölçüm v2: alan kuralları tutmayan gövdeler 400 invalid döner", async () => {
    const event = await createEvent(db);
    const table = await createTable(db, event.id);
    const api = makeApi();
    const id = "ev_0000000000000001";
    const one = (o: Record<string, unknown>) => body({ events: [{ path: "/", ...o }] });
    const bad: unknown[] = [
      // Etkinlik gerektiren yeni türler
      one({ kind: "purchase" }),
      one({ kind: "table_view", tableId: table.id }),
      // Masa kimliği: masa türlerinde zorunlu, başka türde yasak
      one({ kind: "table_view", eventId: event.id }),
      one({ kind: "table_select", eventId: event.id }),
      one({ kind: "table_deselect", eventId: event.id, tableId: "masa-12" }),
      one({ kind: "seat_select", eventId: event.id, tableId: table.id }),
      one({ kind: "page_view", tableId: table.id }),
      // Bölge tıklaması
      one({ kind: "zone_click" }),
      one({ kind: "zone_click", zone: "Hero" }),
      one({ kind: "zone_click", zone: "-nav" }),
      one({ kind: "zone_click", zone: "a".repeat(41) }),
      one({ kind: "zone_click", zone: "nav", x: 1001 }),
      one({ kind: "zone_click", zone: "nav", y: -1 }),
      one({ kind: "zone_click", zone: "nav", x: 1.5 }),
      one({ kind: "zone_click", zone: "nav", flag: "double" }),
      // Sayfa etkileşimi
      one({ kind: "page_engage" }),
      one({ kind: "page_engage", pageviewId: id, id }),
      one({ kind: "page_engage", pageviewId: "kisa" }),
      one({ kind: "page_engage", pageviewId: id, engagedMs: 3_600_001 }),
      one({ kind: "page_engage", pageviewId: id, engagedMs: -1 }),
      one({ kind: "page_engage", pageviewId: id, scrollPct: 101 }),
      one({ kind: "page_engage", pageviewId: id, interacted: "evet" }),
      // Olay kimliği kalıbı
      one({ kind: "page_view", id: "kisa" }),
      one({ kind: "page_view", id: "bosluk var bosluk var" }),
      // İşaretler
      body({ signals: ["robot"] }),
      body({ signals: ["ua_bot", "ua_bot"] }),
      body({ signals: "ua_bot" }),
      body({ signals: Array.from({ length: 9 }, () => "headless") }),
    ];
    for (const item of bad) {
      const res = await api.recordAnalytics(req("POST", PATH, { body: item }));
      expect(res.status, JSON.stringify(item)).toBe(400);
      expect(await errorCode(res)).toBe("invalid");
    }
    expect(await rows()).toEqual([]);
  });

  it("ölçüm v2: yeni türler ve alanlar uçtan uca kaydedilir", async () => {
    const event = await createEvent(db);
    const table = await createTable(db, event.id, { label: "A-7" });
    const pv = "pv_0000000000000001";
    const path = `/etkinlik/${event.id}`;
    const api = makeApi();
    const res = await api.recordAnalytics(
      req("POST", PATH, {
        body: body({
          signals: ["no_languages"],
          events: [
            { kind: "page_view", path, id: pv, pageviewId: pv },
            { kind: "zone_click", path, id: "zc_0000000000000001", pageviewId: pv, zone: "venue-map", x: 250, y: 990, flag: "dead" },
            { kind: "table_view", eventId: event.id, path, id: "tv_0000000000000001", pageviewId: pv, tableId: table.id, engagedMs: 900 },
            { kind: "table_select", eventId: event.id, path, id: "ts_0000000000000001", tableId: table.id.toUpperCase() },
            { kind: "table_deselect", eventId: event.id, path, id: "td_0000000000000001", tableId: table.id },
            { kind: "purchase", eventId: event.id, path: "/bilet/abc", id: "pu_0000000000000001" },
            { kind: "page_engage", path, pageviewId: pv, engagedMs: 12_000, scrollPct: 75, interacted: true },
          ],
        }),
      }),
    );
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 6 });

    const saved = await rows();
    expect(saved.map((r) => r.kind)).toEqual([
      "page_view",
      "zone_click",
      "table_view",
      "table_select",
      "table_deselect",
      "purchase",
    ]);
    expect(saved[0]).toMatchObject({ clientEventId: pv, pageviewId: pv, engagedMs: 12_000, scrollPct: 75, interacted: true });
    expect(saved[1]).toMatchObject({ zone: "venue-map", relX: 250, relY: 990, flag: "dead", pageviewId: pv });
    expect(saved[2]).toMatchObject({ tableId: table.id, tableLabel: "A-7", engagedMs: 900 });
    expect(saved[3]).toMatchObject({ tableId: table.id, tableLabel: "A-7" });
    for (const row of saved) expect(row).toMatchObject({ botScore: 20, botReasons: ["no_languages"] });

    // Yeniden deneme: aynı gövde hiçbir satır eklemez, etkileşim değerleri bozulmaz.
    const retry = await api.recordAnalytics(req("POST", PATH, { body: body({ events: [{ kind: "page_view", path, id: pv }] }) }));
    expect(await retry.json()).toEqual({ accepted: 0 });
    expect(await rows()).toHaveLength(6);

    const visitorRows = await db.select().from(siteAnalyticsVisitors);
    expect(visitorRows.map((r) => r.visitorHash)).toEqual([hashAnalyticsId(TEST_ANALYTICS_SALT, VISITOR)]);
  });

  it("ölçüm v2: başka etkinliğin ya da bilinmeyen masanın olayı atlanır; bot gönderimi ziyaretçi yaratmaz", async () => {
    const event = await createEvent(db);
    const other = await createEvent(db);
    const foreign = await createTable(db, other.id);
    const res = await makeApi().recordAnalytics(
      req("POST", PATH, {
        body: body({
          signals: ["webdriver", "headless"],
          events: [
            { kind: "table_select", eventId: event.id, path: "/", tableId: foreign.id },
            { kind: "table_view", eventId: event.id, path: "/", tableId: randomUUID() },
            { kind: "page_view", path: "/" },
          ],
        }),
      }),
    );
    expect(await res.json()).toEqual({ accepted: 1 });
    expect(await rows()).toEqual([
      expect.objectContaining({ kind: "page_view", botScore: 100, botReasons: ["webdriver", "headless"] }),
    ]);
    expect(await db.select().from(siteAnalyticsVisitors)).toEqual([]);
  });

  it("hız sınırı IP anahtarıyla denetlenir; aşılınca 429 ve Retry-After, kayıt yazılmaz", async () => {
    const counter = countingLimiter();
    const allowed = makeApi({ limiters: { ...allowAllLimiters(), sales_analytics: counter } });
    await allowed.recordAnalytics(req("POST", PATH, { ip: IP, body: body() }));
    await allowed.recordAnalytics(req("POST", PATH, { body: body() }));
    expect(counter.keys).toEqual([IP, "unknown"]);
    await truncateAll();

    const denied = makeApi({ limiters: { ...allowAllLimiters(), sales_analytics: denyLimiter(42) } });
    const res = await denied.recordAnalytics(req("POST", PATH, { ip: IP, body: body() }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("42");
    expect(await errorCode(res)).toBe("rate_limited");
    expect(await rows()).toEqual([]);
  });

  it("gerçek sınırlayıcı IP başına 600 isteğe izin verir, 601. reddedilir", async () => {
    const limiter = createSalesLimiters(db).sales_analytics;
    for (let i = 0; i < 600; i += 1) expect((await limiter.check(IP)).allowed).toBe(true);
    expect((await limiter.check(IP)).allowed).toBe(false);
    expect((await limiter.check("203.0.113.10")).allowed).toBe(true);
  });
});
