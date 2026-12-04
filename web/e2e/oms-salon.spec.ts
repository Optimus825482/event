import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./support/fixtures";
import { expectNoHorizontalOverflow, shot, startOwnerSession } from "./support/oms";

test.describe.configure({ mode: "serial" });

const CONTEXT_LOST_NOTE = "3B görünüm kapatıldı, 2B krokiye dönüldü.";
const NO_WEBGL_NOTE = "Bu cihazda 3B görünüm açılamadı, 2B krokiye dönüldü.";

/** Planın bölümü: başlık 2B'de "Doluluk krokisi", 3B'de "3B görünüm". */
const planSection = (page: Page) => page.locator('section[aria-labelledby="salon-plan-title"]');
/** Bölümün canlı bölgesi (not yalnızca varsa dolu). */
const noteRegion = (page: Page): Locator => planSection(page).locator(':scope > [role="status"]');

/** İlk masanın ekran koordinatı: Konva sahnesinden (masa katmanı üçüncü katman) okunur. */
async function firstTableCenter(page: Page): Promise<{ x: number; y: number }> {
  // Plan görünüm alanının ortasına getirilir (sayfa aşağı kaymış olabilir; masa alt çubuğun altında kalmamalı).
  await page.getByTestId("salon-plan").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(400);
  const point = await page.evaluate(() => {
    const konva = (window as unknown as { Konva?: { stages: { container(): HTMLElement; getLayers(): { getChildren(): { getClientRect(): { x: number; y: number; width: number; height: number } }[] }[] }[] } }).Konva;
    const stage = konva?.stages.at(-1);
    if (!stage) return null;
    const table = stage.getLayers()[2]?.getChildren()[0];
    if (!table) return null;
    const rect = table.getClientRect();
    const box = stage.container().getBoundingClientRect();
    return { x: box.left + rect.x + rect.width / 2, y: box.top + rect.y + rect.height / 2 };
  });
  expect(point, "Konva sahnesi ve en az bir masa").not.toBeNull();
  return point!;
}

/**
 * Salon varsayılan olarak 3B açılır (WebGL varsa). Önce açılışın bitmesi beklenir, sonra 3B açıksa "2B kroki"ye geçilir.
 * Başsız tarayıcıda WebGL yoksa zaten 2B'dedir.
 */
async function to2D(page: Page): Promise<void> {
  const section = planSection(page);
  await expect(section.getByRole("button", { name: /^(3B görünüm|2B kroki)$/ })).toBeVisible();
  await expect
    .poll(
      async () => {
        if ((await page.getByTestId("venue-3d").count()) > 0) return "3d";
        return (await section.getByRole("heading", { name: "Doluluk krokisi" }).count()) > 0 ? "2d" : "wait";
      },
      { timeout: 60_000 },
    )
    .not.toBe("wait");
  if ((await page.getByTestId("venue-3d").count()) > 0) {
    await section.getByRole("button", { name: "2B kroki" }).click();
  }
  await expect(page.getByTestId("venue-3d")).toHaveCount(0);
}

async function hasWebGL(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  });
}

test("salon: plan çizilir, masa sayfası sayılarla açılır, düğme ve arka planla kapanır", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "salon");
  try {
    await owner.goto(`/oms/e/${seed.eventId}/salon`);
    await expect(owner.getByTestId("salon-summary")).toBeVisible();
    await to2D(owner);
    await expect(planSection(owner).getByRole("heading", { name: "Doluluk krokisi" })).toBeVisible();
    const canvas = owner.getByTestId("salon-plan").locator("canvas").first();
    await expect(canvas).toBeVisible();
    await expectNoHorizontalOverflow(owner);
    await canvas.scrollIntoViewIfNeeded();
    await shot(owner, info, "salon");

    const sheet = owner.getByTestId("table-sheet");
    // Masaya dokunma: kroki koordinatından; açılan sayfada sayılar var.
    const open = async () => {
      const { x, y } = await firstTableCenter(owner);
      await owner.mouse.click(x, y);
      await expect(sheet).toBeVisible();
    };
    await open();
    for (const label of ["Kapasite", "Satılan", "Tutulan", "Casino misafiri", "Giren", "Boş koltuk"]) {
      await expect(sheet.getByText(label, { exact: true })).toBeVisible();
    }
    await shot(owner, info, "salon-masa", false);

    // Düğmeyle kapanış.
    await sheet.getByRole("button", { name: /kapat/i }).click();
    await expect(sheet).toHaveCount(0);

    // Arka planla (sayfa dışına dokunma) kapanış.
    await open();
    const overlay = owner.locator('[data-slot="sheet-overlay"]');
    await expect(overlay).toBeVisible();
    const box = await overlay.boundingBox();
    await owner.mouse.click(box!.x + box!.width / 2, box!.y + 8);
    await expect(sheet).toHaveCount(0);
    await expectNoHorizontalOverflow(owner);
  } finally {
    await owner.context().close();
  }
});

