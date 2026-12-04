// Salon krokisi renkleri (saf). Doluluk tek tonun (altın) artan yoğunluğuyla gösterilir: kırmızı–yeşil skala yok,
// renk körlüğünde de sıra okunur. Tahsis (casino / kapalı) dolguyu değil çerçeveyi ve soluklaşmayı değiştirir.
import type { MonitorTable } from "./snapshot";

/** Boştan doluya 5 adım; her adım bir öncekinden açık. */
export const FILL_STEPS: readonly string[] = ["#3a3220", "#5e4e2b", "#8a7238", "#bd9d4c", "#f0d068"];

/** Lejant: her rengin metin karşılığı (renge tek başına güvenilmez). */
export const FILL_LEGEND: ReadonlyArray<{ color: string; label: string }> = [
  { color: FILL_STEPS[0]!, label: "Boş" },
  { color: FILL_STEPS[1]!, label: "%1–25" },
  { color: FILL_STEPS[2]!, label: "%26–50" },
  { color: FILL_STEPS[3]!, label: "%51–75" },
  { color: FILL_STEPS[4]!, label: "%76–100" },
];

const LAST = FILL_STEPS.length - 1;
/** Sınırdaki kayan nokta gürültüsü (ör. 0.7500000000000001) bir üst adıma taşmasın. */
const EPSILON = 1e-9;

/**
 * Doluluk oranı (0..1) → dolgu rengi. 0 (ya da geçersiz/negatif) "Boş"; 0'dan büyük her değer en az ilk dolu adım;
 * dört eşit aralık (%1–25, %26–50, %51–75, %76–100); 1'in üstü (kapasite aşımı) son adım.
 */
export function fillColor(fill: number): string {
  if (!Number.isFinite(fill) || fill <= 0) return FILL_STEPS[0]!;
  const step = Math.min(LAST, Math.max(1, Math.ceil(fill * LAST - EPSILON)));
  return FILL_STEPS[step]!;
}

/** `FloorPlanView` / `FloorPlan3D` özellikleri: casino → çerçeveli, kapalı → soluk, diğerleri yalnızca renk. */
export function salonPlanProps(tables: readonly MonitorTable[]): {
  colorByTable: Record<string, string>;
  outlinedIds: string[];
  disabledIds: string[];
} {
  const colorByTable: Record<string, string> = {};
  const outlinedIds: string[] = [];
  const disabledIds: string[] = [];
  for (const t of tables) {
    colorByTable[t.id] = fillColor(t.fill);
    if (t.allocation === "casino") outlinedIds.push(t.id);
    else if (t.allocation === "closed") disabledIds.push(t.id);
  }
  return { colorByTable, outlinedIds, disabledIds };
}
