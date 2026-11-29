const LIFECYCLE_INTERVAL_MS = 60_000;

type LifecycleGlobal = typeof globalThis & { __eventflowLifecycleTimer?: ReturnType<typeof setInterval> };

/** Sunucu açılışında etkinlik yaşam döngüsü taramasını 60 sn'de bir çalıştırır. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV === "test") return;

  const globals = globalThis as LifecycleGlobal;
  if (globals.__eventflowLifecycleTimer) return;

  const { advanceEventLifecycle } = await import("@/features/events/auto-transition");
  const run = () => {
    void advanceEventLifecycle().catch((error: unknown) => {
      console.error("[event-lifecycle] tarama başarısız", error);
    });
  };

  globals.__eventflowLifecycleTimer = setInterval(run, LIFECYCLE_INTERVAL_MS);
  run();
}
