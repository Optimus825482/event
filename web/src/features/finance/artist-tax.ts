// Sanatçı ücreti üzerindeki vergi yükü (saf). Girilen ücret sanatçının eline geçen NET tutardır.
// Stopaj ödemeden kesilir (KKTC Gelir Vergisi Yasası 24/1982 md. 31): sanatçı neti alacaksa ödeme
// brütleştirilir, brüt = net ÷ (1 − stopaj). KDV brüt hizmet bedeli üzerinden hesaplanır.
// Oranlar yüzde dizgesidir ("10.00"); aritmetik `bigint` ile kuruş ve baz puan (yüzde × 100) üzerindendir.
import { fromMinor, toMinor } from "./money";

export const ARTIST_TAX_KINDS = ["withholding", "vat"] as const;
export type ArtistTaxKind = (typeof ARTIST_TAX_KINDS)[number];

export const ARTIST_TAX_LABELS: Record<ArtistTaxKind, string> = {
  withholding: "Stopaj",
  vat: "KDV",
};

/** Oran girdisi sınırı: 0–99,99, en fazla 2 ondalık. %100 stopaj brütleştirmeyi tanımsız kılar. */
export const RATE_PATTERN = /^\d{1,2}(\.\d{1,2})?$/;
const RATE_INPUT_PATTERN = /^\d{1,2}([.,]\d{1,2})?$/;

const ZERO = BigInt(0);
const TWO = BigInt(2);
const FULL = BigInt(10_000);

/** Yüzde dizgesini baz puana çevirir ("10.5" → 1050n). */
export function toBasisPoints(rate: string): bigint {
  if (!RATE_PATTERN.test(rate)) throw new RangeError(`Geçersiz oran: ${JSON.stringify(rate)}`);
  const [whole, fraction = ""] = rate.split(".") as [string, string?];
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}

/** Her zaman 2 ondalıklı kanonik oran ("10" → "10.00"). */
export function canonicalRate(rate: string): string {
  const points = toBasisPoints(rate);
  return `${points / BigInt(100)}.${(points % BigInt(100)).toString().padStart(2, "0")}`;
}

/** Kullanıcı metnini kanonik orana çevirir; boş metin oran yok demektir. Geçersizse `undefined`. */
export function parseRateInput(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!RATE_INPUT_PATTERN.test(trimmed)) return undefined;
  return canonicalRate(trimmed.replace(",", "."));
}

/** Gösterim: "10.00" → "%10", "12.50" → "%12,5". */
export function formatRatePercent(rate: string): string {
  const text = canonicalRate(rate).replace(/\.?0+$/, "");
  return `%${text.replace(".", ",")}`;
}

/** Yarım kuruş yukarı yuvarlanan bölme (pozitif sayılar). */
function divideRounded(numerator: bigint, denominator: bigint): bigint {
  return (numerator * TWO + denominator) / (denominator * TWO);
}

export type ArtistTaxes = {
  /** Brüt hizmet bedeli: net + stopaj. */
  gross: string;
  withholding: string;
  vat: string;
};

/**
 * Net ücretten vergi yükü. Stopaj yoksa brüt = net; KDV yoksa 0'dır.
 * Örnek: net 100.000, stopaj %10, KDV %20 → brüt 111.111,11 · stopaj 11.111,11 · KDV 22.222,22.
 */
export function artistTaxes(net: string, rates: { withholdingRate: string | null; vatRate: string | null }): ArtistTaxes {
  const netMinor = toMinor(net);
  const withholdingPoints = rates.withholdingRate === null ? ZERO : toBasisPoints(rates.withholdingRate);
  const vatPoints = rates.vatRate === null ? ZERO : toBasisPoints(rates.vatRate);
  const gross = divideRounded(netMinor * FULL, FULL - withholdingPoints);
  return {
    gross: fromMinor(gross),
    withholding: fromMinor(gross - netMinor),
    vat: fromMinor(divideRounded(gross * vatPoints, FULL)),
  };
}
