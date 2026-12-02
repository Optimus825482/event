import { describe, expect, it } from "vitest";
import { type ArchiveListRow, toArchiveListRow } from "@/features/archive/read";
import {
  buildTemplateReport,
  countPercent,
  findTemplate,
  moneyPer,
  moneyPercent,
  REPORT_TEMPLATES,
  templatesByDepartment,
} from "@/features/reports/templates";

let seq = 0;
function row(over: Partial<Parameters<typeof toArchiveListRow>[0]> = {}): ArchiveListRow {
  seq += 1;
  return toArchiveListRow({
    eventId: `e${seq}`,
    revision: 1,
    archivedAt: new Date("2027-02-01T00:00:00Z"),
    archivedBy: null,
    eventName: `Etkinlik ${seq}`,
    startsAt: new Date("2027-01-10T18:00:00Z"),
    eventType: "Konser",
    artistId: null,
    artistName: "Sezen Aksu",
    artistFee: "1000.00",
    currency: "TRY",
    tableCount: 10,
    totalCapacity: 100,
    casinoTableCount: 2,
    casinoSeatCount: 20,
    onlineTableCount: 8,
    sellableSeatCount: 80,
    ticketsSold: 40,
    demoTicketsSold: 0,
    ticketsCheckedIn: 30,
    reservationCount: 5,
    reservationsCheckedIn: 4,
    reservationsNoShow: 1,
    guestsExpected: 20,
    guestsCheckedIn: 15,
    fnbStaffCount: 9,
    ticketRevenue: "4000.00",
    demoTicketRevenue: "0.00",
    estimatedExpense: "2000.00",
    actualExpense: "2500.00",
    estimatedOtherIncome: "0.00",
    actualOtherIncome: "500.00",
    casinoShare: "0.00",
    ...over,
  });
}

const template = (id: string) => {
  const found = findTemplate(id);
  if (!found) throw new Error(`format yok: ${id}`);
  return found;
};

describe("hazır rapor formatları", () => {
  it("kimlikler benzersiz, başlıklar Excel sayfa adına uygun, her departmanda en az bir format var", () => {
    const ids = REPORT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of REPORT_TEMPLATES) {
      expect(t.title.length, t.title).toBeLessThanOrEqual(31);
      expect(t.title).not.toMatch(/[\\/?*[\]:]/);
      expect(new Set(t.columns.map((c) => c.header)).size, t.id).toBe(t.columns.length);
    }
    expect(templatesByDepartment().map((g) => g.department)).toEqual([
      "management",
      "entertainment",
      "ticketing",
      "finance",
      "casino",
      "fnb",
      "reception",
    ]);
    expect(findTemplate("yok")).toBeNull();
    expect(findTemplate(undefined)).toBeNull();
  });

  it("yardımcılar: sıfır paydada null, yarım yukarı yuvarlama, negatif tutar", () => {
    expect(countPercent(1, 0)).toBeNull();
    expect(countPercent(1, 3)).toBe(33.3);
    expect(moneyPercent("500.00", "0.00")).toBeNull();
    expect(moneyPercent("-500.00", "2000.00")).toBe(-25);
    expect(moneyPercent("0.00", "2000.00")).toBe(0);
    expect(moneyPer("100.00", 3)).toBe("33.33");
    expect(moneyPer("100.00", 0)).toBeNull();
  });

  it("kâr/zarar: etkinlik satırı ve toplam satırı", () => {
    const built = buildTemplateReport(template("kar-zarar"), [row({ eventName: "Gala" }), row()]);
    expect(built.headers).toEqual([
      "Etkinlik",
      "Tarih",
      "Para birimi",
      "Bilet geliri",
      "Diğer gelir",
      "Toplam gelir",
      "Gider",
      "Net (gerçekleşen)",
      "Kâr marjı %",
    ]);
    expect(built.rows[0]!.cells).toEqual([
      "Gala", "10.01.2027 20:00", "TRY", "4000.00", "500.00", "4500.00", "2500.00", "2000.00", 44.4,
    ]);
    expect(built.totals).toHaveLength(1);
    expect(built.totals[0]!.cells).toEqual([
      "Toplam", null, "TRY", "8000.00", "1000.00", "9000.00", "5000.00", "4000.00", 44.4,
    ]);
  });

  it("bütçe sapması: aşım pozitif, tahmin yoksa yüzde null", () => {
    const built = buildTemplateReport(template("butce-sapma"), [row(), row({ estimatedExpense: "0.00" })]);
    expect(built.rows[0]!.cells.slice(3, 7)).toEqual(["2000.00", "2500.00", "500.00", 25]);
    expect(built.rows[1]!.cells[6]).toBeNull();
  });

  it("sanatçı karşılaştırması: sanatçı ve para birimine göre gruplar, oranlar ağırlıklı", () => {
    const built = buildTemplateReport(template("sanatci-karsilastirma"), [
      row({ sellableSeatCount: 100, ticketsSold: 100 }),
      row({ sellableSeatCount: 300, ticketsSold: 0, ticketRevenue: "0.00" }),
      row({ artistName: null }),
      row({ currency: "EUR" }),
    ]);
    expect(built.rows.map((r) => r.cells.slice(0, 3))).toEqual([
      ["Belirtilmemiş", "TRY", 1],
      ["Sezen Aksu", "EUR", 1],
      ["Sezen Aksu", "TRY", 2],
    ]);
    // Etkinlik, bilet, gelir, etkinlik başı gelir, ücret, ücret/gelir %, doluluk % (100/400; ortalama değil)
    expect(built.rows[2]!.cells.slice(2)).toEqual([2, 100, "4000.00", "2000.00", "2000.00", 50, 25]);
    expect(built.totals.map((t) => t.cells.slice(0, 2))).toEqual([
      ["Toplam", "EUR"],
      ["Toplam", "TRY"],
    ]);
  });

  it("aylık trend: Kıbrıs takvim ayına göre, tarih sırasıyla", () => {
    const built = buildTemplateReport(template("aylik-trend"), [
      row({ startsAt: new Date("2027-01-31T22:30:00Z") }), // Kıbrıs saatiyle 1 Şubat 00:30
      row({ startsAt: new Date("2027-01-10T18:00:00Z") }),
    ]);
    expect(built.rows.map((r) => r.cells[0])).toEqual(["Ocak 2027", "Şubat 2027"]);
  });

  it("F&B operasyon: personel yoksa oran null", () => {
    const built = buildTemplateReport(template("fnb-operasyon"), [row(), row({ fnbStaffCount: 0 })]);
    expect(built.rows[0]!.cells.slice(3)).toEqual([10, 100, 60, 45, 9, 5]);
    expect(built.rows[1]!.cells.at(-1)).toBeNull();
  });

  it("boş dönem: satır ve toplam yok", () => {
    const built = buildTemplateReport(template("yonetici-ozeti"), []);
    expect(built.rows).toEqual([]);
    expect(built.totals).toEqual([]);
  });
});
