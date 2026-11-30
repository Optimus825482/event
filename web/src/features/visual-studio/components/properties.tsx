"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SELECT_CLASS } from "@/features/users/components/field";
import {
  MAX_DIMENSION,
  MAX_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_FONT_SIZE,
  STUDIO_FONTS,
  type InvitationLayer as VisualLayer,
} from "../schema";
import { clamp } from "../ui-state";

const HEX = /^#[0-9a-fA-F]{6}$/;
const POSITION_MIN = -5000;
const POSITION_MAX = 5000;
const ROTATION_MIN = -360;
const ROTATION_MAX = 360;

type Patch = Record<string, unknown>;

type Props = {
  layer: VisualLayer | null;
  canEdit: boolean;
  /** Tek seferlik değişiklik; geçmişe bir adım olarak yazılır. */
  onPatch: (patch: Patch) => void;
  /** Canlı önizleme (yazma, renk seçimi); geçmiş `onCommitEdit` ile kapanır. */
  onPreview: (patch: Patch) => void;
  onCommitEdit: () => void;
};

type NumberFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  integer?: boolean;
  disabled: boolean;
  onCommit: (value: number) => void;
};

/** Sayı alanı; yazarken serbest, `onBlur`/Enter'da sınırlar içine kırpılır. */
function NumberField({ label, value, min, max, integer = true, disabled, onCommit }: NumberFieldProps) {
  // Düzenleme sürerken yerel taslak; dışarıdan gelen değer değişince alan kendiliğinden güncellenir.
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    const parsed = Number.parseFloat((draft ?? String(value)).replace(",", "."));
    const next = Number.isFinite(parsed) ? clamp(integer ? Math.round(parsed) : parsed, min, max) : value;
    setDraft(null);
    if (next !== value) onCommit(next);
  }

  return (
    <label className="block space-y-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={integer ? 1 : 0.1}
        value={draft ?? String(value)}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
          }
        }}
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  disabled,
  onPreview,
  onCommitEdit,
}: {
  label: string;
  value: string | undefined;
  disabled: boolean;
  onPreview: (value: string) => void;
  onCommitEdit: () => void;
}) {
  return (
    <label className="block space-y-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="color"
        aria-label={label}
        disabled={disabled}
        className="h-9 w-full rounded-md border border-input bg-transparent p-1"
        value={value && HEX.test(value) ? value : "#000000"}
        onChange={(event) => onPreview(event.target.value)}
        onBlur={onCommitEdit}
      />
    </label>
  );
}

