import { isImageSrc, type ImageLayer, type LineLayer, type RectLayer, type TextLayer } from "@/features/invitations/studio/schema";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { VISUAL_SIZES, type VisualDesign, type VisualKind } from "./schema";

/** Şablonun dolduracağı etkinlik bilgileri (görseller yükleme yolu ya da `data:` adresi). */
export type VisualTemplateData = {
  eventName: string;
  startsAt: string;
  artistName: string | null;
  venueName: string | null;
  heroImage: string | null;
  coverImage: string | null;
  artistImage: string | null;
};

const PALETTE = {
  bg: "#0B1020",
  panel: "#111827",
  gold: "#D4AF37",
  text: "#F9FAFB",
  muted: "#CBD5E1",
} as const;

const DISPLAY_FONT = "Georgia";
const BODY_FONT = "Inter";

function formatWhen(startsAt: string): string {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIME_ZONE,
  }).format(date);
}

/** Görsel önceliği: hero → kapak → sanatçı. Geçersiz adresler yok sayılır. */
function pickImage(data: VisualTemplateData): string | null {
  for (const candidate of [data.heroImage, data.coverImage, data.artistImage]) {
    if (candidate && isImageSrc(candidate)) return candidate.trim();
  }
  return null;
}

type TextOptions = {
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fill: string;
  align: "left" | "center" | "right";
  fontFamily?: string;
};

function text(id: string, content: string, options: TextOptions): TextLayer {
  return {
    id,
    type: "text",
    content,
    x: Math.round(options.x),
    y: Math.round(options.y),
    width: Math.round(options.width),
    fontSize: Math.round(options.fontSize),
    fontFamily: options.fontFamily ?? BODY_FONT,
    fill: options.fill,
    align: options.align,
    rotation: 0,
    opacity: 1,
  };
}

function rect(
  id: string,
  options: { x: number; y: number; width: number; height: number; fill: string; opacity?: number },
): RectLayer {
  return {
    id,
    type: "rect",
    x: Math.round(options.x),
    y: Math.round(options.y),
    width: Math.round(options.width),
    height: Math.round(options.height),
    fill: options.fill,
    rotation: 0,
    opacity: options.opacity ?? 1,
  };
}

function rule(id: string, options: { x: number; y: number; width: number; strokeWidth?: number }): LineLayer {
  return {
    id,
    type: "line",
    x: Math.round(options.x),
    y: Math.round(options.y),
    width: Math.round(options.width),
    stroke: PALETTE.gold,
    strokeWidth: options.strokeWidth ?? 2,
    rotation: 0,
    opacity: 1,
  };
}

function image(id: string, src: string, box: { x?: number; y?: number; width: number; height: number }): ImageLayer {
  return {
    id,
    type: "image",
    src,
    x: Math.round(box.x ?? 0),
    y: Math.round(box.y ?? 0),
    width: Math.round(box.width),
    height: Math.round(box.height),
    rotation: 0,
    opacity: 1,
  };
}

function heroLayout(data: VisualTemplateData, width: number, height: number, src: string | null): VisualDesign {
  const layers: (TextLayer | RectLayer | LineLayer | ImageLayer)[] = [];
  const cta = "Biletler satışta";

  if (src) {
    layers.push(image("hero-image", src, { width, height }));
    layers.push(rect("hero-overlay", { x: 0, y: 0, width, height, fill: PALETTE.bg, opacity: 0.55 }));
  } else {
    layers.push(rect("hero-bg", { x: 0, y: 0, width, height, fill: PALETTE.bg }));
    layers.push(rect("hero-panel", { x: width * 0.62, y: height * 0.2, width: width * 0.3, height: height * 0.6, fill: PALETTE.panel }));
    layers.push(rect("hero-panel-accent", { x: width * 0.62, y: height * 0.2, width: 6, height: height * 0.6, fill: PALETTE.gold }));
  }
  layers.push(rect("hero-topline", { x: width * 0.06, y: height * 0.1, width: width * 0.1, height: 6, fill: PALETTE.gold }));
  layers.push(text("hero-name", data.eventName, { x: width * 0.06, y: height * 0.4, width: width * 0.62, fontSize: height * 0.09, fill: PALETTE.text, align: "left", fontFamily: DISPLAY_FONT }));
  layers.push(text("hero-date", formatWhen(data.startsAt), { x: width * 0.06, y: height * 0.55, width: width * 0.5, fontSize: height * 0.03, fill: PALETTE.muted, align: "left" }));
  if (data.artistName) {
    layers.push(text("hero-artist", data.artistName, { x: width * 0.06, y: height * 0.62, width: width * 0.5, fontSize: height * 0.045, fill: PALETTE.gold, align: "left" }));
  }
  if (data.venueName) {
    layers.push(text("hero-venue", data.venueName, { x: width * 0.06, y: height * 0.7, width: width * 0.5, fontSize: height * 0.028, fill: PALETTE.muted, align: "left" }));
  }
  layers.push(text("hero-cta", cta, { x: width * 0.06, y: height * 0.86, width: width * 0.4, fontSize: height * 0.028, fill: PALETTE.gold, align: "left" }));
  layers.push(rule("hero-rule", { x: width * 0.06, y: height * 0.93, width: width * 0.88 }));
  return { version: 1, canvas: { width, height }, layers };
}

