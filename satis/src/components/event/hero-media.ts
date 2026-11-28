import type { EventDetail } from "@/lib/core/contract";
import { heroMediaUrl, imageUrl } from "@/lib/image-url";

export type EventHeroMedia = { src: string | null; stillSrc: string | null };

type HeroInput = Pick<EventDetail, "coverImage" | "artistImage"> & { site: Pick<EventDetail["site"], "heroImage"> };

/**
 * Organizasyon detay sayfası üst görseli: öncelikle sanatçı görseli (`artistImage`) gösterilir;
 * yoksa kapak görseli (`coverImage`), o da yoksa tanıtım/hero medyası (`site.heroImage`) kullanılır.
 */
export function eventHeroMedia(event: HeroInput): EventHeroMedia {
  const artist = imageUrl(event.artistImage);
  if (artist) return { src: artist, stillSrc: null };
  const cover = imageUrl(event.coverImage);
  if (cover) return { src: cover, stillSrc: null };
  const hero = heroMediaUrl(event.site.heroImage);
  if (hero) return { src: hero, stillSrc: null };
  return { src: null, stillSrc: null };
}
