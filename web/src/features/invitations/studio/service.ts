import { eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { artists, eventInvitations, eventSiteContent, events, invitationDesigns, systemSettings } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { validImagePath } from "@/features/sales-site/image-status";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { DomainError } from "@/lib/action";
import { assertInvitationSystemEnabled } from "../access";
import { UPLOAD_PATH } from "../elements";
import {
  STUDIO_CANVAS,
  designUploadPaths,
  invitationDesignSchema,
  parseStoredDesign,
  type InvitationDesign,
  type InvitationLayer,
} from "./schema";

type Executor = Db | Tx;
type EventRow = typeof events.$inferSelect;

export type StudioImageOption = { label: string; src: string };
export type StudioEvent = { id: string; name: string; startsAt: Date };
export type StudioPageData = { event: StudioEvent; design: InvitationDesign; images: StudioImageOption[] };

function formatWhen(date: Date): { date: string; time: string } {
  return {
    date: new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: APP_TIME_ZONE }).format(date),
    time: new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE }).format(date),
  };
}

/** Etkinliğin seçilebilir görselleri: satış sitesi kapak/hero, sanatçı, logo ve yüklenen davetiye görselleri. */
async function loadEventImages(ex: Executor, event: EventRow): Promise<StudioImageOption[]> {
  const [siteRows, artistRows, settingsRows, invitationRows] = await Promise.all([
    ex.select({ heroImage: eventSiteContent.heroImage }).from(eventSiteContent).where(eq(eventSiteContent.eventId, event.id)),
    event.artistId ? ex.select({ name: artists.name, image: artists.image }).from(artists).where(eq(artists.id, event.artistId)) : [],
    ex.select({ logo: systemSettings.logo }).from(systemSettings).limit(1),
    ex.select({ eventImages: eventInvitations.eventImages }).from(eventInvitations).where(eq(eventInvitations.eventId, event.id)),
  ]);

  const options: StudioImageOption[] = [];
  const push = (label: string, value: string | null | undefined) => {
    const path = value ? (validImagePath(value) ?? (UPLOAD_PATH.test(value) ? value : null)) : null;
    if (path && !options.some((o) => o.src === path)) options.push({ label, src: path });
  };

  push("Kapak görseli", event.coverImage);
  push("Hero görseli", siteRows[0]?.heroImage ?? null);
  const artist = artistRows[0];
  push(artist?.name ? `${artist.name} görseli` : "Sanatçı görseli", artist?.image ?? null);
  push("Logo", settingsRows[0]?.logo ?? null);

  for (const row of invitationRows) {
    const raw = Array.isArray(row.eventImages) ? row.eventImages : [];
    raw.forEach((value, index) => {
      if (typeof value === "string") push(`Yüklenen görsel ${index + 1}`, value);
    });
  }
  return options;
}

/** Etkinliğe ait olabilecek yükleme yolları (kayıt ve herkese açık görsel erişimi için). */
export async function eventImagePaths(ex: Executor, eventId: string): Promise<Set<string>> {
  const event = await getEventOrThrow(ex, eventId);
  const images = await loadEventImages(ex, event);
  return new Set(images.map((image) => image.src));
}

/** Etkinlik adı ve tarihiyle başlangıç tasarımı: kapak/hero görseli + etkinlik adı/tarih. */
export function defaultDesign(event: Pick<StudioEvent, "name" | "startsAt">, images: readonly StudioImageOption[]): InvitationDesign {
  const { width, height } = STUDIO_CANVAS;
  const when = formatWhen(event.startsAt);
  const cover = images[0]?.src ?? null;
  const layers: InvitationLayer[] = [];

  if (cover) {
    layers.push({ id: "cover", type: "image", src: cover, x: 0, y: 0, width, height, rotation: 0, opacity: 1 });
    layers.push({ id: "cover-overlay", type: "rect", x: 0, y: 0, width, height, fill: "#0F172A", rotation: 0, opacity: 0.45 });
  }
  const fill = cover ? "#FFFFFF" : "#0F172A";
  layers.push({
    id: "event-name",
    type: "text",
    content: event.name,
    x: 60,
    y: cover ? height - 380 : 260,
    width: width - 120,
    fontSize: 56,
    fontFamily: "Georgia",
    fill,
    align: "center",
    rotation: 0,
    opacity: 1,
  });
  layers.push({
    id: "event-date",
    type: "text",
    content: `${when.date} · ${when.time}`,
    x: 60,
    y: cover ? height - 280 : 370,
    width: width - 120,
    fontSize: 28,
    fontFamily: "Inter",
    fill,
    align: "center",
    rotation: 0,
    opacity: 1,
  });
  return { version: 1, canvas: { width, height }, layers };
}

/** Kayıtlı tasarım; yoksa veya bozuksa `null`. */
export async function readDesign(ex: Executor, eventId: string): Promise<InvitationDesign | null> {
  const [row] = await ex.select({ design: invitationDesigns.design }).from(invitationDesigns).where(eq(invitationDesigns.eventId, eventId));
  return row ? parseStoredDesign(row.design) : null;
}

/** Etkinliğin tasarımı; kayıt yoksa etkinlik bilgilerinden üretilen varsayılan tasarım. */
export async function getDesign(ex: Executor, eventId: string): Promise<InvitationDesign> {
  const event = await getEventOrThrow(ex, eventId);
  const stored = await readDesign(ex, event.id);
  if (stored) return stored;
  return defaultDesign(event, await loadEventImages(ex, event));
}

/** Stüdyo sayfası verisi: varsayılan dahil tasarım ve seçilebilir görseller. */
export async function getStudioData(ex: Executor, actor: Actor, eventId: string): Promise<StudioPageData> {
  authorize(actor, "invitations", "view");
  const event = await getEventOrThrow(ex, eventId);
  const [stored, images] = await Promise.all([
    readDesign(ex, event.id),
    loadEventImages(ex, event),
  ]);
  return {
    event: { id: event.id, name: event.name, startsAt: event.startsAt },
    design: stored ?? defaultDesign(event, images),
    images,
  };
}

/** Tasarımı etkinliğe kaydeder (etkinlik başına tek satır). Görseller yalnızca etkinliğe ait olabilir. */
export async function saveDesign(
  db: Db,
  actor: Actor,
  eventId: string,
  design: InvitationDesign,
): Promise<{ id: string }> {
  authorize(actor, "invitations", "edit");
  await assertInvitationSystemEnabled(db);
  const event = await getEventOrThrow(db, eventId);
  const parsed = invitationDesignSchema.safeParse(design);
  if (!parsed.success) throw new DomainError("invalid", "Tasarım geçersiz");

  const allowed = await eventImagePaths(db, event.id);
  for (const path of designUploadPaths(parsed.data)) {
    if (!allowed.has(path)) throw new DomainError("invalid", "Tasarımdaki görsel bu etkinliğe ait değil");
  }

  const [row] = await db
    .insert(invitationDesigns)
    .values({ eventId: event.id, design: parsed.data })
    .onConflictDoUpdate({
      target: invitationDesigns.eventId,
      set: { design: parsed.data, updatedAt: new Date() },
    })
    .returning({ id: invitationDesigns.id });
  if (!row) throw new Error("tasarım kaydedilemedi");
  return { id: row.id };
}
