import { archiveRates } from "@/features/archive/metrics";
import { addMoney, fromCents, subMoney, toCents } from "@/features/archive/money";
import type { ArchiveListRow } from "@/features/archive/read";
import { dateToZonedWallClock } from "@/lib/time-zone";
import { formatDate } from "@/lib/utils";

// Hazır rapor formatları (saf). Her format, dönem raporunun arşiv satırlarını bir departmanın sorusuna göre
// sütunlara ve gerekirse gruplara (sanatçı, tür, ay) çevirir. Sütunlar tek bir `Measures` kaydından hesaplanır;
// bu yüzden aynı sütun tanımı hem tek etkinlik satırında hem grup ve toplam satırında doğru (ağırlıklı) sonucu verir.
// Farklı para birimleri asla birbirine eklenmez: grup anahtarı ve toplam satırı para birimi başınadır.

export type ReportDepartment = "management" | "entertainment" | "ticketing" | "finance" | "casino" | "fnb" | "reception";

export const DEPARTMENT_LABELS: Record<ReportDepartment, string> = {
  management: "Yönetim",
  entertainment: "Entertainment",
  ticketing: "Bilet Satış",
  finance: "Finans",
  casino: "Casino",
  fnb: "Food & Beverage",
  reception: "Karşılama",
};

export const DEPARTMENT_ORDER: readonly ReportDepartment[] = [
  "management",
  "entertainment",
  "ticketing",
  "finance",
  "casino",
  "fnb",
  "reception",
];

/** Toplanabilir ölçüler: sayılar tamsayı, paralar iki ondalıklı dizge. */
export type Measures = {
  currency: string;
  eventCount: number;
  tableCount: number;
  totalCapacity: number;
  casinoTableCount: number;
  casinoSeatCount: number;
  sellableSeatCount: number;
  ticketsSold: number;
  demoTicketsSold: number;
  ticketsCheckedIn: number;
  reservationCount: number;
  reservationsCheckedIn: number;
  reservationsNoShow: number;
  guestsExpected: number;
  guestsCheckedIn: number;
  fnbStaffCount: number;
  ticketRevenue: string;
  artistFee: string;
  estimatedExpense: string;
  actualExpense: string;
  estimatedOtherIncome: string;
  actualOtherIncome: string;
  casinoShare: string;
};

const COUNT_KEYS = [
  "eventCount",
  "tableCount",
  "totalCapacity",
  "casinoTableCount",
  "casinoSeatCount",
  "sellableSeatCount",
  "ticketsSold",
  "demoTicketsSold",
  "ticketsCheckedIn",
  "reservationCount",
  "reservationsCheckedIn",
  "reservationsNoShow",
  "guestsExpected",
  "guestsCheckedIn",
  "fnbStaffCount",
] as const satisfies readonly (keyof Measures)[];

const MONEY_KEYS = [
  "ticketRevenue",
  "artistFee",
  "estimatedExpense",
  "actualExpense",
  "estimatedOtherIncome",
  "actualOtherIncome",
  "casinoShare",
] as const satisfies readonly (keyof Measures)[];

export function measuresOf(row: ArchiveListRow): Measures {
  return {
    currency: row.currency,
    eventCount: 1,
    tableCount: row.tableCount,
    totalCapacity: row.totalCapacity,
    casinoTableCount: row.casinoTableCount,
    casinoSeatCount: row.casinoSeatCount,
    sellableSeatCount: row.sellableSeatCount,
    ticketsSold: row.ticketsSold,
    demoTicketsSold: row.demoTicketsSold,
    ticketsCheckedIn: row.ticketsCheckedIn,
    reservationCount: row.reservationCount,
    reservationsCheckedIn: row.reservationsCheckedIn,
    reservationsNoShow: row.reservationsNoShow,
    guestsExpected: row.guestsExpected,
    guestsCheckedIn: row.guestsCheckedIn,
    fnbStaffCount: row.fnbStaffCount,
    ticketRevenue: row.ticketRevenue,
    artistFee: row.artistFee ?? "0.00",
    estimatedExpense: row.estimatedExpense,
    actualExpense: row.actualExpense,
    estimatedOtherIncome: row.estimatedOtherIncome,
    actualOtherIncome: row.actualOtherIncome,
    casinoShare: row.casinoShare,
  };
}

