import { expect, test, EMPTY_STATE } from "./support/fixtures";
import { createDepartmentUser, expectNoHorizontalOverflow, loginThrottled, ownerContext, shot, startOwnerSession } from "./support/oms";

test.describe.configure({ mode: "serial" });

test("rapor: ara rapor çizilir, PDF paylaş PDF getirir ve pencere gitmez", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "rapor");
  try {
    const pdfUrl = `/api/oms/events/${seed.eventId}/report.pdf`;
    // PDF sayfa açılınca arka planda hazırlanır.
    let pdfRequests = 0;
    // Yalnızca tamamlanan getirmeler sayılır: geliştirme kipinde React'in çift efekti ilk isteği iptal eder.
    owner.on("requestfinished", (r) => {
      if (r.url().includes(pdfUrl)) pdfRequests += 1;
    });
    const prepared = owner.waitForResponse((r) => r.url().includes(pdfUrl) && r.request().method() === "GET");
    await owner.goto(`/oms/e/${seed.eventId}/rapor`);
    await expect(owner.getByText("Ara rapor", { exact: true })).toBeVisible();
    await expect(owner.getByRole("main").getByRole("heading", { name: seed.eventName, level: 1 })).toBeVisible();
    await expect(owner.getByRole("note")).toBeVisible();

    const response = await prepared;
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    const body = await response.body();
    expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");

    const button = owner.getByRole("button", { name: "PDF paylaş" });
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    const url = owner.url();
    // Paylaşım menüsü yoksa indirmeye düşer; pencere hiçbir durumda başka adrese gitmez.
    const download = owner.waitForEvent("download", { timeout: 10_000 }).catch(() => null);
    await button.click();
    const file = await download;
    if (file) expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
    await expect(owner.getByRole("alert").filter({ hasText: /PDF/ })).toHaveCount(0);
    expect(owner.url()).toBe(url);
    expect(owner.context().pages()).toHaveLength(1);

    // Canlı etkinlikte rapor sürümü değişse de PDF her seferinde yeniden üretilmez: tutulan dosya kullanılır.
    await owner.waitForTimeout(8000);
    expect(pdfRequests, "PDF yalnızca bir kez getirilmeli").toBe(1);

    await expectNoHorizontalOverflow(owner);
    await owner.evaluate(() => window.scrollTo(0, 0));
    await shot(owner, info, "rapor");
  } finally {
    await owner.context().close();
  }
});

test("rapor PDF'i: oturumsuz 401, departman kullanıcısı 403", async ({ page, browser }, info) => {
  const { seed } = await (async () => {
    const s = await startOwnerSession(page, browser, info, "rapor-erisim");
    await s.owner.context().close();
    return s;
  })();
  const pdf = `/api/oms/events/${seed.eventId}/report.pdf`;
  const username = `oms-kapi-${info.project.name}`;
  const password = "Kapi-9x!Test-Oms";
  await createDepartmentUser(page, username, password);

  const anon = await browser.newContext({ ...ownerContext(info), storageState: EMPTY_STATE });
  const user = await browser.newContext({ ...ownerContext(info), storageState: EMPTY_STATE });
  try {
    const none = await anon.request.get(pdf, { maxRedirects: 0 });
    expect([401, 403, 307, 308]).toContain(none.status());
    expect(none.headers()["content-type"] ?? "").not.toContain("application/pdf");

    const userPage = await user.newPage();
    await loginThrottled(userPage, username, password);
    await expect(userPage).not.toHaveURL(/\/login/);
    const denied = await user.request.get(pdf, { maxRedirects: 0 });
    expect(denied.status()).toBe(403);
    expect(denied.headers()["content-type"] ?? "").not.toContain("application/pdf");
  } finally {
    await anon.close();
    await user.close();
  }
});
