// Saf CSV yazıcı. Ayırıcı `;` ve BOM: Türkçe yerel ayarlı Excel dosyayı doğrudan sütunlara ayırır
// (projenin CSV okuyucusu `features/staff/csv.ts` de aynı varsayımı kullanır).

export type CsvValue = string | number | null;

const DELIMITER = ";";
const BOM = "﻿";
/** Hesap tablosu programlarının formül saydığı ilk karakterler. */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Tek hücreyi kodlar. Sayılar olduğu gibi yazılır. Metin `=`, `+`, `-`, `@`, sekme ya da satır başıyla başlıyorsa
 * başına tek tırnak eklenir (formül enjeksiyonu: yol ya da yönlendiren alan adı ziyaretçiden gelir).
 */
export function csvCell(value: CsvValue): string {
  if (value === null) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly CsvValue[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(DELIMITER));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}
