import { visibleInPanels } from "@/features/demo/flag";
import { and, asc, eq, gte, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { customers, eventTables, events, reservations } from "@/db/schema";
import type { EventStatus } from "@/domain/event-status";
import type { ReservationStatus } from "@/domain/reservation-status";
import { authorize, can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { reservationSearchCondition } from "@/features/reservations/search";
import { zonedDayStart } from "@/lib/time-zone";

type Executor = Db | Tx;

/** Karşılama ekranında tek seferde gösterilen en fazla satır; aşılırsa `truncated` bildirilir. */
export const HOST_RESULT_LIMIT = 50;

/** Etkinlik seçicide listelenen en fazla etkinlik. */
const HOST_EVENT_LIMIT = 24;

export type HostEvent = { id: string; name: string; startsAt: Date; status: EventStatus };

/**
 * Karşılama için seçilebilir etkinlikler: bugünden (iş saat dilimi) itibaren başlayanlar ve gece
 * yarısını aşıp hâlâ süren (`active`) etkinlikler; en yakın önce. İptal ve tamamlanmış hariç; demo etkinlikler yalnızca demo anahtarı açıkken.
 * İlk satır varsayılan etkinliktir. `reservations:view` ister.
 */
export async function listHostEvents(db: Executor, actor: Actor): Promise<HostEvent[]> {
  authorize(actor, "reservations", "view");
  const dayStart = zonedDayStart(new Date());
  return db
    .select({ id: events.id, name: events.name, startsAt: events.startsAt, status: events.status })
    .from(events)
    .where(
      and(
        visibleInPanels(),
        ne(events.status, "cancelled"),
        ne(events.status, "completed"),
        or(gte(events.startsAt, dayStart), eq(events.status, "active")),
      ),
    )
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(HOST_EVENT_LIMIT);
}

export type HostGuestRow = {
  reservationId: string;
  bookingCode: string;
  /** Rezervasyondaki ad; boşsa ve `customers:view` varsa kayıtlı misafirin adı. */
  guestName: string | null;
  guestCount: number;
  tableLabel: string;
  status: ReservationStatus;
  /** ISO 8601. */
  checkedInAt: string | null;
  /** ISO 8601; doluysa misafir masasındadır. */
  seatedAt: string | null;
};

export type HostGuestResult = {
  /** `awaiting`: sorgu boş, karşılanmayı bekleyenler. `search`: arama sonuçları. */
  mode: "awaiting" | "search";
  rows: HostGuestRow[];
  truncated: boolean;
};

/**
 * Karşılama listesi. Sorgu boşken: check-in yapmış ama masasına ulaştırılmamış misafirler (giriş
 * sırasıyla). Sorgu varken: ad, telefon, masa ya da rezervasyon koduyla, her durumdaki rezervasyon
 * (bekleyenler ve masaya ulaşmayanlar önce). En fazla `HOST_RESULT_LIMIT` satır. `reservations:view` ister.
 */
export async function searchHostGuests(
  db: Executor,
  actor: Actor,
  input: { eventId: string; q?: string | undefined },
): Promise<HostGuestResult> {
  authorize(actor, "reservations", "view");
  const seeCustomers = can(actor, "customers", "view");
  const q = input.q?.trim() || undefined;

  const conditions: SQL[] = [eq(reservations.eventId, input.eventId)];
  if (q) {
    const search = reservationSearchCondition(q, seeCustomers);
    if (search) conditions.push(search);
  } else {
    conditions.push(eq(reservations.status, "checked_in"), isNull(reservations.seatedAt));
  }

  // Aramada önce işlem bekleyenler: masaya ulaştırılacaklar, sonra gelecekler, sonra masadakiler, en sonda kapananlar.
  const priority = sql`case
    when ${reservations.status} = 'checked_in' and ${reservations.seatedAt} is null then 0
    when ${reservations.status} in ('pending', 'confirmed') then 1
    when ${reservations.status} = 'checked_in' then 2
    else 3 end`;

  const rows = await db
    .select({
      reservationId: reservations.id,
      bookingCode: reservations.bookingCode,
      guestName: seeCustomers
        ? sql<string | null>`coalesce(${reservations.guestName}, ${customers.fullName})`
        : sql<string | null>`${reservations.guestName}`,
      guestCount: reservations.guestCount,
      tableLabel: eventTables.label,
      status: reservations.status,
      checkedInAt: reservations.checkedInAt,
      seatedAt: reservations.seatedAt,
    })
    .from(reservations)
    .innerJoin(eventTables, and(eq(eventTables.eventId, reservations.eventId), eq(eventTables.id, reservations.tableId)))
    .innerJoin(customers, eq(customers.id, reservations.customerId))
    .where(and(...conditions))
    .orderBy(
      ...(q
        ? [priority, asc(eventTables.label), asc(reservations.id)]
        : [sql`${reservations.checkedInAt} asc nulls last`, asc(reservations.id)]),
    )
    .limit(HOST_RESULT_LIMIT + 1);

  return {
    mode: q ? "search" : "awaiting",
    rows: rows.slice(0, HOST_RESULT_LIMIT).map((row) => ({
      ...row,
      checkedInAt: row.checkedInAt?.toISOString() ?? null,
      seatedAt: row.seatedAt?.toISOString() ?? null,
    })),
    truncated: rows.length > HOST_RESULT_LIMIT,
  };
}
