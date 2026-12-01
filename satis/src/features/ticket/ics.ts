/** Takvim dosyası (.ics, RFC 5545) üretimi: saf işlevler; kişisel veri ve sipariş bilgisi taşımaz. */

export type IcsEvent = {
  /** Küresel benzersiz kimlik; sipariş belirteci ya da PNR içermemelidir. */
  uid: string;
  name: string;
  /** ISO 8601 an; dosyaya UTC (`Z`) olarak yazılır, takvim uygulaması yerel saate çevirir. */
  startsAt: string;
  endsAt: string | null;
  location: string;
  description: string;
  url?: string;
  /** DTSTAMP için üretim anı. */
  now: Date;
};

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;

/** `2026-12-31T21:00:00+02:00` -> `20261231T190000Z`; geçersiz girdide `null`. */
export function icsUtc(value: string | Date): string | null {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return `${date.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}

/** TEXT değeri kaçışı: ters eğik çizgi, noktalı virgül, virgül ve satır sonu. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Satırı 75 sekizliyi aşmayacak biçimde katlar; çok baytlı karakter bölünmez. */
export function foldIcsLine(line: string): string {
  const out: string[] = [];
  let current = "";
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > MAX_LINE_OCTETS) {
      out.push(current);
      current = " ";
      octets = 1;
    }
    current += char;
    octets += size;
  }
  out.push(current);
  return out.join(CRLF);
}

/** Tek etkinlikli takvim dosyası; başlangıç geçersizse `null`. Bitiş yoksa ya da başlangıçtan önceyse yazılmaz. */
export function buildIcs(event: IcsEvent): string | null {
  const start = icsUtc(event.startsAt);
  const stamp = icsUtc(event.now);
  if (!start || !stamp) return null;
  const end = event.endsAt ? icsUtc(event.endsAt) : null;
  const hasEnd = end !== null && new Date(event.endsAt as string).getTime() > new Date(event.startsAt).getTime();

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Merit Entertainment//E-Bilet//TR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(event.uid)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${start}`,
    ...(hasEnd ? [`DTEND:${end}`] : []),
    `SUMMARY:${escapeIcsText(event.name)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    ...(event.url ? [`URL:${event.url}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}
