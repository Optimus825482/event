import { readFileSync } from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { venueTemplates } from "@/db/schema";
import { DIAMOND_CANVAS, DIAMOND_TABLE_CAPACITY, diamondLayout } from "@/features/demo/diamond-plan";
import {
  MERIT_BALLROOM_LEGACY_NAME,
  MERIT_BALLROOM_NAME,
  meritBallroomLayout,
  meritBallroomMigrationSql,
} from "@/features/venue/presets/merit-ballroom";
import { normalizeLabel } from "@/features/venue/schemas";
import { parseTemplateLayout } from "@/features/venue/template-layout";

describe("Merit Royal Diamond Ballroom hazır yerleşimi", () => {
  const layout = meritBallroomLayout();
  const tables = layout.tables.filter((t) => !t.isLoca);
  const locas = layout.tables.filter((t) => t.isLoca);

  it("demo Diamond planıyla birebir aynı 960×710 tuval, 161 masa + 12 loca (2076 kişi) üretir", () => {
    const demo = diamondLayout();
    expect(layout.decor.width).toBe(DIAMOND_CANVAS.width);
    expect(layout.decor.height).toBe(DIAMOND_CANVAS.height);
    expect(tables).toHaveLength(161);
    expect(tables.map((t) => t.label)).toEqual(Array.from({ length: 161 }, (_, i) => `M-${i + 1}`));
    expect(locas).toHaveLength(12);
    expect(locas.every((t) => t.floor === 2 && t.capacity === DIAMOND_TABLE_CAPACITY)).toBe(true);
    expect(layout.tables.reduce((sum, t) => sum + t.capacity, 0)).toBe((161 + 12) * DIAMOND_TABLE_CAPACITY);
    expect(new Set(layout.tables.map((t) => normalizeLabel(t.label))).size).toBe(layout.tables.length);
    expect(layout.tables.map((t) => [t.label, t.x, t.y, t.isLoca, t.floor])).toEqual(
      demo.tables.map((t) => [t.label, t.x, t.y, t.isLoca, t.floor]),
    );
  });

  it("satış sitesinin Diamond 3B salon tanıma kuralıyla birebir eşleşir", () => {
    const stage = layout.decor.elements.find((e) => e.kind === "stage");
    expect(stage).toBeDefined();
    expect(Math.abs(stage!.width - 261)).toBeLessThan(1);
    expect(Math.abs(stage!.x - 349.5)).toBeLessThan(1);
    expect(Math.abs(stage!.y - 27.75)).toBeLessThan(1);
    expect(stage!.rotation ?? 0).toBe(0);
    expect(layout.decor.elements.filter((e) => e.kind === "catwalk")).toHaveLength(2);
    expect(layout.decor.elements.filter((e) => e.kind === "wall")).toHaveLength(0);
  });

  const migration = () =>
    readFileSync(path.resolve(import.meta.dirname, "../../../drizzle/0024_sync_diamond_ballroom_template.sql"), "utf8").replace(/\r\n/g, "\n");
  const presetRows = () =>
    db
      .select()
      .from(venueTemplates)
      .where(inArray(venueTemplates.name, [MERIT_BALLROOM_NAME, MERIT_BALLROOM_LEGACY_NAME]));

  it("0024 migration'ı koddaki yerleşimle birebir aynıdır; satır yoksa ekler, yeniden çalıştırılınca çoğaltmaz", async () => {
    const seed = migration();
    expect(seed).toBe(meritBallroomMigrationSql());

    await db.delete(venueTemplates).where(inArray(venueTemplates.name, [MERIT_BALLROOM_NAME, MERIT_BALLROOM_LEGACY_NAME]));
    await db.execute(sql.raw(seed));
    await db.execute(sql.raw(seed));
    const rows = await presetRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: MERIT_BALLROOM_NAME, isPublic: true, createdById: null });
    expect(parseTemplateLayout(rows[0]?.layoutData)).toEqual(layout);
  });

  it("0024, 0011'in eklediği eski 1900×1560 hazır şablonu 960×710 Diamond yerleşimine günceller", async () => {
    const old = readFileSync(path.resolve(import.meta.dirname, "../../../drizzle/0011_update_merit_ballroom_template.sql"), "utf8");
    await db.delete(venueTemplates).where(inArray(venueTemplates.name, [MERIT_BALLROOM_NAME, MERIT_BALLROOM_LEGACY_NAME]));
    await db.execute(sql.raw(old));
    expect((await presetRows())[0]?.name).toBe(MERIT_BALLROOM_LEGACY_NAME);

    await db.execute(sql.raw(migration()));
    const rows = await db.select().from(venueTemplates).where(eq(venueTemplates.name, MERIT_BALLROOM_NAME));
    expect(rows).toHaveLength(1);
    expect(parseTemplateLayout(rows[0]?.layoutData)).toEqual(layout);
  });
});
