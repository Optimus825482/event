// 3B sahnenin `<Canvas>` ayarları (saf). `lowPower` yalnızca OMS gibi telefonda açılan salt-okunur görünümler içindir;
// verilmeyen her kullanıcı (düzenleyici, kroki değiştirici, önizlemeler) bugünkü ayarlarla aynen çizilir.

export type CanvasSettings = {
  dpr: number | [number, number];
  frameloop: "always" | "demand";
  shadows: boolean;
  gl: { antialias: boolean; preserveDrawingBuffer: boolean; powerPreference?: "low-power"; toneMappingExposure: number };
};

const TONE_MAPPING_EXPOSURE = 1.15;
/** Aygıt piksel oranı 1 ile 2 arasında (R3F varsayılanıyla aynı); 3x ekranda bile 2'de kesilir. */
const DPR: [number, number] = [1, 2];

/**
 * `lowPower`: iPhone güvenli kip — kenar yumuşatma ve gölge kapalı, kare yalnızca bir şey değişince çizilir
 * (`frameloop="demand"`), çizim tamponu saklanmaz (ekran görüntüsü yok), düşük güç GPU tercihi.
 * Aksi halde mevcut davranış: sürekli çizim, Diamond dışı planlarda gölge, ekran görüntüsü için korunan tampon.
 */
export function canvasSettingsFor({ lowPower, diamond }: { lowPower: boolean; diamond: boolean }): CanvasSettings {
  if (lowPower) {
    return {
      dpr: [...DPR],
      frameloop: "demand",
      shadows: false,
      gl: { antialias: false, preserveDrawingBuffer: false, powerPreference: "low-power", toneMappingExposure: TONE_MAPPING_EXPOSURE },
    };
  }
  return {
    dpr: [...DPR],
    frameloop: "always",
    shadows: !diamond,
    gl: { antialias: true, preserveDrawingBuffer: true, toneMappingExposure: TONE_MAPPING_EXPOSURE },
  };
}
