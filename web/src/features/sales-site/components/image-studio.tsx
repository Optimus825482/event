"use client";

import { ActionButton } from "@/components/ui/actions";
import { RotateCcw, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { enhanceSiteImageAction } from "../actions";
import type { ImageSlot } from "../image-status";

type Rotation = 0 | 90 | 180 | 270;

type StudioState = {
  brightness: number;
  saturation: number;
  contrast: number;
  sharpen: number;
  rotate: Rotation;
};

const DEFAULTS: StudioState = { brightness: 100, saturation: 100, contrast: 100, sharpen: 100, rotate: 0 };
const SLIDER_MIN = 50;
const SLIDER_MAX = 150;

function turnRight(rotation: Rotation): Rotation {
  return ((rotation + 90) % 360) as Rotation;
}

function turnLeft(rotation: Rotation): Rotation {
  return ((rotation + 270) % 360) as Rotation;
}

function SliderRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs tabular-nums text-muted-foreground">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={SLIDER_MIN}
        max={SLIDER_MAX}
        step={1}
        value={value}
        className="w-full accent-foreground"
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </div>
  );
}

/**
 * Kayıtlı görseli parlaklık/doygunluk/kontrast ile önizler, döndürür; keskinlik CSS ile
 * gösterilemediğinden yalnızca kayıtta uygulanır. Kaydet yeni bir WebP üretir.
 */
export function ImageStudio({
  eventId,
  slot,
  label,
  path,
  disabled = false,
}: {
  eventId: string;
  slot: ImageSlot;
  label: string;
  path: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<StudioState>(DEFAULTS);
  const [error, setError] = useState<string | null>(null);
  const noteId = `${useId()}-note`;

  function onOpenChange(next: boolean) {
    setOpen(next);
    // Esc/backdrop ile kapatmak yarım kalan ayarları silmez; taslak bir sonraki açılışta korunur.
    if (next) setError(null);
  }

  function update<K extends keyof StudioState>(key: K, value: StudioState[K]) {
    setState((prev) => ({ ...prev, [key]: value }));
  }

  function onReset() {
    setState(DEFAULTS);
    setError(null);
  }

  function onSave() {
    setError(null);
    startTransition(async () => {
      const result = await enhanceSiteImageAction({
        eventId,
        slot,
        expectedPath: path,
        params: {
          brightness: state.brightness,
          saturation: state.saturation,
          contrast: state.contrast,
          sharpen: state.sharpen,
          rotate: state.rotate,
        },
      });
      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(`${label} düzenlendi`);
      // Kayıt görsele işlendi; önizleme aynı ayarları ikinci kez uygulamasın.
      setState(DEFAULTS);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <ActionButton action="edit" size="sm" disabled={disabled} />
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{label} düzenle</DialogTitle>
          <DialogDescription>
            Döndürme ve renk ayarları yalnızca Kaydet&apos;e bastığınızda kalıcı olur; kapatınca taslak korunur.
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-4">
          {/* Kare kutu: 90/270 döndürmede görselin sığan kutusu da kare kalır, kırpılma olmaz. */}
          <div className="mx-auto flex aspect-square w-full max-w-80 items-center justify-center overflow-hidden rounded-md border bg-muted/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/uploads/${path}`}
              alt={`${label} önizleme`}
              className="max-h-full max-w-full object-contain"
              style={{
                filter: `brightness(${state.brightness}%) saturate(${state.saturation}%) contrast(${state.contrast}%)`,
                transform: `rotate(${state.rotate}deg)`,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => update("rotate", turnLeft(state.rotate))}
              disabled={pending}
            >
              <RotateCcw aria-hidden className="size-4" />
              Sola döndür
            </Button>
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => update("rotate", turnRight(state.rotate))}
              disabled={pending}
            >
              <RotateCw aria-hidden className="size-4" />
              Sağa döndür
            </Button>
            <span className="text-xs text-muted-foreground">{state.rotate}°</span>
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <SliderRow label="Parlaklık" value={state.brightness} onChange={(v) => update("brightness", v)} />
            <SliderRow label="Kontrast" value={state.contrast} onChange={(v) => update("contrast", v)} />
            <SliderRow label="Doygunluk" value={state.saturation} onChange={(v) => update("saturation", v)} />
            <SliderRow label="Keskinlik" value={state.sharpen} onChange={(v) => update("sharpen", v)} />
          </div>
          <p id={noteId} className="text-xs text-muted-foreground">
            Değerler 50-150 arasındadır; 100 değişmez. Keskinlik tarayıcı önizlemesinde gösterilmez, kayıtta uygulanır.
          </p>
        </div>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <ActionButton action="undo" onClick={onReset} disabled={pending}>
            Sıfırla
          </ActionButton>
          <Button type="button" onClick={onSave} disabled={pending} aria-describedby={noteId}>
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
