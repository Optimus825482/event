// Salon krokisi: ısı haritasının SVG çizimi için plan verisini (masa, dekor, çizgi) çizim öğelerine çeviren saf dönüşüm.
// Masa kutusu ve dekor geometrisi uygulamanın 2B planı ve 3B sahnesiyle aynı kaynaktan (`venue/plan-geometry`) gelir.
import { decorBounds, planTableBox, tableBounds, unionBounds, type Bounds } from "@/features/venue/plan-geometry";
import type { DecorKind, TableShape } from "@/features/venue/schemas";

export const SKETCH_PADDING = 24;
/** Bu puntonun altında yazı okunmaz; etiket çizilmez (değer ipucunda ve tabloda kalır). */
const MIN_FONT = 6;
/** Ortalama harf genişliği / punto (yarı kalın, rakam ağırlıklı etiketler için). */
const GLYPH_RATIO = 0.6;

export type SketchTableInput = {
  tableId: string;
  label: string;
  floor: number;
  x: number;
  y: number;
  rotation: number;
  shape: TableShape;
  isLoca: boolean;
  capacity: number;
  size?: number | null;
};

export type SketchDecorInput = {
  id: string;
  kind: DecorKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  floor: number;
};

export type SketchLineInput = { id: string; x1: number; y1: number; x2: number; y2: number; color: string; width: number; floor: number };

export type SketchTable = {
  id: string;
  label: string;
  /** Merkez. */
  x: number;
  y: number;
  rotation: number;
  width: number;
  height: number;
  round: boolean;
  isLoca: boolean;
  /** Etiket puntosu; sığmıyorsa `null`. */
  labelSize: number | null;
  /** Etiketin altına ölçüt değeri de sığıyor mu. */
  showValue: boolean;
};

export type SketchArea = {
  id: string;
  kind: DecorKind;
  /** Sol üst köşe; dönüş bu köşe çevresindedir. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: { text: string; size: number; vertical: boolean } | null;
};

export type PlanSketch = {
  viewBox: Bounds;
  /** Tuvalin (salonun) tamamı; zemin olarak çizilir. */
  hall: Bounds;
  areas: SketchArea[];
  lines: SketchLineInput[];
  tables: SketchTable[];
};

/** Metnin `width`×`height` kutuya sığan en büyük puntosu (`max` ile sınırlı); okunmayacak kadar küçükse `null`. */
export function fitFontSize(text: string, width: number, height: number, max: number): number | null {
  const length = Math.max(1, [...text].length);
  const size = Math.min(max, height, width / (length * GLYPH_RATIO));
  return size >= MIN_FONT ? Math.round(size * 10) / 10 : null;
}

/** Çizim sırası: önce geniş alanlar, sonra sahne/podyum/bar, duvar ve en üstte serbest metin. */
const KIND_ORDER: Record<DecorKind, number> = { area: 0, stage: 1, catwalk: 1, bar: 1, wall: 2, label: 3 };

function sketchArea(item: SketchDecorInput): SketchArea {
  const base = { id: item.id, kind: item.kind, x: item.x, y: item.y, width: item.width, height: item.height, rotation: item.rotation };
  if (!item.label || item.kind === "wall") return { ...base, label: null };
  // Dar ve uzun öğede (podyum, yan duvar boyu bar) yazı uzun kenar boyunca döner.
  const vertical = item.height > item.width * 1.4;
  const along = vertical ? item.height : item.width;
  const across = vertical ? item.width : item.height;
  const size = fitFontSize(item.label, along - 8, across * 0.55, item.kind === "label" ? 18 : 15);
  return { ...base, label: size === null ? null : { text: item.label, size, vertical } };
}

function sketchTable(table: SketchTableInput): SketchTable {
  const box = planTableBox(table);
  // Yuvarlak masada yazı dairenin içine sığmalı: kullanılabilir genişlik çapın ~%80'i.
  const usable = (box.round ? box.width * 0.8 : box.width) - 4;
  const twoLine = fitFontSize(table.label, usable, box.height * 0.3, 12);
  const showValue = twoLine !== null && box.height >= 30;
  return {
    id: table.tableId,
    label: table.label,
    x: table.x,
    y: table.y,
    rotation: table.rotation,
    width: box.width,
    height: box.height,
    round: box.round,
    isLoca: table.isLoca,
    labelSize: showValue ? twoLine : fitFontSize(table.label, usable, box.height * 0.5, 12),
    showValue,
  };
}

/**
 * Seçili katın krokisi. Görünüm kutusu tuvalin tamamı değil, o kattaki içeriğin (dönüşler dahil gerçek sınır
 * kutularının) çevresidir; böylece dar ekranda masalar büyük kalır. İçerik yoksa tuvalin tamamı gösterilir.
 */
export function buildPlanSketch(
  plan: {
    canvas: { width: number; height: number };
    tables: readonly SketchTableInput[];
    decor: readonly SketchDecorInput[];
    lines?: readonly SketchLineInput[] | undefined;
  },
  floor: number,
): PlanSketch {
  const hall: Bounds = { x: 0, y: 0, width: plan.canvas.width, height: plan.canvas.height };
  const tables = plan.tables.filter((table) => table.floor === floor);
  const decor = plan.decor.filter((item) => item.floor === floor);
  const lines = (plan.lines ?? []).filter((line) => line.floor === floor);
  const boxes: Bounds[] = [
    ...tables.map((table) => tableBounds(table)),
    ...decor.map((item) => decorBounds(item)),
    ...lines.map((line) => ({
      x: Math.min(line.x1, line.x2),
      y: Math.min(line.y1, line.y2),
      width: Math.abs(line.x2 - line.x1),
      height: Math.abs(line.y2 - line.y1),
    })),
  ];
  return {
    viewBox: unionBounds(boxes, SKETCH_PADDING, hall),
    hall,
    areas: decor.map(sketchArea).sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]),
    lines,
    tables: tables.map(sketchTable),
  };
}
