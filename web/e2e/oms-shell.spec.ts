import { expect, test } from "./support/fixtures";
import { createOwner, expectNoHorizontalOverflow, openOwner } from "./support/oms";

// Her proje (chromium masaüstü, oms-iphone) aynı spec'i koşar; kullanıcı adı proje adıyla biter.
const OWNER_PASSWORD = "Oms-Sahip-9x!Test";

test("OMS kabuğu kendi manifestini ve adını gösterir", async ({ page }, testInfo) => {
  await page.goto("/oms");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/oms/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /\/oms\/icons\/apple-touch-icon\.png/);
  await expect(page.getByText("Eventflow OMS").first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Ana menü" })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ path: testInfo.outputPath(`oms-shell-admin-${testInfo.project.name}.png`), fullPage: true });
});

test("sahip /oms'i yönlendirme döngüsüne girmeden açar", async ({ page, browser }, testInfo) => {
  const username = `oms-sahip-${testInfo.project.name}`;
  await createOwner(page, username, OWNER_PASSWORD);

  const projectUse = testInfo.project.use;
  const owner = await openOwner(browser, username, OWNER_PASSWORD, {
    viewport: projectUse.viewport ?? undefined,
    userAgent: projectUse.userAgent,
    deviceScaleFactor: projectUse.deviceScaleFactor,
    isMobile: projectUse.isMobile,
    hasTouch: projectUse.hasTouch,
    locale: "tr-TR",
    timezoneId: "Asia/Famagusta",
  });
  try {
    const response = await owner.goto("/oms");
    expect(response?.status()).toBe(200);
    await expect(owner).toHaveURL(/\/oms$/);
    await expect(owner.getByRole("heading", { name: "Eventflow OMS" })).toBeVisible();
    await expect(owner.getByRole("banner").getByText("Etkinlikler", { exact: true })).toBeVisible();
    await expect(owner.getByRole("button", { name: "Çıkış" })).toBeVisible();
    await expect(owner.getByRole("navigation", { name: "Ana menü" })).toHaveCount(0);
    await expectNoHorizontalOverflow(owner);
    await owner.screenshot({ path: testInfo.outputPath(`oms-shell-owner-${testInfo.project.name}.png`), fullPage: true });

    // Operasyon kabuğu sahibe kapalıdır: /dashboard OMS'ye döner.
    await owner.goto("/dashboard");
    await expect(owner).toHaveURL(/\/oms$/);
  } finally {
    await owner.context().close();
  }
});
