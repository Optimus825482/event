import { eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { isLayoutLockedStage } from "@/domain/planning-stage";
import { eventTables, events, tableTypes, venueTemplates } from "@/db/schema";
import { authorize } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow, listEventTables, totalCapacity } from "@/features/events/service";
import { syncSeatSlots } from "@/features/seating/slots";
import { publish } from "@/features/realtime/publish";
import {
  assertLayoutChangeAllowed,
  assertTemplateApplyAllowed,
  frozenTableIds,
} from "@/features/planning/layout-lock";
import { DomainError } from "@/lib/action";
import {
  isLayoutEditable,
  lockEditableEvent,
  mapLayoutDbError,
  tablesInUse,
  writeLayout,
  type EventTableRow,
  type WriteLayoutResult,
} from "./layout-core";
import {
  normalizeLabel,
  parseDecor,
  type ApplyTemplateInput,
  type Decor,
  type DecorInput,
  type SaveAsTemplateInput,
  type TableInput,
  type TemplateLayout,
} from "./schemas";
import { parseTemplateLayout } from "./template-layout";
import { assertTemplateVisible, getTemplateOrThrow } from "./templates-service";

export type { EventTableRow } from "./layout-core";

export type SaveLayoutServiceInput = { eventId: string; tables: TableInput[]; decor: DecorInput };

/**
 * Yerleşimi tek transaction'da kaydeder: kimlikli masalar güncellenir, kimliksizler eklenir,
 * girdide olmayanlar silinir. Kullanımdaki (rezervasyon/atama/grup) bir masa silinmek istenirse
 * hiçbir değişiklik yazılmaz ve `conflict` mesajı masa etiketlerini listeler.
 * `events.total_capacity` aynı transaction'da masalardan yeniden hesaplanır.
 * Satış başladıktan sonra da kayıt serbesttir; yalnızca taahhütlü masalarda yasak değişiklik varsa
 * hiçbir şey yazılmaz (`assertLayoutChangeAllowed`).
 */
export async function saveLayout(db: Db, actor: Actor, input: SaveLayoutServiceInput): Promise<WriteLayoutResult> {
  try {
    return await db.transaction(async (tx) => {
      const event = await lockEditableEvent(tx, actor, input.eventId);
      await assertLayoutChangeAllowed(tx, event, input.tables);
      const result = await writeLayout(tx, input.eventId, input.tables, input.decor);
      await syncSeatSlots(tx, input.eventId);
      await publish(tx, { type: "table.updated", eventId: input.eventId });
      await publish(tx, { type: "seats.changed", eventId: input.eventId });
      return result;
    });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    return mapLayoutDbError(error);
  }
}

export type VenueLayout = {
  event: { id: string; name: string; status: (typeof events.$inferSelect)["status"]; venueTemplateId: string | null };
  tables: EventTableRow[];
  decor: Decor;
  /**
   * Silinemeyen (rezervasyonu/ataması olan) masalar: "kullanımda" anlamındadır, satış kilidi değildir.
   * Satış kilidi `layoutLocked` / `frozenTableIds` ile ayrıca taşınır (ad, planın gereği korundu).
   */
  lockedTableIds: string[];
  /** Satış başladığı için yerleşim kilidi etkin (`on_sale`/`sales_closed`): taahhütlü masalar kilitli. */
  layoutLocked: boolean;
  /** Tam kilit yok: satış açıkken de alan düzenlenebilir (taahhütlü masalar hariç). Geriye dönük uyum için her zaman `false`. */
  layoutReadOnly: boolean;
  /** Kilit altında değiştirilemeyen (taahhütlü) masalar; kilit yoksa boş. */
  frozenTableIds: string[];
  editable: boolean;
  totalCapacity: number;
};

/** Yerleşim venues modülüne aittir: okumak için `venues:view` gerekir (etkinlik okuma denetimine ek olarak). */
export async function getVenueLayout(db: Db, actor: Actor, eventId: string): Promise<VenueLayout> {
  authorize(actor, "venues", "view");
  const event = await getEventOrThrow(db, eventId);
  const tables = await listEventTables(db, eventId);
  const used = await tablesInUse(
    db,
    eventId,
    tables.map((t) => t.id),
  );
  return {
    event: { id: event.id, name: event.name, status: event.status, venueTemplateId: event.venueTemplateId },
    tables,
    decor: parseDecor(event.layoutDecor),
    lockedTableIds: tables.filter((t) => used.has(t.id)).map((t) => t.id),
    layoutLocked: isLayoutLockedStage(event.planningStage),
    layoutReadOnly: false,
    frozenTableIds: await frozenTableIds(db, event),
    editable: isLayoutEditable(event),
    totalCapacity: await totalCapacity(db, eventId),
  };
}

export type ApplyTemplateResult = WriteLayoutResult & {
  /** Kullanımda olduğu için korunan mevcut masalar. */
  keptLabels: string[];
  /** Korunan bir masayla aynı etikete sahip olduğu için eklenmeyen şablon masaları. */
  skippedLabels: string[];
};

