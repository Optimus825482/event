import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { type Db } from "@/db/client";
import { addMoney } from "@/features/archive/money";
import { archiveEvent } from "@/features/archive/snapshot";
import { saveFinancePlan } from "@/features/finance/plan-service";
import { financePlanSchema } from "@/features/finance/schemas";
import { getEventMonitor } from "@/features/monitor/snapshot";
import { type ArchiveDetails } from "@/db/schema";
import { type ArchiveRow, toArchiveSummary } from "@/features/archive/read";
import { monitorReportFileName, reportFromArchive, reportFromMonitor, getMonitorReport } from "@/features/monitor/report";
import { expenseSlices, incomeSlices } from "@/features/monitor/finance-charts";
import { ForbiddenError } from "@/features/auth/errors";
import { adminActor, managerActor, noAccessActor, ownerActor, persistActor } from "../../helpers/actors";
import { addFinanceItem, insertArchive } from "../../helpers/archive";
import { createCustomer, createEvent, createReservation, createTable } from "../../helpers/factories";
import { emptyMonitorFixture, monitorFixture } from "../../helpers/monitor-fixtures";
import { inRollback } from "../../db/isolation";

const baseRow = (over: Partial<ArchiveRow> = {}): ArchiveRow => ({
  eventId: "22222222-2222-4222-8222-222222222222",
  revision: 1,
  archivedAt: new Date("2027-01-11T02:00:00Z"),
  archivedBy: null,
  eventName: "Gala",
  startsAt: new Date("2027-01-10T18:00:00Z"),
  eventType: null,
  artistId: null,
  artistName: null,
  artistFee: null,
  currency: "TRY",
  tableCount: 5,
  totalCapacity: 40,
  casinoTableCount: 2,
  casinoSeatCount: 20,
  onlineTableCount: 2,
  sellableSeatCount: 14,
  ticketsSold: 6,
  demoTicketsSold: 0,
  ticketsCheckedIn: 2,
  reservationCount: 2,
  reservationsCheckedIn: 1,
  reservationsNoShow: 1,
  guestsExpected: 10,
  guestsCheckedIn: 6,
  fnbStaffCount: 4,
  ticketRevenue: "1051.50",
  demoTicketRevenue: "0.00",
  estimatedExpense: "1500.10",
  actualExpense: "1680.00",
  estimatedOtherIncome: "300.00",
  actualOtherIncome: "250.25",
  casinoShare: "400.05",
  details: { categories: [], financeItems: [], gates: [] },
  ...over,
});

const archiveSummaryFixture = (over: Partial<ArchiveRow> & { details?: Partial<ArchiveDetails> } = {}) =>
  toArchiveSummary(baseRow(over as Partial<ArchiveRow>));

