/** İstemcinin bildirdiği bot şüphesi işaretleri (bkz. `sales-api/contract.ts` `ANALYTICS_BOT_SIGNALS`). */
export const BOT_SIGNALS = [
  "ua_bot",
  "webdriver",
  "headless",
  "zero_viewport",
  "no_accept_language",
  "no_languages",
] as const;
export type BotSignal = (typeof BOT_SIGNALS)[number];

/** İşaret ağırlıkları; toplam 100'de kesilir. */
export const BOT_SIGNAL_WEIGHTS: Readonly<Record<BotSignal, number>> = {
  ua_bot: 100,
  webdriver: 100,
  headless: 100,
  zero_viewport: 30,
  no_accept_language: 30,
  no_languages: 20,
};

/** Sunucunun eklediği neden: aynı oturumdan kısa sürede çok fazla sayfa görüntüleme. */
export const BOT_VELOCITY_REASON = "velocity";
export const BOT_VELOCITY_WEIGHT = 40;
/** Aynı oturumdan `BOT_VELOCITY_WINDOW_SECONDS` içinde bu sayıdan FAZLA sayfa görüntüleme hız şüphesidir. */
export const BOT_VELOCITY_LIMIT = 30;
export const BOT_VELOCITY_WINDOW_SECONDS = 60;

export const BOT_SCORE_MAX = 100;
/** Rapor eşikleri: puan < 40 insan, 40–69 şüpheli, ≥ 70 bot. */
export const BOT_SCORE_SUSPECT = 40;
export const BOT_SCORE_BOT = 70;

export type BotReason = BotSignal | typeof BOT_VELOCITY_REASON;
export type BotScoreContext = {
  /** Aynı oturum özetinin son `BOT_VELOCITY_WINDOW_SECONDS` saniyedeki kayıtlı sayfa görüntüleme sayısı. */
  recentPageViews: number;
};
export type BotScore = { score: number; reasons: BotReason[] };

/**
 * Bot puanı (0..100) ve nedenleri. Saf işlevdir: işaretler istemciden, bağlam kayıt anındaki sorgudan gelir.
 * Nedenler sabit sıradadır (`BOT_SIGNALS`, sonra `velocity`); yinelenen işaret bir kez sayılır.
 */
export function scoreBot(signals: readonly BotSignal[], context: BotScoreContext): BotScore {
  const seen = new Set(signals);
  const reasons: BotReason[] = BOT_SIGNALS.filter((signal) => seen.has(signal));
  let score = 0;
  for (const signal of BOT_SIGNALS) if (seen.has(signal)) score += BOT_SIGNAL_WEIGHTS[signal];
  if (context.recentPageViews > BOT_VELOCITY_LIMIT) {
    score += BOT_VELOCITY_WEIGHT;
    reasons.push(BOT_VELOCITY_REASON);
  }
  return { score: Math.min(BOT_SCORE_MAX, score), reasons };
}