test("salon: 3B görünüm, 2B'ye dönüşte not boş kalır, gerçek bağlam kaybında 2B'ye ve nota düşer", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "salon3d");
  try {
    await owner.goto(`/oms/e/${seed.eventId}/salon`);
    await expect(owner.getByTestId("salon-plan").locator("canvas").first()).toBeVisible();

    if (!(await hasWebGL(owner))) {
      // Başsız Chromium'da WebGL yok: belgelenen yedek (2B + not) doğrulanır; otomatik açılış sessizce 2B'de kalır.
      await expect(noteRegion(owner)).toBeEmpty();
      await planSection(owner).getByRole("button", { name: "3B görünüm" }).click();
      await expect(noteRegion(owner)).toHaveText(NO_WEBGL_NOTE);
      await expect(owner.getByTestId("venue-3d")).toHaveCount(0);
      await expect(planSection(owner).getByRole("heading", { name: "Doluluk krokisi" })).toBeVisible();
      test.info().annotations.push({ type: "webgl", description: "WebGL yok: 2B yedeği doğrulandı, 3B ve bağlam kaybı sınanamadı" });
      return;
    }

    // Varsayılan açılış 3B'dir: düğmeye basmadan sahne gelir.
    const scene = owner.getByTestId("venue-3d");
    await expect(scene).toBeVisible({ timeout: 45_000 });
    await expect(scene.locator("canvas")).toBeVisible();
    await expect(planSection(owner).getByRole("heading", { name: "3B görünüm" })).toBeVisible();
    await expect(noteRegion(owner)).toBeEmpty();
    await shot(owner, info, "salon-3b");

    // Bilinçli dönüş: sahne sökülürken oluşan bağlam olayı yanlış not göstermemeli.
    await planSection(owner).getByRole("button", { name: "2B kroki" }).click();
    await expect(planSection(owner).getByRole("heading", { name: "Doluluk krokisi" })).toBeVisible();
    await expect(owner.getByTestId("venue-3d")).toHaveCount(0);
    await owner.waitForTimeout(1000);
    await expect(noteRegion(owner)).toBeEmpty();
    await expect(noteRegion(owner)).not.toContainText("kapatıldı");

    // Gerçek bağlam kaybı: WEBGL_lose_context ile.
    await planSection(owner).getByRole("button", { name: "3B görünüm" }).click();
    await expect(owner.getByTestId("venue-3d")).toBeVisible({ timeout: 45_000 });
    // Sahne bağlandıktan sonra (tuval ölçülü, bağlam koruyucusu takılı) kayıp gönderilir; hemen göndermek
    // koruyucu takılmadan olayı yakalar ve "yüklenemedi" notuna yol açar (başka bir yoldur).
    await expect
      .poll(() => owner.locator('[data-testid="venue-3d"] canvas').evaluate((c: HTMLCanvasElement) => c.width * c.height))
      .toBeGreaterThan(0);
    await owner.waitForTimeout(2000);
    const lost = await owner.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="venue-3d"] canvas');
      const gl = (canvas?.getContext("webgl2") ?? canvas?.getContext("webgl")) as WebGLRenderingContext | null | undefined;
      const ext = gl?.getExtension("WEBGL_lose_context");
      if (!ext) return false;
      ext.loseContext();
      return true;
    });
    expect(lost, "WEBGL_lose_context uzantısı bulunmalı").toBe(true);
    await expect(noteRegion(owner)).toHaveText(CONTEXT_LOST_NOTE);
    await expect(owner.getByTestId("venue-3d")).toHaveCount(0);
    await expect(planSection(owner).getByRole("heading", { name: "Doluluk krokisi" })).toBeVisible();
    await shot(owner, info, "salon-baglam-kaybi");
  } finally {
    await owner.context().close();
  }
});