describe("reportFromArchive", () => {
  it("eski arşivde yeni bölümler 'kayıt yok'", () => {
    const r = reportFromArchive(archiveSummaryFixture({ details: { categories: [], financeItems: [], gates: [] } as ArchiveDetails }), null);
    expect(r).toMatchObject({ kind: "final", stageDurations: null, gateFlow: null, floor: null, sales: { channels: null } });
    expect(r.event.venueName).toBeNull();
  });

  it("kesin kuruş değerleri: gelir, gider, net", () => {
    const r = reportFromArchive(archiveSummaryFixture(), "Ana Salon");
    expect(r.event).toEqual({
      id: "22222222-2222-4222-8222-222222222222",
      name: "Gala",
      startsAt: "2027-01-10T18:00:00.000Z",
      venueName: "Ana Salon",
      currency: "TRY",
    });
    expect(r.generatedAt).toBe("2027-01-11T02:00:00.000Z");
    // 1051.50 + 250.25 + 400.05 = 1701.80; gider 1680.00; net 21.80
    expect(r.summary).toMatchObject({
      ticketsSold: 6,
      capacity: 40,
      incomeActual: "1701.80",
      expenseActual: "1680.00",
      netActual: "21.80",
    });
    // Eski arşivde tahmini bilet geliri yok: gerçekleşen bilet geliri kullanılır → 1051.50 + 300.00 + 400.05 − 1500.10
    expect(r.summary.netEstimated).toBe("251.45");
    expect(r.profitLoss.net).toBe("21.80");
    expect(r.casino).toEqual({ share: "400.05", seats: 20, guests: 10 });
    expect(r.summary.occupancyRate).toBeCloseTo(0.4, 5);
    expect(r.attendance).toEqual({ expected: 16, checkedIn: 8, noShow: 8, rate: 0.5 });
  });

  it("tahmini bilet geliri kayıtlıysa net tahmin ondan hesaplanır", () => {
    const r = reportFromArchive(
      archiveSummaryFixture({ details: { categories: [], financeItems: [], gates: [], estimatedTicketRevenue: "2000.00" } }),
      null,
    );
    // 2000.00 + 300.00 + 400.05 − 1500.10
    expect(r.summary.netEstimated).toBe("1199.95");
    const ticket = r.profitLoss.income.find((s) => s.key === "ticket");
    expect(ticket).toEqual({ key: "ticket", label: "Bilet", estimated: "2000.00", actual: "1051.50" });
  });

  it("bütçe sapması kategori başına: iki personel kalemi tek satır", () => {
    const r = reportFromArchive(
      archiveSummaryFixture({
        details: {
          categories: [],
          gates: [],
          financeItems: [
            { direction: "expense", category: "staff", label: "Garson", estimatedAmount: "100.10", actualAmount: "120.00" },
            { direction: "expense", category: "staff", label: "Güvenlik", estimatedAmount: "50.00", actualAmount: null },
            { direction: "expense", category: "production", label: "Sahne", estimatedAmount: "500.00", actualAmount: null },
            { direction: "income", category: "sponsorship", label: "Sponsor", estimatedAmount: "300.00", actualAmount: "250.25" },
          ],
        },
      }),
      null,
    );
    expect(r.budgetVariance).toEqual([
      { category: "production", label: "Prodüksiyon", estimated: "500.00", actual: null, variance: null },
      { category: "staff", label: "Personel", estimated: "150.10", actual: "120.00", variance: "-30.10" },
    ]);
    expect(r.profitLoss.expense.map((s) => s.key)).toEqual(["production", "staff"]);
    expect(r.profitLoss.income.find((s) => s.key === "sponsorship")).toEqual({
      key: "sponsorship",
      label: "Sponsorluk",
      estimated: "300.00",
      actual: "250.25",
    });
  });

  it("yeni alanlar doluysa bölümler gelir", () => {
    const tables = [
      { tableId: "t1", label: "O1", capacity: 8, x: 10, y: 20, allocation: "online" as const, sold: 3, casinoGuests: 0, checkedIn: 2 },
    ];
    const r = reportFromArchive(
      archiveSummaryFixture({
        details: {
          categories: [{ category: "standard", label: "Standart", issued: 3, revenue: "300.00" }],
          financeItems: [],
          gates: [],
          tables,
          canvas: { width: 1200, height: 800 },
          channels: [{ channel: "online", seats: 3, checkedIn: 2, revenue: "300.00" }],
          gateFlow: [{ start: "2027-01-10T16:45:00.000Z", people: 4 }],
          stageDurations: [],
        },
      }),
      null,
    );
    expect(r.floor).toEqual({ canvas: { width: 1200, height: 800 }, tables });
    expect(r.sales.channels).toEqual([{ channel: "online", seats: 3, checkedIn: 2, revenue: "300.00" }]);
    expect(r.sales.byCategory).toEqual([{ category: "standard", label: "Standart", issued: 3, revenue: "300.00" }]);
    expect(r.gateFlow).toEqual([{ start: "2027-01-10T16:45:00.000Z", people: 4 }]);
    expect(r.stageDurations).toEqual([]);
  });

  it("zarar: net eksi, gider geliri aşar", () => {
    const r = reportFromArchive(
      archiveSummaryFixture({ ticketRevenue: "100.00", actualOtherIncome: "0.00", casinoShare: "0.00", actualExpense: "250.50" }),
      null,
    );
    expect(r.summary).toMatchObject({ incomeActual: "100.00", expenseActual: "250.50", netActual: "-150.50" });
    expect(r.profitLoss.net).toBe("-150.50");
  });

  it("boş etkinlik: sıfır kapasite → oranlar null, tutarlar 0.00", () => {
    const r = reportFromArchive(
      archiveSummaryFixture({
        totalCapacity: 0,
        ticketsSold: 0,
        ticketsCheckedIn: 0,
        guestsExpected: 0,
        guestsCheckedIn: 0,
        ticketRevenue: "0.00",
        actualOtherIncome: "0.00",
        estimatedOtherIncome: "0.00",
        casinoShare: "0.00",
        actualExpense: "0.00",
        estimatedExpense: "0.00",
      }),
      null,
    );
    expect(r.summary).toMatchObject({ occupancyRate: null, netActual: "0.00", netEstimated: "0.00", incomeActual: "0.00" });
    expect(r.attendance).toEqual({ expected: 0, checkedIn: 0, noShow: 0, rate: null });
    expect(r.profitLoss.income).toEqual([]);
    expect(r.budgetVariance).toEqual([]);
  });
});

