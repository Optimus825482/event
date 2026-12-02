/**
 * Etkinlik iptalinde satılmış biletler için karar: `cancel` satışı da iptal eder; `open` biletleri "açık bilet"
 * yapar (sipariş ödenmiş kalır, bilet yuvasını bırakır ve başka bir etkinliğe aktarılmayı bekler).
 */
export const SALES_DECISIONS = ["cancel", "open"] as const;
export type SalesDecision = (typeof SALES_DECISIONS)[number];

/** İptal öncesi yöneticiye gösterilen özet. */
export type CancellationSummary = {
  eventId: string;
  eventName: string;
  /** Etkinlik bu durumdan iptal edilebilir mi? */
  cancellable: boolean;
  /** Aktif (bekleyen, onaylı, giriş yapmış) rezervasyonlar; iptalde hepsi iptal edilir. */
  reservations: { count: number; guests: number };
  /** Ödenmiş siparişler ve kesilmiş biletleri; karar bunlar içindir. */
  sales: { orders: number; tickets: number; totals: { currency: string; amount: string }[] };
  /** Ödemesi tamamlanmamış, süresi dolmamış tutmalar; iptalde bırakılır. */
  holds: number;
  /** Satılmış bilet varsa yönetici karar vermek zorundadır. */
  decisionRequired: boolean;
};
