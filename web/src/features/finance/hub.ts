import { visibleInPanels } from "@/features/demo/flag";
import { and, asc, desc, inArray, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { foldedLike } from "@/db/folded-like";
import { events } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import { addMoney as addSigned } from "@/features/archive/money";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { readFinanceCore } from "./core";
import type { FinanceRevenue } from "./revenue";

export const FINANCE_HUB_LIMIT = 60;

export type FinanceHubScope = "upcoming" | "past";

export type FinanceHubRow = {
  eventId: string;
  name: string;
  startsAt: string;
  status: EventStatus;
  currency: string;
  itemCount: number;
  estimatedIncome: string;
  actualIncome: string;
  estimatedExpense: string;
  actualExpense: string;
  /** Net = gelir − gider (bilet geliri dahil); negatif olabilir. */
  estimatedNet: string;
  actualNet: string;
  targetProfit: string;
  ticketsSold: number;
  sellableSeats: number;
  /** Satılan bilet / satılabilir sandalye (yüzde). */
  sellThrough: number | null;
  /** Casino'ya ayrılan masaların toplam kapasitesi (sandalye). */
  casinoCapacity: number;
  /** Satılabilir sandalye + Casino kapasitesi. */
  totalSeats: number;
  /** Etkin rezervasyonlar FK gereği (reservations_casino_table_fk) yalnızca Casino masalarındadır. */
  casinoReserved: number;
  /** Karşılanmış (giriş yapmış) Casino misafiri. */
  casinoArrived: number;
  /** Casino rezerve edilen / kapasite (yüzde); kapasite yoksa null. */
  casinoFillRate: number | null;
  /** Öngörünün dayandığı fiyat; `none` ise fiyat girilmemiştir. */
  priceStatus: FinanceRevenue["projectionBasis"];
  unpaid: string;
  overdueCount: number;
};

export type FinanceHubTotals = {
  currency: string;
  events: number;
  estimatedIncome: string;
  actualIncome: string;
  estimatedExpense: string;
  actualExpense: string;
  estimatedNet: string;
  actualNet: string;
  unpaid: string;
};

export type FinanceHub = {
  rows: FinanceHubRow[];
  /** Para birimi başına toplamlar (farklı para birimleri birbirine eklenmez). */
  totals: FinanceHubTotals[];
  truncated: boolean;
};

const SCOPE_STATUSES: Record<FinanceHubScope, EventStatus[]> = {
  upcoming: ["draft", "published", "active"],
  past: ["completed"],
};

const TOTAL_KEYS = [
  "estimatedIncome",
  "actualIncome",
  "estimatedExpense",
  "actualExpense",
  "estimatedNet",
  "actualNet",
  "unpaid",
] as const;

/** `%` ve `_` aramada düz karakterdir. */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;

/**
 * Finans menüsü: etkinlik başına gelir (bilet dahil), gider, net ve doluluk. İptal etkinlikler ve (demo anahtarı kapalıyken) demo etkinlikler
 * listelenmez. Her etkinlik detay ekranıyla aynı çekirdek hesabı kullanır.
 */
export async function listFinanceHub(
  db: Db,
  actor: Actor,
  filter: { scope?: FinanceHubScope; search?: string | undefined } = {},
): Promise<FinanceHub> {
  authorize(actor, "finance", "view");
  const scope = filter.scope ?? "upcoming";

  const conditions: SQL[] = [inArray(events.status, SCOPE_STATUSES[scope]), visibleInPanels()];
  const search = filter.search?.trim();
  if (search) conditions.push(foldedLike(events.name, likePattern(search)));

  const found = await db
    .select({ id: events.id, name: events.name, startsAt: events.startsAt, status: events.status })
    .from(events)
    .where(and(...conditions))
    // Yaklaşanlar en yakından, geçmişler en yeniden başlar.
    .orderBy(scope === "upcoming" ? asc(events.startsAt) : desc(events.startsAt))
    .limit(FINANCE_HUB_LIMIT + 1);
  const listed = found.slice(0, FINANCE_HUB_LIMIT);

  const rows: FinanceHubRow[] = [];
  // Etkinlik başına tek tutarlı görüntü; bağlantı havuzunu doldurmamak için sırayla okunur.
  for (const event of listed) {
    const core = await db.transaction((tx) => readFinanceCore(tx, event.id), {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
    rows.push({
      eventId: event.id,
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      status: event.status,
      currency: core.summary.currency,
      itemCount: core.items.length,
      estimatedIncome: core.revenue.estimatedIncome,
      actualIncome: core.revenue.actualIncome,
      estimatedExpense: core.revenue.estimatedExpense,
      actualExpense: core.revenue.actualExpense,
      estimatedNet: core.revenue.estimatedNet,
      actualNet: core.revenue.actualNet,
      targetProfit: core.summary.targetProfit,
      ticketsSold: core.revenue.ticketsSold,
      sellableSeats: core.revenue.sellableSeats,
      sellThrough: core.metrics.sellThrough,
      casinoCapacity: core.headcount.casinoCapacity,
      totalSeats: core.headcount.expected,
      casinoReserved: core.headcount.casinoReserved,
      casinoArrived: core.headcount.casinoArrived,
      casinoFillRate: core.metrics.casino.fillRate,
      priceStatus: core.revenue.projectionBasis,
      unpaid: core.metrics.payables.unpaid,
      overdueCount: core.metrics.payables.overdueCount,
    });
  }

  const totals: FinanceHubTotals[] = [];
  for (const row of rows) {
    let total = totals.find((entry) => entry.currency === row.currency);
    if (!total) {
      total = {
        currency: row.currency,
        events: 0,
        estimatedIncome: "0.00",
        actualIncome: "0.00",
        estimatedExpense: "0.00",
        actualExpense: "0.00",
        estimatedNet: "0.00",
        actualNet: "0.00",
        unpaid: "0.00",
      };
      totals.push(total);
    }
    total.events += 1;
    for (const key of TOTAL_KEYS) total[key] = addSigned(total[key], row[key]);
  }

  return { rows, totals, truncated: found.length > FINANCE_HUB_LIMIT };
}
