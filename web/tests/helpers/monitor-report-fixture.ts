import type { MonitorReport } from "@/features/monitor/report";

/** Rapor modeli için küçük tipli kurucu: varsayılan dolu bir kesin rapor; kısmi geçersiz kılma. */
export function reportFixture(over: Partial<MonitorReport> = {}): MonitorReport {
  return {
    kind: "final",
    generatedAt: "2026-12-05T01:30:00.000Z",
    event: { id: "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f", name: "Yılbaşı Galası", startsAt: "2026-12-04T17:00:00.000Z", venueName: "Merit Royal Balo Salonu", currency: "TRY" },
    summary: { ticketsSold: 180, capacity: 240, occupancyRate: 0.8125, incomeActual: "1840000.00", expenseActual: "1200000.00", netActual: "640000.00", netEstimated: "500000.00" },
    attendance: { expected: 195, checkedIn: 170, noShow: 25, rate: 0.8718 },
    sales: {
      byCategory: [
        { category: "standard", label: "Standart", issued: 120, revenue: "720000.00" },
        { category: "vip", label: "VIP", issued: 60, revenue: "900000.00" },
      ],
      channels: [
        { channel: "online", seats: 150, checkedIn: 130, revenue: "1500000.00" },
        { channel: "casino", seats: 30, checkedIn: 25, revenue: "120000.00" },
      ],
    },
    profitLoss: {
      income: [
        { key: "ticket", label: "Bilet", estimated: "1500000.00", actual: "1620000.00" },
        { key: "sponsorship", label: "Sponsorluk", estimated: "100000.00", actual: null },
      ],
      expense: [
        { key: "artist_fee", label: "Sanatçı ücreti", estimated: "700000.00", actual: "800000.00" },
        { key: "staff", label: "Personel", estimated: "300000.00", actual: "400000.00" },
      ],
      net: "640000.00",
    },
    budgetVariance: [
      { category: "artist_fee", label: "Sanatçı ücreti", estimated: "700000.00", actual: "800000.00", variance: "100000.00" },
      { category: "staff", label: "Personel", estimated: "300000.00", actual: null, variance: null },
    ],
    casino: { share: "220000.00", seats: 30, guests: 15 },
    stageDurations: [
      { axis: "planning", key: "defined", label: "Tanımlandı", enteredAt: "2026-10-01T08:00:00.000Z", leftAt: "2026-10-05T08:00:00.000Z", durationMinutes: 5760, department: null, actorName: null, state: "done" },
      { axis: "planning", key: "sales", label: "Satış", enteredAt: "2026-10-05T08:00:00.000Z", leftAt: null, durationMinutes: 20000, department: null, actorName: null, state: "current" },
      { axis: "status", key: "completed", label: "Tamamlandı", enteredAt: "2026-12-05T01:00:00.000Z", leftAt: null, durationMinutes: null, department: null, actorName: null, state: "current" },
    ],
    gateFlow: [
      { start: "2026-12-04T17:00:00.000Z", people: 12 },
      { start: "2026-12-04T17:15:00.000Z", people: 48 },
      { start: "2026-12-04T17:30:00.000Z", people: 30 },
    ],
    floor: {
      canvas: { width: 800, height: 600 },
      tables: [
        { tableId: "t1", label: "M1", capacity: 10, x: 100, y: 100, allocation: "online", sold: 10, casinoGuests: 0, checkedIn: 9 },
        { tableId: "t2", label: "M2", capacity: 10, x: 300, y: 200, allocation: "casino", sold: 0, casinoGuests: 5, checkedIn: 4 },
        { tableId: "t3", label: "M3", capacity: 8, x: 600, y: 400, allocation: "pending", sold: 0, casinoGuests: 0, checkedIn: 0 },
      ],
    },
    ...over,
  };
}

/** Eski arşiv: dondurulmamış bölümlerin hepsi null. */
export const legacyReport = (over: Partial<MonitorReport> = {}): MonitorReport =>
  reportFixture({
    sales: { byCategory: [], channels: null },
    stageDurations: null,
    gateFlow: null,
    floor: null,
    ...over,
  });

/** Zararla biten etkinlik: negatif net, yedi haneli tutarlar. */
export const lossReport = (): MonitorReport =>
  reportFixture({
    summary: { ticketsSold: 12, capacity: 240, occupancyRate: 0.05, incomeActual: "1234567.00", expenseActual: "9876543.21", netActual: "-8641976.21", netEstimated: "-1000000.00" },
    profitLoss: { income: [], expense: [], net: "-8641976.21" },
  });
