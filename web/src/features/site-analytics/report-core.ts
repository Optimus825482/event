// Ölçüm raporlarının ortak çekirdeği: yetki, dönem sınırları, "insan" süzgeci ve tutarlı okuma işlemi.
import { sql, type SQL } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { ForbiddenError } from "@/features/auth/errors";
import { authorize, type PolicyActor } from "@/features/auth/policy";
import { inDepartment, isAdmin } from "@/features/auth/scope";
import { APP_TIME_ZONE, dateToZonedWallClock, zonedDayStart, zonedNextDayStart } from "@/lib/time-zone";
import { BOT_SCORE_SUSPECT } from "./bot-score";
import type { InsightDays } from "./view-params";

export type ReportDb = Db | Tx;

export { INSIGHT_PERIODS, type InsightDays } from "./view-params";

/** Bir sayfa görüntülemesi bu kadar süre görünür kaldıysa (ya da etkileşim olduysa) ziyaret "etkileşimli" sayılır. */
export const ENGAGED_MS_THRESHOLD = 5000;

/** Ölçüm verisi Entertainment'ın alanıdır: etkinlik görüntüleme yetkisi + admin ya da Entertainment üyeliği. */
export function authorizeSiteAnalytics(actor: PolicyActor): void {
  authorize(actor, "events", "view");
  if (!isAdmin(actor) && !inDepartment(actor, "entertainment")) throw new ForbiddenError();
}

/**
 * Rapor okumaları tek anlık görüntüden yapılır (finans modülündeki desen): sekmenin sorguları birbirinden sapmaz.
 * İşlem içindeki sorgular tek bağlantıyı paylaşır; bu yüzden sırayla beklenir, `Promise.all` kullanılmaz.
 */
export function readSiteReport<T>(db: Db, read: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(read, { isolationLevel: "repeatable read", accessMode: "read only" });
}

/** Ham SQL parçaları `site_analytics_events` tablosunu `a` takma adıyla okur. */
export const ts = (date: Date): SQL => sql`${date.toISOString()}::timestamptz`;
// Bölge sabiti satır içine yazılır: parametre olursa SELECT ve GROUP BY ifadeleri eş sayılmaz.
export const TZ = sql.raw(`'${APP_TIME_ZONE}'`);
/** Varsayılan süzgeç: yalnız insan sayılan kayıtlar. */
export const HUMAN = sql.raw(`a.bot_score < ${BOT_SCORE_SUSPECT}`);
export const NOT_HUMAN = sql.raw(`a.bot_score >= ${BOT_SCORE_SUSPECT}`);
/** Sayfa görüntüleme satırları: etkinlik sayfaları `event_view`, diğerleri `page_view` olarak gelir. */
export const IS_VIEW = sql.raw(`a.kind in ('page_view', 'event_view')`);
/** Etkileşimli görüntüleme: ziyaretçi sayfayla etkileşti ya da sayfa en az 5 sn görünür kaldı. */
export const IS_ENGAGED = sql.raw(`(a.interacted or a.engaged_ms >= ${ENGAGED_MS_THRESHOLD})`);
export const LOCAL_DAY = sql`to_char(a.occurred_at at time zone ${TZ}, 'YYYY-MM-DD')`;

export const inRange = (from: Date, to: Date): SQL => sql`a.occurred_at >= ${ts(from)} and a.occurred_at < ${ts(to)}`;

export type ReportPeriod = {
  days: InsightDays;
  /** Dönemin ilk gününün başlangıcı (APP_TIME_ZONE). */
  from: Date;
  /** Bugünün bitişi (sonraki günün başlangıcı). */
  to: Date;
  /** Aynı uzunluktaki önceki dönemin başlangıcı; önceki dönem `[prevFrom, from)` aralığıdır. */
  prevFrom: Date;
  /** Dönemin gün başlangıçları, eskiden yeniye; son gün bugündür. */
  dayStarts: Date[];
};

/** Gün başlangıçları (eskiden yeniye); son gün bugündür. Yaz saati geçişlerinde de doğru kalır. */
function dayStartsBack(now: Date, count: number): Date[] {
  const starts = [zonedDayStart(now)];
  while (starts.length < count) {
    // Gün 23-25 saat sürer: gün başlangıcından 12 saat öncesi her zaman önceki günün içindedir.
    starts.unshift(zonedDayStart(new Date(starts[0]!.getTime() - 12 * 3_600_000)));
  }
  return starts;
}

/** Son `days` gün (bugün dahil) ve hemen öncesindeki aynı uzunluktaki dönem. */
export function resolvePeriod(now: Date, days: InsightDays): ReportPeriod {
  const starts = dayStartsBack(now, days * 2);
  const dayStarts = starts.slice(days);
  return { days, from: dayStarts[0]!, to: zonedNextDayStart(now), prevFrom: starts[0]!, dayStarts };
}

export const localDate = (instant: Date): string => dateToZonedWallClock(instant).slice(0, 10);

/** `db.execute` sonucunun satırları; sayılar SQL'de `::int` / `::float8` ile dökülür. */
export async function rowsOf<T>(db: ReportDb, query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  return result.rows as T[];
}
