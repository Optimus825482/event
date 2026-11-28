import type { EventDetail } from "@/lib/core/contract";
import { heroMediaUrl, imageUrl } from "@/lib/image-url";

export type EventHeroMedia = { src: string | null; stillSrc: string | null };

type HeroInput = Pick<EventDetail, "coverImage" | "artistImage"> & { site: Pick<EventDetail["site"], "heroImage"> };

/**
 * Organizasyon detay sayfası üst görseli: öncelikle hero alanına yüklenen tanıtım medyası
 * (`site.heroImage` — görsel ya da WebM video) gösterilir. Yoksa kapak (`coverImage`),
 * o da yoksa sanatçı görseli (`artistImage`) yedeğe düşer. Tanıtım medyası varken kapak,
 * poster ve azaltılmış hareket yedeği olarak `stillSrc` ile birlikte sunulur.
 */
export function eventHeroMedia(event: HeroInput): EventHeroMedia {
  const hero = heroMediaUrl(event.site.heroImage);
  if (hero) return { src: hero, stillSrc: imageUrl(event.coverImage) };
  const cover = imageUrl(event.coverImage);
  if (cover) return { src: cover, stillSrc: null };
  const artist = imageUrl(event.artistImage);
  if (artist) return { src: artist, stillSrc: null };
  return { src: null, stillSrc: null };
}
