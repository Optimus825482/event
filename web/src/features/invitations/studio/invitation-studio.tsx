"use client";

import type Konva from "konva";
import {
  ArrowDown,
  ArrowUp,
  Download,
  ImageIcon,
  Minus,
  Redo2,
  Save,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { SELECT_CLASS } from "@/features/users/components/field";
import { saveInvitationDesignAction } from "../actions";
import { ImagePanel } from "../components/editor/image-panel";
import {
  MAX_FONT_SIZE,
  MAX_LAYERS,
  MAX_TEXT_LENGTH,
  MIN_FONT_SIZE,
  STUDIO_FONTS,
  imageSrcUrl,
  layerLabel,
  type InvitationDesign,
  type InvitationLayer,
  type LineLayer,
  type RectLayer,
  type TextLayer,
} from "./schema";

const StudioCanvas = dynamic(() => import("./studio-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900/60 text-sm text-slate-400" aria-busy="true">
      Tuval yükleniyor…
    </div>
  ),
});

export type StudioImage = { label: string; src: string };

type Props = {
  eventId: string;
  eventName: string;
  initial: InvitationDesign;
  images: StudioImage[];
};

type Status = { ok: boolean; message: string } | null;

const MAX_HISTORY = 50;
const HEX = /^#[0-9a-fA-F]{6}$/;
const IMAGE_URL = /^https?:\/\/[^\s"'<>]+$/;

const LAYER_ICONS = {
  text: Type,
  image: ImageIcon,
  rect: Square,
  line: Minus,
} as const;

function firstError(res: { message: string; fieldErrors?: Record<string, string[]> }): string {
  const field = res.fieldErrors ? Object.values(res.fieldErrors)[0]?.[0] : undefined;
  return field ? `${res.message}: ${field}` : res.message;
}

/** Konva tabanlı davetiye tasarım stüdyosu: katmanlar, tuval, özellikler, PNG ve kayıt. */
export function InvitationStudio({ eventId, eventName, initial, images }: Props) {
  const router = useRouter();
  const [design, setDesign] = useState(initial);
  const [history, setHistory] = useState<InvitationDesign[]>([]);
  const [future, setFuture] = useState<InvitationDesign[]>([]);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [imageOptions, setImageOptions] = useState<StudioImage[]>(images);
  const [uploaded, setUploaded] = useState<string[]>(images.filter((i) => i.src.startsWith("invitation/")).map((i) => i.src));
  const [imageUrl, setImageUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const stageRef = useRef<Konva.Stage>(null);

  const selected = design.layers.find((layer) => layer.id === selectedId) ?? null;
  const dirty = JSON.stringify(design) !== savedJson;

  function commit(next: InvitationDesign) {
    setHistory((current) => [...current.slice(-(MAX_HISTORY - 1)), design]);
    setFuture([]);
    setDesign(next);
  }

  function replaceSelected(layer: InvitationLayer) {
    commit({ ...design, layers: design.layers.map((item) => (item.id === layer.id ? layer : item)) });
  }

  function patchSelected(patch: Record<string, unknown>) {
    if (!selected) return;
    replaceSelected({ ...selected, ...patch } as InvitationLayer);
  }

  function addLayer(layer: InvitationLayer) {
    if (design.layers.length >= MAX_LAYERS) {
      setStatus({ ok: false, message: `En fazla ${MAX_LAYERS} katman eklenebilir.` });
      return;
    }
    const next = { ...design, layers: [...design.layers, layer] };
    commit(next);
    setSelectedId(layer.id);
    setStatus(null);
  }

  function addText() {
    const layer: TextLayer = {
      id: crypto.randomUUID(),
      type: "text",
      content: "Yeni metin",
      x: 60,
      y: Math.round(design.canvas.height / 2 - 40),
      width: design.canvas.width - 120,
      fontSize: 40,
      fontFamily: "Inter",
      fill: "#0F172A",
      align: "center",
      rotation: 0,
      opacity: 1,
    };
    addLayer(layer);
  }

  function addRect() {
    const layer: RectLayer = {
      id: crypto.randomUUID(),
      type: "rect",
      x: 80,
      y: Math.round(design.canvas.height / 2 - 100),
      width: design.canvas.width - 160,
      height: 200,
      fill: "#0EA5E9",
      rotation: 0,
      opacity: 0.25,
    };
    addLayer(layer);
  }

  function addLine() {
    const layer: LineLayer = {
      id: crypto.randomUUID(),
      type: "line",
      x: 100,
      y: Math.round(design.canvas.height / 2),
      width: design.canvas.width - 200,
      stroke: "#0F172A",
      strokeWidth: 4,
      rotation: 0,
      opacity: 1,
    };
    addLayer(layer);
  }

  function addImage(src: string) {
    const clean = src.trim();
    if (!clean) return;
    if (!IMAGE_URL.test(clean) && !/^(event|artist|invitation|logo)\//.test(clean)) {
      setStatus({ ok: false, message: "Geçerli bir görsel yolu veya http(s) adresi girin." });
      return;
    }
    const width = Math.round(design.canvas.width * 0.6);
    const height = Math.round(design.canvas.height * 0.35);
    addLayer({
      id: crypto.randomUUID(),
      type: "image",
      src: clean,
      x: Math.round((design.canvas.width - width) / 2),
      y: Math.round((design.canvas.height - height) / 2),
      width,
      height,
      rotation: 0,
      opacity: 1,
    });
    setImageUrl("");
  }

  function removeSelected() {
    if (!selectedId) return;
    commit({ ...design, layers: design.layers.filter((layer) => layer.id !== selectedId) });
    setSelectedId(null);
  }

  function moveLayer(direction: "front" | "back") {
    if (!selectedId) return;
    const layers = [...design.layers];
    const index = layers.findIndex((layer) => layer.id === selectedId);
    if (index < 0) return;
    const [layer] = layers.splice(index, 1);
    if (!layer) return;
    if (direction === "front") layers.push(layer);
    else layers.unshift(layer);
    commit({ ...design, layers });
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((current) => current.slice(0, -1));
    setFuture((current) => [design, ...current]);
    setDesign(previous);
    setSelectedId(null);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture((current) => current.slice(1));
    setHistory((current) => [...current, design]);
    setDesign(next);
    setSelectedId(null);
  }

  function downloadPng() {
    const stage = stageRef.current;
    if (!stage) return;
    const previous = { width: stage.width(), height: stage.height(), scaleX: stage.scaleX(), scaleY: stage.scaleY() };
    try {
      stage.width(design.canvas.width);
      stage.height(design.canvas.height);
      stage.scale({ x: 1, y: 1 });
      stage.batchDraw();
      const dataUrl = stage.toDataURL({ pixelRatio: 2 });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `davetiye-${eventId}.png`;
      link.click();
    } catch {
      setStatus({ ok: false, message: "PNG oluşturulamadı. Harici görsellerde CORS engeli olabilir." });
    } finally {
      stage.width(previous.width);
      stage.height(previous.height);
      stage.scale({ x: previous.scaleX, y: previous.scaleY });
      stage.batchDraw();
    }
  }

  async function save() {
    setPending(true);
    setStatus(null);
    const res = await saveInvitationDesignAction({ eventId, design });
    setPending(false);
    if (!res.ok) {
      setStatus({ ok: false, message: firstError(res) });
      return;
    }
    setSavedJson(JSON.stringify(design));
    setStatus({ ok: true, message: "Tasarım kaydedildi." });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/events/${eventId}/invitation`} className="text-sm text-muted-foreground hover:underline">
            Davetiye sayfası
          </Link>
          <h2 className="truncate text-lg font-semibold">{eventName} · Tasarım stüdyosu</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={undo} disabled={history.length === 0} title="Geri al" aria-label="Geri al">
            <Undo2 className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={redo} disabled={future.length === 0} title="İleri al" aria-label="İleri al">
            <Redo2 className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={removeSelected} disabled={!selected} title="Katmanı sil" aria-label="Katmanı sil">
            <Trash2 className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => moveLayer("front")} disabled={!selected} title="Öne getir" aria-label="Öne getir">
            <ArrowUp className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => moveLayer("back")} disabled={!selected} title="Arkaya gönder" aria-label="Arkaya gönder">
            <ArrowDown className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={downloadPng} title="PNG indir" aria-label="PNG indir">
            <Download className="size-4" />
          </Button>
          <Button type="button" size="sm" onClick={() => void save()} disabled={pending} className="bg-blue-600 text-white hover:bg-blue-700">
            <Save className="size-4" />
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </div>
      </div>

      <p role={status?.ok === false ? "alert" : "status"} className="min-h-5 text-sm">
        {status ? <span className={status.ok ? "text-green-400" : "text-red-400"}>{status.message}</span> : null}
        {!status && dirty ? <span className="text-amber-400">Kaydedilmemiş değişiklikler var.</span> : null}
      </p>

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_300px]">
        <aside className="min-w-0 space-y-3 rounded-xl border border-slate-700 bg-slate-800/50 p-3">
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="outline" size="sm" onClick={addText}>
              <Type className="size-4" /> Metin
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addRect}>
              <Square className="size-4" /> Dekor
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={addLine}>
              <Minus className="size-4" /> Çizgi
            </Button>
          </div>

          <Tabs defaultValue="layers">
            <TabsList>
              <TabsTrigger value="layers">Katmanlar</TabsTrigger>
              <TabsTrigger value="images">Görseller</TabsTrigger>
            </TabsList>
            <TabsContent value="layers" className="pt-2">
              <ul className="max-h-[420px] space-y-1 overflow-y-auto">
                {[...design.layers].reverse().map((layer) => {
                  const Icon = LAYER_ICONS[layer.type];
                  return (
                    <li key={layer.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(layer.id)}
                        aria-pressed={selectedId === layer.id}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-700/60 aria-pressed:bg-slate-700"
                      >
                        <Icon className="size-4 shrink-0 text-slate-400" />
                        <span className="min-w-0 flex-1 truncate">{layerLabel(layer)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {design.layers.length === 0 ? <p className="text-xs text-muted-foreground">Henüz katman yok.</p> : null}
            </TabsContent>
            <TabsContent value="images" className="space-y-3 pt-2">
              <div className="flex gap-1">
                <Input
                  aria-label="Görsel URL"
                  placeholder="https://…"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addImage(imageUrl);
                    }
                  }}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => addImage(imageUrl)} disabled={!imageUrl.trim()}>
                  Ekle
                </Button>
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {imageOptions.map((image) => (
                  <li key={image.src}>
                    <button
                      type="button"
                      onClick={() => addImage(image.src)}
                      className="w-full space-y-1 rounded-md border border-slate-700 p-1 text-left hover:border-slate-500"
                      title={`${image.label} katman olarak ekle`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageSrcUrl(image.src)} alt={image.label} className="h-16 w-full rounded object-cover" />
                      <span className="block truncate px-1 text-xs text-slate-400">{image.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {imageOptions.length === 0 && uploaded.length === 0 ? (
                <p className="text-xs text-muted-foreground">Etkinliğe ait görsel bulunamadı. Aşağıdan yükleyebilirsiniz.</p>
              ) : null}
              <div className="border-t border-slate-700 pt-2">
                <p className="mb-2 text-xs font-medium text-slate-300">Görsel yükle</p>
                <ImagePanel
                  eventId={eventId}
                  images={uploaded}
                  imageSrc={imageSrcUrl}
                  onChange={(next) => {
                    setUploaded(next);
                    setImageOptions((current) => [
                      ...current.filter((option) => !option.src.startsWith("invitation/")),
                      ...next.map((src, index) => ({ label: `Yüklenen görsel ${index + 1}`, src })),
                    ]);
                  }}
                  onRemoved={(path) => {
                    setImageOptions((current) => current.filter((option) => option.src !== path));
                    const layers = design.layers.filter((layer) => layer.type !== "image" || layer.src !== path);
                    if (layers.length !== design.layers.length) {
                      commit({ ...design, layers });
                      setSelectedId(null);
                    }
                  }}
                />
              </div>
            </TabsContent>
          </Tabs>
        </aside>

        <div className="min-w-0">
          <StudioCanvas
            design={design}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(_id, layer) => replaceSelected(layer)}
            stageRef={stageRef}
          />
        </div>

        <aside className="min-w-0 space-y-3 rounded-xl border border-slate-700 bg-slate-800/50 p-3">
          <h3 className="text-sm font-semibold">Özellikler</h3>
          {selected ? (
            <div className="space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="text-muted-foreground">Opaklık: {Math.round(selected.opacity * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selected.opacity}
                  aria-label="Opaklık"
                  className="w-full"
                  onChange={(e) => patchSelected({ opacity: e.target.valueAsNumber })}
                />
              </label>

              {selected.type === "text" ? (
                <>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">Metin</span>
                    <Textarea
                      value={selected.content}
                      maxLength={MAX_TEXT_LENGTH}
                      rows={3}
                      onChange={(e) => patchSelected({ content: e.target.value })}
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">Yazı tipi</span>
                    <select
                      className={SELECT_CLASS}
                      value={selected.fontFamily}
                      onChange={(e) => patchSelected({ fontFamily: e.target.value })}
                    >
                      {STUDIO_FONTS.map((font) => (
                        <option key={font} value={font}>
                          {font}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs">
                      <span className="text-muted-foreground">Boyut</span>
                      <Input
                        type="number"
                        min={MIN_FONT_SIZE}
                        max={MAX_FONT_SIZE}
                        value={selected.fontSize}
                        onChange={(e) =>
                          Number.isFinite(e.target.valueAsNumber) &&
                          patchSelected({ fontSize: Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, e.target.valueAsNumber)) })
                        }
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-muted-foreground">Hizalama</span>
                      <select
                        className={SELECT_CLASS}
                        value={selected.align}
                        onChange={(e) => patchSelected({ align: e.target.value })}
                      >
                        <option value="left">Sol</option>
                        <option value="center">Orta</option>
                        <option value="right">Sağ</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">Renk</span>
                    <input
                      type="color"
                      aria-label="Metin rengi"
                      className="h-9 w-12 rounded-md border border-input bg-transparent p-1"
                      value={HEX.test(selected.fill) ? selected.fill : "#000000"}
                      onChange={(e) => patchSelected({ fill: e.target.value })}
                    />
                  </label>
                </>
              ) : null}

              {selected.type === "image" ? (
                <label className="block space-y-1 text-xs">
                  <span className="text-muted-foreground">Görsel URL / yolu</span>
                  <Input
                    value={selected.src}
                    onChange={(e) => patchSelected({ src: e.target.value })}
                    onBlur={(e) => {
                      if (!IMAGE_URL.test(e.target.value) && !/^(event|artist|invitation|logo)\//.test(e.target.value)) {
                        setStatus({ ok: false, message: "Görsel yolu geçersiz; kayıt sunucuda reddedilir." });
                      }
                    }}
                  />
                </label>
              ) : null}

              {selected.type === "rect" ? (
                <>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">Dolgu rengi</span>
                    <input
                      type="color"
                      aria-label="Dolgu rengi"
                      className="h-9 w-12 rounded-md border border-input bg-transparent p-1"
                      value={HEX.test(selected.fill) ? selected.fill : "#000000"}
                      onChange={(e) => patchSelected({ fill: e.target.value })}
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-muted-foreground">Köşe yarıçapı</span>
                    <Input
                      type="number"
                      min={0}
                      max={1000}
                      value={selected.cornerRadius ?? 0}
                      onChange={(e) =>
                        Number.isFinite(e.target.valueAsNumber) &&
                        patchSelected({ cornerRadius: Math.max(0, e.target.valueAsNumber) })
                      }
                    />
                  </label>
                </>
              ) : null}

              {selected.type === "line" ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-xs">
                    <span className="text-muted-foreground">Renk</span>
                    <input
                      type="color"
                      aria-label="Çizgi rengi"
                      className="h-9 w-12 rounded-md border border-input bg-transparent p-1"
                      value={HEX.test(selected.stroke) ? selected.stroke : "#000000"}
                      onChange={(e) => patchSelected({ stroke: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-muted-foreground">Kalınlık</span>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      value={selected.strokeWidth}
                      onChange={(e) =>
                        Number.isFinite(e.target.valueAsNumber) &&
                        patchSelected({ strokeWidth: Math.min(100, Math.max(1, e.target.valueAsNumber)) })
                      }
                    />
                  </label>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Düzenlemek için tuvalden veya katman listesinden bir öğe seçin.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
