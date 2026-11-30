"use client";

import { ArrowDown, ArrowUp, ImageIcon, Minus, Square, Trash2, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { layerLabel, type InvitationLayer as VisualLayer } from "../schema";
import type { LayerDirection } from "../ui-state";

const LAYER_ICONS = {
  text: Type,
  image: ImageIcon,
  rect: Square,
  line: Minus,
} as const;

type Props = {
  layers: VisualLayer[];
  selectedId: string | null;
  canEdit: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, direction: LayerDirection) => void;
  onDelete: (id: string) => void;
};

/** Üstte en öndeki katman olacak şekilde ters sıralı liste; seçim, sıralama ve silme. */
export function LayerList({ layers, selectedId, canEdit, onSelect, onMove, onDelete }: Props) {
  if (layers.length === 0) {
    return <p className="text-xs text-muted-foreground">Henüz katman yok. Soldan metin, dikdörtgen veya görsel ekleyin.</p>;
  }

  const ordered = layers.map((layer, index) => ({ layer, index })).reverse();

  return (
    <ul className="max-h-[420px] space-y-1 overflow-y-auto">
      {ordered.map(({ layer, index }) => {
        const Icon = LAYER_ICONS[layer.type];
        const label = layerLabel(layer);
        const active = selectedId === layer.id;
        return (
          <li
            key={layer.id}
            className={`flex items-center gap-1 rounded-md border px-1 py-0.5 ${
              active ? "border-amber-400/40 bg-amber-400/10" : "border-transparent hover:bg-muted/60"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(layer.id)}
              aria-pressed={active}
              className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{label}</span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit || index === layers.length - 1}
              onClick={() => onMove(layer.id, "forward")}
              title="Öne getir"
              aria-label={`${label}: öne getir`}
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit || index === 0}
              onClick={() => onMove(layer.id, "backward")}
              title="Arkaya gönder"
              aria-label={`${label}: arkaya gönder`}
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit}
              onClick={() => onDelete(layer.id)}
              title="Katmanı sil"
              aria-label={`${label}: sil`}
            >
              <Trash2 className="size-4" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
