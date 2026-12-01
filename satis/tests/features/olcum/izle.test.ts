// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { govdeler } = vi.hoisted(() => ({ govdeler: [] as string[] }));
vi.mock("@/features/olcum/gonder", async (asil) => ({
  ...(await asil<typeof import("@/features/olcum/gonder")>()),
  tarayiciGonder: (govde: string) => void govdeler.push(govde),
}));

import { izle, masaIncelemeBaslat, masaIzle, masaSecimEsitle, sayfaIzle } from "@/features/olcum/izle";
import { KIMLIK_KALIBI } from "@/features/olcum/kimlik";
import { olcumGovdesi } from "@/features/olcum/sema";
import type { Olay } from "@/features/olcum/yol";

/**
 * Modül durumu (kuyruk, geçerli sayfa) dosya boyunca tektir: her test kendi yolunu kullanır ve
 * öncesinde kuyruk boşaltılıp süzgeç pencereleri geçirilir.
 */
const E = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";

let gorunurluk: "visible" | "hidden" = "visible";
let onIsleme = false;
let webdriver = false;

const git = (yol: string) => window.history.pushState({}, "", yol);
const bekle = (ms: number) => vi.advanceTimersByTime(ms);
const gonderilenGovdeler = () => govdeler.map((g) => JSON.parse(g) as { events: Olay[]; signals?: string[]; sessionId: string });
const olaylar = (): Olay[] => gonderilenGovdeler().flatMap((g) => g.events);
const turler = () => olaylar().map((o) => o.kind);
const gizle = () => {
  gorunurluk = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
};
const goster = () => {
  gorunurluk = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
};
/** Yeni sayfaya gider, görüntülemeyi açar ve kuyruğu boşaltıp yakalananları siler. */
const sayfaAc = (yol: string) => {
  git(yol);
  sayfaIzle(yol);
  bekle(2000);
  const sayfaOlayi = olaylar().find((o) => (o.kind === "page_view" || o.kind === "event_view") && o.path === yol);
  govdeler.length = 0;
  return sayfaOlayi as Olay;
};

function bolgeKur(html: string, kutu = { left: 100, top: 200, width: 400, height: 100 }) {
  document.body.innerHTML = html;
  const bolge = document.querySelector("[data-hm]") as HTMLElement;
  bolge.getBoundingClientRect = () => ({ ...kutu, right: kutu.left + kutu.width, bottom: kutu.top + kutu.height, x: kutu.left, y: kutu.top, toJSON: () => ({}) });
  return bolge;
}
const tikla = (oge: Element, clientX: number, clientY: number) =>
  oge.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY, detail: 1 }));

beforeAll(() => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => gorunurluk });
  Object.defineProperty(document, "prerendering", { configurable: true, get: () => onIsleme });
  Object.defineProperty(navigator, "webdriver", { configurable: true, get: () => webdriver });
  Object.defineProperty(window, "innerWidth", { configurable: true, get: () => 1280 });
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => 800 });
});
afterAll(() => {
  vi.useRealTimers();
});
beforeEach(() => {
  gorunurluk = "visible";
  onIsleme = false;
  webdriver = false;
  document.body.innerHTML = "";
  bekle(15_000);
  govdeler.length = 0;
});

