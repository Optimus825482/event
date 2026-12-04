import { expect, test } from "./support/fixtures";
import { expectLastContentAboveTabBar, expectNoHorizontalOverflow, shot, startOwnerSession, tabNav } from "./support/oms";

test.describe.configure({ mode: "serial" });

const TABS = [
  { label: "Özet", segment: "" },
  { label: "Salon", segment: "/salon" },
  { label: "Finans", segment: "/finans" },
  { label: "Satış", segment: "/satis" },
  { label: "Aşamalar", segment: "/asamalar" },
  { label: "Rapor", segment: "/rapor" },
];

test("özet: beş gösterge, dikkat şeridi, sekmeler ve taşma yok", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "ozet");
  try {
    const desktop = info.project.name === "chromium";
    if (desktop) await owner.setViewportSize({ width: 1440, height: 900 });

    await owner.goto("/oms");
    await expect(owner.getByRole("link", { name: new RegExp(seed.eventName) })).toBeVisible();
    await shot(owner, info, "liste");

    await owner.goto(`/oms/e/${seed.eventId}`);
    await expect(owner.getByRole("heading", { name: seed.eventName, level: 2 })).toBeVisible();

    const indicators = owner.getByTestId("oms-indicators");
    await expect(indicators).toBeVisible();
    await expect(indicators.locator("> *")).toHaveCount(5);
    for (const child of await indicators.locator("> *").all()) await expect(child).toBeVisible();

    // Dikkat şeridi: ya maddeler ya da sakin "Her şey yolunda".
    const attention = owner.getByRole("region", { name: "Dikkat" });
    await expect(attention).toBeVisible();
    const calm = await attention.getByText("Her şey yolunda").count();
    if (calm === 0) expect(await attention.locator("li, a, button").count(), "dikkat maddesi ya da sakin metin").toBeGreaterThan(0);

    await expectNoHorizontalOverflow(owner);
    if (desktop) {
      const scroll = await owner.evaluate(() => ({ h: document.documentElement.scrollHeight, c: document.documentElement.clientHeight }));
      expect(scroll.h, `özet dikey kayıyor: ${scroll.h} > ${scroll.c}`).toBeLessThanOrEqual(scroll.c);
    }
    await expectLastContentAboveTabBar(owner);
    await shot(owner, info, "ozet");

    // Etkinlikler bağlantısı alt çubukta durur (sekme değildir, işaretlenmez).
    await expect(tabNav(owner).getByRole("link", { name: "Etkinlikler", exact: true })).toHaveAttribute("href", "/oms");

    // Altı sekme: hepsi gezinir, yalnızca açık olan işaretlenir.
    for (const tab of TABS) {
      const link = tabNav(owner).getByRole("link", { name: tab.label, exact: true });
      await link.click();
      // İlk açılışta geliştirme sunucusu rotayı derler: uzun bekleme.
      await expect(owner).toHaveURL(new RegExp(`/oms/e/${seed.eventId}${tab.segment}$`), { timeout: 90_000 });
      await expect(tabNav(owner).getByRole("link", { name: tab.label, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(tabNav(owner).locator('[aria-current="page"]')).toHaveCount(1);
      await expectNoHorizontalOverflow(owner);
      await expect(owner.getByRole("main")).toBeVisible();
      await owner.waitForTimeout(1500);
      await expectLastContentAboveTabBar(owner, tab.label);
      if (tab.label === "Satış") await owner.waitForTimeout(2000);
      if (tab.label === "Satış") await shot(owner, info, "satis");
    }
  } finally {
    await owner.context().close();
  }
});

test("özet: olmayan etkinlik bulunamadı durumunu gösterir", async ({ page, browser }, info) => {
  const { owner } = await startOwnerSession(page, browser, info, "ozet-yok");
  try {
    await owner.goto("/oms/e/00000000-0000-4000-8000-000000000000");
    await expect(owner.getByText("Etkinlik bulunamadı")).toBeVisible();
    await expectNoHorizontalOverflow(owner);
    await shot(owner, info, "bulunamadi");

    // Geçersiz kimlik: sunucu `notFound()` çağırır; sayfa bulunamadı durumunu gösterir ve bilgi sızdırmaz.
    await owner.goto("/oms/e/gecersiz-kimlik");
    await expect(owner.getByText(/bulunamadı/i).first()).toBeVisible();
    await expect(owner.getByTestId("oms-indicators")).toHaveCount(0);
  } finally {
    await owner.context().close();
  }
});