/** Seçili katmanın özellikleri; düzenleme kapalıyken alanlar salt-okunur kalır. */
export function Properties({ layer, canEdit, onPatch, onPreview, onCommitEdit }: Props) {
  if (!layer) {
    return <p className="text-sm text-muted-foreground">Düzenlemek için tuvalden veya katman listesinden bir öğe seçin.</p>;
  }

  const disabled = !canEdit;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Konum ve boyut</h3>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" value={layer.x} min={POSITION_MIN} max={POSITION_MAX} disabled={disabled} onCommit={(x) => onPatch({ x })} />
          <NumberField label="Y" value={layer.y} min={POSITION_MIN} max={POSITION_MAX} disabled={disabled} onCommit={(y) => onPatch({ y })} />
          <NumberField
            label="Genişlik"
            value={layer.width}
            min={1}
            max={MAX_DIMENSION}
            disabled={disabled}
            onCommit={(width) => onPatch({ width })}
          />
          {layer.type === "image" || layer.type === "rect" ? (
            <NumberField
              label="Yükseklik"
              value={layer.height}
              min={1}
              max={MAX_DIMENSION}
              disabled={disabled}
              onCommit={(height) => onPatch({ height })}
            />
          ) : null}
          <NumberField
            label="Döndürme"
            value={layer.rotation}
            min={ROTATION_MIN}
            max={ROTATION_MAX}
            disabled={disabled}
            onCommit={(rotation) => onPatch({ rotation })}
          />
        </div>
        <label className="mt-3 block space-y-1 text-xs">
          <span className="text-muted-foreground">Opaklık: {Math.round(layer.opacity * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={layer.opacity}
            disabled={disabled}
            aria-label="Opaklık"
            className="w-full accent-amber-400"
            onChange={(event) => onPreview({ opacity: event.target.valueAsNumber })}
            onPointerUp={onCommitEdit}
            onKeyUp={onCommitEdit}
            onBlur={onCommitEdit}
          />
        </label>
      </div>

      {layer.type === "text" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Metin</h3>
          <label className="block space-y-1 text-xs">
            <span className="text-muted-foreground">İçerik</span>
            <Textarea
              value={layer.content}
              maxLength={MAX_TEXT_LENGTH}
              rows={3}
              disabled={disabled}
              onChange={(event) => onPreview({ content: event.target.value })}
              onBlur={onCommitEdit}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1 text-xs">
              <span className="text-muted-foreground">Yazı tipi</span>
              <select
                className={SELECT_CLASS}
                value={layer.fontFamily}
                disabled={disabled}
                onChange={(event) => onPatch({ fontFamily: event.target.value })}
              >
                {STUDIO_FONTS.map((font) => (
                  <option key={font} value={font}>
                    {font}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label="Punto"
              value={layer.fontSize}
              min={MIN_FONT_SIZE}
              max={MAX_FONT_SIZE}
              disabled={disabled}
              onCommit={(fontSize) => onPatch({ fontSize })}
            />
            <label className="block space-y-1 text-xs">
              <span className="text-muted-foreground">Hizalama</span>
              <select
                className={SELECT_CLASS}
                value={layer.align}
                disabled={disabled}
                onChange={(event) => onPatch({ align: event.target.value })}
              >
                <option value="left">Sol</option>
                <option value="center">Orta</option>
                <option value="right">Sağ</option>
              </select>
            </label>
            <ColorField
              label="Renk"
              value={layer.fill}
              disabled={disabled}
              onPreview={(fill) => onPreview({ fill })}
              onCommitEdit={onCommitEdit}
            />
          </div>
        </div>
      ) : null}

      {layer.type === "rect" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dikdörtgen</h3>
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label="Dolgu"
              value={layer.fill}
              disabled={disabled}
              onPreview={(fill) => onPreview({ fill })}
              onCommitEdit={onCommitEdit}
            />
            <ColorField
              label="Kenarlık"
              value={layer.stroke ?? "#000000"}
              disabled={disabled}
              onPreview={(stroke) => onPreview({ stroke })}
              onCommitEdit={onCommitEdit}
            />
            <NumberField
              label="Kenarlık kalınlığı"
              value={layer.strokeWidth ?? 0}
              min={0}
              max={100}
              disabled={disabled}
              onCommit={(strokeWidth) => onPatch({ strokeWidth })}
            />
            <NumberField
              label="Köşe yarıçapı"
              value={layer.cornerRadius ?? 0}
              min={0}
              max={1000}
              disabled={disabled}
              onCommit={(cornerRadius) => onPatch({ cornerRadius })}
            />
          </div>
        </div>
      ) : null}

      {layer.type === "line" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Çizgi</h3>
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label="Renk"
              value={layer.stroke}
              disabled={disabled}
              onPreview={(stroke) => onPreview({ stroke })}
              onCommitEdit={onCommitEdit}
            />
            <NumberField
              label="Kalınlık"
              value={layer.strokeWidth}
              min={1}
              max={100}
              disabled={disabled}
              onCommit={(strokeWidth) => onPatch({ strokeWidth })}
            />
          </div>
        </div>
      ) : null}

      {layer.type === "image" ? (
        <div className="space-y-3 border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Görsel</h3>
          <label className="block space-y-1 text-xs">
            <span className="text-muted-foreground">Kaynak</span>
            <Input value={layer.src} readOnly disabled className="text-muted-foreground" />
          </label>
          <p className="text-xs text-muted-foreground">Yeni görsel eklemek için soldaki “Görsel ekle” düğmesini kullanın.</p>
        </div>
      ) : null}
    </div>
  );
}
