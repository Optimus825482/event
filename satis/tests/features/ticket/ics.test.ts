import { describe, expect, it } from "vitest";
import { CONTACT } from "@/content/site";
import { ticketCalendarFile, ticketCalendarPath } from "@/features/ticket/calendar";
import { buildIcs, escapeIcsText, foldIcsLine, icsUtc } from "@/features/ticket/ics";

const NOW = new Date("2026-12-01T10:15:30.000Z");
const EVENT_ID = "11111111-1111-4111-8111-111111111111";

function unfold(ics: string): string[] {
  return ics.replace(/\r\n /g, "").split("\r\n");
}

describe("icsUtc", () => {
  it("farklı yazılmış aynı anı UTC'ye çevirir", () => {
    expect(icsUtc("2026-12-31T21:00:00+02:00")).toBe("20261231T190000Z");
    expect(icsUtc("2026-12-31T19:00:00.000Z")).toBe("20261231T190000Z");
  });
  it("yaz saatindeki Kıbrıs saati de doğru çevrilir (+03:00)", () => {
    expect(icsUtc("2026-07-15T21:00:00+03:00")).toBe("20260715T180000Z");
  });
  it("UTC'de gün değişimini taşır", () => {
    expect(icsUtc("2027-01-01T00:30:00+02:00")).toBe("20261231T223000Z");
  });
  it("geçersiz girdide null döner", () => {
    expect(icsUtc("bugün")).toBeNull();
  });
});

describe("metin kaçışı ve satır katlama", () => {
  it("virgül, noktalı virgül, ters eğik çizgi ve satır sonu kaçırılır", () => {
    expect(escapeIcsText("Alsancak, Girne; KKTC\\x\nikinci")).toBe("Alsancak\\, Girne\\; KKTC\\\\x\\nikinci");
  });
  it("75 sekizliyi aşan satır katlanır; çok baytlı karakter bölünmez", () => {
    const line = `SUMMARY:${"ş".repeat(80)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) expect(part.startsWith(" ")).toBe(true);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("buildIcs", () => {
  const base = {
    uid: `etkinlik-${EVENT_ID}@bilet.example.com`,
    name: "Yılbaşı Galası",
    startsAt: "2026-12-31T19:00:00.000Z",
    endsAt: "2026-12-31T23:30:00.000Z",
    location: "Merit Royal Diamond Hotel & Spa, Alsancak, Girne / KKTC",
    description: "Girişte QR kodlarını hazır bulundurun.",
    url: `https://bilet.example.com/etkinlik/${EVENT_ID}`,
    now: NOW,
  };

  it("tek etkinlikli, CRLF satır sonlu geçerli takvim üretir", () => {
    const ics = buildIcs(base)!;
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
    expect(unfold(ics)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Merit Entertainment//E-Bilet//TR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:etkinlik-${EVENT_ID}@bilet.example.com`,
      "DTSTAMP:20261201T101530Z",
      "DTSTART:20261231T190000Z",
      "DTEND:20261231T233000Z",
      "SUMMARY:Yılbaşı Galası",
      "LOCATION:Merit Royal Diamond Hotel & Spa\\, Alsancak\\, Girne / KKTC",
      "DESCRIPTION:Girişte QR kodlarını hazır bulundurun.",
      `URL:https://bilet.example.com/etkinlik/${EVENT_ID}`,
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("bitiş yoksa ya da başlangıçtan önceyse DTEND yazılmaz (süre uydurulmaz)", () => {
    expect(buildIcs({ ...base, endsAt: null })).not.toContain("DTEND");
    expect(buildIcs({ ...base, endsAt: "2026-12-31T18:00:00.000Z" })).not.toContain("DTEND");
  });

  it("başlangıç geçersizse dosya üretilmez", () => {
    expect(buildIcs({ ...base, startsAt: "tarih değil" })).toBeNull();
  });
});

describe("ticketCalendarFile", () => {
  const order = { eventId: EVENT_ID, eventName: "Yılbaşı Galası", startsAt: "2026-12-31T19:00:00.000Z" };
  const options = { siteUrl: "https://bilet.example.com/", now: NOW };

  it("etkinlik adı, mekân, kapı saati ve etkinlik sayfasını yazar", () => {
    const lines = unfold(
      ticketCalendarFile(order, { endsAt: "2026-12-31T23:30:00.000Z", site: { doorsOpenAt: "2026-12-31T17:30:00.000Z" } }, options)!,
    );
    expect(lines).toContain("SUMMARY:Yılbaşı Galası");
    expect(lines).toContain("DTSTART:20261231T190000Z");
    expect(lines).toContain("DTEND:20261231T233000Z");
    expect(lines).toContain(`LOCATION:${CONTACT.venue}\\, ${CONTACT.address.replace(/,/g, "\\,")}`);
    expect(lines).toContain("DESCRIPTION:Kapı açılış: 19:30. Girişte e-biletinizdeki QR kodlarını hazır bulundurun.");
    expect(lines).toContain(`URL:https://bilet.example.com/etkinlik/${EVENT_ID}`);
    expect(lines).toContain(`UID:etkinlik-${EVENT_ID}@bilet.example.com`);
  });

  it("etkinlik okunamasa da dosya üretilir; bitiş yazılmaz", () => {
    const ics = ticketCalendarFile(order, null, options)!;
    expect(ics).toContain("DTSTART:20261231T190000Z");
    expect(ics).not.toContain("DTEND");
    expect(ics).not.toContain("Kapı açılış");
  });

  it("sipariş belirteci, PNR ya da bilet adresi dosyaya girmez", () => {
    const token = "c2lwYXJpcy1iZWxpcnRlY2k.aW16YS1pbXphLWltemEtaW16YQ";
    const secret = { ...order, pnr: "ME7K2QXZ", orderToken: token, orderId: "siparis-kimligi-123" };
    const ics = ticketCalendarFile(secret, null, options)!;
    expect(ics).not.toContain(token);
    expect(ics).not.toContain("ME7K2QXZ");
    expect(ics).not.toContain("siparis-kimligi-123");
    expect(ics).not.toContain("/bilet/");
    expect(ticketCalendarPath(token)).toBe(`/bilet/${token}/takvim`);
  });
});
