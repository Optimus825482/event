import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { siteAnalyticsEvents, siteAnalyticsVisitors } from "@/db/schema";
import {
  purgeExpiredSiteAnalytics,
  resetSiteAnalyticsRetentionClock,
  scheduleSiteAnalyticsRetention,
} from "@/features/site-analytics/retention";
import { truncateAll } from "../../helpers/db";

const DAY_MS = 24 * 60 * 60 * 1000;

async function seed(): Promise<void> {
  const event = (path: string, age: string) => ({
    visitorHash: "v",
    sessionHash: "s",
    kind: "page_view" as const,
    path,
    device: "mobile" as const,
    occurredAt: sql`now() - ${age}::interval`,
  });
  await db
    .insert(siteAnalyticsEvents)
    .values([event("/yeni", "1 day"), event("/sinirda", "24 months"), event("/eski", "25 months 1 day")]);
  const visitor = (visitorHash: string, age: string) => ({
    visitorHash,
    firstSeenAt: sql`now() - interval '40 months'`,
    lastSeenAt: sql`now() - ${age}::interval`,
  });
  await db.insert(siteAnalyticsVisitors).values([visitor("guncel", "24 months"), visitor("eski", "26 months")]);
}

async function remaining() {
  const events = await db.select({ path: siteAnalyticsEvents.path }).from(siteAnalyticsEvents);
  const visitors = await db.select({ hash: siteAnalyticsVisitors.visitorHash }).from(siteAnalyticsVisitors);
  return { paths: events.map((row) => row.path).sort(), visitors: visitors.map((row) => row.hash) };
}

describe("ölçüm saklama süresi", () => {
  beforeEach(async () => {
    await truncateAll();
    resetSiteAnalyticsRetentionClock();
  });

  it("25 aydan eski olayları ve son görülmesi 25 aydan eski ziyaretçileri siler", async () => {
    await seed();
    expect(await purgeExpiredSiteAnalytics(db)).toEqual({ events: 1, visitors: 1 });
    expect(await remaining()).toEqual({ paths: ["/sinirda", "/yeni"], visitors: ["guncel"] });
    expect(await purgeExpiredSiteAnalytics(db)).toEqual({ events: 0, visitors: 0 });
  });

  it("süreç başına 24 saatte en çok bir kez çalışır", async () => {
    await seed();
    const start = 1_000_000;
    const first = scheduleSiteAnalyticsRetention(db, start);
    expect(first).not.toBeNull();
    await first;
    expect((await remaining()).paths).toEqual(["/sinirda", "/yeni"]);

    expect(scheduleSiteAnalyticsRetention(db, start + DAY_MS - 1)).toBeNull();
    const next = scheduleSiteAnalyticsRetention(db, start + DAY_MS);
    expect(next).not.toBeNull();
    await next;
  });

  it("hata yutulur; sonraki deneme yine 24 saat bekler", async () => {
    const failing = {
      delete: () => ({ where: () => Promise.reject(new Error("bağlantı yok")) }),
    } as unknown as Pick<typeof db, "delete">;
    await expect(scheduleSiteAnalyticsRetention(failing, 0)).resolves.toBeUndefined();
    expect(scheduleSiteAnalyticsRetention(failing, 1)).toBeNull();
  });
});