/** Aynı para birimindeki ölçüleri toplar; liste boş olamaz. */
export function sumMeasures(list: readonly Measures[]): Measures {
  const [head, ...rest] = list;
  if (!head) throw new Error("Toplanacak ölçü yok");
  const total: Measures = { ...head };
  for (const m of rest) {
    for (const key of COUNT_KEYS) total[key] += m[key];
    for (const key of MONEY_KEYS) total[key] = addMoney(total[key], m[key]);
  }
  return total;
}

// --- Türetilmiş değerler ---------------------------------------------------------------------------------------

const ZERO = BigInt(0);
const TWO = BigInt(2);

/** `pay / payda` yüzdesi (bir ondalık, yarım yukarı); payda ≤ 0 → null. */
export function countPercent(pay: number, payda: number): number | null {
  if (payda <= 0) return null;
  return Math.floor((pay * 2000 + payda) / (2 * payda)) / 10;
}

/** Para tutarlarının yüzdesi (bir ondalık); payda ≤ 0 → null. Kuruş `bigint` ile hesaplanır. */
export function moneyPercent(pay: string, payda: string): number | null {
  const whole = toCents(payda);
  if (whole <= ZERO) return null;
  const part = toCents(pay);
  const negative = part < ZERO;
  const tenths = Number(((negative ? -part : part) * BigInt(2000) + whole) / (TWO * whole));
  if (tenths === 0) return 0;
  return (negative ? -tenths : tenths) / 10;
}

/** Tutarı adede böler (kuruşa yuvarlar); adet ≤ 0 → null. */
export function moneyPer(amount: string, count: number): string | null {
  if (count <= 0) return null;
  const cents = toCents(amount);
  const negative = cents < ZERO;
  const divisor = BigInt(count);
  const quotient = ((negative ? -cents : cents) * TWO + divisor) / (TWO * divisor);
  return fromCents(negative ? -quotient : quotient);
}

const totalIncome = (m: Measures) => addMoney(m.ticketRevenue, m.actualOtherIncome, m.casinoShare);
/** Net (gerçekleşen) = bilet geliri + diğer gelir + Casino payı − gider (arşiv ve finans ekranıyla aynı). */
const netActual = (m: Measures) => subMoney(totalIncome(m), m.actualExpense);
const arrivals = (m: Measures) => m.guestsCheckedIn + m.ticketsCheckedIn;

// --- Sütun ve format tanımları ---------------------------------------------------------------------------------

export type ValueKind = "int" | "money" | "percent" | "decimal";
export type CellKind = "text" | ValueKind;
/** Para hücresi dizgedir ("1250.00"); yüzde ve ondalık `number`; veri yoksa `null`. */
export type CellValue = string | number | null;

export type ReportColumn = {
  header: string;
  kind: ValueKind;
  value: (m: Measures) => CellValue;
};

export type ReportGroupBy = "event" | "artist" | "eventType" | "month";

export type ReportTemplate = {
  id: string;
  department: ReportDepartment;
  /** Excel sayfa adı olarak da kullanılır: en çok 31 karakter, `\ / ? * [ ] :` içeremez. */
  title: string;
  description: string;
  groupBy: ReportGroupBy;
  columns: readonly ReportColumn[];
};

const int = (header: string, value: (m: Measures) => number): ReportColumn => ({ header, kind: "int", value });
const money = (header: string, value: (m: Measures) => string | null): ReportColumn => ({ header, kind: "money", value });
const percent = (header: string, value: (m: Measures) => number | null): ReportColumn => ({ header, kind: "percent", value });

