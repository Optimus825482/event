// Etkinlik raporu modeli: "ne planlandı, ne oldu, ne kazandırdı". Ekran ve PDF yalnızca bu modeli çizer.
// Tamamlanan etkinlik arşivden ("final"), sürmekte olan canlı anlık görüntüden ("interim") kurulur; ikisi de aynı şekli üretir.
// Tutarlar ondalık dizgedir ve kuruş (`bigint`) üzerinden toplanır (`features/archive/money.ts`); `Number` yalnızca oran içindir.
import { eq } from "drizzle-orm";
import type { Db, Tx } from "@/db/client";
import { type ArchiveDetails, venueTemplates } from "@/db/schema";
import { SALE_CATEGORIES, SALE_CATEGORY_LABELS, type SaleCategory } from "@/domain/seating";
import type { StageSegment } from "@/domain/stage-segment";
import { addMoney, subMoney } from "@/features/archive/money";
import { type ArchiveSummary, getArchiveView } from "@/features/archive/read";
import { readReportTableGuests } from "@/features/archive/snapshot";
import { ForbiddenError } from "@/features/auth/errors";
import type { Actor } from "@/features/auth/session";
import { getEventOrThrow } from "@/features/events/service";
import { FINANCE_CATEGORIES, FINANCE_CATEGORY_LABELS, type FinanceCategory } from "@/features/finance/constants";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { canMonitor } from "./access";
import { type BreakdownSlice, expenseSlices, type FinanceSource, incomeSlices } from "./finance-charts";
import { type EventMonitor, getEventMonitor } from "./snapshot";

/** `null` → raporda "Kayıt yok" (eski arşivde bölüm donduruldu mu bilinmez). */
export type ReportSection<T> = T | null;

export type BreakdownSliceLike = BreakdownSlice;

type Channels = NonNullable<ArchiveDetails["channels"]>;
type FloorTables = NonNullable<ArchiveDetails["tables"]>;

export type MonitorReport = {
  /** "final": arşivden (tamamlanmış etkinlik); "interim": canlı veriden ara rapor. */
  kind: "final" | "interim";
  /** Final raporda arşivlenme anı, ara raporda anlık görüntü anı (ISO). */
  generatedAt: string;
  event: { id: string; name: string; startsAt: string; venueName: string | null; currency: string };
  summary: {
    ticketsSold: number;
    capacity: number;
    /** 0..1; kapasite 0 ise null. (satılan bilet + Casino misafiri) / kapasite. */
    occupancyRate: number | null;
    incomeActual: string;
    expenseActual: string;
    netActual: string;
    netEstimated: string;
  };
  /** Beklenen = kesilmiş bilet + Casino misafiri; gelmeyen = beklenen − giriş yapan. `rate` 0..1. */
  attendance: { expected: number; checkedIn: number; noShow: number; rate: number | null };
  sales: {
    byCategory: { category: SaleCategory; label: string; issued: number; revenue: string }[];
    channels: ReportSection<Channels>;
  };
  profitLoss: { income: BreakdownSliceLike[]; expense: BreakdownSliceLike[]; net: string };
  /** Gider kategorisi başına tahmini, gerçekleşen ve sapma (gerçekleşen − tahmini); gerçekleşen girilmemişse null. */
  budgetVariance: { category: string; label: string; estimated: string; actual: string | null; variance: string | null }[];
  casino: { share: string; seats: number; guests: number };
  /** Planlama ekseni parçaları, ardından durum ekseni parçaları. */
  stageDurations: ReportSection<StageSegment[]>;
  gateFlow: ReportSection<{ start: string; people: number }[]>;
  floor: ReportSection<{ canvas: { width: number; height: number }; tables: FloorTables }>;
  /**
   * `estimatesAvailable`: tahmini rakamlar (tahmini net, bilet tahmini) gerçekten kayıtlı mı. Eski arşivde tahmini bilet
   * geliri saklanmadığı için false'tur ve tahminler gerçekleşenden türetilir; ekran "tahmin kayıtlı değil" demelidir.
   * Alan yoksa (eski üretilmiş model) true sayılır.
   */
  finance?: { estimatesAvailable: boolean };
};

type FinanceItem = ArchiveDetails["financeItems"][number];

const ZERO_AMOUNT = "0.00";

