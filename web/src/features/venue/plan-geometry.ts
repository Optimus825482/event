import { tableDims } from "./components/table-visual";
import { effectiveTableSize } from "./editor/geometry";
import type { TableShape } from "./schemas";

/**
 * Yerleşim planının tek geometri kaynağı (saf; Konva/three.js'e bağımlı değildir).
 * Düzenleyici, salt okunur 2B plan, SVG krokiler ve 3B sahne masaların kutusunu ve dekorun merkezini
 * buradan alır; böylece aynı masa her görünümde aynı yerde, aynı boyutta ve aynı açıda durur.
 *
 * Tuval koordinatı: orijin sol üst, x sağa, y aşağı, açı derece ve saat yönünde (Konva ile aynı).
 * 3B sahne: tuvalin merkezi orijindir, x sağa, z izleyiciye doğru (tuvaldeki y), y yukarı.
 */

export type PlanTableShapeInput = {
  shape: TableShape;
  capacity: number;
  isLoca: boolean;
  /** Çizim boyutu (px); yoksa kapasiteden türetilir. */
  size?: number | null | undefined;
};

export type PlanTableBox = { width: number; height: number; round: boolean };

/**
 * Masanın döndürülmemiş kutusu (merkez x,y): `size` verilmişse o, yoksa kapasiteden türetilen çap.
 * Loca 1.2×0.9 oranlı kabin, dikdörtgen masa 1×0.6 oranlıdır (düzenleyicideki çizimle aynı).
 */
export function planTableBox(t: PlanTableShapeInput): PlanTableBox {
  const size = effectiveTableSize({ size: t.size ?? null, capacity: t.capacity, isLoca: t.isLoca });
  const { width, height } = tableDims(t.shape, t.isLoca, size);
  return { width, height, round: !t.isLoca && t.shape === "round" };
}

/** Masa etiketinin punto ve "N kişi" satırı kuralı (düzenleyici ve salt okunur 2B plan ortak kullanır). */
export function planTableLabel(t: PlanTableShapeInput): { fontSize: number; showCapacity: boolean } {
  const size = effectiveTableSize({ size: t.size ?? null, capacity: t.capacity, isLoca: t.isLoca });
  return { fontSize: size <= 28 ? 8 : size <= 40 ? 11 : 13, showCapacity: !t.isLoca && size >= 44 };
}

type RotatedRect = { x: number; y: number; width: number; height: number; rotation: number };

/** Dekor öğesinin merkezi ve açısı (radyan); dönüş sol üst köşe çevresindedir (2B çizimle aynı). */
export function decorCenter(e: RotatedRect): { x: number; y: number; angle: number } {
  const angle = (e.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: e.x + (e.width / 2) * cos - (e.height / 2) * sin,
    y: e.y + (e.width / 2) * sin + (e.height / 2) * cos,
    angle,
  };
}

export type Bounds = { x: number; y: number; width: number; height: number };

function boundsOfPoints(points: ReadonlyArray<readonly [number, number]>): Bounds {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Sol üst köşesi çevresinde döndürülmüş dekor öğesinin eksen hizalı sınır kutusu. */
export function decorBounds(e: RotatedRect): Bounds {
  const angle = (e.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corner = (dx: number, dy: number) => [e.x + dx * cos - dy * sin, e.y + dx * sin + dy * cos] as const;
  return boundsOfPoints([corner(0, 0), corner(e.width, 0), corner(e.width, e.height), corner(0, e.height)]);
}

/** Merkezi çevresinde döndürülmüş masanın eksen hizalı sınır kutusu. */
export function tableBounds(t: PlanTableShapeInput & { x: number; y: number; rotation: number }): Bounds {
  const box = planTableBox(t);
  if (box.round) return { x: t.x - box.width / 2, y: t.y - box.height / 2, width: box.width, height: box.height };
  const angle = (t.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const width = box.width * cos + box.height * sin;
  const height = box.width * sin + box.height * cos;
  return { x: t.x - width / 2, y: t.y - height / 2, width, height };
}

/** Kutuların birleşimi (`padding` kadar genişletilmiş); liste boşsa `fallback`. */
export function unionBounds(boxes: readonly Bounds[], padding: number, fallback: Bounds): Bounds {
  if (boxes.length === 0) return fallback;
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: minX - padding, y: minY - padding, width: maxX - minX + padding * 2, height: maxY - minY + padding * 2 };
}

/** Standart 3B sahnede tuval pikselinin birim karşılığı: 50 px = 1 birim (~1 m). */
export const PLAN_PX_PER_UNIT = 50;

export type PlanToWorld = (x: number, y: number) => [number, number];

/** Tuval noktasını 3B zemine taşır: tuvalin merkezi (0,0) olur, eksenler çevrilmez (x → x, y → z). */
export function planToWorld(canvas: { width: number; height: number }, px: number = PLAN_PX_PER_UNIT): PlanToWorld {
  const halfWidth = canvas.width / px / 2;
  const halfDepth = canvas.height / px / 2;
  return (x, y) => [x / px - halfWidth, y / px - halfDepth];
}

/** Tuvaldeki saat yönü açının (derece) three.js Y ekseni dönüşü karşılığı (radyan): yukarıdan bakışta aynı yön. */
export function planRotationY(rotationDeg: number): number {
  return (-rotationDeg * Math.PI) / 180;
}

export type PlanTableWorld = { x: number; z: number; width: number; depth: number; rotationY: number };

/** Masanın 3B zemindeki yeri ve plandaki alanı (birim); 2B kutuyla birebir aynı merkez, boyut ve açı. */
export function planTableWorld(
  t: PlanTableShapeInput & { x: number; y: number; rotation: number },
  toWorld: PlanToWorld,
  px: number = PLAN_PX_PER_UNIT,
): PlanTableWorld {
  const box = planTableBox(t);
  const [x, z] = toWorld(t.x, t.y);
  return { x, z, width: box.width / px, depth: box.height / px, rotationY: planRotationY(t.rotation) };
}

export type PlanDecorWorld = { x: number; z: number; width: number; depth: number; rotationY: number };

/** Dekor öğesinin 3B zemindeki merkezi ve alanı (birim). */
export function planDecorWorld(e: RotatedRect, toWorld: PlanToWorld, px: number = PLAN_PX_PER_UNIT): PlanDecorWorld {
  const c = decorCenter(e);
  const [x, z] = toWorld(c.x, c.y);
  return { x, z, width: e.width / px, depth: e.height / px, rotationY: -c.angle };
}