describe("reportFromMonitor", () => {
  it("ara rapor canlı veriden", () => {
    const m = monitorFixture();
    const r = reportFromMonitor(m);
    expect(r.kind).toBe("interim");
    expect(r.generatedAt).toBe(m.generatedAt);
    expect(r.event).toEqual({
      id: m.event.id,
      name: m.event.name,
      startsAt: m.event.startsAt,
      venueName: "Ana Salon",
      currency: "TRY",
    });
    expect(r.summary).toEqual({
      ticketsSold: 120,
      capacity: 200,
      occupancyRate: 0.66,
      incomeActual: "340000.00",
      expenseActual: "210000.00",
      netActual: "130000.00",
      netEstimated: "180000.00",
    });
    expect(r.casino).toEqual({ share: "40000.00", seats: 20, guests: 12 });
    expect(r.attendance).toEqual({ expected: 132, checkedIn: 0, noShow: 132, rate: 0 });
  });

  it("gelir ve gider dilimleri finans seçicileriyle aynı; net gerçekleşen net", () => {
    const m = monitorFixture();
    const r = reportFromMonitor(m);
    expect(r.profitLoss.income).toEqual(incomeSlices(m));
    expect(r.profitLoss.expense).toEqual(expenseSlices(m));
    expect(r.profitLoss.net).toBe("130000.00");
    expect(r.budgetVariance).toEqual([
      { category: "artist_fee", label: "Sanatçı ücreti", estimated: "150000.00", actual: "100000.00", variance: "-50000.00" },
    ]);
  });

  it("satış kategorileri, kanallar ve zaman çizgisi canlı veriden", () => {
    const m = monitorFixture();
    const r = reportFromMonitor(m);
    expect(r.sales.byCategory).toEqual([
      { category: "standard", label: "Standart", issued: 80, revenue: "160000.00" },
      { category: "premium", label: "Premium", issued: 30, revenue: "90000.00" },
      { category: "vip", label: "VIP", issued: 10, revenue: "50000.00" },
    ]);
    // Online masalar: t1..t4 satılan 8+10+4+2 = 24; Casino misafiri tüm masalarda: t3 (4) + t5 (6) = 10.
    expect(r.sales.channels).toEqual([
      { channel: "online", seats: 24, checkedIn: 0, revenue: "300000.00" },
      { channel: "casino", seats: 10, checkedIn: 0, revenue: "0.00" },
    ]);
    expect(r.stageDurations).toEqual([...m.timeline.planning, ...m.timeline.status]);
    expect(r.gateFlow).toEqual([]);
    expect(r.floor?.canvas).toEqual({ width: 1200, height: 800 });
    expect(r.floor?.tables).toHaveLength(6);
  });

  it("kapı akışı anlık görüntüden gelir", () => {
    const flow = [{ start: "2026-12-31T16:45:00.000Z", people: 7 }];
    const r = reportFromMonitor(monitorFixture({ gate: { flow } }));
    expect(r.gateFlow).toEqual(flow);
  });

  it("boş etkinlik: sıfırlar, boş bölümler, çökmez", () => {
    const r = reportFromMonitor(emptyMonitorFixture());
    expect(r.summary).toMatchObject({ ticketsSold: 0, capacity: 0, occupancyRate: null, netActual: "0.00", netEstimated: "0.00" });
    expect(r.attendance.rate).toBeNull();
    expect(r.profitLoss.income).toEqual([]);
    expect(r.profitLoss.expense).toEqual([]);
    expect(r.budgetVariance).toEqual([]);
    expect(r.sales.byCategory.every((c) => c.issued === 0)).toBe(true);
  });

  it("zararlı canlı etkinlik: net eksi dizge olarak kalır", () => {
    const r = reportFromMonitor(
      monitorFixture({ finance: { revenue: { actualNet: "-1500.75", actualIncome: "500.00", actualExpense: "2000.75" } } }),
    );
    expect(r.summary).toMatchObject({ netActual: "-1500.75", incomeActual: "500.00", expenseActual: "2000.75" });
    expect(r.profitLoss.net).toBe("-1500.75");
  });
});

