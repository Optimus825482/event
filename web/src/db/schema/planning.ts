import { sql } from "drizzle-orm";
import { check, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { pk, tstz } from "./columns";
import { eventStatus, events, planningStage } from "./events";

/** Planlama aşaması geçiş geçmişi (ileri, geri, yeniden açma). */
export const eventStageTransitions = pgTable(
  "event_stage_transitions",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    fromStage: planningStage("from_stage").notNull(),
    toStage: planningStage("to_stage").notNull(),
    kind: text("kind").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    // clock_timestamp(): now() işlem başlangıcını verir, tek işlemdeki geçişlerin sırası belirsiz kalırdı.
    createdAt: tstz("created_at").notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    check("event_stage_transitions_kind_valid", sql`${t.kind} IN ('advance','revert','reopen')`),
    index("event_stage_transitions_event_created_idx").on(t.eventId, t.createdAt),
  ],
);

/** Etkinlik durumu geçiş geçmişi (taslak, yayında, aktif, tamamlandı, iptal). `actor_id` boşsa geçişi sistem yapmıştır. */
export const eventStatusTransitions = pgTable(
  "event_status_transitions",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    fromStatus: eventStatus("from_status").notNull(),
    toStatus: eventStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    // clock_timestamp(): now() işlem başlangıcını verir, tek işlemdeki geçişlerin sırası belirsiz kalırdı.
    createdAt: tstz("created_at").notNull().default(sql`clock_timestamp()`),
  },
  (t) => [index("event_status_transitions_event_created_idx").on(t.eventId, t.createdAt)],
);
