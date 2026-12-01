import { beforeEach, describe, expect, it } from "vitest";
import { createMasaIncelemeleri, secimFarki, type MasaIncelemeleri } from "@/features/olcum/masa";

const E = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";

let saat: number;
let bildirilen: { eventId: string; tableId: string; engagedMs: number }[];
let masalar: MasaIncelemeleri;

beforeEach(() => {
  saat = 1_000_000;
  bildirilen = [];
  masalar = createMasaIncelemeleri({
    simdi: () => saat,
    bildir: (eventId, tableId, engagedMs) => void bildirilen.push({ eventId, tableId, engagedMs }),
  });
});

describe("masa incelemesi", () => {
  it("300 ms'den kısa üzerinde kalma sayılmaz", () => {
    const bitir = masalar.baslat(E, T1, "hover");
    saat += 299;
    bitir();
    expect(bildirilen).toEqual([]);
  });

  it("300 ms ve üzeri kalma, bitince süresiyle bir kez bildirilir", () => {
    const bitir = masalar.baslat(E, T1, "hover");
    saat += 300;
    expect(bildirilen).toEqual([]);
    bitir();
    bitir();
    expect(bildirilen).toEqual([{ eventId: E, tableId: T1, engagedMs: 300 }]);
  });

  it("aynı masa için 10 sn içinde en çok bir table_view; farklı masalar birbirini etkilemez", () => {
    const gez = (tableId: string, ms: number) => {
      const bitir = masalar.baslat(E, tableId, "hover");
      saat += ms;
      bitir();
    };
    gez(T1, 500);
    gez(T1, 800);
    gez(T2, 400);
    saat += 5000;
    gez(T1, 600);
    expect(bildirilen.map((b) => b.tableId)).toEqual([T1, T2]);
    saat += 5000;
    gez(T1, 700);
    expect(bildirilen.map((b) => [b.tableId, b.engagedMs])).toEqual([
      [T1, 500],
      [T2, 400],
      [T1, 700],
    ]);
  });

  it("kısa (sayılmayan) kalma 10 sn sınırını tüketmez", () => {
    const kisa = masalar.baslat(E, T1, "hover");
    saat += 50;
    kisa();
    const uzun = masalar.baslat(E, T1, "hover");
    saat += 900;
    uzun();
    expect(bildirilen).toEqual([{ eventId: E, tableId: T1, engagedMs: 900 }]);
  });

  it("ayrıntı penceresi açılınca süren hover gönderilmez; pencere kendi süresiyle sayılır", () => {
    const hover = masalar.baslat(E, T1, "hover");
    saat += 2000;
    const detay = masalar.baslat(E, T1, "detail");
    saat += 100;
    hover();
    expect(bildirilen).toEqual([]);
    saat += 14_900;
    detay();
    expect(bildirilen).toEqual([{ eventId: E, tableId: T1, engagedMs: 15_000 }]);
  });

  it("pencere açıkken başlayan hover yok sayılır ve pencereyi bitirmez", () => {
    const detay = masalar.baslat(E, T1, "detail");
    saat += 1000;
    const hover = masalar.baslat(E, T1, "hover");
    saat += 1000;
    hover();
    expect(bildirilen).toEqual([]);
    saat += 1000;
    detay();
    expect(bildirilen).toEqual([{ eventId: E, tableId: T1, engagedMs: 3000 }]);
  });

  it("anında aç-kapa (Strict Mode çift etkisi) pencere görüntülemesi üretmez ve sınırı tüketmez", () => {
    masalar.baslat(E, T1, "detail")();
    const detay = masalar.baslat(E, T1, "detail");
    saat += 4000;
    detay();
    expect(bildirilen).toEqual([{ eventId: E, tableId: T1, engagedMs: 4000 }]);
  });

  it("sayfa gizlenirken açık incelemeler bitirilir; sonraki bitirme çağrısı yinelemez", () => {
    const a = masalar.baslat(E, T1, "detail");
    const b = masalar.baslat(E, T2, "hover");
    saat += 200;
    const kisa = masalar.baslat(E, "33333333-3333-4333-8333-333333333333", "hover");
    saat += 150;
    masalar.hepsiniBitir();
    expect(bildirilen).toEqual([
      { eventId: E, tableId: T1, engagedMs: 350 },
      { eventId: E, tableId: T2, engagedMs: 350 },
    ]);
    saat += 60_000;
    a();
    b();
    kisa();
    expect(bildirilen).toHaveLength(2);
  });

  it("süre bir saatle sınırlanır", () => {
    const bitir = masalar.baslat(E, T1, "detail");
    saat += 5 * 3_600_000;
    bitir();
    expect(bildirilen[0]?.engagedMs).toBe(3_600_000);
  });
});

describe("seçim farkı", () => {
  it("eklenen ve çıkarılan masaları verir", () => {
    expect(secimFarki(new Set(), new Set([T1]))).toEqual({ eklenen: [T1], cikan: [] });
    expect(secimFarki(new Set([T1]), new Set([T2]))).toEqual({ eklenen: [T2], cikan: [T1] });
    expect(secimFarki(new Set([T1, T2]), new Set([T1, T2]))).toEqual({ eklenen: [], cikan: [] });
    expect(secimFarki(new Set([T1, T2]), new Set())).toEqual({ eklenen: [], cikan: [T1, T2] });
  });
});
