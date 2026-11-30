import type { Db, Tx } from "@/db/client";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getOrganizationReport, type CasinoReport } from "@/features/reports/organization";

type Executor = Db | Tx;

/** Rapor sayfasında özeti hesaplanan en fazla etkinlik (kapsam başına); gerisi yalnızca PDF bağlantısı gösterir. */
export const CASINO_SUMMARY_LIMIT = 5;

export type CasinoReportSummary = Pick<
  CasinoReport,
  "casinoTableCount" | "reservedCount" | "checkedInCount" | "pendingCount" | "noShowCount" | "cancelledCount"
>;

/**
 * Etkinliklerin Casino rapor özeti; ayrım (rezerve / giriş yapan / bekleyen / gelmedi / iptal) PDF ile
 * aynı olsun diye `getOrganizationReport` yeniden kullanılır. Rapor etkinlik başına birkaç sorgu
 * çalıştırdığından yalnızca ilk `CASINO_SUMMARY_LIMIT` kimlik hesaplanır. Okunamayan etkinlik atlanır.
 */
export async function getCasinoReportSummaries(
  db: Executor,
  actor: Actor,
  eventIds: readonly string[],
): Promise<Map<string, CasinoReportSummary>> {
  authorize(actor, "reservations", "view");
  const result = new Map<string, CasinoReportSummary>();
  for (const eventId of eventIds.slice(0, CASINO_SUMMARY_LIMIT)) {
    const report = await getOrganizationReport(db, actor, eventId, "casino").catch(() => null);
    if (report?.department !== "casino") continue;
    const { casinoTableCount, reservedCount, checkedInCount, pendingCount, noShowCount, cancelledCount } = report.casino;
    result.set(eventId, { casinoTableCount, reservedCount, checkedInCount, pendingCount, noShowCount, cancelledCount });
  }
  return result;
}
