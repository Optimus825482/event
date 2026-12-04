import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/features/auth/errors";
import { adminActor, managerActor, noAccessActor, ownerActor } from "../../helpers/actors";
import {
  buildInterest,
  buildPriceList,
  buildTableRows,
  getMonitorSalesSite,
  parseSalesDays,
  tableStatus,
  type SalesTableInput,
} from "@/features/monitor/sales-site";
import { formatDuration, formatShare, groupTablesByFloor, statusCounts } from "@/features/monitor/sales-site-format";

const t = (o: Partial<SalesTableInput>): SalesTableInput => ({
  tableId: "t1",
  label: "A1",
  floor: 1,
  category: "standard",
  seatPrice: "1500.00",
  allocation: "online",
  sellableSeats: 6,
  soldSeats: 0,
  saleState: "available",
  views: 0,
  uniqueViewers: 0,
  selects: 0,
  ...o,
});

describe("tableStatus", () => {
  it("durum önceliği: rezerve > satıldı > kısmen > satışta; satılmayan masa tahsisine göre", () => {
    expect(tableStatus("reserved", "casino")).toBe("held");
    expect(tableStatus("sold", "online")).toBe("sold");
    expect(tableStatus("partial", "online")).toBe("partial");
    expect(tableStatus("available", "online")).toBe("on_sale");
    expect(tableStatus("unavailable", "casino")).toBe("casino");
    expect(tableStatus("unavailable", "closed")).toBe("closed");
    expect(tableStatus("unavailable", "pending")).toBe("closed");
  });
});

describe("buildTableRows", () => {
  it("masa fiyatı = koltuk fiyatı x satılabilir koltuk (kuruş hassasiyetiyle); fiyat yoksa null", () => {
    const rows = buildTableRows([t({ seatPrice: "1234.50", sellableSeats: 3 }), t({ tableId: "t2", seatPrice: null })]);
    expect(rows[0]).toMatchObject({ tablePrice: "3703.50", categoryLabel: "Standart", status: "on_sale" });
    expect(rows[1]?.tablePrice).toBeNull();
  });
});

describe("buildPriceList", () => {
  it("yalnız online masalar kategoriye göre toplanır; satılan ve kalan koltuk", () => {
    const list = buildPriceList([
      t({ tableId: "a", sellableSeats: 6, soldSeats: 2 }),
      t({ tableId: "b", sellableSeats: 4, soldSeats: 4 }),
      t({ tableId: "c", category: "vip", seatPrice: "5000.00", allocation: "casino" }),
      t({ tableId: "d", category: "premium", seatPrice: "2500.00", sellableSeats: 2 }),
    ]);
    expect(list.map((r) => r.category)).toEqual(["standard", "premium"]);
    expect(list[0]).toMatchObject({ label: "Standart", tables: 2, seats: 10, sold: 6, remaining: 4, seatPrice: "1500.00" });
  });
  it("rezerve (tutulan) masanın koltukları Kalan'a girmez", () => {
    const list = buildPriceList([
      t({ tableId: "a", sellableSeats: 6, soldSeats: 2 }),
      t({ tableId: "h", sellableSeats: 8, soldSeats: 0, saleState: "reserved" }),
    ]);
    expect(list[0]).toMatchObject({ tables: 2, seats: 14, sold: 2, remaining: 4 });
  });
  it("masa yoksa boş liste", () => {
    expect(buildPriceList([])).toEqual([]);
  });
});

describe("buildInterest", () => {
  it("hiç görüntüleme ya da seçme yoksa null (uydurma sıfır yok)", () => {
    expect(buildInterest([t({})])).toBeNull();
    expect(buildInterest([])).toBeNull();
  });
  it("kategori toplamı ve görüntülemeye göre sıralı en çok 10 masa", () => {
    const tables = Array.from({ length: 12 }, (_, i) => t({ tableId: `t${i}`, label: `M${i}`, views: i, selects: 1, soldSeats: 1 }));
    const r = buildInterest([...tables, t({ tableId: "v", category: "vip", views: 5 })])!;
    expect(r.totalViews).toBe(66 + 5);
    expect(r.byCategory.map((c) => c.key)).toEqual(["standard", "vip"]);
    expect(r.byCategory[0]).toMatchObject({ views: 66, selects: 12, sold: 12 });
    expect(r.topTables).toHaveLength(10);
    expect(r.topTables[0]?.label).toBe("M11");
    expect(r.topTables.every((x) => x.views > 0)).toBe(true);
  });
});

describe("parseSalesDays", () => {
  it("yalnız tanımlı dönemler; aksi 7", () => {
    expect(parseSalesDays("30")).toBe(30);
    expect(parseSalesDays("1")).toBe(1);
    expect(parseSalesDays("5")).toBe(7);
    expect(parseSalesDays(null)).toBe(7);
  });
});

describe("biçim seçicileri", () => {
  it("oran, süre, grup, durum sayıları", () => {
    expect(formatShare(0.1234)).toBe("%12,3");
    expect(formatShare(null)).toBe("—");
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(65_000)).toBe("1 dk 5 sn");
    const rows = buildTableRows([t({}), t({ tableId: "x", floor: 2, saleState: "sold", soldSeats: 6 })]);
    expect(groupTablesByFloor(rows).map((g) => g.title)).toEqual(["1. kat", "2. kat"]);
    expect(groupTablesByFloor(rows.slice(0, 1))[0]?.title).toBe("Masalar");
    expect(statusCounts(rows)).toEqual([
      { status: "on_sale", label: "Satışta", count: 1 },
      { status: "sold", label: "Satıldı", count: 1 },
    ]);
  });
});

describe("getMonitorSalesSite yetkisi", () => {
  /** Her özellik erişimi ve çağrısı fırlatan yürütücü: yetki denetimi veritabanına dokunmadan reddetmeli. */
  function untouchable() {
    const touched: string[] = [];
    const ex = new Proxy(function () {}, {
      get(_t, prop) {
        touched.push(String(prop));
        throw new Error(`ex.${String(prop)} erişildi`);
      },
      apply() {
        touched.push("call");
        throw new Error("ex çağrıldı");
      },
      has(_t, prop) {
        touched.push(String(prop));
        throw new Error(`ex has ${String(prop)}`);
      },
    });
    return { ex: ex as never, touched };
  }
  const id = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";

  it.each([
    ["departman yöneticisi", () => managerActor("entertainment")],
    ["yetkisiz kullanıcı", () => noAccessActor()],
  ])("izleme yetkisi olmayan aktör (%s) ForbiddenError alır ve ex'e dokunulmaz", async (_n, make) => {
    const { ex, touched } = untouchable();
    await expect(getMonitorSalesSite(ex, make(), id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(touched).toEqual([]);
  });

  it("owner ve admin için events:view her zaman geçer; ikinci red durumu oluşamaz", async () => {
    // canMonitor yalnız owner/admin'i geçirir; policy.can admin'e her şeyi, owner'a users/settings dışı görüntülemeyi verir.
    for (const actor of [ownerActor(), adminActor()]) {
      const { ex, touched } = untouchable();
      // Bozuk kimlik: yetki geçtikten sonra, veritabanına dokunmadan not_found.
      await expect(getMonitorSalesSite(ex, actor, "gecersiz")).rejects.toMatchObject({ code: "not_found" });
      expect(touched).toEqual([]);
    }
  });
});
