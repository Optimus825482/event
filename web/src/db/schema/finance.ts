import { sql } from "drizzle-orm";
import { check, date, index, integer, numeric, pgTable, text, uuid } from "drizzle-orm/pg-core";
// drizzle-kit tsconfig yol takma adlarını çözmeyebilir; göreli içe aktarım.
import type {
  CasinoCostMode,
  FinanceBasis,
  FinanceCategory,
  FinanceDirection,
  FinanceSource,
} from "../../features/finance/constants";
import { users } from "./auth";
import { money, pk, timestamps, tstz } from "./columns";
import { events } from "./events";

/** Etkinlik başına finans planı: hedef kâr ve Casino maliyet kipi; satır yoksa varsayılanlar geçerlidir. */
export const eventFinancePlans = pgTable(
  "event_finance_plans",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    targetProfit: money("target_profit"),
    casinoCostMode: text("casino_cost_mode").$type<CasinoCostMode>().notNull().default("free"),
    casinoTransferPrice: money("casino_transfer_price"),
    /** Son tavsiye fiyat hesabının zamanı. */
    recommendedAt: tstz("recommended_at"),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    check("event_finance_plans_target_non_negative", sql`${t.targetProfit} >= 0`),
    check("event_finance_plans_casino_mode_valid", sql`${t.casinoCostMode} IN ('free', 'transfer')`),
    check("event_finance_plans_transfer_price_non_negative", sql`${t.casinoTransferPrice} >= 0`),
  ],
);

/** Etkinliğin gider ve gelir kalemleri (bilet geliri hariç); tahmini ve gerçekleşen tutarlar. */
export const eventFinanceItems = pgTable(
  "event_finance_items",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    direction: text("direction").$type<FinanceDirection>().notNull(),
    category: text("category").$type<FinanceCategory>().notNull(),
    label: text("label").notNull(),
    estimatedAmount: money("estimated_amount"),
    // money() not null üretir; gerçekleşen tutar girilene kadar boştur.
    actualAmount: numeric("actual_amount", { precision: 12, scale: 2 }),
    note: text("note"),
    /** `fixed`: tutar elle girilir. `per_guest`: tutar = `unit_amount` × kişi sayısı (okurken hesaplanır). */
    basis: text("basis").$type<FinanceBasis>().notNull().default("fixed"),
    unitAmount: numeric("unit_amount", { precision: 12, scale: 2 }),
    /** Yalnızca sanatçı ücretinde: yüzde oranlar. Vergi satırları saklanmaz, okurken net ücretten türetilir. */
    vatRate: numeric("vat_rate", { precision: 4, scale: 2 }),
    withholdingRate: numeric("withholding_rate", { precision: 4, scale: 2 }),
    /** Kalemi giren departman; F&B kendi panelinden yalnızca `fnb` kaynaklı kalemleri yönetir. */
    source: text("source").$type<FinanceSource>().notNull().default("entertainment"),
    vendor: text("vendor"),
    dueDate: date("due_date"),
    paidAt: tstz("paid_at"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    check("event_finance_items_direction_valid", sql`${t.direction} IN ('expense', 'income')`),
    check(
      "event_finance_items_category_valid",
      sql`${t.category} IN ('artist_fee', 'production', 'fnb', 'staff', 'marketing', 'sponsorship', 'other')`,
    ),
    check(
      "event_finance_items_amounts_non_negative",
      sql`${t.estimatedAmount} >= 0 AND (${t.actualAmount} IS NULL OR ${t.actualAmount} >= 0)`,
    ),
    check("event_finance_items_basis_valid", sql`${t.basis} IN ('fixed', 'per_guest')`),
    check("event_finance_items_source_valid", sql`${t.source} IN ('entertainment', 'fnb')`),
    check(
      "event_finance_items_unit_amount_valid",
      sql`(${t.basis} = 'fixed' AND ${t.unitAmount} IS NULL) OR (${t.basis} = 'per_guest' AND ${t.unitAmount} IS NOT NULL AND ${t.unitAmount} >= 0)`,
    ),
    check(
      "event_finance_items_tax_rates_valid",
      sql`(${t.vatRate} IS NULL OR ${t.vatRate} >= 0) AND (${t.withholdingRate} IS NULL OR ${t.withholdingRate} >= 0) AND ((${t.vatRate} IS NULL AND ${t.withholdingRate} IS NULL) OR (${t.category} = 'artist_fee' AND ${t.direction} = 'expense'))`,
    ),
    index("event_finance_items_event_sort_idx").on(t.eventId, t.sortOrder),
  ],
);
