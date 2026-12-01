// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { bolgeAdi, createOfkeSayaci, goreliKonum, oluTiklama, tiklamaBayragi } from "@/features/olcum/bolge";

describe("bölge tıklaması konumu", () => {
  const kutu = { left: 100, top: 200, width: 400, height: 50 };

  it("bölge içindeki konumu binde olarak verir", () => {
    expect(goreliKonum(kutu, 100, 200)).toEqual({ x: 0, y: 0 });
    expect(goreliKonum(kutu, 300, 225)).toEqual({ x: 500, y: 500 });
    expect(goreliKonum(kutu, 500, 250)).toEqual({ x: 1000, y: 1000 });
    expect(goreliKonum(kutu, 133.3, 212.5)).toEqual({ x: 83, y: 250 });
  });

  it("bölge dışına taşan değerleri 0..1000 aralığına sıkıştırır", () => {
    expect(goreliKonum(kutu, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(goreliKonum(kutu, 9999, 9999)).toEqual({ x: 1000, y: 1000 });
  });

  it("boyutsuz bölgede ve sayı olmayan girdide 0 döner", () => {
    expect(goreliKonum({ left: 0, top: 0, width: 0, height: 0 }, 10, 10)).toEqual({ x: 0, y: 0 });
    expect(goreliKonum(kutu, Number.NaN, 210)).toEqual({ x: 0, y: 200 });
  });

  it("yalnız kalıba uyan bölge adlarını kabul eder", () => {
    expect(bolgeAdi("hero-cta")).toBe("hero-cta");
    expect(bolgeAdi("table-dialog")).toBe("table-dialog");
    expect(bolgeAdi("Hero")).toBeNull();
    expect(bolgeAdi("-x")).toBeNull();
    expect(bolgeAdi("a b")).toBeNull();
    expect(bolgeAdi("a".repeat(41))).toBeNull();
    expect(bolgeAdi("")).toBeNull();
    expect(bolgeAdi(null)).toBeNull();
  });
});

describe("öfke tıklaması", () => {
  it("1 sn içinde yakın üç tıklamada bir kez bildirir", () => {
    const s = createOfkeSayaci();
    expect(s.tikla(100, 100, 0)).toBe(false);
    expect(s.tikla(105, 98, 200)).toBe(false);
    expect(s.tikla(110, 104, 400)).toBe(true);
    // Aynı patlama sürerken yeniden bildirilmez.
    expect(s.tikla(108, 101, 600)).toBe(false);
    expect(s.tikla(108, 101, 800)).toBe(false);
  });

  it("ara verilince yeni patlama yeniden bildirilir", () => {
    const s = createOfkeSayaci();
    s.tikla(10, 10, 0);
    s.tikla(10, 10, 100);
    expect(s.tikla(10, 10, 200)).toBe(true);
    expect(s.tikla(10, 10, 5000)).toBe(false);
    expect(s.tikla(10, 10, 5100)).toBe(false);
    expect(s.tikla(10, 10, 5200)).toBe(true);
  });

  it("yavaş tıklamalar öfke sayılmaz", () => {
    const s = createOfkeSayaci();
    expect(s.tikla(10, 10, 0)).toBe(false);
    expect(s.tikla(10, 10, 600)).toBe(false);
    expect(s.tikla(10, 10, 1200)).toBe(false);
    expect(s.tikla(10, 10, 1800)).toBe(false);
  });

  it("uzak noktalara hızlı tıklamalar öfke sayılmaz", () => {
    const s = createOfkeSayaci();
    expect(s.tikla(10, 10, 0)).toBe(false);
    expect(s.tikla(200, 10, 100)).toBe(false);
    expect(s.tikla(400, 10, 200)).toBe(false);
    expect(s.tikla(10, 300, 300)).toBe(false);
  });
});

describe("ölü tıklama", () => {
  const kur = (html: string) => {
    document.body.innerHTML = html;
    const bolge = document.querySelector("[data-hm]") as Element;
    const hedef = document.querySelector("#hedef") as Element;
    return { bolge, hedef };
  };

  it("etkileşimli öğe yoksa ölüdür", () => {
    const { bolge, hedef } = kur('<section data-hm="hero"><div><p id="hedef">metin</p></div></section>');
    expect(oluTiklama(hedef, bolge)).toBe(true);
    expect(oluTiklama(bolge, bolge)).toBe(true);
  });

  it.each([
    ['<a href="/x"><span id="hedef">x</span></a>'],
    ['<button type="button"><span id="hedef">x</span></button>'],
    ['<input id="hedef" />'],
    ['<select id="hedef"></select>'],
    ['<textarea id="hedef"></textarea>'],
    ['<label><span id="hedef">x</span></label>'],
    ['<details><summary id="hedef">x</summary></details>'],
    ['<div role="button"><i id="hedef"></i></div>'],
    ['<div role="tab" id="hedef"></div>'],
    ['<div role="switch" id="hedef"></div>'],
    ['<div tabindex="0"><i id="hedef"></i></div>'],
    ['<div onclick="void 0"><i id="hedef"></i></div>'],
    ['<canvas id="hedef"></canvas>'],
    ['<svg><g role="button"><circle id="hedef" r="4"></circle></g></svg>'],
  ])("etkileşimli öğe ya da atası varsa ölü değildir: %s", (ic) => {
    const { bolge, hedef } = kur(`<section data-hm="hero">${ic}</section>`);
    expect(oluTiklama(hedef, bolge)).toBe(false);
  });

  it("bölge öğesinin kendisi etkileşimliyse ölü değildir", () => {
    const { bolge, hedef } = kur('<a href="/e" data-hm="event-card"><img id="hedef" alt="" /></a>');
    expect(oluTiklama(hedef, bolge)).toBe(false);
  });

  it("bölgenin dışındaki atalar (ör. tabindex'li sayfa kabı) dikkate alınmaz", () => {
    const { bolge, hedef } = kur('<div tabindex="-1"><section data-hm="faq"><p id="hedef">x</p></section></div>');
    expect(oluTiklama(hedef, bolge)).toBe(true);
  });

  it("öfke bayrağı ölü tıklamadan önce gelir", () => {
    expect(tiklamaBayragi(true, true)).toBe("rage");
    expect(tiklamaBayragi(true, false)).toBe("rage");
    expect(tiklamaBayragi(false, true)).toBe("dead");
    expect(tiklamaBayragi(false, false)).toBeUndefined();
  });
});