function coverLayout(data: VisualTemplateData, width: number, height: number, src: string | null): VisualDesign {
  const layers: (TextLayer | RectLayer | LineLayer | ImageLayer)[] = [];
  const cta = "Biletler satışta";

  layers.push(rect("cover-bg", { x: 0, y: 0, width, height, fill: PALETTE.bg }));
  if (src) layers.push(image("cover-image", src, { x: width * 0.56, width: width * 0.44, height }));
  else layers.push(rect("cover-panel", { x: width * 0.56, y: 0, width: width * 0.44, height, fill: PALETTE.panel }));
  layers.push(rect("cover-accent", { x: width * 0.55, y: 0, width: 6, height, fill: PALETTE.gold }));
  layers.push(text("cover-name", data.eventName, { x: width * 0.07, y: height * 0.28, width: width * 0.44, fontSize: height * 0.11, fill: PALETTE.text, align: "left", fontFamily: DISPLAY_FONT }));
  layers.push(text("cover-date", formatWhen(data.startsAt), { x: width * 0.07, y: height * 0.5, width: width * 0.44, fontSize: height * 0.032, fill: PALETTE.muted, align: "left" }));
  if (data.artistName) {
    layers.push(text("cover-artist", data.artistName, { x: width * 0.07, y: height * 0.6, width: width * 0.44, fontSize: height * 0.042, fill: PALETTE.gold, align: "left" }));
  }
  if (data.venueName) {
    layers.push(text("cover-venue", data.venueName, { x: width * 0.07, y: height * 0.68, width: width * 0.44, fontSize: height * 0.028, fill: PALETTE.muted, align: "left" }));
  }
  layers.push(text("cover-cta", cta, { x: width * 0.07, y: height * 0.82, width: width * 0.4, fontSize: height * 0.032, fill: PALETTE.gold, align: "left" }));
  layers.push(rule("cover-rule", { x: width * 0.07, y: height * 0.9, width: width * 0.4 }));
  return { version: 1, canvas: { width, height }, layers };
}

function posterLayout(data: VisualTemplateData, width: number, height: number, src: string | null): VisualDesign {
  const layers: (TextLayer | RectLayer | LineLayer | ImageLayer)[] = [];
  const cta = "Detaylar sitede";
  const split = height * 0.52;

  layers.push(rect("poster-bg", { x: 0, y: 0, width, height, fill: PALETTE.bg }));
  if (src) layers.push(image("poster-image", src, { width, height: split }));
  else layers.push(rect("poster-panel", { x: 0, y: 0, width, height: split, fill: PALETTE.panel }));
  layers.push(rect("poster-divider", { x: 0, y: split - 4, width, height: 8, fill: PALETTE.gold }));
  layers.push(text("poster-name", data.eventName, { x: width * 0.08, y: height * 0.6, width: width * 0.84, fontSize: height * 0.06, fill: PALETTE.text, align: "center", fontFamily: DISPLAY_FONT }));
  layers.push(text("poster-date", formatWhen(data.startsAt), { x: width * 0.08, y: height * 0.71, width: width * 0.84, fontSize: height * 0.025, fill: PALETTE.muted, align: "center" }));
  if (data.artistName) {
    layers.push(text("poster-artist", data.artistName, { x: width * 0.08, y: height * 0.77, width: width * 0.84, fontSize: height * 0.035, fill: PALETTE.gold, align: "center" }));
  }
  if (data.venueName) {
    layers.push(text("poster-venue", data.venueName, { x: width * 0.08, y: height * 0.83, width: width * 0.84, fontSize: height * 0.024, fill: PALETTE.muted, align: "center" }));
  }
  layers.push(text("poster-cta", cta, { x: width * 0.08, y: height * 0.89, width: width * 0.84, fontSize: height * 0.024, fill: PALETTE.gold, align: "center" }));
  layers.push(rule("poster-rule", { x: width * 0.1, y: height * 0.95, width: width * 0.8 }));
  return { version: 1, canvas: { width, height }, layers };
}

