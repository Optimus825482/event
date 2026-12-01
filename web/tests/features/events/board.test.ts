import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventInvitations, eventSiteContent, events } from "@/db/schema";
import {
  boardTabOf,
  countdownLabel,
  countdownParts,
  eventTypeBadge,
  groupBoard,
  hasInvitation,
  hasSalesSite,
  parseBoardTab,
  parseBoardView,
  type BoardEvent,
} from "@/features/events/board";
import { listEventBoard, listEvents } from "@/features/events/service";
import { adminActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { createEvent } from "../../helpers/factories";

const NOW = new Date("2030-06-15T09:00:00Z"); // Kıbrıs 12:00 (yaz, UTC+3)

function ev(over: Partial<BoardEvent> = {}): BoardEvent {
  return {
    id: "e1",
    name: "Etkinlik",
    description: null,
    status: "published",
    startsAt: new Date("2030-06-20T17:00:00Z"),
    endsAt: null,
    eventType: null,
    artistName: null,
    planningStage: "defined",
    reservationEnabled: true,
    reservationCount: 0,
    tableCount: 0,
    assignmentCount: 0,
    isDemo: false,
    salesSiteReady: false,
    invitationReady: false,
    ...over,
  };
}

describe("boardTabOf gün sınırı (Kıbrıs saati)", () => {
  const started = (iso: string) => ev({ startsAt: new Date(iso), tableCount: 1, assignmentCount: 1 });

  it("yazın (UTC+3) bugünün 00:00'ından önce başlayan etkinlik tamamlanmıştır", () => {
    // 15 Haziran 12:00 yerel; gün başlangıcı 14 Haziran 21:00 UTC.
    expect(boardTabOf(started("2030-06-14T20:59:00Z"), NOW)).toBe("completed");
    expect(boardTabOf(started("2030-06-14T21:00:00Z"), NOW)).toBe("upcoming");
  });

  it("kışın (UTC+2) gün başlangıcı bir saat önce UTC'dedir", () => {
    const winter = new Date("2030-01-15T10:00:00Z"); // yerel 12:00
    // Gün başlangıcı 14 Ocak 22:00 UTC.
    expect(boardTabOf(started("2030-01-14T21:59:00Z"), winter)).toBe("completed");
    expect(boardTabOf(started("2030-01-14T22:00:00Z"), winter)).toBe("upcoming");
  });
});

describe("boardTabOf satış aşaması", () => {
  it("satışa açılmış etkinlik, ekip ataması eksik olsa da gelecek etkinliklerdedir", () => {
    expect(boardTabOf(ev({ planningStage: "defined" }), NOW)).toBe("planning");
    expect(boardTabOf(ev({ planningStage: "on_sale" }), NOW)).toBe("upcoming");
    expect(boardTabOf(ev({ planningStage: "sales_closed" }), NOW)).toBe("upcoming");
    // İptal ve tarihi geçmiş etkinlik aşamadan bağımsız olarak tamamlananlardadır.
    expect(boardTabOf(ev({ planningStage: "on_sale", status: "cancelled" }), NOW)).toBe("completed");
  });
});

describe("boardTabOf / groupBoard", () => {
  it("hazırlığı eksik gelecek etkinlik planlamadadır", () => {
    expect(boardTabOf(ev({ tableCount: 3 }), NOW)).toBe("planning");
    expect(boardTabOf(ev({ assignmentCount: 2 }), NOW)).toBe("planning");
    expect(boardTabOf(ev(), NOW)).toBe("planning");
  });

  it("alan ve ekip hazırsa gelecek sekmesindedir", () => {
    expect(boardTabOf(ev({ tableCount: 3, assignmentCount: 2 }), NOW)).toBe("upcoming");
  });

  it("bugünkü etkinlik (saati geçmiş olsa bile) tamamlanana gitmez", () => {
    const today = ev({ startsAt: new Date("2030-06-15T00:00:00Z") });
    expect(boardTabOf(today, NOW)).toBe("planning");
  });

  it("dünden önceki, tamamlanmış ve iptal edilmiş etkinlikler tamamlananadır", () => {
    expect(boardTabOf(ev({ startsAt: new Date("2030-06-14T10:00:00Z"), tableCount: 1, assignmentCount: 1 }), NOW)).toBe("completed");
    expect(boardTabOf(ev({ status: "completed" }), NOW)).toBe("completed");
    expect(boardTabOf(ev({ status: "cancelled" }), NOW)).toBe("completed");
  });

  it("gruplar sayımları ve sıralamayı verir", () => {
    const groups = groupBoard(
      [
        ev({ id: "b", startsAt: new Date("2030-07-01T10:00:00Z") }),
        ev({ id: "a", startsAt: new Date("2030-06-18T10:00:00Z") }),
        ev({ id: "old1", status: "completed", startsAt: new Date("2030-05-01T10:00:00Z") }),
        ev({ id: "old2", status: "completed", startsAt: new Date("2030-06-01T10:00:00Z") }),
      ],
      NOW,
    );
    expect(groups.planning.map((e) => e.id)).toEqual(["a", "b"]);
    expect(groups.upcoming).toHaveLength(0);
    expect(groups.completed.map((e) => e.id)).toEqual(["old2", "old1"]);
  });
});

describe("countdown", () => {
  it("saat, yarın ve gün biçimleri", () => {
    expect(countdownLabel(new Date("2030-06-15T14:30:00Z"), NOW)).toBe("5 saat");
    expect(countdownLabel(new Date("2030-06-16T12:00:00Z"), NOW)).toBe("Yarın");
    expect(countdownLabel(new Date("2030-06-27T09:00:00Z"), NOW)).toBe("12 gün");
    expect(countdownLabel(new Date("2030-06-15T08:00:00Z"), NOW)).toBeNull();
  });

  it("gün/saat/dakika parçaları", () => {
    expect(countdownParts(new Date("2030-06-17T10:15:00Z"), NOW)).toEqual({ days: 2, hours: 1, minutes: 15 });
    expect(countdownParts(NOW, NOW)).toBeNull();
  });
});

describe("parseBoardTab / eventTypeBadge", () => {
  it("bilinmeyen sekme planlamaya düşer", () => {
    expect(parseBoardTab("upcoming")).toBe("upcoming");
    expect(parseBoardTab("x")).toBe("planning");
    expect(parseBoardTab(undefined)).toBe("planning");
  });

  it("görünüm süzgeci liste/kart kabul eder, bilinmeyen listeye düşer", () => {
    expect(parseBoardView("grid")).toBe("grid");
    expect(parseBoardView("list")).toBe("list");
    expect(parseBoardView("kart")).toBe("list");
    expect(parseBoardView(undefined)).toBe("list");
  });

  it("bilinen türler renk alır, bilinmeyenler nötr kalır, boş tür Diğer olur", () => {
    expect(eventTypeBadge("Konser").color).toContain("purple");
    expect(eventTypeBadge("konser").color).toContain("purple");
    expect(eventTypeBadge("Gala").color).toContain("slate");
    expect(eventTypeBadge(null).label).toBe("Diğer");
  });
});

describe("etkinlik listesi demo işareti", () => {
  it("etkinlik panosu satış sitesindeki demo etkinliğini de işaretiyle listeler", async () => {
    await truncateAll();
    const admin = await persistActor(db, adminActor());
    const real = await createEvent(db, { organizerId: admin.id, name: "Gerçek" });
    const demo = await createEvent(db, { organizerId: admin.id, name: "Demo", isDemo: true });

    const board = await listEventBoard(db, admin, {});
    // Pano tarihe göre azalan sıralar; demo etkinlik de listede olmalı.
    expect(new Set(board.map((e) => e.id))).toEqual(new Set([real.id, demo.id]));
    expect(board.find((e) => e.id === demo.id)?.isDemo).toBe(true);

    const listed = await listEvents(db, admin, {});
    const listedById = new Map(listed.items.map((e) => [e.id, e]));
    expect(listedById.get(real.id)?.isDemo).toBe(false);
    expect(listedById.get(demo.id)?.isDemo).toBe(true);
  });

  it("arama süzgeci demo etkinliklerini de kapsar", async () => {
    await truncateAll();
    const admin = await persistActor(db, adminActor());
    const demo = await createEvent(db, { organizerId: admin.id, name: "Demo Gala", isDemo: true });
    const real = await createEvent(db, { organizerId: admin.id, name: "Gerçek Gala" });

    expect(new Set((await listEventBoard(db, admin, { search: "gala" })).map((e) => e.id))).toEqual(new Set([real.id, demo.id]));
    expect(await listEventBoard(db, admin, { search: "yok" })).toEqual([]);
  });
});

describe("hasSalesSite / hasInvitation", () => {
  it("satış sitesi ve davetiye bayraklarını döner", () => {
    expect(hasSalesSite(ev({ salesSiteReady: true }))).toBe(true);
    expect(hasSalesSite(ev())).toBe(false);
    expect(hasInvitation(ev({ invitationReady: true }))).toBe(true);
    expect(hasInvitation(ev())).toBe(false);
  });
});

describe("etkinlik panosu satış sitesi ve davetiye hazırlığı", () => {
  it("kapak görseli ve özet varsa satış sitesi, davetiye satırı varsa davetiye hazırdır", async () => {
    await truncateAll();
    const admin = await persistActor(db, adminActor());
    const full = await createEvent(db, { organizerId: admin.id, name: "Tam" });
    const coverOnly = await createEvent(db, { organizerId: admin.id, name: "Kapak" });
    await createEvent(db, { organizerId: admin.id, name: "Boş" });
    await db.update(events).set({ coverImage: "/afis.jpg" }).where(eq(events.id, full.id));
    await db.update(events).set({ coverImage: "/afis.jpg" }).where(eq(events.id, coverOnly.id));
    await db.insert(eventSiteContent).values({ eventId: full.id, summary: "Özet" });
    await db.insert(eventSiteContent).values({ eventId: coverOnly.id, summary: "" });
    await db.insert(eventInvitations).values({ eventId: full.id });

    const byName = Object.fromEntries((await listEventBoard(db, admin, {})).map((e) => [e.name, e]));
    expect(byName["Tam"]).toMatchObject({ salesSiteReady: true, invitationReady: true });
    expect(byName["Kapak"]).toMatchObject({ salesSiteReady: false, invitationReady: false });
    expect(byName["Boş"]).toMatchObject({ salesSiteReady: false, invitationReady: false });
  });
});
