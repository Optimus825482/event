import { describe, expect, it } from "vitest";
import { MAX_LAYERS, type TextLayer, type VisualDesign } from "@/features/visual-studio/schema";
import {
  centerImageBox,
  clamp,
  withLayerAdded,
  withLayerMoved,
  withLayerPatched,
  withLayerRemoved,
} from "@/features/visual-studio/ui-state";

function textLayer(id: string, content = id): TextLayer {
  return {
    id,
    type: "text",
    content,
    x: 0,
    y: 0,
    width: 800,
    fontSize: 40,
    fontFamily: "Inter",
    fill: "#F9FAFB",
    align: "center",
    rotation: 0,
    opacity: 1,
  };
}

function designWith(ids: string[]): VisualDesign {
  return { version: 1, canvas: { width: 1080, height: 1080 }, layers: ids.map((id) => textLayer(id)) };
}

describe("görsel stüdyo durum yardımcıları", () => {
  it("katmanı sona ekler ve katman sınırını aşmaz", () => {
    const design = designWith(["a", "b"]);
    const next = withLayerAdded(design, textLayer("c"));
    expect(next.layers.map((layer) => layer.id)).toEqual(["a", "b", "c"]);

    const full = designWith(Array.from({ length: MAX_LAYERS }, (_, index) => `l${index}`));
    expect(withLayerAdded(full, textLayer("fazla"))).toBe(full);
  });

  it("katmanı siler, olmayan kimlikte aynı tasarımı döndürür", () => {
    const design = designWith(["a", "b", "c"]);
    const next = withLayerRemoved(design, "b");
    expect(next.layers.map((layer) => layer.id)).toEqual(["a", "c"]);
    expect(withLayerRemoved(design, "yok")).toBe(design);
  });

  it("katmanı öne ve arkaya taşır, sınırlarda değiştirmez", () => {
    const design = designWith(["a", "b", "c"]);
    expect(withLayerMoved(design, "a", "forward").layers.map((layer) => layer.id)).toEqual(["b", "a", "c"]);
    expect(withLayerMoved(design, "c", "backward").layers.map((layer) => layer.id)).toEqual(["a", "c", "b"]);
    expect(withLayerMoved(design, "c", "forward")).toBe(design);
    expect(withLayerMoved(design, "a", "backward")).toBe(design);
  });

  it("seçili katman alanlarını yamalar, diğerlerine dokunmaz", () => {
    const design = designWith(["a", "b"]);
    const next = withLayerPatched(design, "b", { x: 120, opacity: 0.5 });
    expect(next.layers[1]).toMatchObject({ id: "b", x: 120, opacity: 0.5 });
    expect(next.layers[0]).toBe(design.layers[0]);
    expect(withLayerPatched(design, "yok", { x: 1 })).toBe(design);
    expect(withLayerPatched(design, "a", { x: 0 })).toBe(design);
  });

  it("değeri verilen aralığa kırpar", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it("görseli tuvalin ortasına oranını koruyarak yerleştirir", () => {
    const box = centerImageBox({ width: 1080, height: 1080 }, 1200, 800);
    expect(box.width).toBe(648);
    expect(box.height).toBe(432);
    expect(box.x).toBe(216);
    expect(box.y).toBe(324);

    const tall = centerImageBox({ width: 1080, height: 1080 }, 600, 1200);
    expect(tall.height).toBeLessThanOrEqual(972);
    expect(tall.x + tall.width / 2).toBe(540);
    expect(tall.y + tall.height / 2).toBe(540);
  });
});
