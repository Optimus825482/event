import { expect, test } from "./support/fixtures";
import { createDepartmentUser, createOwner, expectNoHorizontalOverflow, loginThrottled, openOwner, ownerContext } from "./support/oms";
import { EMPTY_STATE } from "./support/fixtures";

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

test("erişim: yönetici /oms'e girer, departman kullanıcısı giremez, sahip operasyon sayfalarından /oms'e döner", async ({ page, browser }, testInfo) => {
  const ownerName = `oms-erisim-sahip-${testInfo.project.name}`;
  const userName = `oms-erisim-kapi-${testInfo.project.name}`;
  const userPassword = "Kapi-9x!Test-Oms";
  await createOwner(page, ownerName, OWNER_PASSWORD);
  await createDepartmentUser(page, userName, userPassword);

  // Yönetici (canMonitor: owner + admin) paneli görür.
  const adminResponse = await page.goto("/oms");
  expect(adminResponse?.status()).toBe(200);
  await expect(page).toHaveURL(/\/oms$/);
  await expect(page.getByRole("heading", { name: "Eventflow OMS" })).toBeVisible();

  // Departman kullanıcısı: sayfa 404, API 403; operasyon kabuğu kendi sayfasında çalışır.
  const userContext = await browser.newContext({ ...ownerContext(testInfo), storageState: EMPTY_STATE });
  try {
    const userPage = await userContext.newPage();
    await loginThrottled(userPage, userName, userPassword);
    await expect(userPage).not.toHaveURL(/\/login/);
    await userPage.goto("/oms");
    // `notFound()`: panel içeriği hiç çizilmez (akışta başlık 200 dönebilir; içerik 404 sayfasıdır).
    await expect(userPage.getByText(/Sayfa bulunamadı/).first()).toBeVisible();
    await expect(userPage.getByRole("heading", { name: "Eventflow OMS" })).toHaveCount(0);
    await expect(userPage.getByRole("link", { name: /Etkinlik/ }).filter({ hasText: "OMS" })).toHaveCount(0);
    const api = await userContext.request.get("/api/oms/events", { maxRedirects: 0 });
    expect(api.status()).toBe(403);
  } finally {
    await userContext.close();
  }

  // Sahip: operasyon sayfaları /oms'e döner; operasyon API'si 403; panel API'si 200.
  const owner = await openOwner(browser, ownerName, OWNER_PASSWORD, ownerContext(testInfo));
  try {
    for (const path of ["/dashboard", "/events", "/reservations", "/check-in"]) {
      await owner.goto(path);
      await expect(owner, `${path} sahibi /oms'e yönlendirmeli`).toHaveURL(/\/oms$/);
    }
    const ops = await owner.request.get("/api/site-analytics/live", { maxRedirects: 0 });
    expect(ops.status()).toBe(403);
    const monitor = await owner.request.get("/api/oms/events");
    expect(monitor.status()).toBe(200);
  } finally {
    await owner.context().close();
  }
});