/** Oran 0..1; payda 0 ise null. */
function fraction(part: number, whole: number): number | null {
  if (!(whole > 0)) return null;
  return Math.min(1, Math.max(0, part / whole));
}

const categoryOrder = (category: string): number => {
  const index = (FINANCE_CATEGORIES as readonly string[]).indexOf(category);
  return index === -1 ? FINANCE_CATEGORIES.length : index;
};

const categoryLabel = (category: string): string =>
  (FINANCE_CATEGORY_LABELS as Record<string, string>)[category] ?? category;

/** Kalemleri kategoriye toplar: tahmini toplam; gerçekleşen yalnızca en az bir kalemde girilmişse. */
function foldByCategory(items: readonly FinanceItem[]): { category: string; estimated: string; actual: string | null }[] {
  const categories = [...new Set(items.map((i) => i.category))].sort((a, b) => categoryOrder(a) - categoryOrder(b));
  return categories.map((category) => {
    const scoped = items.filter((i) => i.category === category);
    const actuals = scoped.flatMap((i) => (i.actualAmount === null ? [] : [i.actualAmount]));
    return {
      category,
      estimated: addMoney(...scoped.map((i) => i.estimatedAmount)),
      actual: actuals.length > 0 ? addMoney(...actuals) : null,
    };
  });
}

function varianceOf(estimated: string, actual: string | null): string | null {
  return actual === null ? null : subMoney(actual, estimated);
}

const salesByCategory = (
  lines: { category: SaleCategory; issued: number; revenue: string }[],
): MonitorReport["sales"]["byCategory"] =>
  lines.map((l) => ({ category: l.category, label: SALE_CATEGORY_LABELS[l.category], issued: l.issued, revenue: l.revenue }));

/**
 * Arşiv satırı sayısal sütunlarından ve dondurulmuş ayrıntılardan kurulan rapor. Eski arşivlerde bulunmayan bölümler
 * (`tables`, `channels`, `gateFlow`, `stageDurations`) `null` kalır; hiçbiri hata vermez.
 */
export function reportFromArchive(archive: ArchiveSummary, venueName: string | null): MonitorReport {
  const d = archive.details;
  // Plan tarafından yazılan otomatik Casino maliyet kalemi gerçek gider değildir (pay gelir tarafında sayılır); canlı
  // tarafta `metrics.expenseByCategory` de onu dışarıda bırakır.
  const expenseItems = d.financeItems.filter((i) => i.direction === "expense" && i.casinoCostItem !== true);
  const incomeItems = d.financeItems.filter((i) => i.direction === "income");

  const expenseLines = foldByCategory(expenseItems).map((line) => ({
    ...line,
    variance: varianceOf(line.estimated, line.actual),
  }));
  // Tahmini bilet geliri eski arşivlerde yoktur: gerçekleşen bilet geliri kullanılır (tahmin ile gerçekleşen eşit sayılır).
  const projectedTicket = d.estimatedTicketRevenue ?? archive.ticketRevenue;

  // Finans seçicileri `EventMonitor["finance"]` ister; yalnızca okudukları alanlar doldurulur. `incomeSlices` okur:
  // revenue.projectedTicket, revenue.actualTicket, revenue.casinoShare, incomeByCategory[].{category,estimated,actual}.
  // `expenseSlices` okur: expenseByCategory[].{category,estimated,actual,variance}. Biri eksikse "tam çıktı" testi kırılır.
  const finance = {
    revenue: { projectedTicket, actualTicket: archive.ticketRevenue, casinoShare: archive.casinoShare },
    incomeByCategory: foldByCategory(incomeItems.filter((i) => i.category === "sponsorship" || i.category === "other")).map(
      (line) => ({ category: line.category as FinanceCategory, estimated: line.estimated, actual: line.actual }),
    ),
    expenseByCategory: expenseLines.map((line) => ({
      category: line.category as FinanceCategory,
      estimated: line.estimated,
      actual: line.actual ?? ZERO_AMOUNT,
      variance: line.variance,
      share: null,
    })),
  } as unknown as FinanceSource;

  const incomeActual = addMoney(archive.ticketRevenue, archive.actualOtherIncome, archive.casinoShare);
  const netEstimated = subMoney(addMoney(projectedTicket, archive.estimatedOtherIncome, archive.casinoShare), archive.estimatedExpense);

  const expected = archive.ticketsSold + archive.guestsExpected;
  const checkedIn = archive.ticketsCheckedIn + archive.guestsCheckedIn;

  return {
    kind: "final",
    generatedAt: archive.archivedAt.toISOString(),
    event: {
      id: archive.eventId,
      name: archive.eventName,
      startsAt: archive.startsAt.toISOString(),
      venueName,
      currency: archive.currency,
    },
    summary: {
      ticketsSold: archive.ticketsSold,
      capacity: archive.totalCapacity,
      occupancyRate: fraction(archive.ticketsSold + archive.guestsExpected, archive.totalCapacity),
      incomeActual,
      expenseActual: archive.actualExpense,
      netActual: archive.netActual,
      netEstimated,
    },
    attendance: { expected, checkedIn, noShow: Math.max(0, expected - checkedIn), rate: fraction(checkedIn, expected) },
    sales: { byCategory: salesByCategory(d.categories), channels: d.channels ?? null },
    profitLoss: { income: incomeSlices(finance), expense: expenseSlices(finance), net: archive.netActual },
    budgetVariance: expenseLines.map((line) => ({ ...line, label: categoryLabel(line.category) })),
    casino: { share: archive.casinoShare, seats: archive.casinoSeatCount, guests: archive.guestsExpected },
    stageDurations: d.stageDurations ?? null,
    gateFlow: d.gateFlow ?? null,
    floor: d.tables && d.canvas ? { canvas: d.canvas, tables: d.tables } : null,
    finance: { estimatesAvailable: d.estimatedTicketRevenue != null },
  };
}

