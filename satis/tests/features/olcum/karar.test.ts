import { describe, expect, it } from "vitest";
import { cihazTuru } from "@/features/olcum/cihaz";
import { istemciIsaretleri, olcumYapilir } from "@/features/olcum/karar";
import { KIMLIK_KALIBI, kimlikOku, OTURUM_SURESI_MS, oturumOku, uretKimlik } from "@/features/olcum/kimlik";

describe("ölçüm kararı", () => {
  it("sunucu tarafında (gezgin yok) ölçüm yapılmaz", () => {
    expect(olcumYapilir(null)).toBe(false);
  });

  it("olağan tarayıcıda ölçüm yapılır", () => {
    expect(olcumYapilir({})).toBe(true);
    expect(olcumYapilir({ doNotTrack: "0", globalPrivacyControl: false, webdriver: false })).toBe(true);
    expect(olcumYapilir({ doNotTrack: null })).toBe(true);
  });

  it("Do Not Track ve GPC ölçümü tümüyle kapatır", () => {
    expect(olcumYapilir({ doNotTrack: "1" })).toBe(false);
    expect(olcumYapilir({ globalPrivacyControl: true })).toBe(false);
    expect(olcumYapilir({ doNotTrack: "1", webdriver: true })).toBe(false);
  });

  it("otomasyon susturulmaz: ölçüm yapılır, işaretle bildirilir", () => {
    expect(olcumYapilir({ webdriver: true })).toBe(true);
    expect(istemciIsaretleri({ webdriver: true, innerWidth: 1280, innerHeight: 720, languages: ["tr"] })).toEqual([
      "webdriver",
    ]);
  });
});

describe("istemci bot işaretleri", () => {
  const olagan = { webdriver: false, innerWidth: 390, innerHeight: 844, languages: ["tr-TR", "tr"] };

  it("olağan tarayıcıda işaret yok", () => {
    expect(istemciIsaretleri(olagan)).toEqual([]);
    expect(istemciIsaretleri({ ...olagan, webdriver: undefined })).toEqual([]);
  });

  it("sıfır görünüm ve boş dil listesi işaretlenir", () => {
    expect(istemciIsaretleri({ ...olagan, innerWidth: 0 })).toEqual(["zero_viewport"]);
    expect(istemciIsaretleri({ ...olagan, innerHeight: 0 })).toEqual(["zero_viewport"]);
    expect(istemciIsaretleri({ ...olagan, languages: [] })).toEqual(["no_languages"]);
    expect(istemciIsaretleri({ ...olagan, languages: undefined })).toEqual(["no_languages"]);
    expect(istemciIsaretleri({ webdriver: true, innerWidth: 0, innerHeight: 0, languages: [] })).toEqual([
      "webdriver",
      "zero_viewport",
      "no_languages",
    ]);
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

describe("oturum kimliği (30 dk hareketsizlik)", () => {
  const T0 = 1_700_000_000_000;

  it("ilk okumada üretir ve {id, lastActivity} olarak yazar", () => {
    const depo = sahteDepo();
    const id = oturumOku(() => depo, T0, "mr_test_o1");
    expect(id).toMatch(KIMLIK_KALIBI);
    expect(JSON.parse(depo.veri.get("mr_test_o1") as string)).toEqual({ id, lastActivity: T0 });
  });

  it("30 dakikadan kısa arada aynı oturum sürer ve son hareket anı tazelenir", () => {
    const depo = sahteDepo();
    const id = oturumOku(() => depo, T0, "mr_test_o2");
    expect(oturumOku(() => depo, T0 + OTURUM_SURESI_MS - 1, "mr_test_o2")).toBe(id);
    // Süre son hareketten sayılır: toplamda 30 dakikayı aşsa da oturum sürer.
    expect(oturumOku(() => depo, T0 + 2 * OTURUM_SURESI_MS - 2, "mr_test_o2")).toBe(id);
    expect(JSON.parse(depo.veri.get("mr_test_o2") as string).lastActivity).toBe(T0 + 2 * OTURUM_SURESI_MS - 2);
  });

  it("30 dakika hareketsizlikten sonra yenilenir", () => {
    const depo = sahteDepo();
    const ilk = oturumOku(() => depo, T0, "mr_test_o3");
    const ikinci = oturumOku(() => depo, T0 + OTURUM_SURESI_MS, "mr_test_o3");
    expect(ikinci).not.toBe(ilk);
    expect(ikinci).toMatch(KIMLIK_KALIBI);
    expect(oturumOku(() => depo, T0 + OTURUM_SURESI_MS + 1000, "mr_test_o3")).toBe(ikinci);
  });

  it("aynı depoyu paylaşan sekmeler tek oturum görür", () => {
    const depo = sahteDepo();
    const sekmeA = oturumOku(() => depo, T0, "mr_test_o4");
    const sekmeB = oturumOku(() => depo, T0 + 5000, "mr_test_o4");
    expect(sekmeB).toBe(sekmeA);
  });

  it.each([
    ["eski düz kimlik", "a".repeat(22)],
    ["bozuk JSON", "{"],
    ["geçersiz kimlik", JSON.stringify({ id: "<x>", lastActivity: 1 })],
    ["eksik zaman", JSON.stringify({ id: "a".repeat(22) })],
    ["null", "null"],
  ])("bozuk kayıt yenisiyle değiştirilir: %s", (_ad, ham) => {
    const depo = sahteDepo({ mr_test_o5: ham });
    const id = oturumOku(() => depo, T0, "mr_test_o5");
    expect(id).toMatch(KIMLIK_KALIBI);
    expect(id).not.toBe("a".repeat(22));
    expect(JSON.parse(depo.veri.get("mr_test_o5") as string)).toEqual({ id, lastActivity: T0 });
  });

  it("saat geri giderse (gelecekteki kayıt) oturum yenilenir", () => {
    const depo = sahteDepo();
    const ilk = oturumOku(() => depo, T0, "mr_test_o6");
    expect(oturumOku(() => depo, T0 - 60_000, "mr_test_o6")).not.toBe(ilk);
  });

  it("depolama erişilemezse bellekte aynı kuralla çalışır", () => {
    const engelli = () => {
      throw new Error("SecurityError");
    };
    const a = oturumOku(engelli, T0, "mr_test_o7");
    expect(a).toMatch(KIMLIK_KALIBI);
    expect(oturumOku(engelli, T0 + 60_000, "mr_test_o7")).toBe(a);
    expect(oturumOku(engelli, T0 + 60_000 + OTURUM_SURESI_MS, "mr_test_o7")).not.toBe(a);
  });
});
