import { z } from "zod";
import { cssColorSchema } from "../elements";

/** Konva tabanlı tasarım stüdyosunun veri modeli. Katman sırası = çizim sırası (sonraki öndedir). */
export const DESIGN_VERSION = 1 as const;

/** Dikey davetiye tuvali (A5 oranına yakın). */
export const STUDIO_CANVAS = { width: 800, height: 1120 } as const;

export const MAX_LAYERS = 50;
export const MAX_TEXT_LENGTH = 2000;
export const MAX_IMAGE_SRC_LENGTH = 500;
export const MAX_FONT_SIZE = 200;
export const MIN_FONT_SIZE = 6;
export const MAX_DIMENSION = 4000;

/** Stüdyoda seçilebilen yazı tipleri; eski düzenleyiciyle aynı liste. */
export const STUDIO_FONTS = ["Inter", "Georgia", "Times New Roman", "Courier New", "Arial"] as const;
export type StudioFont = (typeof STUDIO_FONTS)[number];

/**
 * Yüklenen görsel yolu (event/artist/invitation/logo) ya da tarayıcı içi `data:`/`blob:` adresi.
 * Dış http(s) adresleri CSP `img-src` tarafından yüklenemediği için kabul edilmez.
 */
const UPLOAD_IMAGE = /^(event|artist|invitation|logo)\/[0-9a-f-]{36}\.webp$/;
const INLINE_IMAGE = /^(?:data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+|blob:[^\s"'<>]+)$/;
const IMAGE_SRC = new RegExp(`^(?:${UPLOAD_IMAGE.source}|${INLINE_IMAGE.source})$`);
const FONT_FAMILY = /^[\p{L}\d\s,'"-]{1,80}$/u;

export const isUploadImageSrc = (src: string): boolean => UPLOAD_IMAGE.test(src);

/** İstemci doğrulaması: şemayla birebir aynı kural (kırpma ve uzunluk sınırı dahil). */
export function isImageSrc(src: string): boolean {
  const value = src.trim();
  return value.length > 0 && value.length <= MAX_IMAGE_SRC_LENGTH && IMAGE_SRC.test(value);
}

/** Yükleme yolunu tarayıcı adresine çevirir; `data:`/`blob:` adresleri olduğu gibi kalır. */
export function imageSrcUrl(src: string): string {
  return isUploadImageSrc(src) ? `/api/uploads/${src}` : src;
}

const layerId = z.string().min(1).max(64);
const coord = z.number().finite().min(-5000).max(MAX_DIMENSION + 1000);
const dimension = z.number().finite().min(1).max(MAX_DIMENSION);
const opacity = z.number().finite().min(0).max(1).default(1);
const rotation = z.number().finite().min(-360).max(360).default(0);
const fill = cssColorSchema;

const base = { id: layerId, x: coord, y: coord, rotation, opacity };

export const imageLayerSchema = z.object({
  ...base,
  type: z.literal("image"),
  src: z
    .string()
    .trim()
    .max(MAX_IMAGE_SRC_LENGTH)
    .regex(IMAGE_SRC, "Yalnızca yüklenen görseller kullanılabilir; dış URL kabul edilmez"),
  width: dimension,
  height: dimension,
});

export const textLayerSchema = z.object({
  ...base,
  type: z.literal("text"),
  content: z.string().max(MAX_TEXT_LENGTH),
  fontSize: z.number().finite().min(MIN_FONT_SIZE).max(MAX_FONT_SIZE),
  fontFamily: z.string().trim().regex(FONT_FAMILY),
  fill,
  align: z.enum(["left", "center", "right"]),
  width: dimension,
});

export const rectLayerSchema = z.object({
  ...base,
  type: z.literal("rect"),
  width: dimension,
  height: dimension,
  fill,
  stroke: fill.optional(),
  strokeWidth: z.number().finite().min(0).max(100).optional(),
  cornerRadius: z.number().finite().min(0).max(1000).optional(),
});

export const lineLayerSchema = z.object({
  ...base,
  type: z.literal("line"),
  width: dimension,
  stroke: fill,
  strokeWidth: z.number().finite().min(1).max(100),
});

export const invitationLayerSchema = z.discriminatedUnion("type", [
  imageLayerSchema,
  textLayerSchema,
  rectLayerSchema,
  lineLayerSchema,
]);
export type InvitationLayer = z.infer<typeof invitationLayerSchema>;
export type ImageLayer = z.infer<typeof imageLayerSchema>;
export type TextLayer = z.infer<typeof textLayerSchema>;
export type RectLayer = z.infer<typeof rectLayerSchema>;
export type LineLayer = z.infer<typeof lineLayerSchema>;

export const invitationDesignSchema = z.object({
  version: z.literal(DESIGN_VERSION),
  canvas: z.object({
    width: z.number().int().min(200).max(2000),
    height: z.number().int().min(200).max(2000),
  }),
  layers: z.array(invitationLayerSchema).max(MAX_LAYERS),
});
export type InvitationDesign = z.infer<typeof invitationDesignSchema>;

export const saveInvitationDesignSchema = z.object({
  eventId: z.uuid(),
  design: invitationDesignSchema,
});
export type SaveInvitationDesignInput = z.infer<typeof saveInvitationDesignSchema>;

/** Saklı JSON'dan geçerli tasarımı alır; bozuk/eski veri `null` döner. */
export function parseStoredDesign(raw: unknown): InvitationDesign | null {
  const parsed = invitationDesignSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Tasarımdaki yükleme yolları (herkese açık görsel rotası yalnızca bunları sunar). */
export function designUploadPaths(design: InvitationDesign): string[] {
  return [...new Set(design.layers.flatMap((layer) => (layer.type === "image" && isUploadImageSrc(layer.src) ? [layer.src] : [])))];
}

/** Katman listesinde gösterilecek kısa ad. */
export function layerLabel(layer: InvitationLayer): string {
  switch (layer.type) {
    case "text":
      return layer.content.trim().slice(0, 32) || "Metin";
    case "image":
      return isUploadImageSrc(layer.src) ? "Görsel" : "Görsel (gömülü)";
    case "rect":
      return "Dikdörtgen";
    case "line":
      return "Çizgi";
  }
}
