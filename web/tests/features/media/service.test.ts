import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventMedia, eventSiteContent, events } from "@/db/schema";
import {
  deleteEventMedia,
  listEventMedia,
  saveEventMediaFromDataUrl,
  setSlotFromMedia,
} from "@/features/media/service";
import { managerActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import { createEvent } from "../../helpers/factories";

const ent = managerActor("entertainment");

let tmpRoot = "";
let pngDataUrl = "";

function exists(rel: string): boolean {
  return existsSync(path.join(tmpRoot, rel));
}

describe("media service", () => {
  beforeAll(async () => {
    tmpRoot = mkdtempSync(path.join(os.tmpdir(), "event-media-"));
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: "#c9a227" } }).png().toBuffer();
    pngDataUrl = `data:image/png;base64,${png.toString("base64")}`;
  });

  afterAll(() => {
    if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await truncateAll();
    rmSync(path.join(tmpRoot, "event"), { recursive: true, force: true });
  });

  it("data URL'yi WebP olarak kaydeder ve galeriyi yeni önce listeler", async () => {
    const actor = await persistActor(db, ent);
    const event = await createEvent(db);

    const first = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);
    // İlk satırı geriye tarihle: aynı milisaniyede yazılan iki satırın sırası belirsiz kalmasın.
    await db
      .update(eventMedia)
      .set({ createdAt: new Date(Date.now() - 60_000) })
      .where(eq(eventMedia.id, first.id));
    const second = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);

    expect(first.path).toMatch(/^event\/[0-9a-f-]{36}\.webp$/);
    expect(first.width).toBe(12);
    expect(first.height).toBe(8);
    expect(exists(first.path)).toBe(true);

    const list = await listEventMedia(db, actor, event.id);
    expect(list.map((row) => row.id)).toEqual([second.id, first.id]);
    expect(list[0]).toMatchObject({ path: second.path, width: 12, height: 8, kind: "upload" });
  });

  it("başka etkinliğin medyasını slota yazmayı reddeder", async () => {
    const actor = await persistActor(db, ent);
    const owner = await createEvent(db);
    const other = await createEvent(db);
    const media = await saveEventMediaFromDataUrl(db, actor, { eventId: owner.id, dataUrl: pngDataUrl }, tmpRoot);

    await expect(
      setSlotFromMedia(db, actor, { eventId: other.id, slot: "cover", mediaId: media.id }, tmpRoot),
    ).rejects.toMatchObject({ code: "not_found" });

    const [row] = await db.select().from(events).where(eq(events.id, other.id));
    expect(row!.coverImage).toBeNull();
  });

  it("slot kullanımındaki medyayı silmeyi reddeder", async () => {
    const actor = await persistActor(db, ent);
    const event = await createEvent(db);
    const media = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);
    await setSlotFromMedia(db, actor, { eventId: event.id, slot: "cover", mediaId: media.id }, tmpRoot);

    await expect(deleteEventMedia(db, actor, { eventId: event.id, mediaId: media.id }, tmpRoot)).rejects.toMatchObject({
      code: "conflict",
    });

    expect(exists(media.path)).toBe(true);
    expect(await db.select().from(eventMedia)).toHaveLength(1);
  });

  it("slotu galeri görseliyle günceller, galeri satırını ve dosyayı korur", async () => {
    const actor = await persistActor(db, ent);
    const event = await createEvent(db);
    const first = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);
    const second = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);

    await setSlotFromMedia(db, actor, { eventId: event.id, slot: "cover", mediaId: first.id }, tmpRoot);
    await setSlotFromMedia(db, actor, { eventId: event.id, slot: "cover", mediaId: second.id }, tmpRoot);
    await setSlotFromMedia(db, actor, { eventId: event.id, slot: "hero", mediaId: second.id }, tmpRoot);

    const [row] = await db.select().from(events).where(eq(events.id, event.id));
    expect(row!.coverImage).toBe(second.path);
    const [site] = await db.select().from(eventSiteContent).where(eq(eventSiteContent.eventId, event.id));
    expect(site!.heroImage).toBe(second.path);
    // Eski görsel galeride duruyor: dosyası silinmez, satırı korunur.
    expect(exists(first.path)).toBe(true);
    expect(await db.select().from(eventMedia)).toHaveLength(2);
  });

  it("kullanılmayan galeri medyasını satırıyla birlikte siler", async () => {
    const actor = await persistActor(db, ent);
    const event = await createEvent(db);
    const media = await saveEventMediaFromDataUrl(db, actor, { eventId: event.id, dataUrl: pngDataUrl }, tmpRoot);

    await deleteEventMedia(db, actor, { eventId: event.id, mediaId: media.id }, tmpRoot);

    expect(exists(media.path)).toBe(false);
    expect(await db.select().from(eventMedia)).toHaveLength(0);
  });
});
