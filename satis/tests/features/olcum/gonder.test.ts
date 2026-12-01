import { beforeEach, describe, expect, it } from "vitest";
import { createKuyruk, type Kuyruk } from "@/features/olcum/gonder";
import type { Olay } from "@/features/olcum/yol";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
type Kayit = { fn: () => void; ms: number; iptal: boolean };
let saat: number;
let gonderilen: Olay[][];
let zamanlanan: Kayit[];
let kuyruk: Kuyruk;

const calistir = () => {
  const bekleyen = zamanlanan.filter((z) => !z.iptal);
  zamanlanan = [];
  for (const z of bekleyen) z.fn();
};

beforeEach(() => {
  saat = 1_000_000;
  gonderilen = [];
  zamanlanan = [];
  kuyruk = createKuyruk({
    gonder: (olaylar) => void gonderilen.push(olaylar),
    simdi: () => saat,
    zamanla: (fn, ms) => {
      const kayit: Kayit = { fn, ms, iptal: false };
      zamanlanan.push(kayit);
      return kayit;
    },
    iptal: (kayit) => {
      (kayit as Kayit).iptal = true;
    },
  });
});

describe("ölçüm kuyruğu", () => {
  it("olayları biriktirir ve 2 sn sonra tek istekte gönderir", () => {
    kuyruk.ekle({ kind: "page_view", path: "/" });
    kuyruk.ekle({ kind: "event_view", eventId: ID, path: `/etkinlik/${ID}` });
    expect(gonderilen).toEqual([]);
    expect(zamanlanan).toHaveLength(1);
    expect(zamanlanan[0]?.ms).toBe(2000);
    calistir();
    expect(gonderilen).toEqual([
      [
        { kind: "page_view", path: "/" },
        { kind: "event_view", eventId: ID, path: `/etkinlik/${ID}` },
      ],
    ]);
  });

  it("aynı olay 2 sn içinde tekrar gelirse atılır", () => {
    kuyruk.ekle({ kind: "plan_open", eventId: ID, path: "/x" });
    saat += 1999;
    kuyruk.ekle({ kind: "plan_open", eventId: ID, path: "/x" });
    kuyruk.bosalt();
    expect(gonderilen).toEqual([[{ kind: "plan_open", eventId: ID, path: "/x" }]]);
  });

  it("2 sn geçtikten sonra aynı olay yeniden kabul edilir; farklı olaylar atılmaz", () => {
    kuyruk.ekle({ kind: "page_view", path: "/" });
    kuyruk.ekle({ kind: "page_view", path: "/takvim" });
    saat += 2000;
    kuyruk.ekle({ kind: "page_view", path: "/" });
    kuyruk.bosalt();
    expect(gonderilen[0]?.map((o) => o.path)).toEqual(["/", "/takvim", "/"]);
  });

  it("istek başına en çok 20 olay gönderir", () => {
    for (let i = 0; i < 45; i++) kuyruk.ekle({ kind: "page_view", path: `/s${i}` });
    kuyruk.bosalt();
    expect(gonderilen.map((g) => g.length)).toEqual([20, 20, 5]);
  });

  it("boşaltma bekleyen zamanlayıcıyı iptal eder; boş kuyruk istek atmaz", () => {
    kuyruk.bosalt();
    expect(gonderilen).toEqual([]);
    kuyruk.ekle({ kind: "page_view", path: "/" });
    kuyruk.bosalt();
    calistir();
    expect(gonderilen).toHaveLength(1);
    kuyruk.ekle({ kind: "page_view", path: "/sss" });
    expect(zamanlanan).toHaveLength(1);
  });

  it("gönderim hatası yutulur", () => {
    const hatali = createKuyruk({
      gonder: () => {
        throw new Error("ağ yok");
      },
      simdi: () => saat,
      zamanla: () => null,
      iptal: () => undefined,
    });
    hatali.ekle({ kind: "page_view", path: "/" });
    expect(() => hatali.bosalt()).not.toThrow();
  });

  it("gönderilemeyen olaylar sınırsız birikmez", () => {
    for (let i = 0; i < 500; i++) kuyruk.ekle({ kind: "page_view", path: `/s${i}` });
    kuyruk.bosalt();
    expect(gonderilen.flat().length).toBeLessThanOrEqual(100);
  });
});

