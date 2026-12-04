import { OMS_THEME_COLOR } from "./constants";

const GOLD = "#d4af37";

/**
 * OMS uygulama ikonu: koyu zemin, altın "OMS" monogramı. `next/og` `ImageResponse` içinde çizilir (satori:
 * yalnızca flex yerleşim ve satır içi stil). Maskable sürümde içerik, platformun kırpma güvenli alanında
 * (orta %60) kalır; diğerlerinde zemin kenardan kenara dolu (iOS kendi köşe maskesini uygular).
 */
export function OmsIconArt({ size, maskable }: { size: number; maskable: boolean }) {
  const fontSize = Math.round(size * (maskable ? 0.2 : 0.27));
  const bar = Math.max(2, Math.round(size * 0.012));
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: OMS_THEME_COLOR,
      }}
    >
      <div style={{ display: "flex", color: GOLD, fontSize, fontWeight: 700, letterSpacing: Math.round(fontSize * 0.06), lineHeight: 1 }}>
        OMS
      </div>
      <div style={{ display: "flex", width: Math.round(fontSize * 2.1), height: bar, marginTop: Math.round(fontSize * 0.28), background: GOLD }} />
    </div>
  );
}
