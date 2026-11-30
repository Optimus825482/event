import { describe, expect, it } from "vitest";
import { cihazTuru } from "@/features/olcum/cihaz";
import { olcumYapilir } from "@/features/olcum/karar";
import { KIMLIK_KALIBI, kimlikOku, uretKimlik } from "@/features/olcum/kimlik";

describe("ölçüm kararı", () => {
  it("sunucu tarafında (gezgin yok) ölçüm yapılmaz", () => {
    expect(olcumYapilir(null)).toBe(false);
  });

  it("olağan tarayıcıda ölçüm yapılır", () => {
    expect(olcumYapilir({})).toBe(true);
    expect(olcumYapilir({ doNotTrack: "0", globalPrivacyControl: false, webdriver: false })).toBe(true);
    expect(olcumYapilir({ doNotTrack: null })).toBe(true);
  });

  it("Do Not Track, GPC ve otomasyon ölçümü kapatır", () => {
    expect(olcumYapilir({ doNotTrack: "1" })).toBe(false);
    expect(olcumYapilir({ globalPrivacyControl: true })).toBe(false);
    expect(olcumYapilir({ webdriver: true })).toBe(false);
  });
});

describe("cihaz türü", () => {
  it("genişliğe göre sınıflar", () => {
    expect(cihazTuru({ width: 390, coarse: true })).toBe("mobile");
    expect(cihazTuru({ width: 767, coarse: false })).toBe("mobile");
    expect(cihazTuru({ width: 768, coarse: true })).toBe("tablet");
    expect(cihazTuru({ width: 1023, coarse: false })).toBe("tablet");
    expect(cihazTuru({ width: 1440, coarse: false })).toBe("desktop");
  });

  it("geniş dokunmatik ekran (yatay tablet) tablet sayılır", () => {
    expect(cihazTuru({ width: 1180, coarse: true })).toBe("tablet");
    expect(cihazTuru({ width: 1920, coarse: true })).toBe("desktop");
  });
});

function sahteDepo(baslangic: Record<string, string> = {}) {
  const veri = new Map(Object.entries(baslangic));
  return {
    veri,
    getItem: (k: string) => veri.get(k) ?? null,
    setItem: (k: string, v: string) => void veri.set(k, v),
  };
}

describe("ziyaretçi kimliği", () => {
  it("22 karakterlik base64url kimlik üretir", () => {
    const a = uretKimlik();
    expect(a).toMatch(KIMLIK_KALIBI);
    expect(a).toHaveLength(22);
    expect(uretKimlik()).not.toBe(a);
  });

  it("depoya yazar ve sonraki okumada aynısını döner", () => {
    const depo = sahteDepo();
    const ilk = kimlikOku(() => depo, "mr_test_a");
    expect(depo.veri.get("mr_test_a")).toBe(ilk);
    expect(kimlikOku(() => depo, "mr_test_a")).toBe(ilk);
  });

  it("depodaki bozuk değer yenisiyle değiştirilir", () => {
    const depo = sahteDepo({ mr_test_b: "<script>" });
    const kimlik = kimlikOku(() => depo, "mr_test_b");
    expect(kimlik).toMatch(KIMLIK_KALIBI);
    expect(depo.veri.get("mr_test_b")).toBe(kimlik);
  });

  it("depolama erişilemezse bellekte geçici ama kararlı kimlik kullanır", () => {
    const engelli = () => {
      throw new Error("SecurityError");
    };
    const a = kimlikOku(engelli, "mr_test_c");
    expect(a).toMatch(KIMLIK_KALIBI);
    expect(kimlikOku(engelli, "mr_test_c")).toBe(a);
    const yazilamaz = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    const b = kimlikOku(() => yazilamaz, "mr_test_d");
    expect(kimlikOku(() => yazilamaz, "mr_test_d")).toBe(b);
  });
});
