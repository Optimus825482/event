import { CONTACT } from "@/content/site";
import type { EventDetail, OrderResponse } from "@/lib/core/contract";
import { formatEventTime } from "@/lib/time-zone";
import { buildIcs } from "./ics";

/** Bilet sayfasındaki "Takvime ekle" dosyasının yolu. */
export function ticketCalendarPath(orderToken: string): string {
  return `/bilet/${orderToken}/takvim`;
}

/**
 * Ödenmiş siparişin etkinliği için takvim dosyası. İçerik yalnızca herkese açık etkinlik bilgisidir:
 * ad, zaman, mekân ve etkinlik sayfası. PNR, sipariş belirteci, alıcı adı ya da masa yazılmaz;
 * kimlik (UID) de etkinlikten türetilir. Bitiş saati yalnızca çekirdek veriyorsa yazılır.
 */
export function ticketCalendarFile(
  order: Pick<OrderResponse, "eventId" | "eventName" | "startsAt">,
  event: (Pick<EventDetail, "endsAt"> & { site: Pick<EventDetail["site"], "doorsOpenAt"> }) | null,
  options: { siteUrl: string; now: Date },
): string | null {
  const site = options.siteUrl.replace(/\/+$/, "");
  let host = "localhost";
  try {
    host = new URL(site).hostname;
  } catch {
    // Geçersiz adres: UID yine de benzersiz kalır.
  }
  const doors = event?.site.doorsOpenAt ? `Kapı açılış: ${formatEventTime(event.site.doorsOpenAt)}. ` : "";
  return buildIcs({
    uid: `etkinlik-${order.eventId}@${host}`,
    name: order.eventName,
    startsAt: order.startsAt,
    endsAt: event?.endsAt ?? null,
    location: `${CONTACT.venue}, ${CONTACT.address}`,
    description: `${doors}Girişte e-biletinizdeki QR kodlarını hazır bulundurun.`,
    url: `${site}/etkinlik/${order.eventId}`,
    now: options.now,
  });
}