describe("monitorReportFileName", () => {
  const input = (name: string, startsAt: string, kind: "final" | "interim" = "final") => ({ kind, event: { name, startsAt } });

  it("Türkçe karakterler sadeleşir, tarih Asia/Famagusta takvimine göre", () => {
    // 2026-12-31T22:30Z, Kıbrıs'ta (UTC+2) 1 Ocak 2027 00:30.
    expect(monitorReportFileName(input("Yılbaşı Gala Gecesi: Çağdaş Işık Öğrenci Şöleni", "2026-12-31T22:30:00Z"))).toBe(
      "rapor-yilbasi-gala-gecesi-cagdas-isik-ogrenci-soleni-2027-01-01.pdf",
    );
  });

  it("büyük Türkçe harfler (İ, I, Ğ, Ü, Ş, Ö, Ç)", () => {
    expect(monitorReportFileName(input("İSTİKLAL ĞÜŞÖÇI", "2027-06-15T12:00:00Z"))).toBe("rapor-istiklal-gusoci-2027-06-15.pdf");
  });

  it("ara rapor öneki", () => {
    expect(monitorReportFileName(input("Gala", "2027-01-10T18:00:00Z", "interim"))).toBe("ara-rapor-gala-2027-01-10.pdf");
  });

  it("uzun ad kısaltılır, sondaki tire kalmaz", () => {
    const name = `${"Uzun etkinlik adı ".repeat(20)}`;
    const file = monitorReportFileName(input(name, "2027-01-10T18:00:00Z"));
    expect(file.length).toBeLessThanOrEqual(90);
    expect(file).toMatch(/^rapor-[a-z0-9]+(-[a-z0-9]+)*-2027-01-10\.pdf$/);
  });

  it("ad yalnızca simgeyse yedek ad kullanılır", () => {
    expect(monitorReportFileName(input("***", "2027-01-10T18:00:00Z"))).toBe("rapor-etkinlik-2027-01-10.pdf");
  });
});

describe("getMonitorReport", () => {
  it("tamamlanan etkinlik arşivden, net arşivle aynı", () =>
    inRollback(async (tx) => {
      const row = await insertArchive(tx as unknown as Db, {
        startsAt: new Date("2027-01-10T18:00:00Z"),
        ticketRevenue: "1051.50",
        actualOtherIncome: "250.25",
        casinoShare: "400.05",
        actualExpense: "1680.00",
      });
      const r = await getMonitorReport(tx, ownerActor(), row.eventId);
      const expected = toArchiveSummary(row);
      expect(r.kind).toBe("final");
      expect(r.summary.netActual).toBe(expected.netActual);
      expect(r.summary.netActual).toBe("21.80");
      expect(r.event.id).toBe(row.eventId);
    }));

  it("tamamlanmamış etkinlik canlı veriden ara rapor", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx as unknown as Db, { name: "Canlı", status: "active", startsAt: new Date("2027-01-10T18:00:00Z") });
      const r = await getMonitorReport(tx, adminActor(), event.id, new Date("2027-01-10T19:00:00Z"));
      expect(r.kind).toBe("interim");
      expect(r.event.name).toBe("Canlı");
      expect(r.generatedAt).toBe("2027-01-10T19:00:00.000Z");
    }));

  it("yetkisiz → ForbiddenError; olmayan etkinlik → not_found", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx as unknown as Db, { status: "active" });
      await expect(getMonitorReport(tx, noAccessActor(), event.id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(getMonitorReport(tx, ownerActor(), "33333333-3333-4333-8333-333333333333")).rejects.toMatchObject({
        code: "not_found",
      });
    }));

  it("demo bayraklı etkinlik de raporlanır (ara rapor)", () =>
    inRollback(async (tx) => {
      const event = await createEvent(tx as unknown as Db, { status: "active", isDemo: true });
      const report = await getMonitorReport(tx, ownerActor(), event.id);
      expect(report.kind).toBe("interim");
    }));
});