describe("sayfa görüntüleme ve olay kimlikleri", () => {
  it("sayfa görüntüleme kimlik alır; Strict Mode çift etkisi ikinci görüntüleme açmaz", () => {
    git("/takvim");
    sayfaIzle("/takvim");
    sayfaIzle("/takvim");
    bekle(2000);
    const gorulen = olaylar().filter((o) => o.kind === "page_view");
    expect(gorulen).toHaveLength(1);
    expect(gorulen[0]?.id).toMatch(KIMLIK_KALIBI);
    expect(gorulen[0]?.pageviewId).toBe(gorulen[0]?.id);
    expect(gorulen[0]?.path).toBe("/takvim");
  });

  it("sonraki olaylar ayrı kimlik ve aynı pageviewId taşır; gövde şemaya uyar", () => {
    const sayfa = sayfaAc(`/etkinlik/${E}/salon`);
    expect(sayfa.kind).toBe("event_view");
    izle("plan_open", E);
    izle("checkout_start", E);
    bekle(2000);
    const [plan, odeme] = olaylar();
    expect([plan?.kind, odeme?.kind]).toEqual(["plan_open", "checkout_start"]);
    expect(plan?.pageviewId).toBe(sayfa.id);
    expect(odeme?.pageviewId).toBe(sayfa.id);
    expect(new Set([sayfa.id, plan?.id, odeme?.id]).size).toBe(3);
    for (const govde of govdeler) expect(olcumGovdesi.safeParse(JSON.parse(govde)).success).toBe(true);
  });

  it("alt bileşenin etkisi izleyiciden önce çalışırsa görüntüleme adresten açılır ve tekrar sayılmaz", () => {
    sayfaAc("/onceki-sayfa");
    git(`/etkinlik/${E}`);
    izle("plan_open", E);
    sayfaIzle(`/etkinlik/${E}`);
    bekle(2000);
    const liste = olaylar().filter((o) => o.kind !== "page_engage");
    expect(liste.map((o) => o.kind)).toEqual(["event_view", "plan_open"]);
    expect(liste[1]?.pageviewId).toBe(liste[0]?.id);
  });

  it("yeni sayfada pageviewId değişir", () => {
    const a = sayfaAc("/a-sayfasi");
    const b = sayfaAc("/b-sayfasi");
    expect(a.id).not.toBe(b.id);
    masaIzle("table_select", E, T1);
    bekle(2000);
    expect(olaylar()[0]?.pageviewId).toBe(b.id);
  });

  it("bfcache'ten dönen sayfa (pageshow persisted) yeni sayfa görüntülemedir", () => {
    const ilk = sayfaAc("/geri-donulen");
    const olay = new Event("pageshow");
    Object.defineProperty(olay, "persisted", { value: true });
    window.dispatchEvent(olay);
    bekle(2000);
    const yeni = olaylar().find((o) => o.kind === "page_view");
    expect(yeni?.path).toBe("/geri-donulen");
    expect(yeni?.id).not.toBe(ilk.id);

    govdeler.length = 0;
    const olagan = new Event("pageshow");
    Object.defineProperty(olagan, "persisted", { value: false });
    window.dispatchEvent(olagan);
    bekle(2000);
    expect(turler()).not.toContain("page_view");
  });

  it("ön işlenen (prerender) sayfa etkinleşene kadar görüntüleme saymaz", () => {
    sayfaAc("/prerender-oncesi");
    onIsleme = true;
    git("/on-islenen");
    sayfaIzle("/on-islenen");
    sayfaIzle("/on-islenen");
    bekle(5000);
    expect(olaylar().filter((o) => o.path === "/on-islenen")).toEqual([]);
    onIsleme = false;
    document.dispatchEvent(new Event("prerenderingchange"));
    bekle(2000);
    expect(olaylar().filter((o) => o.kind === "page_view" && o.path === "/on-islenen")).toHaveLength(1);
  });

  it("seat_select etkinlik başına bir kez gönderilir", () => {
    sayfaAc("/koltuk-secimi");
    const etkinlik = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    izle("seat_select", etkinlik);
    bekle(5000);
    izle("seat_select", etkinlik);
    bekle(5000);
    expect(turler().filter((k) => k === "seat_select")).toHaveLength(1);
  });

  it("geçersiz kimlikli olay gönderilmez; purchase türü desteklenir", () => {
    sayfaAc("/bilet/abc.def");
    izle("purchase", "uuid-degil");
    masaIzle("table_select", E, "A1");
    izle("purchase", E.toUpperCase());
    bekle(2000);
    expect(olaylar()).toHaveLength(1);
    expect(olaylar()[0]).toMatchObject({ kind: "purchase", eventId: E, path: "/bilet/:id" });
  });
});

