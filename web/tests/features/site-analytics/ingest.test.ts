import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { siteAnalyticsEvents, siteAnalyticsVisitors } from "@/db/schema";
import { BOT_VELOCITY_LIMIT } from "@/features/site-analytics/bot-score";
import {
  hashAnalyticsId,
  recordSiteEvents,
  type SiteEventInput,
  type SiteEventsInput,
} from "@/features/site-analytics/ingest";
import { truncateAll } from "../../helpers/db";
import { createEvent, createTable } from "../../helpers/factories";

const SALT = "ingest-test-salt";
const VISITOR = "visitor_AAAAAAAAAAAAAAAA";
const OTHER_VISITOR = "visitor_ZZZZZZZZZZZZZZZZ";
const SESSION = "session-BBBBBBBBBBBBBBBB";
const PV = "pv_0000000000000001";

function batch(events: SiteEventInput[], o: Partial<SiteEventsInput> = {}): SiteEventsInput {
  return { visitorId: VISITOR, sessionId: SESSION, device: "mobile", referrerHost: null, events, ...o };
}

const record = (events: SiteEventInput[], o: Partial<SiteEventsInput> = {}) =>
  recordSiteEvents(db, batch(events, o), { salt: SALT });

async function rows() {
  return db.select().from(siteAnalyticsEvents).orderBy(siteAnalyticsEvents.id);
}

async function visitors() {
  return db.select().from(siteAnalyticsVisitors).orderBy(siteAnalyticsVisitors.visitorHash);
}

