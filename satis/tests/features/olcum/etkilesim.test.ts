import { describe, expect, it } from "vitest";
import { ayniOzet, createEtkilesim, kaydirmaYuzdesi } from "@/features/olcum/etkilesim";

describe("sayfa ilgisi", () => {
  it("yalnız görünürken geçen süreyi toplar", () => {
    const e = createEtkilesim(1000, true);
    expect(e.ozet(1000).engagedMs).toBe(0);
    expect(e.ozet(4000).engagedMs).toBe(3000);
    e.gorunurluk(false, 6000);
    expect(e.ozet(60_000).engagedMs).toBe(5000);
    e.gorunurluk(true, 100_000);
    expect(e.ozet(101_500).engagedMs).toBe(6500);
  });

  it("gizli başlayan sekme görünür olana kadar süre biriktirmez", () => {
    const e = createEtkilesim(0, false);
    expect(e.ozet(9000).engagedMs).toBe(0);
    e.gorunurluk(true, 9000);
    expect(e.ozet(9400).engagedMs).toBe(400);
  });

  it("yinelenen görünürlük bildirimi süreyi bozmaz; değerler monoton artar", () => {
    const e = createEtkilesim(0, true);
    e.gorunurluk(true, 500);
    e.gorunurluk(false, 1000);
    e.gorunurluk(false, 5000);
    expect(e.ozet(9000).engagedMs).toBe(1000);
    e.gorunurluk(true, 9000);
    const a = e.ozet(9100).engagedMs;
    const b = e.ozet(9900).engagedMs;
    expect(b).toBeGreaterThan(a);
  });

  it("süre bir saatle sınırlanır", () => {
    const e = createEtkilesim(0, true);
    expect(e.ozet(10 * 3_600_000).engagedMs).toBe(3_600_000);
  });

  it("azami kaydırma yüzdesini ve etkileşim bayrağını tutar", () => {
    const e = createEtkilesim(0, true);
    expect(e.ozet(1)).toMatchObject({ scrollPct: 0, interacted: false });
    e.kaydir(40.4);
    e.kaydir(72.6);
    e.kaydir(10);
    e.kaydir(Number.NaN);
    e.kaydir(250);
    e.dokun();
    expect(e.ozet(1)).toMatchObject({ scrollPct: 100, interacted: true });
    const f = createEtkilesim(0, true);
    f.kaydir(72.6);
    f.kaydir(-5);
    expect(f.ozet(1).scrollPct).toBe(73);
  });

  it("kaydırma yüzdesi görünümün alt kenarına göre hesaplanır", () => {
    expect(kaydirmaYuzdesi({ scrollY: 0, gorunumYuksekligi: 800, belgeYuksekligi: 4000 })).toBe(20);
    expect(kaydirmaYuzdesi({ scrollY: 1200, gorunumYuksekligi: 800, belgeYuksekligi: 4000 })).toBe(50);
    expect(kaydirmaYuzdesi({ scrollY: 3200, gorunumYuksekligi: 800, belgeYuksekligi: 4000 })).toBe(100);
    expect(kaydirmaYuzdesi({ scrollY: 9999, gorunumYuksekligi: 800, belgeYuksekligi: 4000 })).toBe(100);
    expect(kaydirmaYuzdesi({ scrollY: -50, gorunumYuksekligi: 800, belgeYuksekligi: 4000 })).toBe(20);
  });

  it("görünüme sığan ya da ölçülemeyen belge tümüyle görülmüş sayılır", () => {
    expect(kaydirmaYuzdesi({ scrollY: 0, gorunumYuksekligi: 800, belgeYuksekligi: 600 })).toBe(100);
    expect(kaydirmaYuzdesi({ scrollY: 0, gorunumYuksekligi: 800, belgeYuksekligi: 0 })).toBe(100);
  });

  it("aynı özet yeniden gönderilmez", () => {
    const ozet = { engagedMs: 10, scrollPct: 5, interacted: false };
    expect(ayniOzet(null, ozet)).toBe(false);
    expect(ayniOzet({ ...ozet }, ozet)).toBe(true);
    expect(ayniOzet({ ...ozet, engagedMs: 11 }, ozet)).toBe(false);
  });
});