describe("sayfa ilgisi (page_engage)", () => {
  it("rota değişiminde önceki sayfanın özeti gönderilir", () => {
    const sayfa = sayfaAc("/ilgi-bir");
    bekle(7000);
    document.dispatchEvent(new Event("pointerdown"));
    git("/ilgi-iki");
    sayfaIzle("/ilgi-iki");
    bekle(2000);
    const ilgi = olaylar().find((o) => o.kind === "page_engage");
    expect(ilgi).toMatchObject({ kind: "page_engage", path: "/ilgi-bir", pageviewId: sayfa.id, interacted: true });
    expect(ilgi?.engagedMs).toBe(9000);
    expect(ilgi?.id).toBeUndefined();
    expect(ilgi?.scrollPct).toBe(100);
  });

  it("sekme gizlenince hemen (beacon) gönderilir; gizli süre sayılmaz, değerler monoton artar", () => {
    const sayfa = sayfaAc("/ilgi-gizli");
    bekle(3000);
    gizle();
    const ilk = olaylar().filter((o) => o.kind === "page_engage");
    expect(ilk).toHaveLength(1);
    expect(ilk[0]).toMatchObject({ pageviewId: sayfa.id, engagedMs: 5000, interacted: false });

    bekle(60_000);
    goster();
    bekle(1000);
    window.dispatchEvent(new Event("pagehide"));
    const hepsi = olaylar().filter((o) => o.kind === "page_engage");
    expect(hepsi.map((o) => o.engagedMs)).toEqual([5000, 6000]);
  });

  it("değişmeyen özet yeniden gönderilmez", () => {
    sayfaAc("/ilgi-tekrar");
    bekle(1000);
    gizle();
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pagehide"));
    expect(olaylar().filter((o) => o.kind === "page_engage")).toHaveLength(1);
  });

  it("kaydırma etkileşim sayılır ve azami yüzde tutulur", () => {
    const sayfa = sayfaAc("/ilgi-kaydirma");
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, get: () => 4000 });
    Object.defineProperty(window, "scrollY", { configurable: true, writable: true, value: 1200 });
    bekle(1000);
    window.dispatchEvent(new Event("scroll"));
    (window as unknown as { scrollY: number }).scrollY = 0;
    bekle(1000);
    window.dispatchEvent(new Event("scroll"));
    gizle();
    const ilgi = olaylar().find((o) => o.kind === "page_engage");
    expect(ilgi).toMatchObject({ pageviewId: sayfa.id, scrollPct: 50, interacted: true });
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, get: () => 0 });
  });
});

