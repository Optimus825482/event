import { and, desc, eq, isNull, ne, or } from "drizzle-orm";
import sharp from "sharp";
import type { Db } from "@/db/client";
import { artists, eventMedia, eventSiteContent, events } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import type { ImageSlot } from "@/features/sales-site/image-status";
import { cleanupOldImage, readCurrentImage, setSlotImage } from "@/features/sales-site/images-service";
import { deleteImage, MAX_DIMENSION, MAX_INPUT_PIXELS, writeWebpImage } from "@/features/uploads/images";
import { UPLOAD_ROOT } from "@/features/uploads/root";
import { DomainError } from "@/lib/action";

/** Galeriye kaydedilecek veri URL'sinin üst sınırı (çözülmüş görüntü baytları). */
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
const MEDIA_WEBP_QUALITY = 85;
const DATA_URL_PREFIX = /^data:image\/(png|jpeg|webp);base64,/i;
const BASE64_BODY = /^[A-Za-z0-9+/]+={0,2}$/;
const NOT_FOUND = "Görsel bulunamadı";
const IN_USE = "Görsel başka bir yerde kullanılıyor; önce oradan kaldırın";

export type EventMediaItem = {
  id: string;
  path: string;
  width: number | null;
  height: number | null;
  kind: string;
  createdAt: Date;
};

/** Etkinlik galerisini en yeni önce listeler. */
export async function listEventMedia(db: Db, actor: Actor, eventId: string): Promise<EventMediaItem[]> {
  authorize(actor, "events", "view");
  await getEventOrThrow(db, eventId);
  return db
    .select({
      id: eventMedia.id,
      path: eventMedia.path,
      width: eventMedia.width,
      height: eventMedia.height,
      kind: eventMedia.kind,
      createdAt: eventMedia.createdAt,
    })
    .from(eventMedia)
    .where(eq(eventMedia.eventId, eventId))
    .orderBy(desc(eventMedia.createdAt));
}

/** Genel galeri havuzunu (etkinliğe bağlı olmayan görseller) en yeni önce listeler. */
export async function listGeneralMedia(db: Db, actor: Actor): Promise<EventMediaItem[]> {
  authorize(actor, "events", "view");
  return db
    .select({
      id: eventMedia.id,
      path: eventMedia.path,
      width: eventMedia.width,
      height: eventMedia.height,
      kind: eventMedia.kind,
      createdAt: eventMedia.createdAt,
    })
    .from(eventMedia)
    .where(isNull(eventMedia.eventId))
    .orderBy(desc(eventMedia.createdAt));
}

/** Etkinlik galerisi + genel havuz: bir slota atanabilecek tüm görseller. */
export async function listSlotMedia(db: Db, actor: Actor, eventId: string): Promise<EventMediaItem[]> {
  authorize(actor, "events", "view");
  await getEventOrThrow(db, eventId);
  return db
    .select({
      id: eventMedia.id,
      path: eventMedia.path,
      width: eventMedia.width,
      height: eventMedia.height,
      kind: eventMedia.kind,
      createdAt: eventMedia.createdAt,
    })
    .from(eventMedia)
    .where(or(eq(eventMedia.eventId, eventId), isNull(eventMedia.eventId)))
    .orderBy(desc(eventMedia.createdAt));
}

