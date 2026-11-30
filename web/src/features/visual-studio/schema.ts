import { z } from "zod";
import {
  invitationDesignSchema,
  parseStoredDesign,
  type InvitationDesign,
} from "@/features/invitations/studio/schema";

/** Stüdyo, davetiye stüdyosunun katman modelini ve yardımcılarını yeniden dışa aktarır. */
export {
  MAX_DIMENSION,
  MAX_FONT_SIZE,
  MAX_LAYERS,
  MAX_TEXT_LENGTH,
  MIN_FONT_SIZE,
  STUDIO_FONTS,
  imageSrcUrl,
  isImageSrc,
  layerLabel,
  type ImageLayer,
  type InvitationLayer,
  type LineLayer,
  type RectLayer,
  type TextLayer,
} from "@/features/invitations/studio/schema";

/** Görsel tasarım stüdyosunun ürettiği çıktı türleri (satış sitesi ve sosyal medya). */
export const VISUAL_KINDS = ["hero", "cover", "poster", "social", "artist"] as const;
export type VisualKind = (typeof VISUAL_KINDS)[number];

/** Tür başına tuval boyutu; kayıt sırasında tasarım tuvali birebir eşleşmelidir. */
export const VISUAL_SIZES = {
  hero: { width: 1920, height: 1080, label: "Hero", hint: "Site üst alanı, geniş görsel" },
  cover: { width: 1200, height: 630, label: "Kapak", hint: "Bağlantı paylaşımı ve sosyal önizleme" },
  poster: { width: 1080, height: 1350, label: "Afiş", hint: "Dikey duyuru, baskıya uygun" },
  social: { width: 1080, height: 1080, label: "Sosyal medya", hint: "Kare gönderi" },
  artist: { width: 1080, height: 1350, label: "Sanatçı", hint: "Satış sitesi sanatçı alanı, dikey portre" },
} as const satisfies Record<VisualKind, { width: number; height: number; label: string; hint: string }>;

/** Stüdyo, davetiye stüdyosunun katman modelini kullanır; yalnızca tuval boyutu türe göre değişir. */
export const visualDesignSchema = invitationDesignSchema;
export type VisualDesign = InvitationDesign;

export const saveVisualDesignSchema = z
  .object({
    eventId: z.uuid(),
    kind: z.enum(VISUAL_KINDS),
    design: visualDesignSchema,
    imageDataUrl: z.string().min(1),
    /** Kayıt hedefi: etkinlik galerisi (varsayılan) ya da etkinlikten bağımsız genel havuz. */
    target: z.enum(["event", "general"]).default("event"),
  })
  .refine(
    (input) =>
      input.design.canvas.width === VISUAL_SIZES[input.kind].width &&
      input.design.canvas.height === VISUAL_SIZES[input.kind].height,
    { message: "Tuval boyutu seçilen türe uymuyor", path: ["design", "canvas"] },
  );
export type SaveVisualDesignInput = z.input<typeof saveVisualDesignSchema>;

/** Saklı JSON'dan geçerli tasarımı alır; bozuk/eski veri `null` döner. */
export function parseStoredVisualDesign(raw: unknown): VisualDesign | null {
  return parseStoredDesign(raw);
}