const EVENT_COUNT = int("Etkinlik", (m) => m.eventCount);
const TICKETS_SOLD = int("Satılan bilet", (m) => m.ticketsSold);
const TICKET_REVENUE = money("Bilet geliri", (m) => m.ticketRevenue);
const OTHER_INCOME = money("Diğer gelir", (m) => m.actualOtherIncome);
const EXPENSE = money("Gider", (m) => m.actualExpense);
const NET = money("Net (gerçekleşen)", netActual);
const OCCUPANCY = percent("Doluluk %", (m) => archiveRates(m).occupancy);
const ATTENDANCE = percent("Katılım %", (m) => archiveRates(m).attendance);
const NO_SHOW = percent("No-show %", (m) => archiveRates(m).noShow);
const GUESTS_EXPECTED = int("Beklenen misafir", (m) => m.guestsExpected);
const GUESTS_IN = int("Giriş yapan misafir", (m) => m.guestsCheckedIn);

export const REPORT_TEMPLATES: readonly ReportTemplate[] = [
  {
    id: "yonetici-ozeti",
    department: "management",
    title: "Yönetici Özeti",
    description: "Etkinlik başına satış, gelir, gider, net sonuç ve doluluk tek tabloda.",
    groupBy: "event",
    columns: [TICKETS_SOLD, TICKET_REVENUE, OTHER_INCOME, EXPENSE, NET, OCCUPANCY, ATTENDANCE],
  },
  {
    id: "aylik-trend",
    department: "management",
    title: "Aylık Trend",
    description: "Ay ay etkinlik sayısı, bilet, gelir ve net sonuç; dönemler arası karşılaştırma için.",
    groupBy: "month",
    columns: [EVENT_COUNT, TICKETS_SOLD, TICKET_REVENUE, EXPENSE, NET, OCCUPANCY, ATTENDANCE],
  },
  {
    id: "etkinlik-performansi",
    department: "entertainment",
    title: "Etkinlik Performansı",
    description: "Kapasite, satış ve salona giriş: hangi etkinlik salonu doldurdu, kaçı geldi.",
    groupBy: "event",
    columns: [
      int("Satılabilir koltuk", (m) => m.sellableSeatCount),
      TICKETS_SOLD,
      OCCUPANCY,
      int("Beklenen (misafir + bilet)", (m) => m.guestsExpected + m.ticketsSold + m.demoTicketsSold),
      int("Giriş yapan", arrivals),
      ATTENDANCE,
    ],
  },
  {
    id: "sanatci-karsilastirma",
    department: "entertainment",
    title: "Sanatçı Karşılaştırması",
    description: "Sanatçı bazında etkinlik sayısı, gelir, ücret ve ücretin gelire oranı.",
    groupBy: "artist",
    columns: [
      EVENT_COUNT,
      TICKETS_SOLD,
      TICKET_REVENUE,
      money("Etkinlik başı gelir", (m) => moneyPer(m.ticketRevenue, m.eventCount)),
      money("Sanatçı ücreti", (m) => m.artistFee),
      percent("Ücret / gelir %", (m) => moneyPercent(m.artistFee, m.ticketRevenue)),
      OCCUPANCY,
    ],
  },
  {
    id: "etkinlik-turu",
    department: "entertainment",
    title: "Etkinlik Türü Analizi",
    description: "Konser, gala, davet gibi türlere göre satış, net sonuç ve doluluk.",
    groupBy: "eventType",
    columns: [EVENT_COUNT, TICKETS_SOLD, TICKET_REVENUE, NET, OCCUPANCY, ATTENDANCE],
  },
  {
    id: "bilet-satis",
    department: "ticketing",
    title: "Bilet Satış Raporu",
    description: "Satılabilir koltuk, satılan ve boş kalan, ortalama bilet fiyatı ve bilet girişi.",
    groupBy: "event",
    columns: [
      int("Satılabilir koltuk", (m) => m.sellableSeatCount),
      TICKETS_SOLD,
      int("Boş kalan", (m) => Math.max(0, m.sellableSeatCount - m.ticketsSold - m.demoTicketsSold)),
      OCCUPANCY,
      TICKET_REVENUE,
      money("Ortalama bilet fiyatı", (m) => moneyPer(m.ticketRevenue, m.ticketsSold)),
      int("Giriş yapan bilet", (m) => m.ticketsCheckedIn),
      percent("Bilet girişi %", (m) => countPercent(m.ticketsCheckedIn, m.ticketsSold + m.demoTicketsSold)),
    ],
  },
  {
    id: "kar-zarar",
    department: "finance",
    title: "Kâr ve Zarar Raporu",
    description: "Gelir kalemleri, gider, net sonuç ve kâr marjı; etkinlik başına.",
    groupBy: "event",
    columns: [
      TICKET_REVENUE,
      OTHER_INCOME,
      money("Toplam gelir", totalIncome),
      EXPENSE,
      NET,
      percent("Kâr marjı %", (m) => moneyPercent(netActual(m), totalIncome(m))),
    ],
  },
  {
    id: "butce-sapma",
    department: "finance",
    title: "Bütçe Sapma Raporu",
    description: "Tahmini ve gerçekleşen gider ile diğer gelirin farkı; bütçeyi aşan etkinlikler.",
    groupBy: "event",
    columns: [
      money("Tahmini gider", (m) => m.estimatedExpense),
      money("Gerçekleşen gider", (m) => m.actualExpense),
      money("Gider sapması", (m) => subMoney(m.actualExpense, m.estimatedExpense)),
      percent("Gider sapması %", (m) => moneyPercent(subMoney(m.actualExpense, m.estimatedExpense), m.estimatedExpense)),
      money("Tahmini diğer gelir", (m) => m.estimatedOtherIncome),
      money("Gerçekleşen diğer gelir", (m) => m.actualOtherIncome),
      money("Gelir sapması", (m) => subMoney(m.actualOtherIncome, m.estimatedOtherIncome)),
    ],
  },
  {
    id: "casino-masa-misafir",
    department: "casino",
    title: "Casino Masa ve Misafir",
    description: "Casino'ya ayrılan masa ve koltuk, rezervasyonların girişi ve gelmeyenler.",
    groupBy: "event",
    columns: [
      int("Casino masa", (m) => m.casinoTableCount),
      int("Casino koltuk", (m) => m.casinoSeatCount),
      int("Rezervasyon", (m) => m.reservationCount),
      int("Giriş yapan rez.", (m) => m.reservationsCheckedIn),
      int("Gelmeyen rez.", (m) => m.reservationsNoShow),
      NO_SHOW,
      GUESTS_EXPECTED,
      GUESTS_IN,
    ],
  },
  {
    id: "fnb-operasyon",
    department: "fnb",
    title: "F&B Operasyon Raporu",
    description: "Masa, kapasite, salona giren kişi ve F&B personeli; personel başına düşen misafir.",
    groupBy: "event",
    columns: [
      int("Masa", (m) => m.tableCount),
      int("Kapasite", (m) => m.totalCapacity),
      int("Beklenen (misafir + bilet)", (m) => m.guestsExpected + m.ticketsSold + m.demoTicketsSold),
      int("Giriş yapan", arrivals),
      int("F&B personel", (m) => m.fnbStaffCount),
      {
        header: "Personel başına misafir",
        kind: "decimal",
        value: (m) => (m.fnbStaffCount > 0 ? Math.round((arrivals(m) * 10) / m.fnbStaffCount) / 10 : null),
      },
    ],
  },
  {
    id: "karsilama-katilim",
    department: "reception",
    title: "Giriş ve Katılım Raporu",
    description: "Kapıdaki tablo: beklenen ve giriş yapan misafir ile bilet, gelmeyen rezervasyon.",
    groupBy: "event",
    columns: [
      GUESTS_EXPECTED,
      GUESTS_IN,
      percent("Misafir girişi %", (m) => countPercent(m.guestsCheckedIn, m.guestsExpected)),
      int("Satılan bilet", (m) => m.ticketsSold + m.demoTicketsSold),
      int("Giriş yapan bilet", (m) => m.ticketsCheckedIn),
      ATTENDANCE,
      int("Gelmeyen rez.", (m) => m.reservationsNoShow),
      NO_SHOW,
    ],
  },
];

