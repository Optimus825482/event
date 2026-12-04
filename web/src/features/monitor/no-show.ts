// Gelmeme beklentisi (saf). Geçmiş arşiv yoksa sonuç "beklenti yok" (null), 0 değil.
export type NoShowProjection = { notArrived: number; historicalRate: number | null; projected: number | null };

export function projectNoShow(input: { expected: number; arrived: number; historicalRate: number | null }): NoShowProjection {
  const notArrived = Math.max(0, input.expected - input.arrived);
  const rate = input.historicalRate;
  if (rate === null || !Number.isFinite(rate)) return { notArrived, historicalRate: null, projected: null };
  const clamped = Math.min(1, Math.max(0, rate));
  // Gelmeme beklentisi beklenenin geçmiş oranıdır; henüz gelmeyenden fazla olamaz.
  const projected = Math.min(notArrived, Math.round(Math.max(0, input.expected) * clamped));
  return { notArrived, historicalRate: rate, projected };
}
