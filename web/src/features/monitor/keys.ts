/** OMS TanStack Query anahtarları; tek yerden okunur ki canlı güncelleme ve sayfalar aynı anahtarı kullansın. */
export const monitorKeys = {
  events: () => ["oms", "events"] as const,
  snapshot: (eventId: string) => ["oms", eventId, "snapshot"] as const,
  report: (eventId: string) => ["oms", eventId, "report"] as const,
  reservations: (eventId: string) => ["oms", eventId, "reservations"] as const,
};