export function findTemplate(id: string | null | undefined): ReportTemplate | null {
  if (!id) return null;
  return REPORT_TEMPLATES.find((t) => t.id === id) ?? null;
}

export function templatesByDepartment(): { department: ReportDepartment; label: string; templates: ReportTemplate[] }[] {
  return DEPARTMENT_ORDER.map((department) => ({
    department,
    label: DEPARTMENT_LABELS[department],
    templates: REPORT_TEMPLATES.filter((t) => t.department === department),
  })).filter((group) => group.templates.length > 0);
}

// --- Rapor kurma -----------------------------------------------------------------------------------------------

export type BuiltRow = { key: string; eventId: string | null; cells: CellValue[] };

export type BuiltReport = {
  template: ReportTemplate;
  headers: string[];
  kinds: CellKind[];
  rows: BuiltRow[];
  /** Para birimi başına toplam satırı; sütun sırası `headers` ile aynıdır. */
  totals: BuiltRow[];
};

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

/** Kıbrıs takvimine göre ay anahtarı (`2027-01`) ve etiketi ("Ocak 2027"). */
function monthOf(date: Date): { key: string; label: string } {
  const key = dateToZonedWallClock(date).slice(0, 7);
  const [year, month] = key.split("-");
  return { key, label: `${MONTHS[Number(month) - 1] ?? month} ${year}` };
}