describe("bölge tıklamaları (zone_click)", () => {
  it("en yakın data-hm bölgesine göre binde konum gönderir", () => {
    const sayfa = sayfaAc("/bolge-konum");
    const bolge = bolgeKur('<section data-hm="hero"><a href="#x" id="h">Bilet al</a></section>');
    tikla(bolge.querySelector("#h") as Element, 300, 225);
    bekle(2000);
    expect(olaylar()).toHaveLength(1);
    const olay = olaylar()[0] as Olay;
    expect(olay).toMatchObject({ kind: "zone_click", path: "/bolge-konum", zone: "hero", x: 500, y: 250, pageviewId: sayfa.id });
    expect(olay.id).toMatch(KIMLIK_KALIBI);
    expect(olay.flag).toBeUndefined();
    expect(olay.eventId).toBeUndefined();
    expect(JSON.stringify(olay)).not.toContain("Bilet al");
  });

  it("etkinlik sayfasında eventId eklenir", () => {
    sayfaAc(`/etkinlik/${E}`);
    const bolge = bolgeKur('<div data-hm="price-tiers"><button id="h" type="button">x</button></div>');
    tikla(bolge.querySelector("#h") as Element, 100, 200);
    bekle(2000);
    expect(olaylar()[0]).toMatchObject({ kind: "zone_click", zone: "price-tiers", eventId: E, x: 0, y: 0 });
  });

  it("bölge dışındaki ve geçersiz adlı bölgedeki tıklama olay üretmez", () => {
    sayfaAc("/bolge-disi");
    document.body.innerHTML = '<p id="a">x</p><div data-hm="Geçersiz Ad"><p id="b">y</p></div>';
    tikla(document.querySelector("#a") as Element, 5, 5);
    tikla(document.querySelector("#b") as Element, 5, 5);
    bekle(2000);
    expect(olaylar()).toEqual([]);
  });

  it("iç içe bölgelerde en yakın olan seçilir", () => {
    sayfaAc("/bolge-ic-ice");
    document.body.innerHTML = '<div data-hm="plan-canvas"><div data-hm="plan-toolbar"><button id="h">+</button></div></div>';
    tikla(document.querySelector("#h") as Element, 5, 5);
    bekle(2000);
    expect(olaylar().map((o) => o.zone)).toEqual(["plan-toolbar"]);
  });

  it("etkileşimsiz öğeye tıklama ölü olarak işaretlenir", () => {
    sayfaAc("/bolge-olu");
    const bolge = bolgeKur('<section data-hm="faq"><p id="h">metin</p></section>');
    tikla(bolge.querySelector("#h") as Element, 150, 250);
    bekle(2000);
    expect(olaylar()[0]).toMatchObject({ zone: "faq", flag: "dead", x: 125, y: 500 });
  });

  it("öfke tıklaması patlama başına bir kez işaretlenir; tıklamaların hepsi gönderilir", () => {
    sayfaAc("/bolge-ofke");
    const bolge = bolgeKur('<section data-hm="hero-cta"><button id="h" type="button">x</button></section>');
    const dugme = bolge.querySelector("#h") as Element;
    for (let i = 0; i < 5; i++) {
      tikla(dugme, 300 + i, 220);
      bekle(150);
    }
    bekle(2000);
    expect(olaylar().map((o) => o.flag)).toEqual([undefined, undefined, "rage", undefined, undefined]);
    expect(new Set(olaylar().map((o) => o.id)).size).toBe(5);
  });

  it("klavyeyle tetiklenen tıklamada öğenin merkezi kullanılır", () => {
    sayfaAc("/bolge-klavye");
    const bolge = bolgeKur('<nav data-hm="nav"><a href="#x" id="h">x</a></nav>');
    const bag = bolge.querySelector("#h") as HTMLElement;
    bag.getBoundingClientRect = () => ({ left: 400, top: 250, width: 100, height: 50, right: 500, bottom: 300, x: 400, y: 250, toJSON: () => ({}) });
    bag.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 0, clientY: 0, detail: 0 }));
    bekle(2000);
    expect(olaylar()[0]).toMatchObject({ zone: "nav", x: 875, y: 750 });
  });

  it("sayfa görüntüleme başına en çok 60 bölge tıklaması gönderilir", () => {
    sayfaAc("/bolge-sinir");
    const bolge = bolgeKur('<section data-hm="event-list"><button id="h" type="button">x</button></section>');
    const dugme = bolge.querySelector("#h") as Element;
    for (let i = 0; i < 90; i++) {
      tikla(dugme, 110 + (i % 30) * 10, 210);
      bekle(1500);
    }
    bekle(2000);
    expect(olaylar().filter((o) => o.kind === "zone_click")).toHaveLength(60);
    sayfaAc("/bolge-sinir-sonrasi");
    tikla(bolgeKur('<section data-hm="footer"><a href="#x" id="h">x</a></section>').querySelector("#h") as Element, 110, 210);
    bekle(2000);
    expect(olaylar().filter((o) => o.kind === "zone_click")).toHaveLength(1);
  });
});