describe("tahmin kaydı, finans seçici sözleşmesi ve otomatik Casino kalemi", () => {
  it("eski arşivde tahmini bilet geliri kayıtlı değil: finance.estimatesAvailable false", () => {
    expect(reportFromArchive(archiveSummaryFixture(), null).finance).toEqual({ estimatesAvailable: false });
    const recorded = archiveSummaryFixture({
      details: { categories: [], financeItems: [], gates: [], estimatedTicketRevenue: "2000.00" },
    });
    expect(reportFromArchive(recorded, null).finance).toEqual({ estimatesAvailable: true });
    expect(reportFromMonitor(monitorFixture()).finance).toEqual({ estimatesAvailable: true });
  });

  it("arşiv tarafı finans nesnesi seçicilerin okuduğu her alanı taşır: tam çıktı", () => {
    const item = (direction: "expense" | "income", category: string, estimatedAmount: string, actualAmount: string | null) => ({
      direction,
      category,
      label: category,
      estimatedAmount,
      actualAmount,
    });
    const r = reportFromArchive(
      archiveSummaryFixture({
        details: {
          categories: [],
          gates: [],
          estimatedTicketRevenue: "2000.00",
          financeItems: [
            item("expense", "artist_fee", "1000.00", "1200.00"),
            item("expense", "marketing", "100.00", null),
            item("expense", "other", "5.00", "6.50"),
            item("income", "sponsorship", "300.00", "250.25"),
            item("income", "other", "40.00", null),
          ],
        },
      }),
      null,
    );
    expect(r.profitLoss.income).toEqual([
      { key: "ticket", label: "Bilet", estimated: "2000.00", actual: "1051.50" },
      { key: "sponsorship", label: "Sponsorluk", estimated: "300.00", actual: "250.25" },
      { key: "other", label: "Diğer", estimated: "40.00", actual: null },
      { key: "casino", label: "Casino payı", estimated: "400.05", actual: "400.05" },
    ]);
    expect(r.profitLoss.expense).toEqual([
      { key: "artist_fee", label: "Sanatçı ücreti", estimated: "1000.00", actual: "1200.00" },
      { key: "marketing", label: "Pazarlama", estimated: "100.00", actual: null },
      { key: "other", label: "Diğer", estimated: "5.00", actual: "6.50" },
    ]);
  });

  it("dondurulmuş otomatik Casino kalemi gider dökümüne girmez", () => {
    const r = reportFromArchive(
      archiveSummaryFixture({
        details: {
          categories: [],
          gates: [],
          financeItems: [
            { direction: "expense", category: "production", label: "Sahne", estimatedAmount: "400.00", actualAmount: "400.00" },
            { direction: "expense", category: "other", label: "Casino maliyet payı", estimatedAmount: "1000.00", actualAmount: null, casinoCostItem: true },
          ],
        },
      }),
      null,
    );
    expect(r.profitLoss.expense).toEqual([{ key: "production", label: "Prodüksiyon", estimated: "400.00", actual: "400.00" }]);
    expect(r.budgetVariance.map((b) => b.category)).toEqual(["production"]);
  });
});

