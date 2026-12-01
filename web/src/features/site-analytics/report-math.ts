// Ölçüm raporlarının saf hesapları: veritabanı ve DOM bağımsızdır, birim testleri `tests/features/site-analytics/report-math.test.ts`.

/** Önceki döneme göre değişim (0.25 = %25 artış). Önceki dönem sıfırsa oran tanımsızdır: `null`. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / previous;
}

/** `part / whole`, 0..1 aralığına kırpılır; payda sıfırsa `null`. */
export function ratio(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.min(1, Math.max(0, part / whole));
}

export type FunnelStep = {
  count: number;
  /** Bir önceki adımdan bu adıma geçenlerin oranı; ilk adımda ya da önceki adım boşken `null`. */
  fromPrevious: number | null;
  /** Bir önceki adımda kalanların oranı (`1 - fromPrevious`). */
  dropOff: number | null;
};

/** Huni adımları: her adım kendi tekil ziyaretçi sayısıyla gelir, oranlar ardışık adımlar arasında hesaplanır. */
export function funnelSteps(counts: readonly number[]): FunnelStep[] {
  return counts.map((count, index) => {
    const fromPrevious = index === 0 ? null : ratio(count, counts[index - 1]!);
    return { count, fromPrevious, dropOff: fromPrevious === null ? null : 1 - fromPrevious };
  });
}

/** Bölge ısı haritasının kenar başına hücre sayısı. */
export const HEAT_GRID_SIZE = 20;
/** Bölge içi konumun üst sınırı (binde). */
export const REL_MAX = 1000;

/** Binde konumu (0..1000) ızgara hücresine (0..size-1) çevirir. SQL karşılığı: `least(size - 1, rel * size / 1000)`. */
export function gridBucket(rel: number, size: number = HEAT_GRID_SIZE): number {
  const clamped = Math.min(REL_MAX, Math.max(0, Math.trunc(rel)));
  return Math.min(size - 1, Math.floor((clamped * size) / REL_MAX));
}

export type HeatGrid = {
  size: number;
  total: number;
  max: number;
  /** `rows[y][x]`: hücredeki tıklama sayısı. */
  rows: number[][];
};

/** Seyrek hücre listesini tam ızgaraya açar; sınır dışı hücreler yok sayılır. */
export function buildHeatGrid(
  cells: readonly { x: number; y: number; count: number }[],
  size: number = HEAT_GRID_SIZE,
): HeatGrid {
  const rows = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  let total = 0;
  let max = 0;
  for (const cell of cells) {
    const row = rows[cell.y];
    if (!row || cell.x < 0 || cell.x >= size || cell.count <= 0) continue;
    row[cell.x] = (row[cell.x] ?? 0) + cell.count;
    total += cell.count;
    max = Math.max(max, row[cell.x]!);
  }
  return { size, total, max, rows };
}

/**
 * Tek tonlu sıralı ölçek (koyu zeminde: koyu = az, açık = çok). Basamaklar arası parlaklık farkı belirgindir;
 * masalar ayrıca açık renkli çerçeve taşır, bu yüzden en koyu basamak da zeminden ayrılır.
 */
export const HEAT_COLORS = ["#1e3a8a", "#1d4ed8", "#3b82f6", "#7dd3fc", "#e0f2fe"] as const;
/** Verisi olmayan masa/hücre: ölçeğin dışında, nötr. */
export const HEAT_NEUTRAL = "#334155";
export const HEAT_LEVELS = HEAT_COLORS.length;

/** Değeri 0 (veri yok) ile `HEAT_LEVELS` arasında basamağa çevirir; sıfırdan büyük her değer en az 1'dir. */
export function heatLevel(value: number | null, max: number): number {
  if (value === null || value <= 0 || max <= 0) return 0;
  return Math.min(HEAT_LEVELS, Math.max(1, Math.ceil((value / max) * HEAT_LEVELS)));
}

export function heatColor(level: number): string {
  if (level <= 0) return HEAT_NEUTRAL;
  return HEAT_COLORS[Math.min(HEAT_LEVELS, level) - 1]!;
}

/** Basamağın üzerine yazılacak metin rengi: açık basamaklarda koyu, koyu basamaklarda açık. */
export function heatTextColor(level: number): string {
  return level >= 3 ? "#0f172a" : "#f8fafc";
}

export type HeatBand = { level: number; from: number; to: number };

