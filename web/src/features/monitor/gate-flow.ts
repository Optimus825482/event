// Kapı akışı (saf): girişleri 15 dakikalık dilimlere böler.
export const GATE_BUCKET_MINUTES = 15;
export type GateEntry = { at: string; people: number }; // ISO
export type GateBucket = { start: string; people: number }; // ISO, 15 dk sınırına hizalı

const BUCKET_MS = GATE_BUCKET_MINUTES * 60_000;

/** [from, to) penceresindeki girişleri dilimler; boş dilimler 0 ile dahildir. Pencere dışı ve geçersiz zamanlar atılır. */
export function bucketGateEntries(entries: readonly GateEntry[], from: Date, to: Date): GateBucket[] {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return [];
  const first = Math.floor(fromMs / BUCKET_MS) * BUCKET_MS;
  const counts: number[] = [];
  for (let t = first; t < toMs; t += BUCKET_MS) counts.push(0);
  for (const entry of entries) {
    const at = Date.parse(entry.at);
    if (!Number.isFinite(at) || at < fromMs || at >= toMs) continue;
    const index = Math.floor((at - first) / BUCKET_MS);
    counts[index] = (counts[index] ?? 0) + entry.people;
  }
  return counts.map((people, i) => ({ start: new Date(first + i * BUCKET_MS).toISOString(), people }));
}

/** Gelenlerin beklenene oranı (0..1); beklenen 0 ise `null`. */
export function entryRate(input: { arrived: number; expected: number }): number | null {
  if (!(input.expected > 0)) return null;
  return Math.min(1, Math.max(0, input.arrived / input.expected));
}

/** Kapı akışı penceresi: başlangıçtan bu kadar önce açılır. */
export const GATE_LEAD_MINUTES = 60;
/** Bitiş saati yoksa pencere başlangıçtan bu kadar sonra kapanır. */
export const GATE_FALLBACK_HOURS = 6;

/**
 * Kapı akışı penceresi (izleme anlık görüntüsü ve arşiv aynı tanımı kullanır): başlangıçtan 60 dk önce açılır,
 * bitişte (yoksa başlangıçtan 6 saat sonra) ya da `now`'da, hangisi önceyse kapanır.
 */
export function gateWindow(startsAt: Date, endsAt: Date | null, now: Date): { from: Date; to: Date } {
  const from = new Date(startsAt.getTime() - GATE_LEAD_MINUTES * 60_000);
  const end = endsAt ?? new Date(startsAt.getTime() + GATE_FALLBACK_HOURS * 60 * 60_000);
  return { from, to: new Date(Math.min(now.getTime(), end.getTime())) };
}