describe("Casino misafiri tanımı: iptal edilmemiş tüm rezervasyonlar", () => {
  const seedCasino = async (ex: Db) => {
    const event = await createEvent(ex, { name: "Casino", status: "active", startsAt: new Date("2027-01-10T18:00:00Z") });
    const c1 = await createTable(ex, event.id, { label: "C1", capacity: 10, allocation: "casino" });
    const c2 = await createTable(ex, event.id, { label: "C2", capacity: 10, allocation: "casino" });
    const customer = await createCustomer(ex);
    const mk = (tableId: string, status: "no_show" | "confirmed" | "cancelled", guestCount: number) =>
      createReservation(ex, { eventId: event.id, tableId, customerId: customer.id, status, guestCount });
    await mk(c1.id, "no_show", 3);
    await mk(c2.id, "confirmed", 2);
    await mk(c2.id, "cancelled", 5);
    return event;
  };

  it("ara rapor: no_show dahil, iptal hariç; masa, kanal, casino ve beklenen aynı sayıda", () =>
    inRollback(async (tx) => {
      const event = await seedCasino(tx as unknown as Db);
      const r = await getMonitorReport(tx, ownerActor(), event.id, new Date("2027-01-09T10:00:00Z"));
      expect(r.kind).toBe("interim");
      expect(r.floor?.tables.map((t) => [t.label, t.casinoGuests])).toEqual([["C1", 3], ["C2", 2]]);
      expect(r.sales.channels?.find((c) => c.channel === "casino")?.seats).toBe(5);
      expect(r.casino.guests).toBe(5);
      expect(r.attendance.expected).toBe(5);
      expect(r.summary.occupancyRate).toBeCloseTo(5 / 20, 5);
    }));

  it("ara rapor ve arşivden son rapor aynı Casino sayısını verir", () =>
    inRollback(async (tx) => {
      const event = await seedCasino(tx as unknown as Db);
      const interim = await getMonitorReport(tx, ownerActor(), event.id, new Date("2027-01-09T10:00:00Z"));
      await tx.execute(sql`update events set status = 'completed' where id = ${event.id}`);
      await archiveEvent(tx, event.id, null);
      const final = await getMonitorReport(tx, ownerActor(), event.id);
      expect(final.kind).toBe("final");
      expect(final.casino.guests).toBe(interim.casino.guests);
      expect(final.floor?.tables.map((t) => t.casinoGuests)).toEqual(interim.floor?.tables.map((t) => t.casinoGuests));
      expect(final.attendance.expected).toBe(interim.attendance.expected);
    }));
});

describe("Casino payı 'transfer' kipi", () => {
  it("son rapor gider dilimleri otomatik kalemi içermez: toplam gerçekleşen gidere eşit ve ara raporla aynı", () =>
    inRollback(async (tx) => {
      const ex = tx as unknown as Db;
      const event = await createEvent(ex, { status: "active", startsAt: new Date("2027-01-10T18:00:00Z") });
      await createTable(ex, event.id, { allocation: "casino", capacity: 10 });
      const ent = await persistActor(ex, managerActor("entertainment"));
      await saveFinancePlan(
        ex,
        ent,
        financePlanSchema.parse({ eventId: event.id, targetProfit: "0", casinoCostMode: "transfer", casinoTransferPrice: "100" }),
      );
      await addFinanceItem(ex, event.id, { direction: "expense", category: "production", label: "Sahne", estimatedAmount: "400.00", actualAmount: "400.00" });
      await addFinanceItem(ex, event.id, { direction: "expense", category: "staff", label: "Garson", estimatedAmount: "50.00", actualAmount: "75.50" });

      const interim = reportFromMonitor(await getEventMonitor(tx, ownerActor(), event.id, new Date("2027-01-09T10:00:00Z")));
      await tx.execute(sql`update events set status = 'completed' where id = ${event.id}`);
      await archiveEvent(tx, event.id, null);
      const final = await getMonitorReport(tx, ownerActor(), event.id);

      expect(final.kind).toBe("final");
      expect(final.summary.expenseActual).toBe("475.50");
      const sum = final.profitLoss.expense.reduce((acc, s) => addMoney(acc, s.actual ?? "0.00"), "0.00");
      expect(sum).toBe(final.summary.expenseActual);
      expect(final.profitLoss.expense).toEqual(interim.profitLoss.expense);
      expect(final.budgetVariance).toEqual(interim.budgetVariance);
    }));
});
