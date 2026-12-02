import { sql } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import type { OtherEventDuty } from "./shift-overlap";

/**
 * Personelin aynı takvim günündeki (uygulama saat dilimi) başka etkinliklerdeki saatli görevleri; çakışma
 * uyarısı için. İptal edilmiş etkinlikler ve saati bilinmeyen (vardiyasız, özel saatsiz) görevler sayılmaz.
 */
export async function listSameDayDuties(
  ex: Db | Tx,
  event: { id: string; startsAt: Date },
): Promise<OtherEventDuty[]> {
  const result = await ex.execute<{ staff_id: string; event_name: string; start: string; end: string }>(sql`
    select a.staff_id, e.name as event_name, t.start_time as start, t.end_time as "end"
    from event_staff_assignments a
    join events e on e.id = a.event_id
    left join work_shifts w on w.id = a.shift_id
    cross join lateral (
      select
        case when a.assignment_type = 'special_task' and a.special_task_start_time is not null and a.special_task_end_time is not null
          then a.special_task_start_time else coalesce(a.shift_start, w.start_time) end as start_time,
        case when a.assignment_type = 'special_task' and a.special_task_start_time is not null and a.special_task_end_time is not null
          then a.special_task_end_time else coalesce(a.shift_end, w.end_time) end as end_time
    ) t
    where a.event_id <> ${event.id}
      and a.is_active
      and e.status <> 'cancelled'
      and (e.starts_at at time zone ${APP_TIME_ZONE})::date = (${event.startsAt.toISOString()}::timestamptz at time zone ${APP_TIME_ZONE})::date
      and t.start_time is not null and t.end_time is not null
    order by e.starts_at, e.name, t.start_time
  `);
  return result.rows.map((r) => ({ staffId: r.staff_id, eventName: r.event_name, start: r.start, end: r.end }));
}