export type MonitorReportOptions = {
  /**
   * Masa kimliği → iptal edilmemiş rezervasyon misafiri (`readReportTableGuests`). Verilirse Casino misafiri her yerde bu
   * tanımla hesaplanır (arşivdeki `guestsExpected` ile aynı); verilmezse anlık görüntüdeki etkin-durum sayıları kullanılır.
   */
  casinoGuestsByTable?: Record<string, number>;
};

/** Canlı anlık görüntüden ara rapor. */
export function reportFromMonitor(m: EventMonitor, options: MonitorReportOptions = {}): MonitorReport {
  const guestsOf = (t: EventMonitor["tables"][number]) => (options.casinoGuestsByTable ? (options.casinoGuestsByTable[t.id] ?? 0) : t.casinoGuests);
  const planById = new Map(m.plan.tables.map((t) => [t.id, t]));
  const tables: FloorTables = m.tables.map((t) => ({
    tableId: t.id,
    label: t.label,
    capacity: t.capacity,
    x: planById.get(t.id)?.x ?? 0,
    y: planById.get(t.id)?.y ?? 0,
    allocation: t.allocation,
    sold: t.sold,
    casinoGuests: guestsOf(t),
    checkedIn: t.checkedIn,
  }));
  const sum = (pick: (t: FloorTables[number]) => number, allocation?: "online" | "casino") =>
    tables.filter((t) => allocation === undefined || t.allocation === allocation).reduce((n, t) => n + pick(t), 0);
  const channels: Channels = [
    { channel: "online", seats: sum((t) => t.sold, "online"), checkedIn: sum((t) => t.checkedIn, "online"), revenue: m.sales.totals.revenue },
    { channel: "casino", seats: sum((t) => t.casinoGuests), checkedIn: sum((t) => t.checkedIn, "casino"), revenue: ZERO_AMOUNT },
  ];

  const { revenue } = m.finance;
  const casinoGuests = options.casinoGuestsByTable ? sum((t) => t.casinoGuests) : m.occupancy.casinoGuests;
  const expected = m.sales.totals.issued + casinoGuests;
  const checkedIn = m.occupancy.checkedIn;

  return {
    kind: "interim",
    generatedAt: m.generatedAt,
    event: { id: m.event.id, name: m.event.name, startsAt: m.event.startsAt, venueName: m.event.venueName, currency: m.currency },
    summary: {
      ticketsSold: m.occupancy.sold,
      capacity: m.occupancy.capacity,
      occupancyRate: options.casinoGuestsByTable ? fraction(m.sales.totals.issued + casinoGuests, m.occupancy.capacity) : m.occupancy.rate,
      incomeActual: revenue.actualIncome,
      expenseActual: revenue.actualExpense,
      netActual: revenue.actualNet,
      netEstimated: revenue.estimatedNet,
    },
    attendance: { expected, checkedIn, noShow: Math.max(0, expected - checkedIn), rate: fraction(checkedIn, expected) },
    sales: {
      byCategory: salesByCategory(SALE_CATEGORIES.map((category) => ({ category, ...m.sales.totals.byCategory[category] }))),
      channels,
    },
    profitLoss: { income: incomeSlices(m), expense: expenseSlices(m), net: revenue.actualNet },
    budgetVariance: [...m.finance.expenseByCategory]
      .sort((a, b) => categoryOrder(a.category) - categoryOrder(b.category))
      .map((line) => ({
        category: line.category,
        label: categoryLabel(line.category),
        estimated: line.estimated,
        actual: line.variance === null ? null : line.actual,
        variance: line.variance,
      })),
    casino: { share: revenue.casinoShare, seats: m.occupancy.casinoSeats, guests: casinoGuests },
    stageDurations: [...m.timeline.planning, ...m.timeline.status],
    gateFlow: m.gate.flow,
    floor: { canvas: m.plan.canvas, tables },
    finance: { estimatesAvailable: true },
  };
}

