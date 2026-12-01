import { describe, expect, it } from "vitest";
import { satinAlmaIlkMi, kisaOzet, SATIN_ALMA_ANAHTARI } from "@/features/olcum/satin-alma";
import { olcumGovdesi } from "@/features/olcum/sema";

const E = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const T = "11111111-1111-4111-8111-111111111111";
const K = "k".repeat(22);
const P = "p".repeat(22);

const govde = (events: unknown[], ek: Record<string, unknown> = {}) => ({
  visitorId: "v".repeat(22),
  sessionId: "s".repeat(22),
  device: "desktop",
  referrerHost: null,
  events,
  ...ek,
});
const gecerli = (events: unknown[], ek?: Record<string, unknown>) => olcumGovdesi.safeParse(govde(events, ek)).success;

describe("ölçüm gövdesi şeması (v2)", () => {
  it("eski istemci gövdesi geçerli kalır", () => {
    expect(
      gecerli([
        { kind: "page_view", path: "/" },
        { kind: "event_view", eventId: E, path: `/etkinlik/${E}` },
        { kind: "plan_open", eventId: E, path: `/etkinlik/${E}/salon` },
      ]),
    ).toBe(true);
  });

  it("yeni türleri alanlarıyla kabul eder", () => {
    expect(
      gecerli([
        { kind: "page_view", path: "/", id: K, pageviewId: K },
        { kind: "page_engage", path: "/", pageviewId: K, engagedMs: 12_345, scrollPct: 80, interacted: true },
        { kind: "zone_click", path: "/", id: K, pageviewId: P, zone: "hero-cta", x: 0, y: 1000, flag: "rage" },
        { kind: "zone_click", path: `/etkinlik/${E}`, eventId: E, id: K, zone: "plan-toolbar", x: 500, y: 500 },
        { kind: "table_view", path: "/x", eventId: E, tableId: T, id: K, pageviewId: P, engagedMs: 900 },
        { kind: "table_select", path: "/x", eventId: E, tableId: T, id: K },
        { kind: "table_deselect", path: "/x", eventId: E, tableId: T, id: K },
        { kind: "purchase", path: "/bilet/:id", eventId: E, id: K },
      ]),
    ).toBe(true);
  });

  it.each([
    ["page_engage pageviewId olmadan", { kind: "page_engage", path: "/", engagedMs: 1 }],
    ["page_engage id ile", { kind: "page_engage", path: "/", pageviewId: P, id: K }],
    ["zone_click zone olmadan", { kind: "zone_click", path: "/", id: K, x: 1, y: 1 }],
    ["geçersiz zone adı", { kind: "zone_click", path: "/", zone: "Hero CTA" }],
    ["41 karakterlik zone", { kind: "zone_click", path: "/", zone: "a".repeat(41) }],
    ["x 1000 üstü", { kind: "zone_click", path: "/", zone: "nav", x: 1001, y: 0 }],
    ["y negatif", { kind: "zone_click", path: "/", zone: "nav", x: 0, y: -1 }],
    ["kesirli x", { kind: "zone_click", path: "/", zone: "nav", x: 1.5, y: 0 }],
    ["bilinmeyen flag", { kind: "zone_click", path: "/", zone: "nav", flag: "angry" }],
    ["table_view tableId olmadan", { kind: "table_view", path: "/", eventId: E }],
    ["table_select eventId olmadan", { kind: "table_select", path: "/", tableId: T }],
    ["uuid olmayan tableId", { kind: "table_select", path: "/", eventId: E, tableId: "A1" }],
    ["masa olayı dışında tableId", { kind: "plan_open", path: "/", eventId: E, tableId: T }],
    ["page_view'da tableId", { kind: "page_view", path: "/", tableId: T }],
    ["purchase eventId olmadan", { kind: "purchase", path: "/bilet/:id" }],
    ["kısa id", { kind: "page_view", path: "/", id: "kisa" }],
    ["geçersiz pageviewId", { kind: "page_view", path: "/", pageviewId: "<script>alert(1)</script>" }],
    ["engagedMs bir saatten büyük", { kind: "page_engage", path: "/", pageviewId: P, engagedMs: 3_600_001 }],
    ["scrollPct 100 üstü", { kind: "page_engage", path: "/", pageviewId: P, scrollPct: 101 }],
    ["interacted boolean değil", { kind: "page_engage", path: "/", pageviewId: P, interacted: "yes" }],
  ])("reddeder: %s", (_ad, olay) => {
    expect(gecerli([olay])).toBe(false);
  });

  it("signals: bilinen işaretler, tekrarsız, en çok 8", () => {
    const olaylar = [{ kind: "page_view", path: "/" }];
    expect(gecerli(olaylar, { signals: [] })).toBe(true);
    expect(gecerli(olaylar, { signals: ["webdriver", "zero_viewport", "no_languages"] })).toBe(true);
    expect(gecerli(olaylar, { signals: ["webdriver", "webdriver"] })).toBe(false);
    expect(gecerli(olaylar, { signals: ["robot"] })).toBe(false);
    expect(gecerli(olaylar, { signals: "webdriver" })).toBe(false);
  });

  it("bilinmeyen alanları ayıklar", () => {
    const sonuc = olcumGovdesi.safeParse(
      govde([{ kind: "zone_click", path: "/", zone: "nav", x: 1, y: 2, text: "gizli metin" }], { userAgent: "x" }),
    );
    expect(sonuc.success).toBe(true);
    expect(sonuc.data?.events[0]).toEqual({ kind: "zone_click", path: "/", zone: "nav", x: 1, y: 2 });
    expect(sonuc.data).not.toHaveProperty("userAgent");
  });
});