describe("recordSiteEvents", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("aynı istemci olay kimliği ikinci kez yazılmaz; yalnızca gerçekten yazılanlar sayılır", async () => {
    const view: SiteEventInput = { kind: "page_view", path: "/", id: PV };
    expect(await record([view])).toBe(1);
    expect(await record([view])).toBe(0);
    // Aynı gönderimde yinelenen kimlik ve yeni bir olay: yalnızca yeni olan yazılır.
    expect(await record([view, { kind: "page_view", path: "/etkinlikler", id: "pv_0000000000000002" }, view])).toBe(1);
    // Aynı gönderim içinde ilk kez görülen kimlik iki kez gelirse bir kez yazılır.
    const twice: SiteEventInput = { kind: "page_view", path: "/sss", id: "pv_0000000000000003" };
    expect(await record([twice, twice])).toBe(1);
    expect((await rows()).map((row) => [row.clientEventId, row.path])).toEqual([
      [PV, "/"],
      ["pv_0000000000000002", "/etkinlikler"],
      ["pv_0000000000000003", "/sss"],
    ]);
  });

  it("kimliksiz olaylar (eski istemci) her gönderimde yazılır ve yeni alanlar boş kalır", async () => {
    expect(await record([{ kind: "page_view", path: "/" }])).toBe(1);
    expect(await record([{ kind: "page_view", path: "/" }])).toBe(1);
    const saved = await rows();
    expect(saved).toHaveLength(2);
    expect(saved[0]).toMatchObject({
      clientEventId: null,
      pageviewId: null,
      tableId: null,
      tableLabel: null,
      zone: null,
      relX: null,
      relY: null,
      flag: null,
      engagedMs: null,
      scrollPct: null,
      interacted: false,
      botScore: 0,
      botReasons: [],
    });
  });

  it("page_engage satır yazmaz; sayfa görüntüleme satırını yalnızca artan değerlerle günceller", async () => {
    await record([{ kind: "page_view", path: "/", id: PV }]);
    const engage = (o: Partial<SiteEventInput>): SiteEventInput => ({ kind: "page_engage", path: "/", pageviewId: PV, ...o });

    expect(await record([engage({ engagedMs: 5000, scrollPct: 40, interacted: false })])).toBe(0);
    let [row] = await rows();
    expect(row).toMatchObject({ engagedMs: 5000, scrollPct: 40, interacted: false });

    await record([engage({ engagedMs: 3000, scrollPct: 80, interacted: true })]);
    [row] = await rows();
    expect(row).toMatchObject({ engagedMs: 5000, scrollPct: 80, interacted: true });

    // Geriye gitmez: küçük değerler ve interacted=false var olanı bozmaz; eksik alan sütuna dokunmaz.
    await record([engage({ engagedMs: 9000, interacted: false })]);
    [row] = await rows();
    expect(row).toMatchObject({ engagedMs: 9000, scrollPct: 80, interacted: true });
    expect(await rows()).toHaveLength(1);
  });

  it("aynı gönderimdeki sayfa görüntüleme ve page_engage birlikte işlenir; birden çok bildirim birleştirilir", async () => {
    expect(
      await record([
        { kind: "page_view", path: "/", id: PV },
        { kind: "page_engage", path: "/", pageviewId: PV, engagedMs: 1000, scrollPct: 60 },
        { kind: "page_engage", path: "/", pageviewId: PV, engagedMs: 2500, scrollPct: 20, interacted: true },
      ]),
    ).toBe(1);
    expect(await rows()).toEqual([expect.objectContaining({ engagedMs: 2500, scrollPct: 60, interacted: true })]);
  });

  it("page_engage başka ziyaretçinin ya da bilinmeyen sayfa görüntülemenin satırına dokunmaz", async () => {
    await record([{ kind: "page_view", path: "/", id: PV }]);
    const engage: SiteEventInput = { kind: "page_engage", path: "/", pageviewId: PV, engagedMs: 7000, scrollPct: 90, interacted: true };
    expect(await record([engage], { visitorId: OTHER_VISITOR })).toBe(0);
    expect(await record([{ ...engage, pageviewId: "pv_bilinmeyen_000000" }])).toBe(0);
    expect(await rows()).toEqual([expect.objectContaining({ engagedMs: null, scrollPct: null, interacted: false })]);
  });

  it("page_engage etkinlik sayfasının event_view satırını da günceller; başka türe dokunmaz", async () => {
    const event = await createEvent(db);
    const id = "ev_0000000000000001";
    const planId = "pl_0000000000000001";
    await record([
      { kind: "event_view", eventId: event.id, path: "/", id },
      { kind: "plan_open", eventId: event.id, path: "/", id: planId },
    ]);
    await record([
      { kind: "page_engage", path: "/", pageviewId: id, engagedMs: 4000 },
      { kind: "page_engage", path: "/", pageviewId: planId, engagedMs: 6000 },
    ]);
    const byKind = new Map((await rows()).map((row) => [row.kind, row.engagedMs]));
    expect(byKind.get("event_view")).toBe(4000);
    expect(byKind.get("plan_open")).toBeNull();
  });

  it("masa olayları: etkinliğin masası etiketiyle yazılır; yabancı ve bilinmeyen masa atlanır", async () => {
    const event = await createEvent(db);
    const other = await createEvent(db);
    const table = await createTable(db, event.id, { label: "A-12" });
    const foreign = await createTable(db, other.id, { label: "B-1" });
    const path = `/etkinlik/${event.id}`;

    const accepted = await record([
      { kind: "table_view", eventId: event.id, path, tableId: table.id.toUpperCase(), engagedMs: 1800, pageviewId: PV },
      { kind: "table_select", eventId: event.id, path, tableId: table.id },
      { kind: "table_deselect", eventId: event.id, path, tableId: table.id },
      { kind: "table_select", eventId: event.id, path, tableId: foreign.id },
      { kind: "table_view", eventId: event.id, path, tableId: randomUUID() },
      { kind: "table_select", eventId: event.id, path },
    ]);
    expect(accepted).toBe(3);
    expect((await rows()).map((row) => [row.kind, row.tableId, row.tableLabel, row.engagedMs, row.pageviewId])).toEqual([
      ["table_view", table.id, "A-12", 1800, PV],
      ["table_select", table.id, "A-12", null, null],
      ["table_deselect", table.id, "A-12", null, null],
    ]);
  });

  it("masa etiketi kayıt anındaki değerdir; masa silinse de satır kalır", async () => {
    const event = await createEvent(db);
    const table = await createTable(db, event.id, { label: "VIP-3" });
    await record([{ kind: "table_select", eventId: event.id, path: "/", tableId: table.id }]);
    await db.execute(sql`delete from event_tables where id = ${table.id}`);
    expect(await rows()).toEqual([expect.objectContaining({ tableId: table.id, tableLabel: "VIP-3" })]);
  });

  it("bölge tıklaması konumu ve işaretiyle yazılır; purchase etkinliğe bağlanır", async () => {
    const event = await createEvent(db);
    expect(
      await record([
        { kind: "zone_click", path: "/", zone: "hero-cta", x: 0, y: 1000, flag: "rage", pageviewId: PV },
        { kind: "zone_click", path: "/", zone: "nav" },
        { kind: "purchase", eventId: event.id, path: "/bilet/abc" },
        // Bölge alanları başka türde saklanmaz.
        { kind: "page_view", path: "/", zone: "footer", x: 5, y: 5, flag: "dead", engagedMs: 10 },
      ]),
    ).toBe(4);
    expect((await rows()).map((row) => [row.kind, row.zone, row.relX, row.relY, row.flag, row.engagedMs])).toEqual([
      ["zone_click", "hero-cta", 0, 1000, "rage", null],
      ["zone_click", "nav", null, null, null, null],
      ["purchase", null, null, null, null, null],
      ["page_view", null, null, null, null, null],
    ]);
    expect((await rows())[2]).toMatchObject({ eventId: event.id, path: "/bilet/:id" });
  });

  it("bot puanı ve nedenleri gönderimdeki her satıra yazılır", async () => {
    await record([{ kind: "page_view", path: "/" }, { kind: "zone_click", path: "/", zone: "nav" }], {
      signals: ["no_languages", "zero_viewport"],
    });
    await record([{ kind: "page_view", path: "/" }], { signals: ["webdriver"] });
    expect((await rows()).map((row) => [row.botScore, row.botReasons])).toEqual([
      [50, ["zero_viewport", "no_languages"]],
      [50, ["zero_viewport", "no_languages"]],
      [100, ["webdriver"]],
    ]);
  });

  it("hız: aynı oturumdan son 60 saniyede 30'dan fazla sayfa görüntüleme varsa velocity eklenir", async () => {
    const views = (n: number): SiteEventInput[] => Array.from({ length: n }, () => ({ kind: "page_view", path: "/" }));
    await record(views(20));
    await record(views(10));
    // 30 kayıt sınırı aşmaz; bu gönderim hâlâ temizdir.
    await record(views(1));
    // Artık 31 kayıt var.
    await record([{ kind: "event_view", eventId: (await createEvent(db)).id, path: "/" }]);
    const saved = await rows();
    expect(saved).toHaveLength(BOT_VELOCITY_LIMIT + 2);
    expect(saved.slice(0, BOT_VELOCITY_LIMIT + 1).every((row) => row.botScore === 0)).toBe(true);
    expect(saved.at(-1)).toMatchObject({ botScore: 40, botReasons: ["velocity"] });

    // Başka oturum etkilenmez; 60 saniyeden eski kayıtlar sayılmaz.
    await record(views(1), { sessionId: "session-CCCCCCCCCCCCCCCC" });
    expect((await rows()).at(-1)!.botScore).toBe(0);
    await db.execute(sql`update site_analytics_events set occurred_at = now() - interval '61 seconds'`);
    await record(views(1));
    expect((await rows()).at(-1)!.botScore).toBe(0);
  });

  it("ziyaretçi satırı ilk görülmede yaratılır, sonrakilerde yalnızca son görülme ilerler", async () => {
    const hash = hashAnalyticsId(SALT, VISITOR);
    await record([{ kind: "page_view", path: "/", id: PV }]);
    const [first] = await visitors();
    expect(first).toBeDefined();
    expect(first!.visitorHash).toBe(hash);
    expect(first!.firstSeenAt.getTime()).toBe(first!.lastSeenAt.getTime());

    const past = new Date("2026-01-05T10:00:00Z");
    await db
      .update(siteAnalyticsVisitors)
      .set({ firstSeenAt: past, lastSeenAt: past })
      .where(eq(siteAnalyticsVisitors.visitorHash, hash));
    // Yalnızca page_engage içeren gönderim de son görülmeyi ilerletir.
    await record([{ kind: "page_engage", path: "/", pageviewId: PV, engagedMs: 100 }]);
    const [again] = await visitors();
    expect(await visitors()).toHaveLength(1);
    expect(again!.firstSeenAt.getTime()).toBe(past.getTime());
    expect(again!.lastSeenAt.getTime()).toBeGreaterThan(past.getTime());

    await record([{ kind: "page_view", path: "/" }], { visitorId: OTHER_VISITOR });
    expect(await visitors()).toHaveLength(2);
  });

  it("puanı 70 ve üstü olan gönderim ziyaretçi satırı yaratmaz; 70 altı yaratır; boş gönderim yaratmaz", async () => {
    await record([{ kind: "page_view", path: "/" }], { signals: ["ua_bot"] });
    await record([{ kind: "page_view", path: "/" }], { signals: ["zero_viewport", "no_accept_language", "no_languages"] });
    expect(await rows()).toHaveLength(2);
    expect(await visitors()).toEqual([]);

    await record([{ kind: "plan_open", eventId: randomUUID(), path: "/" }]);
    expect(await visitors()).toEqual([]);

    await record([{ kind: "page_view", path: "/" }], { signals: ["zero_viewport", "no_accept_language"] });
    expect(await visitors()).toHaveLength(1);
  });
});
