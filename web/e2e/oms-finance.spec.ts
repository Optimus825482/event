import { expect, test } from "./support/fixtures";
import { expectNoHorizontalOverflow, shot, startOwnerSession } from "./support/oms";

test.describe.configure({ mode: "serial" });

const CHART_TITLES = ["Gelir kırılımı", "Gider kırılımı", "Tahmini ve gerçekleşen", "Kâr köprüsü", "Satış eğrisi"];

test("finans: gösterge satırı, grafikler, tahmini/gerçekleşen anahtarı, CSP ihlali yok", async ({ page, browser }, info) => {
  const { owner, seed } = await startOwnerSession(page, browser, info, "finans");
  // CSP ihlalleri fixture'ın `pageErrors` listesine düşer; owner bağlamı sonradan açıldığı için ayrıca izlenir.
  const csp: string[] = [];
  const { watchCspViolations } = await import("./support/csp");
  watchCspViolations(owner, csp);
  owner.on("pageerror", (e) => csp.push(`pageerror :: ${e.message}`));
  try {
    await owner.goto(`/oms/e/${seed.eventId}/finans`);
    const kpi = owner.getByRole("region", { name: "Finans göstergeleri" });
    await expect(kpi).toBeVisible();
    for (const label of ["Gelir", "Gider", "Kâr", "Marj", "Başabaş"]) {
      await expect(kpi.getByRole("heading", { name: label, exact: true })).toBeVisible();
    }

    for (const title of CHART_TITLES) {
      const card = owner.getByRole("region", { name: title });
      await expect(card, `${title} kartı`).toBeVisible();
      await card.scrollIntoViewIfNeeded();
      const empty = card.getByText("Henüz veri yok");
      if ((await empty.count()) === 0) {
        const svg = card.locator('[role="img"] svg').first();
        await expect(svg, `${title}: grafik SVG'si`).toBeVisible();
        // Recharts ölçüyü ilk boyamadan sonra verir: sıfır olmayan boyut beklenir.
        await expect
          .poll(async () => {
            const box = await svg.boundingBox();
            return box ? Math.min(box.width, box.height) : 0;
          }, { message: `${title}: SVG boyutu` })
          .toBeGreaterThan(20);
      }
    }
    await expect(owner.getByRole("region", { name: "Casino payı" })).toBeVisible();

    // Tahmini / gerçekleşen anahtarı (kâr köprüsü).
    const group = owner.getByRole("group", { name: "Köprü bazı" });
    const estimated = group.getByRole("button", { name: "Tahmini" });
    const actual = group.getByRole("button", { name: "Gerçekleşen" });
    const before = await owner.getByRole("region", { name: "Kâr köprüsü" }).getByRole("img").first().getAttribute("aria-label");
    const wasEstimated = (await estimated.getAttribute("aria-pressed")) === "true";
    await (wasEstimated ? actual : estimated).click();
    await expect(wasEstimated ? actual : estimated).toHaveAttribute("aria-pressed", "true");
    await expect(wasEstimated ? estimated : actual).toHaveAttribute("aria-pressed", "false");
    const after = await owner.getByRole("region", { name: "Kâr köprüsü" }).getByRole("img").first().getAttribute("aria-label");
    expect(after, "anahtar grafiğin metin özetini değiştirmeli").not.toBe(before);

    await expectNoHorizontalOverflow(owner);
    await owner.evaluate(() => window.scrollTo(0, 0));
    await shot(owner, info, "finans");
    expect(csp, "CSP ihlali / sayfa hatası").toEqual([]);
  } finally {
    await owner.context().close();
  }
});
