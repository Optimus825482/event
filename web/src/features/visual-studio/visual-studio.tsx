"use client";

import { Download, ImageIcon, Redo2, Save, Square, Type, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { saveVisualDesignAction } from "./actions";
import { LayerList } from "./components/layer-list";
import { MediaDialog, type MediaChoice } from "./components/media-dialog";
import { Properties } from "./components/properties";
import type { StudioCanvasHandle } from "./components/studio-canvas";
import {
  MAX_LAYERS,
  VISUAL_SIZES,
  type ImageLayer,
  type InvitationLayer as VisualLayer,
  type RectLayer,
  type TextLayer,
  type VisualDesign,
  type VisualKind,
} from "./schema";
import {
  centerImageBox,
  withLayerAdded,
  withLayerMoved,
  withLayerPatched,
  withLayerRemoved,
  type LayerDirection,
} from "./ui-state";

const StudioCanvas = dynamic(() => import("./components/studio-canvas"), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/60 text-sm text-muted-foreground"
      aria-busy="true"
    >
      Tuval yükleniyor…
    </div>
  ),
});

type Props = {
  eventId: string;
  eventName: string;
  kind: VisualKind;
  initialDesign: VisualDesign;
  canEdit: boolean;
  /** Kayıt hedefi başlangıcı: etkinlik galerisi ya da genel havuz. */
  initialTarget?: "event" | "general";
};

type Status = { ok: boolean; message: string } | null;

const MAX_HISTORY = 50;

