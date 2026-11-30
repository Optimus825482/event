/** Değerlendirmesi açık olup henüz tamamlanmamış etkinlik sayısı (pano ve değerlendirme listesi aynı sayıyı gösterir). */
export function countPendingReviewEvents(
  events: readonly { reviewEnabled: boolean; memberCount: number; completedCount: number }[],
): number {
  return events.filter((event) => event.reviewEnabled && event.completedCount < event.memberCount).length;
}
