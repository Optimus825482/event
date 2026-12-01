import type { Metadata } from "next";
import { CONTACT, DEFAULT_SHARE_IMAGE, SITE_NAME } from "@/content/site";
import { getReader } from "@/features/plan/read";
import type { Availability, EventDetail } from "@/lib/core/contract";
import { CoreError, messageFor } from "@/lib/core/errors";
import { formatEventWhen } from "@/lib/time-zone";
import { clampDescription, eventDescription, eventPath, eventShareImage } from "../../_lib/seo";

export type EventLoad = { ok: true; event: EventDetail | null } | { ok: false; message: string };

/** Etkinlik detayı (detay ve salon sayfaları ortak); çekirdek hatası iletiye çevrilir, bulunamazsa `event: null`. */
export async function loadEvent(eventId: string): Promise<EventLoad> {
  try {
    return { ok: true, event: await getReader().event(eventId) };
  } catch (error) {
    if (!(error instanceof CoreError)) throw error;
    return { ok: false, message: messageFor(error) };
  }
}

export async function loadAvailability(eventId: string): Promise<Availability | null> {
  try {
    return await getReader().availability(eventId);
  } catch (error) {
    if (error instanceof CoreError) return null;
    throw error;
  }
}

/**
 * Etkinlik sayfası üst verisi: başlık, açıklama, kanonik adres ve paylaşım kartı (kapak görseliyle).
 * Açıklama yoksa tarih ve mekândan kurulur; etkinlik okunamazsa `null`.
 */
export async function eventMetadata(eventId: string): Promise<Metadata | null> {
  let event: EventDetail | null;
  try {
    event = await getReader().event(eventId);
  } catch {
    return null;
  }
  if (!event) return null;

  const path = eventPath(event.id);
  const when = formatEventWhen(event.startsAt);
  const description =
    eventDescription(event) ??
    clampDescription(`${event.artistName ?? event.name} · ${when} · ${CONTACT.venue}, ${CONTACT.address}`);
  const image = eventShareImage(event);
  // Alt sayfanın `openGraph` nesnesi kök düzendekinin yerine geçer; görselsiz etkinlikte varsayılan görsel yinelenir.
  const images = image ? [{ url: image, alt: event.artistName ?? event.name }] : [DEFAULT_SHARE_IMAGE];

  return {
    title: event.name,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "tr_TR",
      url: path,
      title: `${event.name} · ${when}`,
      description,
      images,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: `${event.name} · ${when}`,
      description,
      images: [image ?? DEFAULT_SHARE_IMAGE.url],
    },
  };
}