/** Data URL'yi doğrular, WebP (q85) üretip `event/<uuid>.webp` olarak yazar ve galeriye ekler. */
export async function saveEventMediaFromDataUrl(
  db: Db,
  actor: Actor,
  input: { eventId: string | null; dataUrl: string },
  root: string = UPLOAD_ROOT,
): Promise<{ id: string; path: string; width: number; height: number }> {
  authorize(actor, "events", "edit");
  // Genel havuzda etkinlik bağlamı yoktur; hedef etkinlik verilmişse varlığı doğrulanır.
  const event = input.eventId ? await getEventOrThrow(db, input.eventId) : null;

  const prefix = DATA_URL_PREFIX.exec(input.dataUrl);
  if (!prefix) throw new DomainError("invalid", "Yalnızca PNG, JPG veya WebP görüntüsü yüklenebilir");
  const body = input.dataUrl.slice(prefix[0].length);
  if (body.length === 0 || !BASE64_BODY.test(body)) {
    throw new DomainError("invalid", "Görsel verisi çözümlenemedi");
  }
  if (body.length > Math.ceil((MAX_MEDIA_BYTES * 4) / 3) + 4) {
    throw new DomainError("invalid", "Görsel boyutu en fazla 8 MB olabilir");
  }

  const source = Buffer.from(body, "base64");
  if (source.length === 0) throw new DomainError("invalid", "Görsel verisi çözümlenemedi");
  if (source.length > MAX_MEDIA_BYTES) throw new DomainError("invalid", "Görsel boyutu en fazla 8 MB olabilir");

  let output: Buffer;
  let width: number;
  let height: number;
  try {
    const encoded = await sharp(source, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: MEDIA_WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    output = encoded.data;
    width = encoded.info.width;
    height = encoded.info.height;
  } catch {
    throw new DomainError("invalid", "Görsel işlenemedi");
  }

  const saved = await writeWebpImage(output, "event", root);
  const [row] = await db
    .insert(eventMedia)
    .values({
      eventId: event?.id ?? null,
      path: saved.path,
      kind: "upload",
      width,
      height,
      createdById: actor.id,
    })
    .returning({ id: eventMedia.id });
  if (!row) throw new Error("Galeri kaydı oluşturulamadı");
  return { id: row.id, path: saved.path, width, height };
}

/** Görsel yolu kapak, hero, sanatçı görseli ya da başka bir galeri satırında kullanılıyor mu? */
async function mediaPathInUse(db: Db, mediaId: string, path: string): Promise<boolean> {
  const [cover] = await db.select({ id: events.id }).from(events).where(eq(events.coverImage, path)).limit(1);
  if (cover) return true;

  const [hero] = await db
    .select({ eventId: eventSiteContent.eventId })
    .from(eventSiteContent)
    .where(eq(eventSiteContent.heroImage, path))
    .limit(1);
  if (hero) return true;

  const [artist] = await db.select({ id: artists.id }).from(artists).where(eq(artists.image, path)).limit(1);
  if (artist) return true;

  const [other] = await db
    .select({ id: eventMedia.id })
    .from(eventMedia)
    .where(and(eq(eventMedia.path, path), ne(eventMedia.id, mediaId)))
    .limit(1);
  return other !== undefined;
}

/** Yalnızca bu etkinliğin galerisindeki görseli siler; bir slotta ya da başka satırda kullanılıyorsa reddeder. */
export async function deleteEventMedia(
  db: Db,
  actor: Actor,
  input: { eventId: string; mediaId: string },
  root: string = UPLOAD_ROOT,
): Promise<{ id: string }> {
  authorize(actor, "events", "edit");
  await getEventOrThrow(db, input.eventId);

  const [media] = await db
    .select({ id: eventMedia.id, path: eventMedia.path })
    .from(eventMedia)
    .where(and(eq(eventMedia.id, input.mediaId), eq(eventMedia.eventId, input.eventId)));
  if (!media) throw new DomainError("not_found", NOT_FOUND);

  if (await mediaPathInUse(db, media.id, media.path)) throw new DomainError("conflict", IN_USE);

  await db.delete(eventMedia).where(eq(eventMedia.id, media.id));
  await deleteImage(media.path, root);
  return { id: media.id };
}

/** Genel havuzdaki görseli siler; bir slotta ya da başka satırda kullanılıyorsa reddeder. */
export async function deleteGeneralMedia(
  db: Db,
  actor: Actor,
  input: { mediaId: string },
  root: string = UPLOAD_ROOT,
): Promise<{ id: string }> {
  authorize(actor, "events", "edit");

  const [media] = await db
    .select({ id: eventMedia.id, path: eventMedia.path })
    .from(eventMedia)
    .where(and(eq(eventMedia.id, input.mediaId), isNull(eventMedia.eventId)));
  if (!media) throw new DomainError("not_found", NOT_FOUND);

  if (await mediaPathInUse(db, media.id, media.path)) throw new DomainError("conflict", IN_USE);

  await db.delete(eventMedia).where(eq(eventMedia.id, media.id));
  await deleteImage(media.path, root);
  return { id: media.id };
}

/** Galerideki görseli kapak/hero/sanatçı slotuna bağlar; eski görsel artık kullanılmıyorsa silinir. */
export async function setSlotFromMedia(
  db: Db,
  actor: Actor,
  input: { eventId: string; slot: ImageSlot; mediaId: string },
  root: string = UPLOAD_ROOT,
): Promise<{ slot: ImageSlot; path: string }> {
  authorize(actor, "events", "edit");
  const event = await getEventOrThrow(db, input.eventId);

  // Etkinlik galerisi ya da genel havuz görseli kullanılabilir.
  const [media] = await db
    .select({ id: eventMedia.id, path: eventMedia.path })
    .from(eventMedia)
    .where(and(eq(eventMedia.id, input.mediaId), or(eq(eventMedia.eventId, event.id), isNull(eventMedia.eventId))));
  if (!media) throw new DomainError("not_found", NOT_FOUND);

  const { oldPath, artistId } = await readCurrentImage(db, event.id, event.coverImage, event.artistId, input.slot);
  await setSlotImage(db, event.id, input.slot, media.path, artistId);
  if (oldPath && oldPath !== media.path) {
    // Galeride satırı olan eski görselin dosyası korunur (küçük görsel hâlâ listelenir).
    const [kept] = await db.select({ id: eventMedia.id }).from(eventMedia).where(eq(eventMedia.path, oldPath)).limit(1);
    if (!kept) await cleanupOldImage(db, oldPath, root);
  }
  return { slot: input.slot, path: media.path };
}