function sahteDepo() {
  const veri = new Map<string, string>();
  return { veri, getItem: (k: string) => veri.get(k) ?? null, setItem: (k: string, v: string) => void veri.set(k, v) };
}

describe("satın alma tekilleştirme", () => {
  it("sipariş başına bir kez; anahtarın kendisi depoya yazılmaz", () => {
    const depo = sahteDepo();
    const anahtar = "ord_abcDEF123.imza-gizli-belirtec";
    expect(satinAlmaIlkMi(() => depo, anahtar)).toBe(true);
    expect(satinAlmaIlkMi(() => depo, anahtar)).toBe(false);
    const yazilan = [...depo.veri.keys()];
    expect(yazilan).toEqual([`${SATIN_ALMA_ANAHTARI}:${kisaOzet(anahtar)}`]);
    expect(yazilan.join("")).not.toContain("abcDEF123");
    expect(yazilan.join("")).not.toContain("gizli");
  });

  it("depoda işaret varsa (sayfa yenilendi) yeniden gönderilmez", () => {
    const depo = sahteDepo();
    const anahtar = "yenilenen-siparis";
    depo.veri.set(`${SATIN_ALMA_ANAHTARI}:${kisaOzet(anahtar)}`, "1");
    expect(satinAlmaIlkMi(() => depo, anahtar)).toBe(false);
  });

  it("farklı siparişler ayrı sayılır; boş anahtar gönderilmez", () => {
    const depo = sahteDepo();
    expect(satinAlmaIlkMi(() => depo, "siparis-bir")).toBe(true);
    expect(satinAlmaIlkMi(() => depo, "siparis-iki")).toBe(true);
    expect(satinAlmaIlkMi(() => depo, "")).toBe(false);
  });

  it("depolama engelliyse bellekte tekilleştirir", () => {
    const engelli = () => {
      throw new Error("SecurityError");
    };
    expect(satinAlmaIlkMi(engelli, "depolamasiz-siparis")).toBe(true);
    expect(satinAlmaIlkMi(engelli, "depolamasiz-siparis")).toBe(false);
  });

  it("kısa özet kararlı ve kısadır", () => {
    expect(kisaOzet("abc")).toBe(kisaOzet("abc"));
    expect(kisaOzet("abc")).not.toBe(kisaOzet("abd"));
    expect(kisaOzet("x".repeat(500)).length).toBeLessThanOrEqual(14);
    expect(kisaOzet("abc")).toMatch(/^[0-9a-z]+$/);
  });
});