describe("masa ilgisi", () => {
  it("masaIzle masa kimliğiyle gönderir; engagedMs yalnız table_view'da taşınır", () => {
    const sayfa = sayfaAc(`/etkinlik/${E}/salon`);
    masaIzle("table_select", E, T1.toUpperCase(), { engagedMs: 5 });
    masaIzle("table_view", E, T1, { engagedMs: 1234.6 });
    masaIzle("table_deselect", E, T1);
    bekle(2000);
    expect(olaylar().map((o) => [o.kind, o.tableId, o.engagedMs])).toEqual([
      ["table_select", T1, undefined],
      ["table_view", T1, 1235],
      ["table_deselect", T1, undefined],
    ]);
    for (const o of olaylar()) {
      expect(o).toMatchObject({ eventId: E, pageviewId: sayfa.id, path: `/etkinlik/${E}/salon` });
      expect(o.id).toMatch(KIMLIK_KALIBI);
    }
  });

  it("seçim kümesi farkı kadar table_select / table_deselect gönderir (yalnız ilk seçim değil)", () => {
    sayfaAc("/masa-secim");
    masaSecimEsitle(E, new Set(), new Set([T1]));
    masaSecimEsitle(E, new Set([T1]), new Set([T1, T2]));
    masaSecimEsitle(E, new Set([T1, T2]), new Set([T2]));
    masaSecimEsitle(E, new Set([T2]), new Set([T2]));
    masaSecimEsitle(E, new Set([T2]), new Set([T1]));
    bekle(2000);
    expect(olaylar().map((o) => [o.kind, o.tableId])).toEqual([
      ["table_select", T1],
      ["table_select", T2],
      ["table_deselect", T1],
      ["table_deselect", T2],
      ["table_select", T1],
    ]);
  });

  it("inceleme ≥300 ms sürerse süresiyle table_view olur; masa başına 10 sn'de bir", () => {
    sayfaAc("/masa-inceleme");
    const T = "44444444-4444-4444-8444-444444444444";
    const kisa = masaIncelemeBaslat(E, T, "hover");
    bekle(200);
    kisa();
    const uzun = masaIncelemeBaslat(E, T, "hover");
    bekle(750);
    uzun();
    const tekrar = masaIncelemeBaslat(E, T, "hover");
    bekle(900);
    tekrar();
    bekle(2000);
    expect(olaylar().map((o) => [o.kind, o.tableId, o.engagedMs])).toEqual([["table_view", T, 750]]);
  });

  it("sayfa gizlenirken açık ayrıntı penceresi süresiyle gönderilir", () => {
    sayfaAc("/masa-gizlenme");
    const T = "55555555-5555-4555-8555-555555555555";
    const bitir = masaIncelemeBaslat(E, T, "detail");
    bekle(4000);
    gizle();
    expect(olaylar().find((o) => o.kind === "table_view")).toMatchObject({ tableId: T, engagedMs: 4000 });
    govdeler.length = 0;
    bitir();
    bekle(2000);
    expect(turler()).not.toContain("table_view");
  });
});

describe("bot işaretleri ve oturum", () => {
  it("olağan tarayıcıda signals gönderilmez; otomasyonda olay susturulmaz, webdriver işaretlenir", () => {
    sayfaAc("/isaret-olagan");
    izle("plan_open", E);
    bekle(2000);
    expect(gonderilenGovdeler()[0]?.signals).toBeUndefined();

    govdeler.length = 0;
    webdriver = true;
    git("/isaret-otomasyon");
    sayfaIzle("/isaret-otomasyon");
    bekle(2000);
    const govde = gonderilenGovdeler().find((g) => g.events.some((o) => o.path === "/isaret-otomasyon"));
    expect(govde?.signals).toEqual(["webdriver"]);
  });

  it("oturum 30 dakika hareketsizlikten sonra yenilenir", () => {
    sayfaAc("/oturum-bir");
    izle("plan_open", E);
    bekle(2000);
    const ilk = gonderilenGovdeler()[0]?.sessionId;
    govdeler.length = 0;
    bekle(10 * 60_000);
    izle("checkout_start", E);
    bekle(2000);
    expect(gonderilenGovdeler()[0]?.sessionId).toBe(ilk);
    govdeler.length = 0;
    bekle(31 * 60_000);
    izle("plan_open", E);
    bekle(2000);
    const son = gonderilenGovdeler()[0]?.sessionId;
    expect(son).toMatch(KIMLIK_KALIBI);
    expect(son).not.toBe(ilk);
  });
});
