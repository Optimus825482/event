import { and, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { artists, eventSiteContent, events, eventTables, tableGroups } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { PlanningStage } from "@/domain/planning-stage";
import { SALE_CATEGORY_LABELS } from "@/domain/seating";
import { categoriesMissingFinalPrice } from "@/features/finance/price-service";
import { IMAGE_SLOT_LABELS, imageStatusOf } from "@/features/sales-site/image-status";

export const PRECONDITION_MESSAGES = {
  noTables: "Yerleşimde en az bir masa olmalı",
  noTableGroups: "En az bir masa grubu oluşturulmalı",
  notSellable: "Satış yalnızca yayımlanmış ya da aktif etkinlikte açılabilir",
  noOnlineTables: "Satışa açık en az bir masa olmalı",
  missingImages: (labels: readonly string[]) => `Satış sitesi için eksik görsel var: ${labels.join(", ")}`,
  missingDescription: "Satış sitesi için etkinlik açıklaması (özet) girilmemiş",
  missingFinalPrice: (labels: readonly string[]) => `Kesin fiyatı girilmemiş kategori var: ${labels.join(", ")}`,
} as const;

async function exists(ex: Db | Tx, table: typeof eventTables | typeof tableGroups, eventId: string): Promise<boolean> {
  const [row] = await ex
    .select({ one: sql<number>`1` })
    .from(table)
    .where(eq(table.eventId, eventId))
    .limit(1);
  return row !== undefined;
}

async function hasOnlineTable(ex: Db | Tx, eventId: string): Promise<boolean> {
  const [row] = await ex
    .select({ one: sql<number>`1` })
    .from(eventTables)
    .where(and(eq(eventTables.eventId, eventId), eq(eventTables.allocation, "online")))
    .limit(1);
  return row !== undefined;
}

async function salesSiteBlockers(ex: Db | Tx, eventId: string): Promise<string[]> {
  const [row] = await ex
    .select({
      coverImage: events.coverImage,
      description: events.description,
      artistId: events.artistId,
      heroImage: eventSiteContent.heroImage,
      summary: eventSiteContent.summary,
      artistImage: artists.image,
    })
    .from(events)
    .leftJoin(eventSiteContent, eq(eventSiteContent.eventId, events.id))
    .leftJoin(artists, eq(artists.id, events.artistId))
    .where(eq(events.id, eventId))
    .limit(1);
  if (!row) return [];
  const blockers: string[] = [];
  const img = imageStatusOf({
    coverImage: row.coverImage,
    heroImage: row.heroImage,
    artistId: row.artistId,
    artistImage: row.artistImage,
  });
  if (img.missing.length > 0) {
    blockers.push(PRECONDITION_MESSAGES.missingImages(img.missing.map((s) => IMAGE_SLOT_LABELS[s])));
  }
  const hasDescription = Boolean(row.summary?.trim() || row.description?.trim());
  if (!hasDescription) {
    blockers.push(PRECONDITION_MESSAGES.missingDescription);
  }
  return blockers;
}

/**
 * `to` aşamasına (ileri ya da yeniden açma) ulaşmak için karşılanmamış önkoşullar; boş dizi = geçilebilir.
 * "Masalar sınıflandı", "Casino tahsisi tamam" ve "Fiyatlandı" bu fazda elle onaydır (önkoşulsuz);
 * Faz 4–5 kendi kurallarını buraya ekler.
 */
export async function checkPreconditions(
  ex: Db | Tx,
  event: { id: string; status: EventStatus },
  to: PlanningStage,
): Promise<string[]> {
  switch (to) {
    case "layout_ready":
      return (await exists(ex, eventTables, event.id)) ? [] : [PRECONDITION_MESSAGES.noTables];
    case "staffing_ready":
      return (await exists(ex, tableGroups, event.id)) ? [] : [PRECONDITION_MESSAGES.noTableGroups];
    case "on_sale": {
      const blockers: string[] = [];
      if (event.status !== "published" && event.status !== "active") blockers.push(PRECONDITION_MESSAGES.notSellable);
      if (!(await hasOnlineTable(ex, event.id))) blockers.push(PRECONDITION_MESSAGES.noOnlineTables);
      blockers.push(...(await salesSiteBlockers(ex, event.id)));
      return blockers;
    }
    case "priced": {
      const missing = await categoriesMissingFinalPrice(ex, event.id);
      return missing.length === 0
        ? []
        : [PRECONDITION_MESSAGES.missingFinalPrice(missing.map((c) => SALE_CATEGORY_LABELS[c]))];
    }
    default:
      return [];
  }
}
