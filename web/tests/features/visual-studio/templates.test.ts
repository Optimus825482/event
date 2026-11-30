import { describe, expect, it } from "vitest";
import { visualDesignSchema, VISUAL_KINDS, VISUAL_SIZES, type VisualKind } from "@/features/visual-studio/schema";
import { buildVisualTemplate, type VisualTemplateData } from "@/features/visual-studio/templates";

const base: VisualTemplateData = {
  eventName: "Gece Konseri",
  startsAt: "2027-05-14T18:30:00.000Z",
  artistName: "Deniz Yıldız",
  venueName: "Açıkhava Sahnesi",
  heroImage: null,
  coverImage: null,
  artistImage: null,
};

const imageSrc = () => `event/${crypto.randomUUID()}.webp`;

function imageLayers(kind: VisualKind, data: VisualTemplateData) {
  return buildVisualTemplate(kind, data).layers.filter((layer) => layer.type === "image");
}

describe("görsel şablonları", () => {
  it("her tür için boyutuna uygun, 6-12 katmanlı ve şema geçerli tasarım üretir", () => {
    for (const kind of VISUAL_KINDS) {
      const design = buildVisualTemplate(kind, base);
      const { width, height } = VISUAL_SIZES[kind];

      expect(design.canvas).toEqual({ width, height });
      expect(visualDesignSchema.safeParse(design).success).toBe(true);
      expect(design.layers.length).toBeGreaterThanOrEqual(6);
      expect(design.layers.length).toBeLessThanOrEqual(12);
      expect(new Set(design.layers.map((layer) => layer.id)).size).toBe(design.layers.length);

      for (const layer of design.layers) {
        expect(layer.x).toBeGreaterThanOrEqual(0);
        expect(layer.y).toBeGreaterThanOrEqual(0);
        expect(layer.x + layer.width).toBeLessThanOrEqual(width);
        if (layer.type === "text" || layer.type === "rect" || layer.type === "image") {
          const layerHeight = layer.type === "text" ? 0 : layer.height;
          expect(layer.y + layerHeight).toBeLessThanOrEqual(height);
        }
      }

      const texts = design.layers.filter((layer) => layer.type === "text").map((layer) => layer.content);
      expect(texts).toContain("Gece Konseri");
      expect(texts).toContain("Deniz Yıldız");
      expect(texts).toContain("Açıkhava Sahnesi");
      expect(texts).toContain(kind === "poster" || kind === "social" ? "Detaylar sitede" : "Biletler satışta");
    }
  });

  it("görsel yokken dekoratif katmanlarla altı katmanın altına düşmez", () => {
    const plain: VisualTemplateData = { ...base, artistName: null, venueName: null };
    for (const kind of VISUAL_KINDS) {
      const design = buildVisualTemplate(kind, plain);
      expect(design.layers.length).toBeGreaterThanOrEqual(6);
      expect(design.layers.some((layer) => layer.type === "image")).toBe(false);
    }
  });

  it("görsel önceliği hero → kapak → sanatçı sırasındadır", () => {
    const hero = imageSrc();
    const cover = imageSrc();
    const artist = imageSrc();

    expect(imageLayers("hero", { ...base, heroImage: hero, coverImage: cover, artistImage: artist })[0]?.src).toBe(hero);
    expect(imageLayers("hero", { ...base, coverImage: cover, artistImage: artist })[0]?.src).toBe(cover);
    expect(imageLayers("hero", { ...base, artistImage: artist })[0]?.src).toBe(artist);
    expect(imageLayers("hero", base)).toHaveLength(0);
  });

  it("geçersiz görsel adresini yok sayar", () => {
    expect(imageLayers("cover", { ...base, heroImage: "https://ornek.test/a.png" })).toHaveLength(0);
  });
});
