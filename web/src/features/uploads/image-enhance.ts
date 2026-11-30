import sharp, { type Metadata } from "sharp";
import { ImageRejectedError, MAX_DIMENSION, MAX_INPUT_PIXELS, WEBP_QUALITY } from "./images";

export type EnhanceCrop = { x: number; y: number; width: number; height: number };

/**
 * 100 = değişmez. `brightness`/`saturation`/`contrast` 0-200 aralığında yüzde;
 * `sharpen` 100 üstünde keskinleştirir (100 ve altı dokuya dokunmaz). `rotate` saat yönünde derece.
 */
export type EnhanceParams = {
  brightness?: number;
  saturation?: number;
  contrast?: number;
  sharpen?: number;
  rotate?: 0 | 90 | 180 | 270;
  crop?: EnhanceCrop;
};

export const ENHANCE_MIN = 0;
export const ENHANCE_MAX = 200;
export const ENHANCE_DEFAULT = 100;
export const ENHANCE_ROTATIONS = [0, 90, 180, 270] as const;

const INVALID = "Görsel düzenleme ayarları geçersiz";

function amount(value: number | undefined): number {
  if (value === undefined) return ENHANCE_DEFAULT;
  if (!Number.isFinite(value) || value < ENHANCE_MIN || value > ENHANCE_MAX) {
    throw new ImageRejectedError(INVALID);
  }
  return value;
}

function rotationOf(value: EnhanceParams["rotate"]): 0 | 90 | 180 | 270 {
  if (value === undefined) return 0;
  if (!(ENHANCE_ROTATIONS as readonly number[]).includes(value)) throw new ImageRejectedError(INVALID);
  return value;
}

function cropOf(value: EnhanceParams["crop"], width: number, height: number): EnhanceCrop | null {
  if (!value) return null;
  const { x, y } = value;
  const w = value.width;
  const h = value.height;
  const integral = [x, y, w, h].every((n) => Number.isInteger(n));
  if (!integral || x < 0 || y < 0 || w < 1 || h < 1 || x + w > width || y + h > height) {
    throw new ImageRejectedError(INVALID);
  }
  return { x, y, width: w, height: h };
}

/**
 * Kayıtlı WebP görseline parlaklık/doygunluk/kontrast/keskinlik, döndürme ve kırpma uygular.
 * Çıktı yükleme hattıyla aynı sınırlarda (en fazla `MAX_DIMENSION`, kalite `WEBP_QUALITY`) WebP'dir.
 * Parametreler kayıt sırasında zaten doğrulanır; burada da aralık dışı girdi reddedilir.
 */
export async function enhanceImage(input: Buffer, params: EnhanceParams = {}): Promise<Buffer> {
  const brightness = amount(params.brightness);
  const saturation = amount(params.saturation);
  const contrast = amount(params.contrast);
  const sharpen = amount(params.sharpen);
  const rotate = rotationOf(params.rotate);

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: true }).metadata();
  } catch {
    throw new ImageRejectedError(INVALID);
  }
  const width = meta.width;
  const height = meta.height;
  if (!width || !height) throw new ImageRejectedError(INVALID);

  // Kırpma koordinatları EXIF yönü ve döndürme uygulandıktan sonraki yöne göredir.
  // 5-8 arası EXIF yönleri eksenleri değiştirir; 90/270 döndürme de aynı şeyi yapar.
  const exifTurned = (meta.orientation ?? 1) >= 5;
  const uprightWidth = exifTurned ? height : width;
  const uprightHeight = exifTurned ? width : height;
  const turned = rotate === 90 || rotate === 270;
  const crop = cropOf(params.crop, turned ? uprightHeight : uprightWidth, turned ? uprightWidth : uprightHeight);

  const pipeline = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: (meta.pages ?? 1) > 1 });
  // Önce EXIF yönü (telefon fotoğrafları) uygulanır; `rotate(açı)` tek başına EXIF Orientation'ı yok sayar.
  pipeline.rotate();
  if (rotate !== 0) pipeline.rotate(rotate);
  if (crop) pipeline.extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height });
  if (brightness !== ENHANCE_DEFAULT || saturation !== ENHANCE_DEFAULT) {
    pipeline.modulate({ brightness: brightness / 100, saturation: saturation / 100 });
  }
  if (contrast !== ENHANCE_DEFAULT) {
    const factor = contrast / 100;
    pipeline.linear(factor, 128 * (1 - factor));
  }
  if (sharpen > ENHANCE_DEFAULT) {
    pipeline.sharpen({ sigma: (sharpen - ENHANCE_DEFAULT) / 50 });
  }

  try {
    return await pipeline
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw new ImageRejectedError(INVALID);
  }
}
