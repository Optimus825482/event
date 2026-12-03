import { decorBounds, planTableBox, type Bounds } from "../plan-geometry";

/**
 * Şablon önizlemesinin geometrisi (saf, tarayıcıdan bağımsız). Masa x/y değerleri MERKEZdir;
 * dekor öğelerinin x/y değerleri sol üst köşedir. Masa kutusu 2B plan, 3B sahne ve krokilerle
 * aynı kaynaktan (`plan-geometry`) gelir; tanınmayan ek alanlar yok sayılır.
 */

export type PreviewTableInput = {
  label: string;
  capacity: number;
  x: number;
  y: number;
  isLoca: boolean;
  isVip?: boolean;
  /** Kayıtlı çizim boyutu (px); yoksa kapasiteden türetilir (2B planla aynı kural). */
  size?: number | string | null;
  /** Derece, saat yönü (loca kabini için). */
  rotation?: number;
};

export type PreviewElementInput = {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  color?: string;
};

export type PreviewLayoutInput = {
  tables: readonly PreviewTableInput[];
  decor: { width: number; height: number; elements: readonly PreviewElementInput[]; lines?: readonly PreviewLine[] };
};

/** Ayırıcı çizgi (kayıtlı biçimle aynı alanlar). */
export type PreviewLine = { id: string; x1: number; y1: number; x2: number; y2: number; color: string; width: number };

export type PreviewTableKind = "standard" | "vip" | "loca";

export type PreviewTable = {
  key: string;
  label: string;
  kind: PreviewTableKind;
  /** Merkez. */
  cx: number;
  cy: number;
  /** Yuvarlak masada yarıçap; locada yarı genişlik. */
  rx: number;
  /** Locada yarı yükseklik (yuvarlak masada `rx` ile aynı). */
  ry: number;
  /** Derece, saat yönü; yalnızca loca için anlamlıdır. */
  rotation: number;
};

export type PreviewElement = {
  key: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  color: string | null;
};

export type TemplatePreviewModel = {
  viewBox: { x: number; y: number; width: number; height: number };
  /** Salon tuvali (0,0 sol üst); çizim bu dikdörtgenin üzerine yapılır. */
  canvas: { width: number; height: number };
  tables: PreviewTable[];
  elements: PreviewElement[];
  lines: PreviewLine[];
  /** Masa ve dekor yok. */
  empty: boolean;
};

const PADDING = 40;

function finite(n: number, fallback: number): number {
  return Number.isFinite(n) ? n : fallback;
}

export function buildTemplatePreview(layout: PreviewLayoutInput): TemplatePreviewModel {
  const tables: PreviewTable[] = layout.tables.map((t, index) => {
    const kind: PreviewTableKind = t.isLoca ? "loca" : t.isVip === true ? "vip" : "standard";
    // Kayıtlı `size` varsa o, yoksa kapasiteden türetilen boyut (2B planla aynı); şablonda masa şekli yoktur, yuvarlak çizilir.
    const box = planTableBox({
      shape: "round",
      capacity: t.capacity,
      isLoca: t.isLoca,
      size: typeof t.size === "number" ? t.size : null,
    });
    return {
      key: `t${index}`,
      label: t.label,
      kind,
      cx: finite(t.x, 0),
      cy: finite(t.y, 0),
      rx: box.width / 2,
      ry: box.height / 2,
      rotation: kind === "loca" ? finite(t.rotation ?? 0, 0) : 0,
    };
  });
  const elements: PreviewElement[] = layout.decor.elements.map((e, index) => ({
    key: `e${index}`,
    kind: e.kind,
    x: finite(e.x, 0),
    y: finite(e.y, 0),
    width: Math.max(1, finite(e.width, 1)),
    height: Math.max(1, finite(e.height, 1)),
    rotation: finite(e.rotation, 0),
    label: e.label,
    color: e.color ?? null,
  }));

  // Tuval her zaman görünür; taşan öğeler (döndürülmüşler dahil) görünümü genişletir.
  const canvas = { width: Math.max(1, layout.decor.width), height: Math.max(1, layout.decor.height) };
  const boxes: Bounds[] = [{ x: 0, y: 0, width: canvas.width, height: canvas.height }];
  for (const t of tables) {
    const w = t.rx * 2;
    const h = t.ry * 2;
    const angle = (t.rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const bw = w * cos + h * sin;
    const bh = w * sin + h * cos;
    boxes.push({ x: t.cx - bw / 2, y: t.cy - bh / 2, width: bw, height: bh });
  }
  for (const e of elements) boxes.push(decorBounds(e));
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));

  return {
    viewBox: {
      x: minX - PADDING,
      y: minY - PADDING,
      width: maxX - minX + PADDING * 2,
      height: maxY - minY + PADDING * 2,
    },
    canvas,
    tables,
    elements,
    lines: [...(layout.decor.lines ?? [])],
    empty: tables.length === 0 && elements.length === 0 && (layout.decor.lines?.length ?? 0) === 0,
  };
}
