import { mkdirSync } from "node:fs";
import path from "node:path";

import type { Browser, Page, TestInfo } from "@playwright/test";

import { EMPTY_STATE, expect, loginAs } from "./fixtures";
import { seedDoorEvent, type DoorSeed } from "./faz8";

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

// Giriş ucu aynı kovada, son istekten 10 sn içinde gelen 3. isteği 429'lar (bkz. `offline.ts`); seri girişler
// art arda en çok 2 olacak şekilde aralanır.
const RATE_WINDOW_MS = 10_300;
let lastLoginAt = 0;
let loginStreak = 0;

/** Giriş hız sınırına takılmadan giriş yapar; yönlendirmeyi beklemek çağırana aittir. */
export async function loginThrottled(page: Page, username: string, password: string): Promise<void> {
  if (Date.now() - lastLoginAt > RATE_WINDOW_MS) loginStreak = 0;
  if (loginStreak >= 2) {
    await page.waitForTimeout(Math.max(0, lastLoginAt + RATE_WINDOW_MS - Date.now()));
    loginStreak = 0;
  }
  loginStreak += 1;
  lastLoginAt = Date.now();
  await loginAs(page, username, password);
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
  await loginThrottled(page, username, password);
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

/** Yönetici arayüzünden yalnızca check-in izni olan departman kullanıcısı (rol "user") oluşturur. */
export async function createDepartmentUser(admin: Page, username: string, password: string): Promise<void> {
  await admin.goto("/admin/users");
  await admin.getByRole("button", { name: "Yeni kullanıcı" }).click();
  await admin.getByLabel("Kullanıcı adı", { exact: true }).fill(username);
  await admin.getByLabel("Ad soyad").fill(`Kapı ${username}`);
  await admin.getByLabel("Rol", { exact: true }).selectOption({ label: "Departman kullanıcısı" });
  await admin.getByLabel("Kapı · Check-in", { exact: true }).check();
  await admin.getByLabel("Check-in: Görüntüle", { exact: true }).check();
  await admin.getByLabel("Parola", { exact: true }).fill(password);
  await admin.getByRole("button", { name: "Kullanıcı oluştur" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Kullanıcı oluşturuldu" })).toBeVisible();
}

export const OMS_OWNER_PASSWORD = "Oms-Sahip-9x!Test";

/** Projenin cihaz ayarını (görünüm, kullanıcı aracısı, dokunma) `browser.newContext` için taşır. */
export function ownerContext(info: TestInfo): Parameters<Browser["newContext"]>[0] {
  const use = info.project.use;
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

export type OwnerSession = { owner: Page; seed: DoorSeed };

/** Etkinlik (satışlı, masalı, canlı) tohumlar, sahibi oluşturur ve oturum açtırır. Bağlamı çağıran kapatır. */
export async function startOwnerSession(admin: Page, browser: Browser, info: TestInfo, tag: string): Promise<OwnerSession> {
  const seed = await seedDoorEvent(`OMS ${tag} ${info.project.name}`);
  const username = `oms-${tag}-${info.project.name}`;
  await createOwner(admin, username, OMS_OWNER_PASSWORD);
  const owner = await openOwner(browser, username, OMS_OWNER_PASSWORD, ownerContext(info));
  await hideDevOverlay(owner);
  return { owner, seed };
}

/** Görsel inceleme için ekran görüntüsü: `docs/ui-check/oms/<ekran>-<proje>.png` (izlenmez). */
export async function shot(page: Page, info: TestInfo, screen: string, fullPage = true): Promise<void> {
  const dir = path.resolve(import.meta.dirname, "../../../docs/ui-check/oms");
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${screen}-${info.project.name}.png`), fullPage });
}

/** Etkinlik sekmeleri: her genişlikte tek alt çubuk (masaüstü rayı kaldırıldı). */
export function tabNav(page: Page) {
  return page.getByRole("navigation", { name: "Etkinlik sekmeleri" });
}

/** Son içerik öğesinin alt kenarı sabit alt sekme çubuğunun üstünde mi (en alta kaydırıldıktan sonra). */
export async function expectLastContentAboveTabBar(page: Page, where = ""): Promise<void> {
  const geometry = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const nav = document.querySelector<HTMLElement>('nav[aria-label="Etkinlik sekmeleri"]');
    const main = document.querySelector("main");
    if (!nav || !main) return null;
    // Yalnızca gözle görünen yaprak öğeler: gizli (visibility/opacity), 1 px'lik ekran okuyucu metinleri sayılmaz.
    let bottom = 0;
    let culprit = "";
    for (const el of Array.from(main.querySelectorAll<Element>("*"))) {
      if (el.children.length > 0) continue;
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 2 || rect.width <= 2) continue;
      if (rect.bottom > bottom) {
        bottom = rect.bottom;
        culprit = `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 60)}`;
      }
    }
    return { contentBottom: bottom, barTop: nav.getBoundingClientRect().top, culprit };
  });
  expect(geometry, "main ve alt çubuk bulunmalı").not.toBeNull();
  expect(geometry!.contentBottom, `son içerik alt çubuğun altında kalıyor${where ? ` [${where}]` : ""} (${geometry!.contentBottom} > ${geometry!.barTop}) ${geometry!.culprit}`).toBeLessThanOrEqual(
    geometry!.barTop + 1,
  );
}

/**
 * Next geliştirme sunucusunun köşe düğmesi ("N") telefonda ilk sekmenin üstüne biner ve tıklamayı keser; yalnızca
 * geliştirme kipinde vardır. Sınama onu gizler (ürün hatası değil, geliştirme aracı).
 */
export async function hideDevOverlay(page: Page): Promise<void> {
  await page.context().addInitScript(() => {
    const add = () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none !important}";
      document.documentElement.appendChild(style);
    };
    if (document.documentElement) add();
    else document.addEventListener("DOMContentLoaded", add);
  });
  await page.reload();
}
