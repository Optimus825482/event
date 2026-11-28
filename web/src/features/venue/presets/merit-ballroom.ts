import { DIAMOND_CANVAS, diamondLayout } from "@/features/demo/diamond-plan";
import { templateLayoutSchema, type TemplateLayout } from "../schemas";

/**
 * Merit Royal Diamond Ballroom hazır şablonu (161 masa × 12 + 12 loca × 12 = 2076 kişi).
 * Demo etkinlikler (`features/demo/diamond-plan.ts`) ve satış sitesinin 3B Diamond salonu
 * (`satis/src/features/plan/three/scene-data.ts`) ile birebir aynı 960×710 tuval ve
 * koordinat sistemini (15 px = 1 m) paylaşır.
 */
export const MERIT_BALLROOM_NAME = "Merit Royal Diamond Ballroom";
export const MERIT_BALLROOM_LEGACY_NAME = "Merit Royal Diamond Ballroom (2004 Pax)";
export const MERIT_BALLROOM_DESCRIPTION =
  "Merit Royal Diamond salonu (960×710): 161 masa × 12, 12 loca × 12 (2. kat balkon), T catwalk'lı sahne. Satış sitesi 3B salonu ile birebir uyumludur.";

/** Salon sınırı, tuval pikseli (diamond-plan.ts ile aynı). */
export const MERIT_BALLROOM_HALL = {
  left: 30,
  top: 20,
  right: DIAMOND_CANVAS.width - 30,
  bottom: DIAMOND_CANVAS.height - 30,
} as const;

export function meritBallroomLayout(): TemplateLayout {
  const { tables, decor } = diamondLayout();
  return templateLayoutSchema.parse({
    version: 1,
    tables: tables.map((t) => ({
      label: t.label,
      capacity: t.capacity,
      x: t.x,
      y: t.y,
      isLoca: t.isLoca,
      isVip: t.isVip,
      floor: t.floor,
      size: t.size,
      sortNumber: t.sortNumber,
    })),
    decor,
  });
}

/**
 * `drizzle/0024_sync_diamond_ballroom_template.sql` içeriği:
 * Sahipsiz hazır şablonu (`0010`/`0011`'in eklediği eski 1900×1560 satırı) satış sitesi ve demo
 * etkinliklerle birebir uyumlu 960×710 Diamond yerleşimine günceller; satır yoksa ekler.
 * Bir kullanıcının sahiplendiği (`created_by_id IS NOT NULL`) şablonlara dokunulmaz.
 */
export function meritBallroomMigrationSql(): string {
  const q = (text: string) => `$seed$${text}$seed$`;
  const layout = `${q(JSON.stringify(meritBallroomLayout()))}::jsonb`;
  return [
    "-- Elle yazılmış veri migration'ı: Merit Royal Diamond Ballroom hazır şablonunu satış sitesi ve demo",
    "-- etkinliklerin kullandığı 960×710 Diamond yerleşimine (15 px = 1 m) eşitler. İçerik",
    "-- src/features/venue/presets/merit-ballroom.ts dosyasından üretilir; eşitliği testle korunur.",
    `UPDATE "venue_templates" SET "name" = ${q(MERIT_BALLROOM_NAME)}, "description" = ${q(MERIT_BALLROOM_DESCRIPTION)}, "layout_data" = ${layout}`,
    `WHERE "name" IN (${q(MERIT_BALLROOM_NAME)}, ${q(MERIT_BALLROOM_LEGACY_NAME)}) AND "created_by_id" IS NULL;`,
    "--> statement-breakpoint",
    'INSERT INTO "venue_templates" ("name", "description", "layout_data", "is_public")',
    `SELECT ${q(MERIT_BALLROOM_NAME)}, ${q(MERIT_BALLROOM_DESCRIPTION)}, ${layout}, true`,
    `WHERE NOT EXISTS (SELECT 1 FROM "venue_templates" WHERE "name" = ${q(MERIT_BALLROOM_NAME)});`,
    "",
  ].join("\n");
}
