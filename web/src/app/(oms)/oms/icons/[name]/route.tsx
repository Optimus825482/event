import { ImageResponse } from "next/og";
import { OmsIconArt } from "@/features/monitor/icon-art";

/** Yayınlanan OMS ikonları: dosya adı -> kenar uzunluğu (px). Başka ad 404. */
const OMS_ICON_SIZES: Record<string, number> = {
  "apple-touch-icon.png": 180,
  "icon-192.png": 192,
  "icon-512.png": 512,
  "icon-maskable-512.png": 512,
};

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const size = Object.hasOwn(OMS_ICON_SIZES, name) ? OMS_ICON_SIZES[name] : undefined;
  if (size === undefined) return new Response("Bulunamadı", { status: 404 });
  return new ImageResponse(<OmsIconArt size={size} maskable={name.includes("maskable")} />, {
    width: size,
    height: size,
    headers: { "cache-control": "public, max-age=86400" },
  });
}
