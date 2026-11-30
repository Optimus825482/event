import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { eventMedia, visualDesigns } from "@/db/schema";
import { ForbiddenError } from "@/features/auth/errors";
import { visualStudioActionDefs } from "@/features/visual-studio/action-defs";
import { getVisualDesign, saveVisualDesign } from "@/features/visual-studio/service";
import { buildVisualTemplate, type VisualTemplateData } from "@/features/visual-studio/templates";
import { createAction } from "@/lib/action";
import { adminActor, noAccessActor, persistActor } from "../../helpers/actors";
import { truncateAll } from "../../helpers/db";
import * as f from "../../helpers/factories";

const templateData: VisualTemplateData = {
  eventName: "Gece Konseri",
  startsAt: "2027-05-14T18:30:00.000Z",
  artistName: "Deniz Yıldız",
  venueName: "Açıkhava Sahnesi",
  heroImage: null,
  coverImage: null,
  artistImage: null,
};

let tmpRoot = "";
let heroDataUrl = "";

describe("görsel tasarım servisi", () => {
  beforeAll(async () => {
    tmpRoot = mkdtempSync(path.join(os.tmpdir(), "event-visual-"));
    const png = await sharp({ create: { width: 1920, height: 1080, channels: 3, background: "#0B1020" } }).png().toBuffer();
    heroDataUrl = `data:image/png;base64,${png.toString("base64")}`;
  });

  afterAll(() => {
    if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await truncateAll();
    rmSync(path.join(tmpRoot, "event"), { recursive: true, force: true });
  });

  it("WebP'yi galeriye ekler ve tasarımı kaydeder", async () => {
    const admin = await persistActor(db, adminActor());
    const event = await f.createEvent(db);
    const design = buildVisualTemplate("hero", templateData);

    const result = await saveVisualDesign(
      db,
      admin,
      { eventId: event.id, kind: "hero", design, imageDataUrl: heroDataUrl },
      tmpRoot,
    );

    expect(result.media.path).toMatch(/^event\/[0-9a-f-]{36}\.webp$/);
    expect(result.media).toMatchObject({ width: 1920, height: 1080 });
    expect(existsSync(path.join(tmpRoot, result.media.path))).toBe(true);

    const [mediaRow] = await db.select().from(eventMedia).where(eq(eventMedia.id, result.media.id));
    expect(mediaRow).toMatchObject({ eventId: event.id, kind: "design" });

    const [designRow] = await db.select().from(visualDesigns).where(eq(visualDesigns.id, result.designId));
    expect(designRow).toMatchObject({ eventId: event.id, kind: "hero", updatedById: admin.id });
    expect(designRow?.design).toEqual(design);
    expect(await getVisualDesign(db, admin, event.id, "hero")).toEqual(design);
    expect(await getVisualDesign(db, admin, event.id, "cover")).toBeNull();
  });

  it("ikinci kayıtta satırı günceller, eski medya galeride kalır", async () => {
    const admin = await persistActor(db, adminActor());
    const event = await f.createEvent(db);

    const first = await saveVisualDesign(
      db,
      admin,
      { eventId: event.id, kind: "poster", design: buildVisualTemplate("poster", templateData), imageDataUrl: heroDataUrl },
      tmpRoot,
    );
    const updated = buildVisualTemplate("poster", { ...templateData, eventName: "Güncel Konser" });
    const second = await saveVisualDesign(
      db,
      admin,
      { eventId: event.id, kind: "poster", design: updated, imageDataUrl: heroDataUrl },
      tmpRoot,
    );

    expect(second.designId).toBe(first.designId);
    expect(await db.select().from(visualDesigns)).toHaveLength(1);
    const mediaRows = await db.select().from(eventMedia);
    expect(mediaRows).toHaveLength(2);
    expect(mediaRows.every((row) => row.kind === "design")).toBe(true);
    expect(existsSync(path.join(tmpRoot, first.media.path))).toBe(true);
    expect(await getVisualDesign(db, admin, event.id, "poster")).toEqual(updated);
  });

  it("türün boyutuyla eşleşmeyen tasarımı reddeder", async () => {
    const admin = await persistActor(db, adminActor());
    const event = await f.createEvent(db);

    await expect(
      saveVisualDesign(
        db,
        admin,
        { eventId: event.id, kind: "cover", design: buildVisualTemplate("hero", templateData), imageDataUrl: heroDataUrl },
        tmpRoot,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await db.select().from(visualDesigns)).toHaveLength(0);
  });

  it("yetkisiz aktörü reddeder", async () => {
    const outsider = await persistActor(db, noAccessActor());
    const event = await f.createEvent(db);
    const design = buildVisualTemplate("social", templateData);

    await expect(
      saveVisualDesign(db, outsider, { eventId: event.id, kind: "social", design, imageDataUrl: heroDataUrl }, tmpRoot),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getVisualDesign(db, outsider, event.id, "social")).rejects.toBeInstanceOf(ForbiddenError);

    const { defineAction } = createAction({ getActor: async () => outsider });
    const res = await defineAction(visualStudioActionDefs.saveVisualDesign)({
      eventId: event.id,
      kind: "social",
      design,
      imageDataUrl: heroDataUrl,
    });
    expect(res).toMatchObject({ ok: false, code: "forbidden" });
  });
});
