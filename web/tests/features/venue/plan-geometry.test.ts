import { describe, expect, it } from "vitest";
import { diamondLayout } from "@/features/demo/diamond-plan";
import { planToSceneTables } from "@/features/venue/components/venue-3d-scene-data";
import {
  decorBounds,
  decorCenter,
  PLAN_PX_PER_UNIT,
  planDecorWorld,
  planRotationY,
  planTableBox,
  planTableLabel,
  planTableWorld,
  planToWorld,
  tableBounds,
  unionBounds,
} from "@/features/venue/plan-geometry";
import type { FloorPlanData, PlanTable } from "@/features/venue/plan-types";

const base = { x: 0, y: 0, rotation: 0, capacity: 8, isLoca: false, shape: "round" as const };

describe("planTableBox (2B ve 3B'nin ortak masa kutusu)", () => {
  it("boyut verilmemişse kapasiteden türetir; yuvarlak ve kare eş kenarlıdır", () => {
    expect(planTableBox({ ...base, capacity: 8 })).toEqual({ width: 56, height: 56, round: true });
    expect(planTableBox({ ...base, shape: "square", capacity: 8 })).toEqual({ width: 56, height: 56, round: false });
    expect(planTableBox({ ...base, size: null })).toEqual(planTableBox(base));
  });

  it("kayıtlı boyut kapasitenin önüne geçer (Diamond: 12 kişilik masa 40 px)", () => {
    expect(planTableBox({ ...base, capacity: 12, size: 40 })).toEqual({ width: 40, height: 40, round: true });
  });

  it("dikdörtgen masa 1×0.6, loca 1.2×0.9 oranlıdır ve loca yuvarlak çizilmez", () => {
    expect(planTableBox({ ...base, shape: "rectangle", size: 50 })).toEqual({ width: 50, height: 30, round: false });
    const loca = planTableBox({ ...base, isLoca: true, size: 56 });
    expect(loca.width).toBeCloseTo(67.2);
    expect(loca.height).toBeCloseTo(50.4);
    expect(loca.round).toBe(false);
  });

  it("etiket puntosu boyuta uyar; kişi satırı yalnız yeterince büyük masada çıkar", () => {
    expect(planTableLabel({ ...base, size: 24 })).toEqual({ fontSize: 8, showCapacity: false });
    expect(planTableLabel({ ...base, size: 40 })).toEqual({ fontSize: 11, showCapacity: false });
    expect(planTableLabel({ ...base, size: 56 })).toEqual({ fontSize: 13, showCapacity: true });
    expect(planTableLabel({ ...base, size: 56, isLoca: true }).showCapacity).toBe(false);
  });
});

