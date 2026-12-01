import { describe, expect, it } from "vitest";
import { buildPlanSketch, fitFontSize, SKETCH_PADDING, type SketchDecorInput, type SketchTableInput } from "@/features/site-analytics/plan-sketch";
import { heatBands, heatLevel, HEAT_LEVELS } from "@/features/site-analytics/report-math";
import { planTableBox } from "@/features/venue/plan-geometry";

function table(o: Partial<SketchTableInput> & { tableId: string }): SketchTableInput {
  return { label: o.tableId.toUpperCase(), floor: 1, x: 100, y: 100, rotation: 0, shape: "round", isLoca: false, capacity: 12, ...o };
}

function decor(o: Partial<SketchDecorInput> & { id: string }): SketchDecorInput {
  return { kind: "stage", x: 0, y: 0, width: 200, height: 60, rotation: 0, label: "Sahne", floor: 1, ...o };
}

const canvas = { width: 960, height: 710 };

describe("buildPlanSketch", () => {
  it("masalar uygulamadaki 2B/3B planla aynı kutuda çizilir (kayıtlı boyut, loca kabini, dikdörtgen)", () => {
    const sketch = buildPlanSketch(
      {
        canvas,
        decor: [],
        tables: [
          table({ tableId: "a", size: 40 }),
          table({ tableId: "b", x: 300, isLoca: true, size: 56 }),
          table({ tableId: "c", x: 500, shape: "rectangle", rotation: 90 }),
        ],
      },
      1,
    );
    const [a, b, c] = sketch.tables;
    expect(a).toMatchObject({ id: "a", x: 100, y: 100, width: 40, height: 40, round: true, isLoca: false });
    expect(b).toMatchObject({ round: false, isLoca: true });
    expect(b?.width).toBeCloseTo(67.2);
    expect(b?.height).toBeCloseTo(50.4);
    expect(c).toMatchObject({ rotation: 90, ...planTableBox({ shape: "rectangle", capacity: 12, isLoca: false }) });
    expect(c?.round).toBe(false);
  });

  it("yalnız seçili katın masa, dekor ve çizgileri alınır", () => {
    const plan = {
      canvas,
      tables: [table({ tableId: "a" }), table({ tableId: "b", floor: 2 })],
      decor: [decor({ id: "s" }), decor({ id: "balkon", floor: 2, kind: "area" })],
      lines: [
        { id: "l1", x1: 0, y1: 0, x2: 10, y2: 0, color: "#ef4444", width: 2, floor: 1 },
        { id: "l2", x1: 0, y1: 0, x2: 10, y2: 0, color: "#ef4444", width: 2, floor: 2 },
      ],
    };
    const ground = buildPlanSketch(plan, 1);
    expect(ground.tables.map((t) => t.id)).toEqual(["a"]);
    expect(ground.areas.map((a) => a.id)).toEqual(["s"]);
    expect(ground.lines.map((l) => l.id)).toEqual(["l1"]);
    expect(buildPlanSketch(plan, 2).tables.map((t) => t.id)).toEqual(["b"]);
  });

  it("görünüm kutusu içeriğin gerçek sınırlarını (döndürülmüş dekor dahil) dolguyla sarar", () => {
    const sketch = buildPlanSketch(
      { canvas, tables: [table({ tableId: "a", x: 400, y: 300, size: 40 })], decor: [decor({ id: "s", x: 100, y: 50, rotation: 90 })] },
      1,
    );
    // Dekor 90° dönünce (sol üst köşe çevresinde) x: 40..100, y: 50..250 aralığını kaplar.
    expect(sketch.viewBox.x).toBeCloseTo(40 - SKETCH_PADDING);
    expect(sketch.viewBox.y).toBeCloseTo(50 - SKETCH_PADDING);
    expect(sketch.viewBox.x + sketch.viewBox.width).toBeCloseTo(420 + SKETCH_PADDING);
    expect(sketch.viewBox.y + sketch.viewBox.height).toBeCloseTo(320 + SKETCH_PADDING);
    expect(sketch.hall).toEqual({ x: 0, y: 0, width: 960, height: 710 });
  });

  it("içerik yoksa tuvalin tamamı gösterilir", () => {
    expect(buildPlanSketch({ canvas, tables: [], decor: [] }, 1).viewBox).toEqual({ x: 0, y: 0, width: 960, height: 710 });
  });

  it("alanlar masaların altında kalacak sırada çizilir; duvar etiketsizdir, dar uzun öğede yazı döner", () => {
    const sketch = buildPlanSketch(
      {
        canvas,
        tables: [],
        decor: [
          decor({ id: "yazi", kind: "label", label: "Giriş" }),
          decor({ id: "duvar", kind: "wall", label: "Duvar" }),
          decor({ id: "podyum", kind: "catwalk", width: 40, height: 200, label: "Podyum" }),
          decor({ id: "pist", kind: "area", label: "Dans Pisti" }),
        ],
      },
      1,
    );
    expect(sketch.areas.map((a) => a.id)).toEqual(["pist", "podyum", "duvar", "yazi"]);
    const byId = new Map(sketch.areas.map((a) => [a.id, a]));
    expect(byId.get("duvar")?.label).toBeNull();
    expect(byId.get("podyum")?.label).toMatchObject({ text: "Podyum", vertical: true });
    expect(byId.get("pist")?.label).toMatchObject({ text: "Dans Pisti", vertical: false });
  });

  it("etiket kutuya sığacak puntoyla yazılır; sığmayan uzun etiket çizilmez, değer satırı yalnız yeterli yükseklikte çıkar", () => {
    const sketch = buildPlanSketch(
      {
        canvas,
        decor: [],
        tables: [
          table({ tableId: "a", label: "12", size: 40 }),
          table({ tableId: "b", label: "ÇOK-UZUN-ETİKET", size: 24 }),
          table({ tableId: "c", label: "7", size: 24 }),
        ],
      },
      1,
    );
    const [a, b, c] = sketch.tables;
    expect(a?.labelSize).not.toBeNull();
    expect(a?.showValue).toBe(true);
    // 2 karakter, 40 px çap: yazı dairenin içinde kalır.
    expect(a!.labelSize! * 2 * 0.6).toBeLessThanOrEqual(40 * 0.8);
    expect(b?.labelSize).toBeNull();
    expect(b?.showValue).toBe(false);
    expect(c?.labelSize).not.toBeNull();
    expect(c?.showValue).toBe(false);
  });

  it("fitFontSize üst sınırı aşmaz ve okunmayacak puntoda null döner", () => {
    expect(fitFontSize("A1", 200, 100, 12)).toBe(12);
    expect(fitFontSize("A1", 12, 100, 12)).toBe(10);
    expect(fitFontSize("UZUNETIKET", 20, 100, 12)).toBeNull();
  });
});

