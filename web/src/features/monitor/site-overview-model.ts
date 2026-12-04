// "Satış Sitesi" bölümünün saf yardımcıları (veritabanı ve DOM bağımsız): takvim sınırları (Asia/Famagusta) ve
// gün/etkinlik/para birimi kırılımlı bilet satırlarının bugün / dün / bu ay / geçen ay toplamlarına dökülmesi.
import { addMoney } from "@/features/archive/money";
import { APP_TIME_ZONE, dateToZonedWallClock, zonedDayStart, zonedNextDayStart, zonedWallClockToDate } from "@/lib/time-zone";

/** Para birimine göre tutar ("12.50"); siparişler farklı para biriminde olabilir, toplanmaz, yan yana durur. */
export type MoneyTotal = { currency: string; amount: string };

export type TicketTotals = {
  /** `issued` bilet sayısı. */
  tickets: number;
  /** Biletlerin `unit_price` toplamı, para birimine göre (alfabetik); satış yoksa boş. */
  revenue: MoneyTotal[];
};

/** SQL'in döndürdüğü satır: bir yerel gün × etkinlik × sipariş para birimi. */
export type SaleRow = {
  /** Satış anının Asia/Famagusta takvim günü, `YYYY-MM-DD`. */
  day: string;
  eventId: string;
  name: string;
  startsAt: string;
  currency: string;
  tickets: number;
  /** `numeric` toplamı dizge olarak ("1250.00"). */
  revenue: string;
};

export type EventSales = {
  eventId: string;
  name: string;
  startsAt: string;
  today: TicketTotals;
  month: TicketTotals;
};

export type CalendarBounds = {
  todayKey: string;
  yesterdayKey: string;
  /** `YYYY-MM`. */
  monthKey: string;
  previousMonthKey: string;
  /** Bu ayın ilk günü yerel 00:00. */
  monthStart: Date;
  previousMonthStart: Date;
  /** Yarının başlangıcı (yerel 00:00): tüm aralıkların üst sınırı. */
  tomorrowStart: Date;
};

/** Anın Asia/Famagusta takvim günü (`YYYY-MM-DD`). */
export function localDayKey(instant: Date): string {
  return dateToZonedWallClock(instant, APP_TIME_ZONE).slice(0, 10);
}

function previousMonthOf(monthKey: string): string {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

/** Ayın ilk günü yerel 00:00 (Kıbrıs'ta yaz saati geçişi 03:00'tedir; gece yarısı her zaman vardır). */
function monthStartOf(monthKey: string): Date {
  const start = zonedWallClockToDate(`${monthKey}-01T00:00`, APP_TIME_ZONE);
  if (!start) throw new Error(`Geçersiz ay: ${monthKey}`);
  return start;
}

/** "Bugün" ve "bu ay" Asia/Famagusta takvim günü ve takvim ayıdır. */
export function calendarBounds(now: Date): CalendarBounds {
  const todayStart = zonedDayStart(now, APP_TIME_ZONE);
  const todayKey = localDayKey(now);
  // Gün 23-25 saat sürer: gün başlangıcından 12 saat öncesi her zaman dünün içindedir.
  const yesterdayKey = localDayKey(new Date(todayStart.getTime() - 12 * 3_600_000));
  const monthKey = todayKey.slice(0, 7);
  const previousMonthKey = previousMonthOf(monthKey);
  return {
    todayKey,
    yesterdayKey,
    monthKey,
    previousMonthKey,
    monthStart: monthStartOf(monthKey),
    previousMonthStart: monthStartOf(previousMonthKey),
    tomorrowStart: zonedNextDayStart(now, APP_TIME_ZONE),
  };
}

/** Toplayıcı: bilet sayısı ve para birimine göre tutar (kuruş aritmetiği `addMoney` ile; float yok). */
class Totals {
  tickets = 0;
  private readonly money = new Map<string, string>();

  add(row: Pick<SaleRow, "tickets" | "revenue" | "currency">): void {
    this.tickets += row.tickets;
    this.money.set(row.currency, addMoney(this.money.get(row.currency) ?? "0", row.revenue));
  }

  value(): TicketTotals {
    const revenue = [...this.money.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, amount]) => ({ currency, amount }));
    return { tickets: this.tickets, revenue };
  }
}

export type ShapedSales = {
  today: TicketTotals;
  yesterday: TicketTotals;
  month: TicketTotals;
  previousMonth: TicketTotals;
  /** Gün anahtarı → bilet sayısı (grafik için); satışı olmayan gün yoktur. */
  ticketsByDay: Map<string, number>;
  /** Bugün ya da bu ay satışı olan etkinlikler; bu ay en çok satan önce, eşitlikte ada göre. */
  events: EventSales[];
};

/** Satırları takvim sınırlarına göre toplar. Gün anahtarı zaten yerel gündür; ay, anahtarın ilk 7 karakteridir. */
export function shapeSales(rows: readonly SaleRow[], bounds: CalendarBounds): ShapedSales {
  const today = new Totals();
  const yesterday = new Totals();
  const month = new Totals();
  const previousMonth = new Totals();
  const ticketsByDay = new Map<string, number>();
  const perEvent = new Map<string, { eventId: string; name: string; startsAt: string; today: Totals; month: Totals }>();

  for (const row of rows) {
    ticketsByDay.set(row.day, (ticketsByDay.get(row.day) ?? 0) + row.tickets);
    if (row.day === bounds.todayKey) today.add(row);
    if (row.day === bounds.yesterdayKey) yesterday.add(row);
    const rowMonth = row.day.slice(0, 7);
    if (rowMonth === bounds.previousMonthKey) previousMonth.add(row);
    if (rowMonth !== bounds.monthKey) continue;
    month.add(row);
    let entry = perEvent.get(row.eventId);
    if (!entry) {
      entry = { eventId: row.eventId, name: row.name, startsAt: row.startsAt, today: new Totals(), month: new Totals() };
      perEvent.set(row.eventId, entry);
    }
    entry.month.add(row);
    if (row.day === bounds.todayKey) entry.today.add(row);
  }

  const events = [...perEvent.values()]
    .map((e) => ({ eventId: e.eventId, name: e.name, startsAt: e.startsAt, today: e.today.value(), month: e.month.value() }))
    .sort(
      (a, b) =>
        b.month.tickets - a.month.tickets ||
        b.today.tickets - a.today.tickets ||
        a.name.localeCompare(b.name, "tr") ||
        a.eventId.localeCompare(b.eventId),
    );

  return {
    today: today.value(),
    yesterday: yesterday.value(),
    month: month.value(),
    previousMonth: previousMonth.value(),
    ticketsByDay,
    events,
  };
}
