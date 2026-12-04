import { expect, test } from "./support/fixtures";
import { expectNoHorizontalOverflow, shot, startOwnerSession } from "./support/oms";

test.describe.configure({ mode: "serial" });

test("aşamalar: planlama çizgisi, durum ekseni, departman tablosu, 320 px'te taşma yok", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "asamalar");
  try {
    await owner.goto(`/oms/e/${seed.eventId}/asamalar`);
    const planning = owner.getByRole("region", { name: "Planlama aşamaları" });
    await expect(planning).toBeVisible();
    expect(await planning.getByRole("listitem").count(), "planlama aşamaları").toBeGreaterThan(3);
    // Geçerli aşama tam bir kez işaretlenir (satışta).
    await expect(planning.locator('li[aria-current="step"]')).toHaveCount(1);
    await expect(planning.locator('li[aria-current="step"]')).toContainText("Satış");

    const status = owner.getByRole("region", { name: "Etkinlik durumu" });
    await expect(status).toBeVisible();
    await expect(status.locator('li[aria-current="step"]')).toHaveCount(1);

    const departments = owner.getByRole("region", { name: "Departman hazırlığı" });
    await expect(departments).toBeVisible();
    expect(await departments.getByRole("heading", { level: 3 }).count(), "departman satırları").toBeGreaterThan(0);
    await expect(departments.getByText(/Personel: \d+\/\d+ nokta hazır/)).toBeVisible();

    await expectNoHorizontalOverflow(owner);
    await owner.evaluate(() => window.scrollTo(0, 0));
    await shot(owner, info, "asamalar");

    // En dar telefon (320 px): ne belge ne kartlar taşar.
    await owner.setViewportSize({ width: 320, height: 640 });
    await expect(planning).toBeVisible();
    await expectNoHorizontalOverflow(owner);
    const worst = await owner.evaluate(() => {
      const els = Array.from(document.querySelectorAll<HTMLElement>("main section, main li, main h2, main h3"));
      return { n: els.length, right: Math.max(...els.map((e) => e.getBoundingClientRect().right)), w: window.innerWidth };
    });
    expect(worst.right, "içerik 320 px görünümü aşıyor").toBeLessThanOrEqual(worst.w);
    await shot(owner, info, "asamalar-320");
  } finally {
    await owner.context().close();
  }
});
