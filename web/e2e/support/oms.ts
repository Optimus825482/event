import type { Browser, Page } from "@playwright/test";

import { EMPTY_STATE, expect, loginAs } from "./fixtures";

/** Yönetici arayüzünden salt-okunur OMS sahibi (Rol = "Sahip (OMS)") oluşturur; üyelik seçilmez. */
export async function createOwner(admin: Page, username: string, password: string): Promise<void> {
  await admin.goto("/admin/users");
  await admin.getByRole("button", { name: "Yeni kullanıcı" }).click();
  await admin.getByLabel("Kullanıcı adı", { exact: true }).fill(username);
  await admin.getByLabel("Ad soyad").fill(`OMS ${username}`);
  await admin.getByLabel("Rol", { exact: true }).selectOption({ label: "Sahip (OMS)" });
  await admin.getByLabel("Parola", { exact: true }).fill(password);
  await admin.getByRole("button", { name: "Kullanıcı oluştur" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Kullanıcı oluşturuldu" })).toBeVisible();
}

/**
 * Temiz bir bağlamda sahibi oturum açtırır ve OMS'nin açıldığını bekler. Bağlam, Playwright'ın
 * `use` ayarlarını (iPhone cihaz profili dahil) `browser.newContext` ile devralmadığı için
 * projenin cihaz ayarı çağıran tarafından `contextOptions` ile verilir; verilmezse masaüstü bağlamı olur.
 */
export async function openOwner(
  browser: Browser,
  username: string,
  password: string,
  contextOptions: Parameters<Browser["newContext"]>[0] = {},
): Promise<Page> {
  const context = await browser.newContext({ ...contextOptions, storageState: EMPTY_STATE });
  const page = await context.newPage();
  await loginAs(page, username, password);
  await expect(page).toHaveURL(/\/oms(\/|$|\?)/);
  return page;
}

/** Sayfa yatay kaydırılmamalı: belge genişliği görünüm genişliğini aşmaz. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth, `yatay taşma: ${overflow.scrollWidth} > ${overflow.innerWidth}`).toBeLessThanOrEqual(
    overflow.innerWidth,
  );
}
