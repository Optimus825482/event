import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { siteAnalyticsEvents, siteAnalyticsVisitors } from "@/db/schema";
import { logError } from "@/lib/log";

/** Ölçüm kayıtlarının saklama süresi (ay). */
export const ANALYTICS_RETENTION_MONTHS = 25;
const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type RetentionResult = { events: number; visitors: number };

/**
 * Saklama süresi dolan ölçüm kayıtlarını siler: `occurred_at` değeri 25 aydan eski olaylar ve son görülmesi
 * 25 aydan eski ziyaretçiler. Sınır veritabanı saatine göre hesaplanır; silinen satır sayılarını döner.
 */
export async function purgeExpiredSiteAnalytics(db: Pick<Db, "delete">): Promise<RetentionResult> {
  const cutoff = sql`now() - make_interval(months => ${ANALYTICS_RETENTION_MONTHS})`;
  const removedEvents = await db.delete(siteAnalyticsEvents).where(sql`${siteAnalyticsEvents.occurredAt} < ${cutoff}`);
  const removedVisitors = await db
    .delete(siteAnalyticsVisitors)
    .where(sql`${siteAnalyticsVisitors.lastSeenAt} < ${cutoff}`);
  return { events: removedEvents.rowCount ?? 0, visitors: removedVisitors.rowCount ?? 0 };
}

let lastRunAt: number | null = null;

/**
 * Saklama temizliğini süreç başına en çok 24 saatte bir, arka planda başlatır (bellekteki zaman damgası).
 * Kayıt isteğini bekletmez; hata yutulur ve günlüğe yazılır. Temizlik başlatıldıysa sözünü, yoksa null döner.
 */
export function scheduleSiteAnalyticsRetention(
  db: Pick<Db, "delete">,
  now: number = Date.now(),
): Promise<void> | null {
  if (lastRunAt !== null && now - lastRunAt < RETENTION_INTERVAL_MS) return null;
  lastRunAt = now;
  return purgeExpiredSiteAnalytics(db).then(
    () => undefined,
    (error: unknown) => logError("site-analytics.retention", error),
  );
}

/** Yalnızca testler için: süreç içi zaman damgasını sıfırlar. */
export function resetSiteAnalyticsRetentionClock(): void {
  lastRunAt = null;
}
