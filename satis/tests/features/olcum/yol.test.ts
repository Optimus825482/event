import { describe, expect, it } from "vitest";
import { sayfaOlayi, temizYol, yonlendirenAlan } from "@/features/olcum/yol";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

describe("ölçüm yolu", () => {
  it("etkinlik sayfası event_view ve eventId üretir", () => {
    expect(sayfaOlayi(`/etkinlik/${ID}`)).toEqual({ kind: "event_view", eventId: ID, path: `/etkinlik/${ID}` });
  });

  it("etkinliğin alt yolları da event_view sayılır", () => {
    expect(sayfaOlayi(`/etkinlik/${ID}/salon`)).toEqual({
      kind: "event_view",
      eventId: ID,
      path: `/etkinlik/${ID}/salon`,
    });
  });

  it("büyük harfli kimlik küçük harfe çevrilir", () => {
    expect(sayfaOlayi(`/etkinlik/${ID.toUpperCase()}`).eventId).toBe(ID);
  });

  it("uuid olmayan etkinlik yolu page_view kalır", () => {
    expect(sayfaOlayi("/etkinlik/yilbasi")).toEqual({ kind: "page_view", path: "/etkinlik/yilbasi" });
  });

  it("diğer sayfalar page_view olur", () => {
    expect(sayfaOlayi("/")).toEqual({ kind: "page_view", path: "/" });
    expect(sayfaOlayi("/etkinlikler")).toEqual({ kind: "page_view", path: "/etkinlikler" });
    expect(sayfaOlayi("/takvim/")).toEqual({ kind: "page_view", path: "/takvim" });
  });

  it("sorgu dizesi ve parça atılır", () => {
    expect(sayfaOlayi(`/etkinlik/${ID}/salon?kisi=4#plan`).path).toBe(`/etkinlik/${ID}/salon`);
    expect(temizYol("/takvim?ay=2026-12")).toBe("/takvim");
  });

  it("sipariş belirteci asla gönderilmez", () => {
    expect(sayfaOlayi("/odeme/abcDEF_123.sig-456")).toEqual({ kind: "page_view", path: "/odeme/:id" });
    expect(sayfaOlayi("/bilet/abcDEF_123.sig-456")).toEqual({ kind: "page_view", path: "/bilet/:id" });
    expect(temizYol("/odeme/abc.def/ek?x=1")).toBe("/odeme/:id");
    expect(temizYol("/odeme")).toBe("/odeme");
    expect(temizYol("/biletimi-bul")).toBe("/biletimi-bul");
  });

  it("yol her zaman / ile başlar ve 200 karakteri aşmaz", () => {
    expect(temizYol("")).toBe("/");
    expect(temizYol("takvim")).toBe("/takvim");
    expect(temizYol(`/${"a".repeat(400)}`)).toHaveLength(200);
  });
});

describe("yönlendiren alan adı", () => {
  it("yalnızca küçük harfli alan adını döner", () => {
    expect(yonlendirenAlan("https://WWW.Google.com/search?q=gizli", "bilet.example")).toBe("www.google.com");
  });

  it("kendi sitemiz, boş ve bozuk değerler null olur", () => {
    expect(yonlendirenAlan("https://bilet.example/takvim", "bilet.example")).toBeNull();
    expect(yonlendirenAlan("https://BILET.example/", "bilet.example")).toBeNull();
    expect(yonlendirenAlan("", "bilet.example")).toBeNull();
    expect(yonlendirenAlan("bozuk", "bilet.example")).toBeNull();
    expect(yonlendirenAlan("android-app://com.example", "bilet.example")).toBeNull();
    expect(yonlendirenAlan(`https://${"a".repeat(101)}.com/`, "bilet.example")).toBeNull();
  });
});