/**
 * Şablonu etkinliğe uygular. Satış açıkken de uygulanabilir; taahhütlü (rezervasyon, Casino tahsisi,
 * satılan/tutulan bilet) ve kullanımdaki mevcut masalar korunur (konumları dahil); diğer masalar
 * silinir ve şablon masaları eklenir. Korunan masayla etiketi çakışan şablon masası atlanır.
 * Dekor şablondakiyle değiştirilir; şablonun kullanım sayısı artar.
 */
export async function applyVenueTemplate(db: Db, actor: Actor, input: ApplyTemplateInput): Promise<ApplyTemplateResult> {
  try {
    return await db.transaction(async (tx) => {
      const event = await lockEditableEvent(tx, actor, input.eventId);
      await assertTemplateApplyAllowed(tx, event);
      const template = await getTemplateOrThrow(tx, input.templateId);
      assertTemplateVisible(actor, template);
      const layout = parseTemplateLayout(template.layoutData);

      const existing = await listEventTables(tx, input.eventId);
      const used = await tablesInUse(
        tx,
        input.eventId,
        existing.map((t) => t.id),
      );
      // Satış açıkken taahhütlü masalar şablonla değiştirilmez (kilitli aşama dışında `[]`).
      for (const id of await frozenTableIds(tx, event)) used.add(id);
      const kept = existing.filter((t) => used.has(t.id));
      const keptKeys = new Set(kept.map((t) => normalizeLabel(t.label)));
      const knownTypes = await existingTableTypeIds(tx, layout);

      const skippedLabels: string[] = [];
      const fromTemplate: TableInput[] = [];
      for (const t of layout.tables) {
        if (keptKeys.has(normalizeLabel(t.label))) {
          skippedLabels.push(t.label);
          continue;
        }
        fromTemplate.push({ ...t, tableTypeId: t.tableTypeId && knownTypes.has(t.tableTypeId) ? t.tableTypeId : null });
      }
      const keptInputs: TableInput[] = kept.map((t) => ({
        id: t.id,
        label: t.label,
        capacity: t.capacity,
        tableTypeId: t.tableTypeId,
        x: t.x,
        y: t.y,
        rotation: t.rotation,
        isLoca: t.isLoca,
        isVip: t.isVip,
        isPinned: t.isPinned,
        size: t.size,
        floor: t.floor,
        sortNumber: t.sortNumber,
      }));

      const result = await writeLayout(tx, input.eventId, [...keptInputs, ...fromTemplate], layout.decor);
      await tx
        .update(events)
        .set({ venueTemplateId: template.id })
        .where(eq(events.id, input.eventId));
      await tx
        .update(venueTemplates)
        .set({ usageCount: sql`${venueTemplates.usageCount} + 1` })
        .where(eq(venueTemplates.id, template.id));
      await publish(tx, { type: "table.updated", eventId: input.eventId });
      return { ...result, keptLabels: kept.map((t) => t.label), skippedLabels };
    });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    return mapLayoutDbError(error);
  }
}

async function existingTableTypeIds(tx: Pick<Db, "select">, layout: TemplateLayout): Promise<Set<string>> {
  const ids = layout.tables.map((t) => t.tableTypeId).filter((id): id is string => id !== null);
  if (ids.length === 0) return new Set();
  const rows = await tx
    .select({ id: tableTypes.id })
    .from(tableTypes)
    .where(inArray(tableTypes.id, [...new Set(ids)]));
  return new Set(rows.map((r) => r.id));
}

/** Etkinliğin mevcut masalarını ve dekorunu yeni bir şablon olarak kaydeder (sahibi işlemi yapan). */
export async function saveAsTemplate(db: Db, actor: Actor, input: SaveAsTemplateInput) {
  const event = await getEventOrThrow(db, input.eventId);
  const tables = await db
    .select()
    .from(eventTables)
    .where(eq(eventTables.eventId, input.eventId))
    .orderBy(eventTables.label);
  const layoutData: TemplateLayout = {
    version: 1,
    tables: tables.map((t) => ({
      label: t.label,
      capacity: t.capacity,
      tableTypeId: t.tableTypeId,
      x: t.x,
      y: t.y,
      rotation: t.rotation,
      isLoca: t.isLoca,
      isVip: t.isVip,
      isPinned: t.isPinned,
      size: t.size,
      floor: t.floor,
      sortNumber: t.sortNumber,
    })),
    decor: parseDecor(event.layoutDecor),
  };
  const [row] = await db
    .insert(venueTemplates)
    .values({
      name: input.name.trim(),
      description: input.description?.trim() || null,
      isPublic: input.isPublic ?? false,
      layoutData,
      createdById: actor.id,
    })
    .returning();
  if (!row) throw new Error("şablon eklenemedi");
  return row;
}
