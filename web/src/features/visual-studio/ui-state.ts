import { MAX_LAYERS, type InvitationLayer as VisualLayer, type VisualDesign } from "./schema";

/** Katman listesinde sıra değişim yönü: `forward` = öne (dizinin sonuna), `backward` = arkaya. */
export type LayerDirection = "forward" | "backward";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Sınır aşılırsa aynı tasarımı döndürür; çağıran taraf "eklendi mi" ayrımını referansla yapar. */
export function withLayerAdded(design: VisualDesign, layer: VisualLayer): VisualDesign {
  if (design.layers.length >= MAX_LAYERS) return design;
  return { ...design, layers: [...design.layers, layer] };
}

export function withLayerRemoved(design: VisualDesign, id: string): VisualDesign {
  const layers = design.layers.filter((layer) => layer.id !== id);
  return layers.length === design.layers.length ? design : { ...design, layers };
}

export function withLayerMoved(design: VisualDesign, id: string, direction: LayerDirection): VisualDesign {
  const index = design.layers.findIndex((layer) => layer.id === id);
  if (index < 0) return design;
  const target = direction === "forward" ? index + 1 : index - 1;
  if (target < 0 || target >= design.layers.length) return design;
  const layers = [...design.layers];
  const [layer] = layers.splice(index, 1);
  if (!layer) return design;
  layers.splice(target, 0, layer);
  return { ...design, layers };
}

export function withLayerPatched(design: VisualDesign, id: string, patch: Record<string, unknown>): VisualDesign {
  let changed = false;
  const layers = design.layers.map((layer) => {
    if (layer.id !== id) return layer;
    const next = { ...layer, ...patch } as VisualLayer;
    const record = layer as Record<string, unknown>;
    const same = Object.keys(patch).every((key) => record[key] === (next as Record<string, unknown>)[key]);
    if (same) return layer;
    changed = true;
    return next;
  });
  return changed ? { ...design, layers } : design;
}

/** Galeriden seçilen görseli tuvalin ortasına, en-boy oranını koruyarak yerleştirir. */
export function centerImageBox(
  canvas: { width: number; height: number },
  mediaWidth: number | null,
  mediaHeight: number | null,
): { x: number; y: number; width: number; height: number } {
  const width = canvas.width * 0.6;
  const ratio = mediaWidth && mediaHeight && mediaWidth > 0 && mediaHeight > 0 ? mediaHeight / mediaWidth : 0.6;
  const height = width * ratio;
  const fit = Math.min(1, (canvas.width * 0.9) / width, (canvas.height * 0.9) / height);
  const finalWidth = Math.round(width * fit);
  const finalHeight = Math.round(height * fit);
  return {
    x: Math.round((canvas.width - finalWidth) / 2),
    y: Math.round((canvas.height - finalHeight) / 2),
    width: finalWidth,
    height: finalHeight,
  };
}