function firstError(result: { message: string; fieldErrors?: Record<string, string[]> }): string {
  const field = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
  return field ? `${result.message}: ${field}` : result.message;
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

function downloadName(value: string, kind: VisualKind): string {
  const name = value.replace(/[\\/:*?"<>|]+/g, "-").trim().slice(0, 80) || "etkinlik";
  return `${name}-${kind}.png`;
}

/** Görsel tasarım stüdyosu: tür başına tuval, katman düzenleme, galeriye WebP kaydı ve PNG indirme. */
export function VisualStudio({ eventId, eventName, kind, initialDesign, canEdit, initialTarget = "event" }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [design, setDesign] = useState<VisualDesign>(initialDesign);
  const [history, setHistory] = useState<VisualDesign[]>([]);
  const [future, setFuture] = useState<VisualDesign[]>([]);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initialDesign));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [target, setTarget] = useState<"event" | "general">(initialTarget);
  const [status, setStatus] = useState<Status>(null);
  const [zoomPercent, setZoomPercent] = useState(100);
  const canvasApi = useRef<StudioCanvasHandle | null>(null);

  const size = VISUAL_SIZES[kind];
  const selected = design.layers.find((layer) => layer.id === selectedId) ?? null;
  const dirty = JSON.stringify(design) !== savedJson;
  /** Her güncellemede senkron tutulur: hızlı ardışık olaylarda bayat kapanışları önler. */
  const designRef = useRef(design);
  /** Sürükleme/yazma süren canlı düzenlemenin başlangıcı; geçmişe tek adım olarak yazılır. */
  const editBase = useRef<VisualDesign | null>(null);

  function pushHistory(...snapshots: VisualDesign[]) {
    setHistory((current) => [...current, ...snapshots].slice(-MAX_HISTORY));
  }

  /** Anlık değişiklik: geçmişe yazmadan günceller (tuş vuruşu, slider, renk). */
  function preview(update: (current: VisualDesign) => VisualDesign) {
    editBase.current ??= designRef.current;
    setStatus((current) => (current?.ok ? null : current));
    setDesign((current) => {
      const next = update(current);
      designRef.current = next;
      return next;
    });
  }

  /** Canlı düzenlemeyi (metin, slider, renk) tek geri al adımı olarak kapatır. */
  function commitEdit() {
    const base = editBase.current;
    editBase.current = null;
    if (!base || base === designRef.current) return;
    pushHistory(base);
    setFuture([]);
  }

  /** Tek seferlik değişiklik: geçmişe kaydeder. */
  function commit(update: (current: VisualDesign) => VisualDesign) {
    const base = designRef.current;
    const liveBase = editBase.current;
    editBase.current = null;
    const next = update(base);
    const snapshots = [...(liveBase && liveBase !== base ? [liveBase] : []), ...(next !== base ? [base] : [])];
    if (snapshots.length === 0) return;
    pushHistory(...snapshots);
    setFuture([]);
    setStatus((current) => (current?.ok ? null : current));
    if (next === base) return;
    setDesign(next);
    designRef.current = next;
  }

  function patchSelected(patch: Record<string, unknown>) {
    if (!selectedId) return;
    const id = selectedId;
    commit((current) => withLayerPatched(current, id, patch));
  }

  function previewSelected(patch: Record<string, unknown>) {
    if (!selectedId) return;
    const id = selectedId;
    preview((current) => withLayerPatched(current, id, patch));
  }

  function replaceLayer(layer: VisualLayer) {
    commit((current) => withLayerPatched(current, layer.id, layer as unknown as Record<string, unknown>));
  }

  function addLayer(layer: VisualLayer) {
    if (designRef.current.layers.length >= MAX_LAYERS) {
      setStatus({ ok: false, message: `En fazla ${MAX_LAYERS} katman eklenebilir.` });
      return;
    }
    commit((current) => withLayerAdded(current, layer));
    setSelectedId(layer.id);
    setStatus(null);
  }

  function addText() {
    const { width, height } = designRef.current.canvas;
    const layer: TextLayer = {
      id: crypto.randomUUID(),
      type: "text",
      content: "Yeni metin",
      x: Math.round(width * 0.1),
      y: Math.round(height * 0.42),
      width: Math.round(width * 0.8),
      fontSize: Math.max(20, Math.round(height * 0.06)),
      fontFamily: "Inter",
      fill: "#F9FAFB",
      align: "center",
      rotation: 0,
      opacity: 1,
    };
    addLayer(layer);
  }

  function addRect() {
    const { width, height } = designRef.current.canvas;
    const layer: RectLayer = {
      id: crypto.randomUUID(),
      type: "rect",
      x: Math.round(width * 0.1),
      y: Math.round(height * 0.4),
      width: Math.round(width * 0.8),
      height: Math.round(height * 0.2),
      fill: "#D4AF37",
      rotation: 0,
      opacity: 0.25,
    };
    addLayer(layer);
  }

  function addImage(choice: MediaChoice) {
    const box = centerImageBox(designRef.current.canvas, choice.width, choice.height);
    const layer: ImageLayer = {
      id: crypto.randomUUID(),
      type: "image",
      src: choice.path,
      ...box,
      rotation: 0,
      opacity: 1,
    };
    addLayer(layer);
    setMediaOpen(false);
  }

  function removeLayer(id: string) {
    commit((current) => withLayerRemoved(current, id));
    if (selectedId === id) setSelectedId(null);
  }

  function moveLayer(id: string, direction: LayerDirection) {
    commit((current) => withLayerMoved(current, id, direction));
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    editBase.current = null;
    setHistory((current) => current.slice(0, -1));
    setFuture((current) => [designRef.current, ...current]);
    setDesign(previous);
    designRef.current = previous;
    setSelectedId(null);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    editBase.current = null;
    setFuture((current) => current.slice(1));
    setHistory((current) => [...current, designRef.current]);
    setDesign(next);
    designRef.current = next;
    setSelectedId(null);
  }

  function downloadPng() {
    const dataUrl = canvasApi.current?.exportImage("image/png");
    if (!dataUrl) {
      setStatus({ ok: false, message: "PNG oluşturulamadı. Görsellerde CORS engeli olabilir." });
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = downloadName(eventName, kind);
    link.click();
  }

  async function save() {
    if (!canEdit || pending) return;
    const snapshot = designRef.current;
    const imageDataUrl = canvasApi.current?.exportImage("image/webp", 0.92);
    if (!imageDataUrl) {
      setStatus({ ok: false, message: "Tuval görüntüsü oluşturulamadı; tekrar deneyin." });
      return;
    }
    setPending(true);
    setStatus(null);
    try {
      const result = await saveVisualDesignAction({ eventId, kind, design: snapshot, imageDataUrl, target });
      if (!result.ok) {
        setStatus({ ok: false, message: firstError(result) });
        return;
      }
      setSavedJson(JSON.stringify(snapshot));
      const savedMessage = target === "general" ? "Tasarım genel havuza kaydedildi" : "Tasarım galeriye kaydedildi";
      setStatus({ ok: true, message: savedMessage });
      toast.success(savedMessage);
      router.refresh();
    } catch {
      setStatus({ ok: false, message: "Kaydetme sırasında beklenmeyen bir hata oluştu." });
    } finally {
      setPending(false);
    }
  }

  const handleScaleChange = useCallback((percent: number) => setZoomPercent(percent), []);

  // Delete/Backspace seçili katmanı siler, Escape seçimi bırakır; form alanlarında silme tetiklenmez.
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (event) => {
      if (event.key === "Escape") {
        setSelectedId(null);
        return;
      }
      if (!canEdit) return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId && !isTypingTarget(event.target)) {
        event.preventDefault();
        removeLayer(selectedId);
      }
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-amber-400/90">
            {size.label} · {size.width} × {size.height}
          </p>
          <h2 className="truncate text-lg font-semibold">{eventName} · Görsel stüdyosu</h2>
          <p className="text-xs text-muted-foreground">{size.hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Stüdyo araçları">
          <Button type="button" variant="outline" size="sm" onClick={undo} disabled={!canEdit || history.length === 0} title="Geri al" aria-label="Geri al">
            <Undo2 className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={redo} disabled={!canEdit || future.length === 0} title="Yinele" aria-label="Yinele">
            <Redo2 className="size-4" />
          </Button>
          <div className="mx-1 h-6 w-px bg-border" aria-hidden />
          <Button type="button" variant="outline" size="sm" onClick={() => canvasApi.current?.zoomOut()} title="Uzaklaştır" aria-label="Uzaklaştır">
            <ZoomOut className="size-4" />
          </Button>
          <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">{zoomPercent}%</span>
          <Button type="button" variant="outline" size="sm" onClick={() => canvasApi.current?.zoomIn()} title="Yakınlaştır" aria-label="Yakınlaştır">
            <ZoomIn className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => canvasApi.current?.fit()}>
            Sığdır
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => canvasApi.current?.actualSize()} aria-label="Gerçek boyut, yüzde yüz">
            %100
          </Button>
          <div className="mx-1 h-6 w-px bg-border" aria-hidden />
          <Button type="button" variant="outline" size="sm" onClick={downloadPng} title="PNG indir" aria-label="PNG indir">
            <Download className="size-4" />
            PNG indir
          </Button>
          {canEdit ? (
            <>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="sr-only">Kayıt hedefi</span>
                <select
                  value={target}
                  onChange={(event) => setTarget(event.target.value === "general" ? "general" : "event")}
                  aria-label="Kayıt hedefi"
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value="event">Etkinlik galerisi</option>
                  <option value="general">Genel havuz</option>
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                onClick={() => void save()}
                disabled={pending}
                className="bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                <Save className="size-4" />
                {pending ? "Kaydediliyor…" : "Galeriye kaydet"}
              </Button>
            </>
          ) : (
            <span className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">Görüntüleme modu</span>
          )}
        </div>
      </div>

      <p role={status?.ok === false ? "alert" : "status"} className="min-h-5 text-sm">
        {status ? <span className={status.ok ? "text-green-400" : "text-red-400"}>{status.message}</span> : null}
        {!status && dirty && canEdit ? <span className="text-amber-400">Kaydedilmemiş değişiklikler var.</span> : null}
      </p>

      <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)_300px]">
        <aside className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-3" aria-labelledby="visual-layers-heading">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-1">
            <Button type="button" variant="outline" size="sm" onClick={addText} disabled={!canEdit}>
              <Type className="size-4" /> Metin ekle
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addRect} disabled={!canEdit}>
              <Square className="size-4" /> Dikdörtgen ekle
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setMediaOpen(true)} disabled={!canEdit}>
              <ImageIcon className="size-4" /> Görsel ekle
            </Button>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id="visual-layers-heading" className="text-sm font-semibold">
                Katmanlar
              </h2>
              <span className="text-xs text-muted-foreground">
                {design.layers.length}/{MAX_LAYERS}
              </span>
            </div>
            <LayerList
              layers={design.layers}
              selectedId={selectedId}
              canEdit={canEdit}
              onSelect={setSelectedId}
              onMove={moveLayer}
              onDelete={removeLayer}
            />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="h-[520px] sm:h-[560px] xl:h-[calc(100vh-280px)] xl:min-h-[520px]">
            <StudioCanvas
              design={design}
              selectedId={selectedId}
              canEdit={canEdit}
              onSelect={setSelectedId}
              onChange={(_id, layer) => replaceLayer(layer)}
              onScaleChange={handleScaleChange}
              apiRef={canvasApi}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Tekerlek: yakınlaştır · Boşluk + sürükle veya orta tuş: kaydır · Çift tık: sığdır · Delete: katmanı sil
          </p>
        </div>

        <aside className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-3" aria-labelledby="visual-properties-heading">
          <h2 id="visual-properties-heading" className="text-sm font-semibold">
            Özellikler
          </h2>
          <Properties
            layer={selected}
            canEdit={canEdit}
            onPatch={patchSelected}
            onPreview={previewSelected}
            onCommitEdit={commitEdit}
          />
        </aside>
      </div>

      {canEdit && mediaOpen ? (
        <MediaDialog eventId={eventId} open onOpenChange={setMediaOpen} onPick={addImage} />
      ) : null}
    </div>
  );
}
