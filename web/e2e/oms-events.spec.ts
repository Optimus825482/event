import { expect, test } from "./support/fixtures";
import { withDb } from "./support/db";
import { seedDoorEvent } from "./support/faz8";
import { createOwner, expectNoHorizontalOverflow, openOwner } from "./support/oms";

test.describe.configure({ mode: "serial" });

const PASSWORD = "Oms-Sahip-9x!Test";
const LONG_NAME =
  "Uluslararası Kıbrıs Müzik ve Gösteri Sanatları Festivali Büyük Açılış Gecesi - Sezen Aksu ve Orkestrası Özel Konseri 2027 (Yeniden Planlandı)";
const LONG_VENUE = "Girne Merit Royal Premium Hotel & Casino Büyük Balo Salonu ve Açık Hava Teras Alanı Kuzey Kanadı";

/** Kabuk `overflow-x: clip` kullandığı için belge genişliği taşmayı göstermez; kartların kendisi görünüm içinde olmalı. */
async function expectCardsWithinViewport(page: import("@playwright/test").Page): Promise<void> {
  const worst = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll<HTMLElement>('main a[href^="/oms/e/"]'));
    return { count: links.length, maxRight: Math.max(...links.map((a) => a.getBoundingClientRect().right)), width: window.innerWidth };
  });
  expect(worst.count).toBeGreaterThan(0);
  expect(worst.maxRight, "kart görünüm dışına taşıyor").toBeLessThanOrEqual(worst.width);
}

function ownerContext(info: { project: { use: Record<string, unknown> } }) {
  const use = info.project.use as {
    viewport?: { width: number; height: number } | null;
    userAgent?: string;
    deviceScaleFactor?: number;
    isMobile?: boolean;
    hasTouch?: boolean;
  };
  return {
    viewport: use.viewport ?? undefined,
    userAgent: use.userAgent,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    locale: "tr-TR",
    timezoneId: "Asia/Famagusta",
  };
}

test("sahip girişte OMS'e düşer, etkinliği görür, operasyon ekranına giremez", async ({ page, browser }, info) => {
  const seed = await seedDoorEvent(`OMS Liste ${info.project.name}`);
  const username = `oms-liste-${info.project.name}`;
  await createOwner(page, username, PASSWORD);
  const owner = await openOwner(browser, username, PASSWORD, ownerContext(info));
  try {
    await expect(owner).toHaveURL(/\/oms$/);
    const link = owner.getByRole("link", { name: new RegExp(seed.eventName) });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", `/oms/e/${seed.eventId}`);
    await expectNoHorizontalOverflow(owner);
    await expectCardsWithinViewport(owner);
    await owner.screenshot({ path: info.outputPath(`oms-events-${info.project.name}.png`), fullPage: true });

    await owner.goto("/events");
    await expect(owner).toHaveURL(/\/oms$/);
    await expect(owner.getByRole("navigation", { name: "Ana menü" })).toHaveCount(0);
    await expectNoHorizontalOverflow(owner);
  } finally {
    await owner.context().close();
  }
});

test("en kötü durum verisi: çok uzun ad/salon, kapasitesiz etkinlik, 100+ etkinlik", async ({ browser, page }, info) => {
  const organizer = await withDb(async (pool) => {
    const res = await pool.query<{ id: string }>("select id from users where username = $1", [
      `oms-liste-${info.project.name}`,
    ]);
    return res.rows[0]!.id;
  });
  const tag = `OMS Yük ${info.project.name}`;
  const created = await withDb(async (pool) => {
    const venue = await pool.query<{ id: string }>(
      "insert into venue_templates (name, layout_data) values ($1, '{}'::jsonb) returning id",
      [LONG_VENUE],
    );
    const venueId = venue.rows[0]!.id;
    const longEvent = await pool.query<{ id: string }>(
      `insert into events (name, starts_at, organizer_id, status, venue_template_id)
       values ($1, now() + interval '30 days', $2, 'published', $3) returning id`,
      [LONG_NAME, organizer, venueId],
    );
    const bulk = await pool.query<{ id: string }>(
      `insert into events (name, starts_at, organizer_id, status)
       select $1 || ' ' || g, now() + (g || ' days')::interval, $2, 'published' from generate_series(1, 110) g returning id`,
      [tag, organizer],
    );
    const cancelled = await pool.query<{ id: string }>(
      `insert into events (name, starts_at, organizer_id, status)
       values ($1, now() - interval '5 days', $2, 'cancelled') returning id`,
      [`${tag} iptal`, organizer],
    );
    return { venueId, eventIds: [...longEvent.rows, ...bulk.rows, ...cancelled.rows].map((r) => r.id) };
  });

  const owner = await openOwner(browser, `oms-liste-${info.project.name}`, PASSWORD, ownerContext(info));
  try {
    await expect(owner.getByRole("link", { name: new RegExp(LONG_NAME.slice(0, 30)) })).toBeVisible();
    expect(await owner.getByRole("link", { name: new RegExp(tag) }).count()).toBeGreaterThanOrEqual(110);
    await expect(owner.getByRole("heading", { name: /İptal edilenler/ })).toBeVisible();
    await expectNoHorizontalOverflow(owner);
    await expectCardsWithinViewport(owner);
    // Uzun ad en çok iki satırda kalır: kart sınırlı yükseklikte.
    const box = await owner.getByRole("link", { name: new RegExp(LONG_NAME.slice(0, 30)) }).boundingBox();
    expect(box!.height).toBeLessThan(260);
    await owner.getByRole("link", { name: new RegExp(LONG_NAME.slice(0, 30)) }).scrollIntoViewIfNeeded();
    await owner.screenshot({ path: info.outputPath(`oms-events-worst-${info.project.name}.png`) });
  } finally {
    await owner.context().close();
    await withDb(async (pool) => {
      await pool.query("delete from events where id = any($1::uuid[])", [created.eventIds]);
      await pool.query("delete from venue_templates where id = $1", [created.venueId]);
    });
  }
  void page;
});
