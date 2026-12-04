import { APP_TIME_ZONE } from "@/lib/time-zone";
import { formatClock } from "./format";

const DATE = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });

/**
 * Dakika → "3 gün 4 sa" / "4 sa 20 dk" / "20 dk" / "1 dk'dan az". Aşamada geçen sürenin tek biçimidir.
 * Negatif ya da geçersiz giriş "—" döner; süre uydurulmaz.
 */
export function formatStageDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return "—";
  const total = Math.floor(minutes);
  if (total < 1) return "1 dk'dan az";
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) return hours > 0 ? `${days} gün ${hours} sa` : `${days} gün`;
  if (hours > 0) return mins > 0 ? `${hours} sa ${mins} dk` : `${hours} sa`;
  return `${mins} dk`;
}

/** ISO zaman → "4 Ara 2026 14:05" (Asia/Famagusta). Geçersiz girişte boş dizge. */
export function formatStageMoment(iso: string): string {
  const clock = formatClock(iso);
  if (clock === "") return "";
  return `${DATE.format(new Date(iso))} ${clock}`;
}