const LABEL_HEADERS: Record<ReportGroupBy, string[]> = {
  event: ["Etkinlik", "Tarih", "Para birimi"],
  artist: ["Sanatçı", "Para birimi"],
  eventType: ["Tür", "Para birimi"],
  month: ["Ay", "Para birimi"],
};

function groupOf(groupBy: Exclude<ReportGroupBy, "event">, row: ArchiveListRow): { key: string; label: string } {
  if (groupBy === "month") return monthOf(row.startsAt);
  const label = (groupBy === "artist" ? row.artistName : row.eventType)?.trim() || "Belirtilmemiş";
  return { key: label, label };
}

/** Formatı satırlara uygular. `rows` tarih sırasıyla gelir; etkinlik formatı o sırayı korur. */
export function buildTemplateReport(template: ReportTemplate, rows: readonly ArchiveListRow[]): BuiltReport {
  const labelHeaders = LABEL_HEADERS[template.groupBy];
  const values = (m: Measures): CellValue[] => template.columns.map((column) => column.value(m));
  const built: BuiltRow[] = [];

  if (template.groupBy === "event") {
    for (const row of rows) {
      built.push({
        key: row.eventId,
        eventId: row.eventId,
        cells: [row.eventName, formatDate(row.startsAt, "datetime"), row.currency, ...values(measuresOf(row))],
      });
    }
  } else {
    const groupBy = template.groupBy;
    const groups = new Map<string, { sort: string; label: string; currency: string; list: Measures[] }>();
    for (const row of rows) {
      const group = groupOf(groupBy, row);
      const key = `${group.key}\u0000${row.currency}`;
      const entry = groups.get(key) ?? { sort: group.key, label: group.label, currency: row.currency, list: [] };
      entry.list.push(measuresOf(row));
      groups.set(key, entry);
    }
    const ordered = [...groups.entries()].sort(
      ([, a], [, b]) => a.sort.localeCompare(b.sort, "tr") || a.currency.localeCompare(b.currency),
    );
    for (const [key, group] of ordered) {
      built.push({ key, eventId: null, cells: [group.label, group.currency, ...values(sumMeasures(group.list))] });
    }
  }

  const byCurrency = new Map<string, Measures[]>();
  for (const row of rows) {
    const list = byCurrency.get(row.currency) ?? [];
    list.push(measuresOf(row));
    byCurrency.set(row.currency, list);
  }
  const totals: BuiltRow[] = [...byCurrency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, list]) => ({
      key: currency,
      eventId: null,
      // Etiket sütunları: ilk hücre "Toplam", son etiket hücresi para birimi, aradakiler boş.
      cells: [
        "Toplam",
        ...labelHeaders.slice(1, -1).map(() => null),
        currency,
        ...values(sumMeasures(list)),
      ],
    }));

  return {
    template,
    headers: [...labelHeaders, ...template.columns.map((column) => column.header)],
    kinds: [...labelHeaders.map(() => "text" as const), ...template.columns.map((column) => column.kind)],
    rows: built,
    totals,
  };
}
