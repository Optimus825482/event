import { OMS_BASE_PATH, OMS_THEME_COLOR, PANEL_FULL_NAME, PANEL_NAME } from "@/features/monitor/constants";

/** OMS'nin kendi PWA bildirimi: ana ekrana eklenince /oms kapsamında, kendi adı ve ikonuyla açılır. */
export async function GET() {
  const manifest = {
    id: OMS_BASE_PATH,
    name: PANEL_FULL_NAME,
    short_name: PANEL_NAME,
    lang: "tr",
    start_url: OMS_BASE_PATH,
    scope: OMS_BASE_PATH,
    display: "standalone",
    orientation: "portrait",
    background_color: OMS_THEME_COLOR,
    theme_color: OMS_THEME_COLOR,
    icons: [
      { src: `${OMS_BASE_PATH}/icons/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${OMS_BASE_PATH}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${OMS_BASE_PATH}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" },
  });
}
