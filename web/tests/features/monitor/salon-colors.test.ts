import { describe, expect, it } from "vitest";
import { FILL_LEGEND, FILL_STEPS, fillColor, salonPlanProps } from "@/features/monitor/salon-colors";
import type { MonitorTable } from "@/features/monitor/snapshot";

function table(over: Partial<MonitorTable> & { id: string }): MonitorTable {
  return {
    label: over.id.toUpperCase(),
    capacity: 10,
    category: "standard",
    allocation: "online",
    isLoca: false,
    sold: 0,
    held: 0,
    casinoGuests: 0,
    checkedIn: 0,
    fill: 0,
    ...over,
  };
}

/** #RRGGBB -> [r, g, b] */
function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

describe("FILL_STEPS", () => {
  it("5 adım, altın rampası #3a3220 → #f0d068", () => {
    expect(FILL_STEPS).toHaveLength(5);
    expect(FILL_STEPS[0]).toBe("#3a3220");
    expect(FILL_STEPS[4]).toBe("#f0d068");
    for (const c of FILL_STEPS) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("tek ton: her adım bir öncekinden açık, kırmızı/yeşil baskın değil", () => {
    const lum = FILL_STEPS.map((c) => rgb(c).reduce((a, b) => a + b, 0));
    for (let i = 1; i < lum.length; i++) expect(lum[i]!).toBeGreaterThan(lum[i - 1]!);
    for (const c of FILL_STEPS) {
      const [r, g, b] = rgb(c);
      // Altın: kırmızı ≥ yeşil > mavi; yeşil kırmızıyı geçmez (yeşil ton yok), mavi en düşük.
      expect(r).toBeGreaterThanOrEqual(g);
      expect(g).toBeGreaterThan(b);
    }
  });

  it("lejantta her adımın metin etiketi var", () => {
    expect(FILL_LEGEND.map((s) => s.label)).toEqual(["Boş", "%1–25", "%26–50", "%51–75", "%76–100"]);
    expect(FILL_LEGEND.map((s) => s.color)).toEqual([...FILL_STEPS]);
  });
});

describe("fillColor", () => {
  it("uçlar", () => {
    expect(fillColor(0)).toBe(FILL_STEPS[0]);
    expect(fillColor(1)).toBe(FILL_STEPS[4]);
    expect(fillColor(1.7)).toBe(FILL_STEPS[4]);
  });

  it("boş olmayan masa boş renginde görünmez", () => {
    expect(fillColor(0.01)).toBe(FILL_STEPS[1]);
  });

  it("eşit aralıklar: sınırlar üst adıma değil kendi adımına düşer", () => {
    expect(fillColor(0.25)).toBe(FILL_STEPS[1]);
    expect(fillColor(0.26)).toBe(FILL_STEPS[2]);
    expect(fillColor(0.5)).toBe(FILL_STEPS[2]);
    expect(fillColor(0.51)).toBe(FILL_STEPS[3]);
    expect(fillColor(0.75)).toBe(FILL_STEPS[3]);
    expect(fillColor(0.76)).toBe(FILL_STEPS[4]);
    expect(fillColor(0.3 * 3 - 0.15)).toBe(FILL_STEPS[3]); // 0.7499999999999999: kayan nokta
    expect(fillColor(3 / 4 + Number.EPSILON)).toBe(FILL_STEPS[3]); // sınırın hemen üstündeki yuvarlama gürültüsü
  });

  it("geçersiz değerler boş sayılır", () => {
    expect(fillColor(-0.5)).toBe(FILL_STEPS[0]);
    expect(fillColor(Number.NaN)).toBe(FILL_STEPS[0]);
  });
});

describe("salonPlanProps", () => {
  it("tahsis ayrımı", () =>
    expect(
      salonPlanProps([table({ id: "a", allocation: "casino" }), table({ id: "b", allocation: "closed" }), table({ id: "c", allocation: "online" })]),
    ).toMatchObject({ outlinedIds: ["a"], disabledIds: ["b"] }));

  it("her masanın dolgusu doluluktan; tahsis dolgu rengini değiştirmez", () => {
    const props = salonPlanProps([
      table({ id: "a", allocation: "casino", fill: 1 }),
      table({ id: "b", allocation: "online", fill: 1 }),
      table({ id: "c", allocation: "pending", fill: 0 }),
      table({ id: "z", capacity: 0, fill: 0 }),
    ]);
    expect(props.colorByTable).toEqual({ a: FILL_STEPS[4], b: FILL_STEPS[4], c: FILL_STEPS[0], z: FILL_STEPS[0] });
    expect(props.outlinedIds).toEqual(["a"]);
    expect(props.disabledIds).toEqual([]);
  });

  it("masa yoksa boş", () => {
    expect(salonPlanProps([])).toEqual({ colorByTable: {}, outlinedIds: [], disabledIds: [] });
  });
});
