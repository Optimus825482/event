import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { absoluteUrl, ROBOTS_ALLOW, ROBOTS_DISALLOW } from "./_lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: [...ROBOTS_ALLOW], disallow: [...ROBOTS_DISALLOW] },
    sitemap: absoluteUrl(env.SITE_URL, "/sitemap.xml"),
  };
}
