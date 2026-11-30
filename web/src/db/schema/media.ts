import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { pk, timestamps } from "./columns";
import { events } from "./events";

/** Galeri kaynağı: görsel tasarım stüdyosu çıktısı ya da doğrudan yükleme. */
export const EVENT_MEDIA_KINDS = ["design", "upload"] as const;
export type EventMediaKind = (typeof EVENT_MEDIA_KINDS)[number];

/**
 * Medya galerisi; `path` yükleme köküne göre göreli WebP yoludur (ör. `event/<uuid>.webp`).
 * `eventId` boşsa görsel genel galeri havuzundadır ve herhangi bir etkinliğin slotuna atanabilir.
 */
export const eventMedia = pgTable(
  "event_media",
  {
    id: pk(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    kind: text("kind").notNull(),
    width: integer("width"),
    height: integer("height"),
    createdById: uuid("created_by_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    check("event_media_kind_valid", sql`${t.kind} IN ('design','upload')`),
    index("event_media_event_created_idx").on(t.eventId, t.createdAt),
  ],
);

/** Görsel tasarım stüdyosu çıktısı: etkinlik + tür başına tek tasarım. */
export const VISUAL_DESIGN_KINDS = ["hero", "cover", "poster", "social", "artist"] as const;
export type VisualDesignKind = (typeof VISUAL_DESIGN_KINDS)[number];

export const visualDesigns = pgTable(
  "visual_designs",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    design: jsonb("design").notNull(),
    updatedById: uuid("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [
    check("visual_designs_kind_valid", sql`${t.kind} IN ('hero','cover','poster','social','artist')`),
    unique("visual_designs_event_kind_uq").on(t.eventId, t.kind),
  ],
);
