import { and, eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { eventMedia, visualDesigns } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { saveEventMediaFromDataUrl } from "@/features/media/service";
import { UPLOAD_ROOT } from "@/features/uploads/root";
import { DomainError } from "@/lib/action";
import {
  parseStoredVisualDesign,
  saveVisualDesignSchema,
  type SaveVisualDesignInput,
  type VisualDesign,
  type VisualKind,
} from "./schema";

type Executor = Db | Tx;

/** Etkinliğin türüne ait kayıtlı tasarım; kayıt yoksa `null`. */
export async function getVisualDesign(
  ex: Executor,
  actor: Actor,
  eventId: string,
  kind: VisualKind,
): Promise<VisualDesign | null> {
  authorize(actor, "events", "view");
  const event = await getEventOrThrow(ex, eventId);
  const [row] = await ex
    .select({ design: visualDesigns.design })
    .from(visualDesigns)
    .where(and(eq(visualDesigns.eventId, event.id), eq(visualDesigns.kind, kind)));
  return row ? parseStoredVisualDesign(row.design) : null;
}

/**
 * Tasarımı WebP olarak galeriye ekler ve tür başına tek satırı günceller. Önceki kaydın medyası
 * galeride kalır (kullanıcı isterse siler).
 */
export async function saveVisualDesign(
  db: Db,
  actor: Actor,
  input: SaveVisualDesignInput,
  root: string = UPLOAD_ROOT,
): Promise<{
  designId: string;
  media: { id: string; path: string; width: number; height: number };
}> {
  authorize(actor, "events", "edit");
  const parsed = saveVisualDesignSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("invalid", "Tasarım geçersiz");
  const { eventId, kind, design, imageDataUrl, target } = parsed.data;
  const event = await getEventOrThrow(db, eventId);

  // Genel havuz seçildiyse medya etkinliksiz kaydedilir; tasarım yine etkinlik+tür altında durur.
  const media = await saveEventMediaFromDataUrl(
    db,
    actor,
    { eventId: target === "general" ? null : event.id, dataUrl: imageDataUrl },
    root,
  );
  await db.update(eventMedia).set({ kind: "design" }).where(eq(eventMedia.id, media.id));

  const [row] = await db
    .insert(visualDesigns)
    .values({ eventId: event.id, kind, design, updatedById: actor.id })
    .onConflictDoUpdate({
      target: [visualDesigns.eventId, visualDesigns.kind],
      set: { design, updatedById: actor.id, updatedAt: new Date() },
    })
    .returning({ id: visualDesigns.id });
  if (!row) throw new Error("tasarım kaydedilemedi");
  return { designId: row.id, media };
}
