// Rapor PDF dosya adı: saf yardımcı, tarayıcı ve sunucu kodundan güvenle içe aktarılır (veritabanı bağımlılığı yok).
import { APP_TIME_ZONE } from "@/lib/time-zone";

/** Türkçe harfleri ASCII karşılıklarına çevirir (dosya adı için); büyük/küçük `İ`/`I` ayrı ele alınır. */
const TURKISH_ASCII: Record<string, string> = {
  ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", I: "i", İ: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u",
};

const FILE_NAME_SLUG_MAX = 60;

function slugify(text: string): string {
  const ascii = [...text].map((ch) => TURKISH_ASCII[ch] ?? ch).join("");
  const slug = ascii
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, FILE_NAME_SLUG_MAX).replace(/-+$/g, "");
}

/** `YYYY-MM-DD`, Asia/Famagusta takviminde. */
function famagustaDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    new Date(iso),
  );
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * PDF dosya adı: `rapor-<ad>-<etkinlik günü>.pdf` (ara raporda `ara-rapor-`). Ad ASCII'ye çevrilir ve en çok 60
 * karakterle sınırlanır; etkinlik günü Asia/Famagusta takvimine göredir.
 */
export function monitorReportFileName(report: { kind: "final" | "interim"; event: { name: string; startsAt: string } }): string {
  const prefix = report.kind === "interim" ? "ara-rapor" : "rapor";
  const name = slugify(report.event.name) || "etkinlik";
  return `${prefix}-${name}-${famagustaDate(report.event.startsAt)}.pdf`;
}