describe("2B tuval → 3B zemin eşlemesi", () => {
  const canvas = { width: 1000, height: 800 };
  const toWorld = planToWorld(canvas);

  it("tuvalin merkezi orijine gider; x sağa, tuvaldeki y (aşağı) z'ye (izleyiciye) gider, eksen çevrilmez", () => {
    expect(toWorld(500, 400)).toEqual([0, 0]);
    expect(toWorld(0, 0)).toEqual([-10, -8]);
    expect(toWorld(1000, 800)).toEqual([10, 8]);
    // Sağ alt çeyrekteki nokta 3B'de de +x, +z çeyreğindedir.
    const [x, z] = toWorld(750, 600);
    expect(x).toBeGreaterThan(0);
    expect(z).toBeGreaterThan(0);
    expect(PLAN_PX_PER_UNIT).toBe(50);
  });

  it("saat yönündeki tuval açısı yukarıdan bakışta aynı yöne döner (Y ekseninde ters işaret)", () => {
    expect(planRotationY(0)).toBeCloseTo(0);
    expect(planRotationY(90)).toBeCloseTo(-Math.PI / 2);
    // three.js'te Y çevresinde θ dönüş +x'i (cos θ, -sin θ)'ya taşır; tuvalde 90° saat yönü +x'i +y'ye (=+z) taşır.
    const theta = planRotationY(90);
    expect(Math.cos(theta)).toBeCloseTo(0);
    expect(-Math.sin(theta)).toBeCloseTo(1);
  });

  it("masa 3B'de 2B kutusuyla aynı merkez, alan ve açıdadır", () => {
    const table = { ...base, x: 750, y: 200, rotation: 30, shape: "rectangle" as const, size: 100 };
    const world = planTableWorld(table, toWorld);
    const box = planTableBox(table);
    expect(world.x).toBeCloseTo(5);
    expect(world.z).toBeCloseTo(-4);
    expect(world.width).toBeCloseTo(box.width / 50);
    expect(world.depth).toBeCloseTo(box.height / 50);
    expect(world.rotationY).toBeCloseTo((-30 * Math.PI) / 180);
  });

  it("dekor sol üst köşesi çevresinde döner: merkez ve sınır kutusu buna göre hesaplanır", () => {
    const flat = { x: 100, y: 50, width: 200, height: 60, rotation: 0 };
    expect(decorCenter(flat)).toMatchObject({ x: 200, y: 80 });
    expect(decorBounds(flat)).toEqual({ x: 100, y: 50, width: 200, height: 60 });

    const turned = { ...flat, rotation: 90 };
    const c = decorCenter(turned);
    expect(c.x).toBeCloseTo(70);
    expect(c.y).toBeCloseTo(150);
    const b = decorBounds(turned);
    expect(b.x).toBeCloseTo(40);
    expect(b.y).toBeCloseTo(50);
    expect(b.width).toBeCloseTo(60);
    expect(b.height).toBeCloseTo(200);

    const world = planDecorWorld(turned, toWorld);
    expect(world.x).toBeCloseTo(70 / 50 - 10);
    expect(world.z).toBeCloseTo(150 / 50 - 8);
    expect(world.width).toBeCloseTo(4);
    expect(world.depth).toBeCloseTo(1.2);
    expect(world.rotationY).toBeCloseTo(-Math.PI / 2);
  });

  it("döndürülmüş masanın sınır kutusu merkezde kalır; yuvarlak masa dönüşten etkilenmez", () => {
    expect(tableBounds({ ...base, x: 100, y: 100, rotation: 45, size: 40 })).toEqual({ x: 80, y: 80, width: 40, height: 40 });
    const rect = tableBounds({ ...base, shape: "rectangle", x: 100, y: 100, rotation: 90, size: 100 });
    expect(rect.width).toBeCloseTo(60);
    expect(rect.height).toBeCloseTo(100);
    expect(rect.x).toBeCloseTo(70);
    expect(rect.y).toBeCloseTo(50);
  });

  it("unionBounds boş listede yedeği, doluda dolgulu birleşimi döner", () => {
    const fallback = { x: 0, y: 0, width: 10, height: 10 };
    expect(unionBounds([], 5, fallback)).toBe(fallback);
    expect(unionBounds([{ x: 10, y: 20, width: 30, height: 40 }, { x: 0, y: 30, width: 5, height: 5 }], 2, fallback)).toEqual({ x: -2, y: 18, width: 44, height: 44 });
  });
});

describe("salt okunur plan → 3B sahne", () => {
  function table(over: Partial<PlanTable> & { id: string }): PlanTable {
    return { label: over.id, capacity: 12, x: 100, y: 100, rotation: 0, isLoca: false, shape: "round", color: null, ...over };
  }
  const plan: FloorPlanData = {
    canvas: { width: 960, height: 710 },
    tables: [table({ id: "a", size: 40, floor: 1 }), table({ id: "b", size: 56, floor: 2, isLoca: true }), table({ id: "c", floor: 3 }), table({ id: "d", isLoca: true, floor: 1 })],
    decor: [],
  };

  it("kayıtlı boyut ve kat 3B sahneye taşınır; loca en az 2. kattadır", () => {
    const [a, b, c, d] = planToSceneTables(plan);
    expect(a).toMatchObject({ size: 40, floor: 1 });
    expect(b).toMatchObject({ size: 56, floor: 2 });
    expect(c).toMatchObject({ size: null, floor: 3 });
    expect(d).toMatchObject({ floor: 2 });
  });

  it("Diamond planında masalar 2B'de de 3B'de de aynı kutuyu kullanır ve birbirine binmez", () => {
    const { tables } = diamondLayout();
    const floor = tables
      .filter((t) => !t.isLoca)
      .map((t) => ({ x: t.x, y: t.y, box: planTableBox({ shape: "round", capacity: t.capacity, isLoca: false, size: t.size ?? null }) }));
    expect(floor.length).toBeGreaterThan(100);
    expect(new Set(floor.map((t) => t.box.width))).toEqual(new Set([40]));
    let minGap = Infinity;
    for (let i = 0; i < floor.length; i += 1) {
      for (let j = i + 1; j < floor.length; j += 1) {
        const a = floor[i]!;
        const b = floor[j]!;
        minGap = Math.min(minGap, Math.hypot(a.x - b.x, a.y - b.y) - (a.box.width + b.box.width) / 2);
      }
    }
    expect(minGap).toBeGreaterThanOrEqual(0);
  });
});