/**
 * Lejant için her basamağın kapsadığı değer aralığı (`heatLevel` ile aynı sınırlar). Sayım ölçütlerinde
 * (`integer`) aralık tamsayıdır (`from`..`to` dahil) ve hiçbir tamsayının düşmediği basamaklar atlanır;
 * oran ölçütünde aralık (`from`, `to`] biçimindedir.
 */
export function heatBands(max: number, integer: boolean): HeatBand[] {
  if (!(max > 0)) return [];
  const bands: HeatBand[] = [];
  for (let level = 1; level <= HEAT_LEVELS; level += 1) {
    const lower = ((level - 1) * max) / HEAT_LEVELS;
    const upper = (level * max) / HEAT_LEVELS;
    if (!integer) {
      bands.push({ level, from: lower, to: upper });
      continue;
    }
    const from = Math.floor(lower + 1e-9) + 1;
    const to = Math.floor(upper + 1e-9);
    if (from <= to) bands.push({ level, from, to });
  }
  return bands;
}

export type DaysOutPoint = { daysOut: number; viewers: number; purchases: number };

/**
 * Gün başına sayıları "etkinliğe kalan gün" eksenine dizip birikimli toplar: en uzak günden etkinlik gününe (0).
 * Verisi olmayan günler önceki birikimli değeri taşır. Etkinlikten sonraki günler (negatif) alınmaz.
 */
export function buildDaysOutCurve(rows: readonly DaysOutPoint[]): DaysOutPoint[] {
  const byDay = new Map<number, { viewers: number; purchases: number }>();
  let farthest = -1;
  for (const row of rows) {
    if (!Number.isInteger(row.daysOut) || row.daysOut < 0) continue;
    const previous = byDay.get(row.daysOut);
    byDay.set(row.daysOut, {
      viewers: (previous?.viewers ?? 0) + row.viewers,
      purchases: (previous?.purchases ?? 0) + row.purchases,
    });
    farthest = Math.max(farthest, row.daysOut);
  }
  const curve: DaysOutPoint[] = [];
  let viewers = 0;
  let purchases = 0;
  for (let daysOut = farthest; daysOut >= 0; daysOut -= 1) {
    const day = byDay.get(daysOut);
    viewers += day?.viewers ?? 0;
    purchases += day?.purchases ?? 0;
    curve.push({ daysOut, viewers, purchases });
  }
  return curve;
}

export type TableSaleState = "sold" | "partial" | "reserved" | "available" | "unavailable";

/**
 * Masanın güncel satış durumu. Casino'ya ayrılmış masa etkin rezervasyonla `reserved`; online masa satılan koltuğa göre
 * `sold` / `partial` / `available`; satışa açılmamış masalar `unavailable`.
 */
export function tableSaleState(input: {
  allocation: string;
  sellableSeats: number;
  soldSeats: number;
  hasActiveReservation: boolean;
}): TableSaleState {
  if (input.hasActiveReservation) return "reserved";
  if (input.soldSeats > 0) return input.soldSeats >= input.sellableSeats ? "sold" : "partial";
  return input.allocation === "online" ? "available" : "unavailable";
}

export const TABLE_HEAT_METRICS = ["ilgi", "secim", "satilmayan", "donusum"] as const;
export type TableHeatMetric = (typeof TABLE_HEAT_METRICS)[number];

export type TableHeatInput = {
  uniqueViewers: number;
  selects: number;
  soldSeats: number;
  saleState: TableSaleState;
};

/**
 * Masanın seçili ölçüte göre değeri; hesaplanamıyorsa `null`.
 * - `ilgi`: masayı inceleyen tekil ziyaretçi.
 * - `secim`: seçime eklenme sayısı.
 * - `satilmayan`: hâlâ satılmamış masayı inceleyen tekil ziyaretçi (satılan/rezerve masada 0).
 * - `donusum`: satılan koltuk / inceleyen (0..1); inceleyen yoksa `null`.
 */
export function tableHeatValue(table: TableHeatInput, metric: TableHeatMetric): number | null {
  switch (metric) {
    case "ilgi":
      return table.uniqueViewers;
    case "secim":
      return table.selects;
    case "satilmayan":
      return table.saleState === "sold" || table.saleState === "reserved" ? 0 : table.uniqueViewers;
    case "donusum":
      return ratio(table.soldSeats, table.uniqueViewers);
  }
}