describe("heatBands", () => {
  it("tamsayı ölçütte aralıklar boşluksuz ve örtüşmesizdir; heatLevel ile aynı basamağı verir", () => {
    for (const max of [1, 2, 3, 5, 7, 10, 23, 100]) {
      const bands = heatBands(max, true);
      expect(bands[0]?.from).toBe(1);
      expect(bands.at(-1)?.to).toBe(max);
      for (let i = 1; i < bands.length; i += 1) expect(bands[i]!.from).toBe(bands[i - 1]!.to + 1);
      for (const band of bands) {
        expect(heatLevel(band.from, max)).toBe(band.level);
        expect(heatLevel(band.to, max)).toBe(band.level);
      }
    }
  });

  it("küçük en büyük değerde ulaşılamayan basamaklar atlanır", () => {
    expect(heatBands(2, true)).toEqual([
      { level: 3, from: 1, to: 1 },
      { level: 5, from: 2, to: 2 },
    ]);
  });

  it("oran ölçütünde beş eşit aralık; veri yokken boş", () => {
    const bands = heatBands(1, false);
    expect(bands).toHaveLength(HEAT_LEVELS);
    expect(bands[0]).toEqual({ level: 1, from: 0, to: 0.2 });
    expect(bands.at(-1)?.to).toBe(1);
    expect(heatBands(0, true)).toEqual([]);
  });
});
