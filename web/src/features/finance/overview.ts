import { notFound } from "next/navigation";
import type { Db, Tx } from "@/db/client";
import { db } from "@/db/client";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import type { SaleCategory } from "@/domain/seating";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import type { SeatPrice } from "@/features/seating/prices";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import type { ArtistTaxKind } from "./artist-tax";
import {
  type CasinoCostMode,
  type FinanceBasis,
  type FinanceCategory,
  type FinanceDirection,
  type FinanceSource,
  isCasinoCostItem,
} from "./constants";
import { readFinanceCore, todayInAppZone } from "./core";
import type { FinanceHeadcount } from "./headcount";
import type { FinanceMetrics } from "./metrics";
import { getFinancePlan } from "./plan-service";
import { categoriesMissingFinalPrice } from "./price-service";
import type { FinanceSummary } from "./queries";
import type { FinanceRevenue } from "./revenue";

export type FinanceOverview = {
  event: { id: string; name: string; startsAt: string; status: EventStatus; planningStage: PlanningStage };
  currency: string;
  /** Bugünün tarihi (`YYYY-AA-GG`, uygulama saat dilimi); vadesi geçen ödemeleri işaretler. */
  today: string;
  summary: FinanceSummary;
  /** Bilet geliri dahil gelir tablosu; net ve hedef karşılaştırması bundan türer. */
  revenue: FinanceRevenue;
  /** Kişi sayıları: kişi başı kalemlerin çarpanı ve Casino/kapı verisi. */
  headcount: FinanceHeadcount;
  metrics: FinanceMetrics;
  items: {
    id: string;
    direction: FinanceDirection;
    category: FinanceCategory;
    label: string;
    /** Etkin tutarlar: kişi başı kalemde birim × kişi. */
    estimatedAmount: string;
    actualAmount: string | null;
    /** Gerçekleşen elle girilmedi, gelen kişi sayısından hesaplandı. */
    actualIsAuto: boolean;
    /** Elle girilmiş gerçekleşen tutar (form alanı için). */
    enteredActual: string | null;
    note: string | null;
    basis: FinanceBasis;
    unitAmount: string | null;
    source: FinanceSource;
    vendor: string | null;
    dueDate: string | null;
    paidAt: string | null;
    /** Plandan otomatik oluşan Casino payı kalemi; elle düzenlenmez. */
    auto: boolean;
    /** Sanatçı ücretinin oranları (yüzde); yalnızca ana kalemde doludur. */
    vatRate: string | null;
    withholdingRate: string | null;
    /** Sanatçı ücretinden türetilen vergi satırı; ana kalem düzenlenince kendiliğinden değişir. */
    tax: ArtistTaxKind | null;
  }[];
  plan: {
    targetProfit: string;
    casinoCostMode: CasinoCostMode;
    casinoTransferPrice: string;
    recommendedAt: string | null;
  };
  seats: Record<SaleCategory, number>;
  seatPrices: Record<SaleCategory, SeatPrice>;
  missingFinalPrice: SaleCategory[];
  pricesLocked: boolean;
  permissions: { create: boolean; edit: boolean; delete: boolean };
};

async function readOverview(tx: Db | Tx, actor: Actor, eventId: string): Promise<FinanceOverview> {
  const event = await getEventOrThrow(tx, eventId);
  const { summary, items, headcount, seatPrices, recommendation, revenue, metrics } = await readFinanceCore(tx, eventId);
  const plan = await getFinancePlan(tx, eventId);
  const missingFinalPrice = await categoriesMissingFinalPrice(tx, eventId);
  return {
    event: {
      id: event.id,
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      status: event.status,
      planningStage: event.planningStage,
    },
    currency: summary.currency,
    today: todayInAppZone(),
    summary,
    revenue,
    headcount,
    metrics,
    items: items.map((row) => ({
      id: row.id,
      direction: row.direction,
      category: row.category,
      label: row.label,
      estimatedAmount: row.estimatedAmount,
      actualAmount: row.actualAmount,
      actualIsAuto: row.actualIsAuto,
      enteredActual: row.actualIsAuto ? null : row.actualAmount,
      note: row.note,
      basis: row.basis,
      unitAmount: row.unitAmount,
      source: row.source,
      vendor: row.vendor,
      dueDate: row.dueDate,
      paidAt: row.paidAt ? row.paidAt.toISOString() : null,
      auto: summary.casinoCostMode === "transfer" && isCasinoCostItem(row),
      vatRate: row.vatRate,
      withholdingRate: row.withholdingRate,
      tax: row.tax?.kind ?? null,
    })),
    plan: {
      targetProfit: plan.targetProfit,
      casinoCostMode: plan.casinoCostMode,
      casinoTransferPrice: plan.casinoTransferPrice,
      recommendedAt: plan.recommendedAt ? plan.recommendedAt.toISOString() : null,
    },
    seats: recommendation.assumptions.seats,
    seatPrices,
    missingFinalPrice,
    pricesLocked: event.status === "completed" || event.status === "cancelled",
    permissions: {
      create: can(actor, "finance", "create"),
      edit: can(actor, "finance", "edit"),
      delete: can(actor, "finance", "delete"),
    },
  };
}

/** Finans ekranı verisi; tutarlı görüntü için tek işlemde okunur. */
export async function getFinanceOverview(ex: Db | Tx, actor: Actor, eventId: string): Promise<FinanceOverview> {
  authorize(actor, "finance", "view");
  // `Tx` (drizzle işlem nesnesi) `rollback` taşır, `Db` taşımaz: işlem içindeysek iç içe işlem açmadan
  // çağıranın görüntüsünden okuruz. `Db` için çok sorgulu tutarlı görüntü: yinelenebilir okuma, salt okunur.
  if ("rollback" in ex) return readOverview(ex, actor, eventId);
  return ex.transaction((tx) => readOverview(tx, actor, eventId), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

/** Finans sayfası verisi. Kimlik geçersizse ya da etkinlik yoksa 404; yetkisizse `ForbiddenError` yukarı çıkar. */
export async function loadFinancePage(id: string): Promise<FinanceOverview> {
  const actor = await requirePolicyActor();
  if (!isUuid(id)) notFound();
  try {
    return await getFinanceOverview(db, actor, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  }
}