describe("ölçüm kuyruğu: masa ve bölge olayları", () => {
  const T1 = "11111111-1111-4111-8111-111111111111";
  const T2 = "22222222-2222-4222-8222-222222222222";

  it("farklı masaların table_view olayları birbirini yutmaz; aynı masanınki 2 sn içinde tekilleşir", () => {
    kuyruk.ekle({ kind: "table_view", eventId: ID, path: "/x", tableId: T1, id: "a".repeat(22) });
    kuyruk.ekle({ kind: "table_view", eventId: ID, path: "/x", tableId: T2, id: "b".repeat(22) });
    kuyruk.ekle({ kind: "table_view", eventId: ID, path: "/x", tableId: T1, id: "c".repeat(22) });
    kuyruk.bosalt();
    expect(gonderilen[0]?.map((o) => o.tableId)).toEqual([T1, T2]);
  });

  it("seç → bırak → yeniden seç hızlı da olsa üç ayrı olaydır", () => {
    kuyruk.ekle({ kind: "table_select", eventId: ID, path: "/x", tableId: T1, id: "a".repeat(22) });
    saat += 300;
    kuyruk.ekle({ kind: "table_deselect", eventId: ID, path: "/x", tableId: T1, id: "b".repeat(22) });
    saat += 300;
    kuyruk.ekle({ kind: "table_select", eventId: ID, path: "/x", tableId: T1, id: "c".repeat(22) });
    kuyruk.bosalt();
    expect(gonderilen[0]?.map((o) => o.kind)).toEqual(["table_select", "table_deselect", "table_select"]);
  });

  it("aynı bölgeye art arda tıklamalar (öfke tıklaması dahil) atılmaz", () => {
    for (let i = 0; i < 4; i++) {
      kuyruk.ekle({ kind: "zone_click", path: "/", zone: "hero-cta", x: 500, y: 500, id: `${i}`.repeat(22) });
      saat += 100;
    }
    kuyruk.ekle({ kind: "zone_click", path: "/", zone: "nav", x: 1, y: 1, id: "n".repeat(22) });
    kuyruk.bosalt();
    expect(gonderilen[0]?.map((o) => o.zone)).toEqual(["hero-cta", "hero-cta", "hero-cta", "hero-cta", "nav"]);
  });

  it("sayfa görüntüleme ve ilgi özeti kaynağında tekilleştiği için kuyrukta süzülmez", () => {
    kuyruk.ekle({ kind: "page_view", path: "/", id: "a".repeat(22), pageviewId: "a".repeat(22) });
    kuyruk.ekle({ kind: "page_engage", path: "/", pageviewId: "a".repeat(22), engagedMs: 100 });
    kuyruk.ekle({ kind: "page_engage", path: "/", pageviewId: "a".repeat(22), engagedMs: 900 });
    kuyruk.ekle({ kind: "page_view", path: "/", id: "b".repeat(22), pageviewId: "b".repeat(22) });
    kuyruk.bosalt();
    expect(gonderilen[0]).toHaveLength(4);
  });

  it("huni adımları (plan_open, seat_select, checkout_start) kimlikleri farklı olsa da 2 sn içinde tekilleşir", () => {
    for (const kind of ["plan_open", "seat_select", "checkout_start"] as const) {
      kuyruk.ekle({ kind, eventId: ID, path: "/x", id: "a".repeat(22) });
      kuyruk.ekle({ kind, eventId: ID, path: "/x", id: "b".repeat(22) });
    }
    kuyruk.bosalt();
    expect(gonderilen[0]?.map((o) => o.kind)).toEqual(["plan_open", "seat_select", "checkout_start"]);
  });
});
