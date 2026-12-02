/**
 * Aynı personelin saatleri çakışan görevleri (saf; sunucu ve istemci ortak). Yalnızca uyarı üretir: atama
 * engellenmez, çünkü bir kişi bilerek iki göreve bölünebilir ve vardiya saatleri kabaca girilmiş olabilir.
 *
 * Saatler gün içi saattir (`HH:MM[:SS]`); bitişi başlangıcından küçük ya da eşit olan aralık gece yarısını
 * geçer (18:00–02:00). Uç uca gelen aralıklar (18:00–22:00 ve 22:00–02:00) çakışma sayılmaz.
 */

const DAY = 24 * 60;

export type TimeRange = { start: string; end: string };

/** Görevin geçerli saatleri için gereken alanlar (taslak atama ya da veritabanı satırı). */
export type TimedAssignment = {
  staffId: string;
  shiftId: string | null;
  assignmentType: string;
  shiftStart: string | null;
  shiftEnd: string | null;
  specialTaskStartTime: string | null;
  specialTaskEndTime: string | null;
};

/** Aynı gündeki başka bir etkinlikte personelin görevi. */
export type OtherEventDuty = TimeRange & { staffId: string; eventName: string };

export type ShiftOverlap = {
  staffId: string;
  first: TimeRange;
  second: TimeRange;
  /** Doluysa ikinci görev aynı gündeki başka bir etkinliktedir. */
  otherEventName: string | null;
};

function minutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Gün içi iki aralık çakışıyor mu; okunamayan saat çakışma sayılmaz. */
export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  const [as, ae, bs, be] = [minutes(a.start), minutes(a.end), minutes(b.start), minutes(b.end)];
  if (as === null || ae === null || bs === null || be === null) return false;
  const aEnd = ae <= as ? ae + DAY : ae;
  const bEnd = be <= bs ? be + DAY : be;
  // Gece yarısını geçen aralık ertesi günün başına sarkar; bir gün kaydırılmış kopyalar da denenir.
  return [-DAY, 0, DAY].some((shift) => as < bEnd + shift && bs + shift < aEnd);
}

/**
 * Görevin geçerli saatleri: özel görevde görev saati, yoksa kişiye özel saat, o da yoksa vardiyanın saati.
 * Saati bilinmeyen görev (vardiyasız ve özel saatsiz) `null` döner ve karşılaştırılmaz.
 */
export function effectiveRange(
  assignment: TimedAssignment,
  shifts: ReadonlyMap<string, { startTime: string; endTime: string }>,
): TimeRange | null {
  if (assignment.assignmentType === "special_task" && assignment.specialTaskStartTime && assignment.specialTaskEndTime) {
    return { start: assignment.specialTaskStartTime, end: assignment.specialTaskEndTime };
  }
  if (assignment.shiftStart && assignment.shiftEnd) return { start: assignment.shiftStart, end: assignment.shiftEnd };
  const shift = assignment.shiftId ? shifts.get(assignment.shiftId) : undefined;
  return shift ? { start: shift.startTime, end: shift.endTime } : null;
}

/** Etkinlik içindeki ve aynı gündeki başka etkinliklerle olan çakışmalar; her çift bir kez döner. */
export function findShiftOverlaps(
  assignments: readonly TimedAssignment[],
  shifts: ReadonlyArray<{ id: string; startTime: string; endTime: string }>,
  otherEvents: readonly OtherEventDuty[] = [],
): ShiftOverlap[] {
  const shiftMap = new Map(shifts.map((s) => [s.id, s]));
  const timed = assignments.flatMap((a) => {
    const range = effectiveRange(a, shiftMap);
    return range ? [{ staffId: a.staffId, range }] : [];
  });
  const overlaps: ShiftOverlap[] = [];
  timed.forEach((a, i) => {
    for (const b of timed.slice(i + 1)) {
      if (a.staffId === b.staffId && rangesOverlap(a.range, b.range)) {
        overlaps.push({ staffId: a.staffId, first: a.range, second: b.range, otherEventName: null });
      }
    }
    for (const duty of otherEvents) {
      if (duty.staffId === a.staffId && rangesOverlap(a.range, duty)) {
        overlaps.push({
          staffId: a.staffId,
          first: a.range,
          second: { start: duty.start, end: duty.end },
          otherEventName: duty.eventName,
        });
      }
    }
  });
  return overlaps;
}

const hhmm = (value: string) => value.slice(0, 5);
const formatRange = (range: TimeRange) => `${hhmm(range.start)}–${hhmm(range.end)}`;

/** Özet adımındaki uyarı metni. */
export function overlapMessage(overlap: ShiftOverlap, staffName: string): string {
  const second = overlap.otherEventName
    ? `${formatRange(overlap.second)} (${overlap.otherEventName})`
    : formatRange(overlap.second);
  return `${staffName}: saatleri çakışan iki görev var (${formatRange(overlap.first)} ve ${second})`;
}