async function venueNameOf(ex: Db | Tx, venueTemplateId: string | null): Promise<string | null> {
  if (!venueTemplateId) return null;
  const [row] = await ex.select({ name: venueTemplates.name }).from(venueTemplates).where(eq(venueTemplates.id, venueTemplateId));
  return row?.name ?? null;
}

/**
 * Etkinlik raporu. İzleme yetkisi yoksa `ForbiddenError`; olmayan ya da demo etkinlik `DomainError("not_found")`.
 * Tamamlanmış ve arşivi olan etkinlik arşivden ("final"), diğerleri canlı anlık görüntüden ("interim") kurulur.
 */
export async function getMonitorReport(ex: Db | Tx, actor: Actor, eventId: string, now: Date = new Date()): Promise<MonitorReport> {
  if (!canMonitor(actor)) throw new ForbiddenError();
  if (!isUuid(eventId)) throw new DomainError("not_found", "Etkinlik bulunamadı");
  const event = await getEventOrThrow(ex, eventId);
  if (event.isDemo) throw new DomainError("not_found", "Etkinlik bulunamadı");
  if (event.status === "completed") {
    try {
      const archive = await getArchiveView(ex, actor, eventId);
      return reportFromArchive(archive, await venueNameOf(ex, event.venueTemplateId));
    } catch (error) {
      // Arşiv henüz yoksa canlı veriye düşülür; başka hata yutulmaz.
      if (!(error instanceof DomainError && error.code === "not_found")) throw error;
    }
  }
  const monitor = await getEventMonitor(ex, actor, eventId, now);
  return reportFromMonitor(monitor, { casinoGuestsByTable: await readReportTableGuests(ex, eventId) });
}

/** Türkçe harfleri ASCII karşılıklarına çevirir (dosya adı için); büyük/küçük `İ`/`I` ayrı ele alınır. */
const TURKISH_ASCII: Record<string, string> = {
  ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", I: "i", İ: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u",
};

const FILE_NAME_SLUG_MAX = 60;

function slugify(text: string): string {
  const ascii = [...text].map((ch) => TURKISH_ASCII[ch] ?? ch).join("");
  const slug = ascii
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.slice(0, FILE_NAME_SLUG_MAX).replace(/-+$/g, "");
}

/** `YYYY-MM-DD`, Asia/Famagusta takviminde. */
function famagustaDate(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    new Date(iso),
  );
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * PDF dosya adı: `rapor-<ad>-<etkinlik günü>.pdf` (ara raporda `ara-rapor-`). Ad ASCII'ye çevrilir ve en çok 60
 * karakterle sınırlanır; etkinlik günü Asia/Famagusta takvimine göredir.
 */
export function monitorReportFileName(report: { kind: MonitorReport["kind"]; event: { name: string; startsAt: string } }): string {
  const prefix = report.kind === "interim" ? "ara-rapor" : "rapor";
  const name = slugify(report.event.name) || "etkinlik";
  return `${prefix}-${name}-${famagustaDate(report.event.startsAt)}.pdf`;
}
