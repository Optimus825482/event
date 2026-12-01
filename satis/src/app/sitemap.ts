import type { MetadataRoute } from "next";
import { getReader } from "@/features/plan/read";
import type { EventCard } from "@/lib/core/contract";
import { env } from "@/lib/env";
import { buildSitemap } from "./_lib/seo";

// Her istekte çekirdek önbelleğinden okunur; derlemede çekirdeğe gidilmez.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let events: EventCard[] | null = null;
  try {
    events = await getReader().events();
  } catch {
    // Çekirdek erişilemezse harita boş dönmesin: yalnızca sabit sayfalar yazılır.
  }
  return buildSitemap(env.SITE_URL, events);
}
