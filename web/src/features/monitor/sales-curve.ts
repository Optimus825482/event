// Satış eğrisi (saf): günlük satışlardan kümülatif eğri ve doğrusal hedef çizgisi.
// Gün sınırları Asia/Famagusta'dır; gün aritmetiği YYYY-MM-DD dizgeleri üzerinde UTC tarih farkıyla yapılır.
import { dateToZonedWallClock } from "@/lib/time-zone";

export type DailySales = { day: string; tickets: number; revenue: string }; // day = YYYY-MM-DD (Asia/Famagusta)
export type SalesCurvePoint = { day: string; cumulative: number; target: number };
export type SalesCurve = {
  openedDay: string;
  eventDay: string;
  sellableSeats: number;
  points: SalesCurvePoint[];
  pace: number | null;
};

const DAY_MS = 86_400_000;

/** Satış açılış anı: on_sale > ilk ödeme > oluşturma. */
export function resolveSaleOpenedAt(input: { onSaleAt: Date | null; firstPaidAt: Date | null; createdAt: Date }): Date {
  return input.onSaleAt ?? input.firstPaidAt ?? input.createdAt;
}

const localDay = (instant: Date): string => dateToZonedWallClock(instant).slice(0, 10);

function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

function dayFromNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function buildSalesCurve(input: {
  daily: DailySales[];
  openedAt: Date;
  eventStartsAt: Date;
  sellableSeats: number;
  now: Date;
}): SalesCurve {
  const openedDay = localDay(input.openedAt);
  const eventDay = localDay(input.eventStartsAt);
  const seats = Math.max(0, input.sellableSeats);
  const opened = dayNumber(openedDay);
  const event = dayNumber(eventDay);
  const last = Math.min(dayNumber(localDay(input.now)), event);

  const ticketsByDay = new Map<number, number>();
  for (const row of input.daily) {
    const n = dayNumber(row.day);
    ticketsByDay.set(n, (ticketsByDay.get(n) ?? 0) + row.tickets);
  }
  // Açılıştan önce satılan biletler de kümülatife dahildir.
  let cumulative = 0;
  for (const [n, tickets] of ticketsByDay) if (n < opened) cumulative += tickets;

  const span = event - opened;
  const points: SalesCurvePoint[] = [];
  for (let n = opened; n <= last; n++) {
    cumulative += ticketsByDay.get(n) ?? 0;
    const target = span <= 0 ? seats : Math.round((seats * (n - opened)) / span);
    points.push({ day: dayFromNumber(n), cumulative, target });
  }

  const tail = points[points.length - 1];
  const pace = tail && tail.target > 0 ? tail.cumulative / tail.target : null;
  return { openedDay, eventDay, sellableSeats: seats, points, pace };
}