function socialLayout(data: VisualTemplateData, width: number, height: number, src: string | null): VisualDesign {
  const layers: (TextLayer | RectLayer | LineLayer | ImageLayer)[] = [];
  const cta = "Detaylar sitede";
  const split = height * 0.55;

  layers.push(rect("social-bg", { x: 0, y: 0, width, height, fill: PALETTE.bg }));
  if (src) layers.push(image("social-image", src, { width, height: split }));
  else layers.push(rect("social-panel", { x: 0, y: 0, width, height: split, fill: PALETTE.panel }));
  layers.push(rect("social-divider", { x: 0, y: split - 4, width, height: 8, fill: PALETTE.gold }));
  layers.push(text("social-name", data.eventName, { x: width * 0.08, y: height * 0.63, width: width * 0.84, fontSize: height * 0.075, fill: PALETTE.text, align: "center", fontFamily: DISPLAY_FONT }));
  layers.push(text("social-date", formatWhen(data.startsAt), { x: width * 0.08, y: height * 0.74, width: width * 0.84, fontSize: height * 0.026, fill: PALETTE.muted, align: "center" }));
  if (data.artistName) {
    layers.push(text("social-artist", data.artistName, { x: width * 0.08, y: height * 0.8, width: width * 0.84, fontSize: height * 0.032, fill: PALETTE.gold, align: "center" }));
  }
  if (data.venueName) {
    layers.push(text("social-venue", data.venueName, { x: width * 0.08, y: height * 0.85, width: width * 0.84, fontSize: height * 0.022, fill: PALETTE.muted, align: "center" }));
  }
  layers.push(text("social-cta", cta, { x: width * 0.08, y: height * 0.9, width: width * 0.84, fontSize: height * 0.024, fill: PALETTE.gold, align: "center" }));
  layers.push(rule("social-rule", { x: width * 0.15, y: height * 0.95, width: width * 0.7 }));
  return { version: 1, canvas: { width, height }, layers };
}

/** Satış sitesi sanatçı alanı: dikey portre; görsel üstte, metin altta. */
function artistLayout(data: VisualTemplateData, width: number, height: number, src: string | null): VisualDesign {
  const layers: (TextLayer | RectLayer | LineLayer | ImageLayer)[] = [];
  const split = height * 0.62;
  const artistImage = data.artistImage && isImageSrc(data.artistImage) ? data.artistImage.trim() : src;

  layers.push(rect("artist-bg", { x: 0, y: 0, width, height, fill: PALETTE.bg }));
  if (artistImage) layers.push(image("artist-image", artistImage, { width, height: split }));
  else layers.push(rect("artist-panel", { x: 0, y: 0, width, height: split, fill: PALETTE.panel }));
  layers.push(rect("artist-divider", { x: 0, y: split - 4, width, height: 8, fill: PALETTE.gold }));
  layers.push(text("artist-name", data.artistName ?? data.eventName, { x: width * 0.08, y: height * 0.66, width: width * 0.84, fontSize: height * 0.062, fill: PALETTE.text, align: "center", fontFamily: DISPLAY_FONT }));
  layers.push(text("artist-event", data.eventName, { x: width * 0.08, y: height * 0.75, width: width * 0.84, fontSize: height * 0.028, fill: PALETTE.gold, align: "center" }));
  layers.push(text("artist-date", formatWhen(data.startsAt), { x: width * 0.08, y: height * 0.8, width: width * 0.84, fontSize: height * 0.024, fill: PALETTE.muted, align: "center" }));
  if (data.venueName) {
    layers.push(text("artist-venue", data.venueName, { x: width * 0.08, y: height * 0.84, width: width * 0.84, fontSize: height * 0.022, fill: PALETTE.muted, align: "center" }));
  }
  layers.push(text("artist-cta", "Biletler satışta", { x: width * 0.08, y: height * 0.88, width: width * 0.84, fontSize: height * 0.022, fill: PALETTE.gold, align: "center" }));
  layers.push(rule("artist-rule", { x: width * 0.15, y: height * 0.93, width: width * 0.7 }));
  return { version: 1, canvas: { width, height }, layers };
}

/**
 * Türüne göre başlangıç tasarımı üretir: koyu zemin, altın vurgu, etkinlik adı, tarih,
 * sanatçı/mekân ve alt çağrı metni. Görsel varsa hero → kapak → sanatçı sırasıyla kullanılır.
 * Şablon yalnızca başlangıç noktasıdır; düzenlemeyi stüdyo kullanıcıya bırakır.
 */
export function buildVisualTemplate(kind: VisualKind, data: VisualTemplateData): VisualDesign {
  const { width, height } = VISUAL_SIZES[kind];
  const src = pickImage(data);
  switch (kind) {
    case "hero":
      return heroLayout(data, width, height, src);
    case "cover":
      return coverLayout(data, width, height, src);
    case "poster":
      return posterLayout(data, width, height, src);
    case "social":
      return socialLayout(data, width, height, src);
    case "artist":
      return artistLayout(data, width, height, src);
  }
}
