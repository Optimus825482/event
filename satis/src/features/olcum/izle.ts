import {
  AZAMI_BOLGE_TIKLAMA,
  BOLGE_SECICI,
  bolgeAdi,
  createOfkeSayaci,
  goreliKonum,
  oluTiklama,
  tiklamaBayragi,
  type OfkeSayaci,
} from "./bolge";
import { okuCihaz } from "./cihaz";
import { ayniOzet, createEtkilesim, kaydirmaYuzdesi, type Etkilesim, type IlgiOzeti } from "./etkilesim";
import { createKuyruk, tarayiciGonder, type Kuyruk } from "./gonder";
import { tarayicidaOlcumYapilir, tarayiciIsaretleri } from "./karar";
import { oturumKimligi, uretKimlik, ziyaretciKimligi } from "./kimlik";
import { createMasaIncelemeleri, secimFarki, type IncelemeKaynagi, type MasaIncelemeleri } from "./masa";
import {
  etkinlikKimligi,
  sayfaOlayi,
  temizYol,
  UUID_KALIBI,
  yonlendirenAlan,
  type MasaOlayi,
  type Olay,
} from "./yol";

/**
 * Tarayıcı tarafı ölçüm girişi. Sunucuda ve "Do Not Track"/GPC açıkken hiçbir şey yapmaz; otomasyon
 * susturulmaz, `signals` ile işaretlenir. Hiçbir çağrı hata fırlatmaz.
 */
export type IlgiOlayi = "plan_open" | "seat_select" | "checkout_start" | "purchase";

const SECIM_ANAHTARI = "mr_olcum_secim";
/** Aynı yol bu süre içinde yeniden bildirilirse (React Strict Mode çift etkisi) ikinci sayfa görüntüleme açılmaz. */
export const AYNI_SAYFA_PENCERESI_MS = 2000;
/** Kaydırma konumu en sık bu aralıkla ölçülür (ölçüm yerleşim hesabı tetikleyebilir). */
const KAYDIRMA_OLCUM_ARALIGI_MS = 250;

/** Geçerli sayfa görüntüleme: kimliği sonraki bütün olaylara `pageviewId` olarak eklenir. */
type Sayfa = {
  id: string;
  path: string;
  etkilesim: Etkilesim;
  sonOzet: IlgiOzeti | null;
  ofke: OfkeSayaci;
  tiklama: number;
  sonKaydirma: number;
};

let kuyruk: Kuyruk | null | undefined;
let sayfa: Sayfa | null = null;
let sonSayfa: { path: string; t: number } | null = null;
let onIslemeBekliyor = false;
let masalar: MasaIncelemeleri | null = null;
const secimGonderilen = new Set<string>();

const gorunurMu = (): boolean => document.visibilityState === "visible";

function govdeOlustur(olaylar: Olay[]): string {
  const signals = tarayiciIsaretleri();
  return JSON.stringify({
    visitorId: ziyaretciKimligi(),
    // Her gönderim oturumun son hareket anını da tazeler (30 dk hareketsizlik kuralı).
    sessionId: oturumKimligi(),
    device: okuCihaz(),
    referrerHost: yonlendirenAlan(document.referrer, window.location.hostname),
    ...(signals.length > 0 ? { signals } : {}),
    events: olaylar,
  });
}

function kaydirmayiOlc(): void {
  if (!sayfa) return;
  const kok = document.documentElement;
  sayfa.etkilesim.kaydir(
    kaydirmaYuzdesi({
      scrollY: window.scrollY,
      gorunumYuksekligi: window.innerHeight,
      belgeYuksekligi: Math.max(kok.scrollHeight, document.body?.scrollHeight ?? 0),
    }),
  );
}

/** Geçerli sayfanın ilgi özetini (`page_engage`) kuyruğa alır; değişmediyse ya da boşsa atlar. */
function ilgiGonder(hedef: Kuyruk): void {
  if (!sayfa) return;
  kaydirmayiOlc();
  const ozet = sayfa.etkilesim.ozet(Date.now());
  if (ozet.engagedMs === 0 && !ozet.interacted) return;
  if (ayniOzet(sayfa.sonOzet, ozet)) return;
  sayfa.sonOzet = ozet;
  hedef.ekle({ kind: "page_engage", path: sayfa.path, pageviewId: sayfa.id, ...ozet });
}

/** Sayfa gizlenirken/kapanırken: açık masa incelemeleri ve ilgi özeti beacon ile gönderilir. */
function kapanis(hedef: Kuyruk): void {
  try {
    masalar?.hepsiniBitir();
    ilgiGonder(hedef);
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
  hedef.bosalt();
}

function etkilesimIsaretle(): void {
  sayfa?.etkilesim.dokun();
}

function kaydirildi(): void {
  if (!sayfa) return;
  sayfa.etkilesim.dokun();
  const an = Date.now();
  if (an - sayfa.sonKaydirma < KAYDIRMA_OLCUM_ARALIGI_MS) return;
  sayfa.sonKaydirma = an;
  kaydirmayiOlc();
}

/** Tek, devredilmiş tıklama dinleyicisi: en yakın `[data-hm]` bölgesi yoksa hiçbir şey yapmaz. */
function tiklandi(olay: MouseEvent): void {
  try {
    const hedef = olay.target;
    if (!(hedef instanceof Element)) return;
    const bolgeOgesi = hedef.closest(BOLGE_SECICI);
    if (!bolgeOgesi) return;
    const zone = bolgeAdi(bolgeOgesi.getAttribute("data-hm"));
    if (!zone) return;
    const gecerli = guncelSayfa();
    if (!gecerli || gecerli.tiklama >= AZAMI_BOLGE_TIKLAMA) return;
    gecerli.tiklama += 1;

    // Klavyeyle tetiklenen tıklamada işaretçi konumu yoktur: tıklanan öğenin merkezi alınır.
    let { clientX, clientY } = olay;
    if (olay.detail === 0 && clientX === 0 && clientY === 0) {
      const k = hedef.getBoundingClientRect();
      clientX = k.left + k.width / 2;
      clientY = k.top + k.height / 2;
    }
    const { x, y } = goreliKonum(bolgeOgesi.getBoundingClientRect(), clientX, clientY);
    const flag = tiklamaBayragi(gecerli.ofke.tikla(clientX, clientY, Date.now()), oluTiklama(hedef, bolgeOgesi));
    const eventId = etkinlikKimligi(gecerli.path);
    ekle({
      kind: "zone_click",
      path: gecerli.path,
      ...(eventId ? { eventId } : {}),
      zone,
      x,
      y,
      ...(flag ? { flag } : {}),
    });
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}

function dinleyicileriKur(hedef: Kuyruk): void {
  const edilgen = { passive: true } as const;
  document.addEventListener("visibilitychange", () => {
    const gorunur = gorunurMu();
    sayfa?.etkilesim.gorunurluk(gorunur, Date.now());
    if (!gorunur) kapanis(hedef);
  });
  window.addEventListener("pagehide", () => {
    sayfa?.etkilesim.gorunurluk(false, Date.now());
    kapanis(hedef);
  });
  // Geri/ileri önbelleğinden (bfcache) dönen sayfa yeni bir sayfa görüntülemedir.
  window.addEventListener("pageshow", (olay) => {
    if (olay.persisted) sayfaBaslat(window.location.pathname, true);
  });
  window.addEventListener("scroll", kaydirildi, edilgen);
  for (const tur of ["pointerdown", "keydown", "touchstart"] as const) {
    document.addEventListener(tur, etkilesimIsaretle, { passive: true, capture: true });
  }
  document.addEventListener("click", tiklandi, { passive: true, capture: true });
}

function kuyrukAl(): Kuyruk | null {
  if (kuyruk !== undefined) return kuyruk;
  if (!tarayicidaOlcumYapilir()) {
    // Sunucuda karar önbelleklenmez; tarayıcıda tercih sayfa ömrü boyunca sabittir.
    if (typeof window !== "undefined") kuyruk = null;
    return null;
  }
  const yeni = createKuyruk({
    gonder: (olaylar) => tarayiciGonder(govdeOlustur(olaylar)),
    simdi: () => Date.now(),
    zamanla: (fn, ms) => window.setTimeout(fn, ms),
    iptal: (tutamac) => window.clearTimeout(tutamac as number),
  });
  kuyruk = yeni;
  masalar = createMasaIncelemeleri({
    simdi: () => Date.now(),
    bildir: (eventId, tableId, engagedMs) => masaIzle("table_view", eventId, tableId, { engagedMs }),
  });
  dinleyicileriKur(yeni);
  return yeni;
}

/** Yeni sayfa görüntüleme açar: öncekinin ilgi özetini gönderir, yeni `pageviewId` üretir. */
function sayfaBaslat(pathname: string, zorla: boolean): void {
  const hedef = kuyrukAl();
  if (!hedef) return;
  // Ön işlenen (prerender) sayfa kullanıcıya gösterilene kadar görüntüleme sayılmaz.
  if ((document as Document & { prerendering?: boolean }).prerendering === true) {
    if (!onIslemeBekliyor) {
      onIslemeBekliyor = true;
      document.addEventListener(
        "prerenderingchange",
        () => {
          onIslemeBekliyor = false;
          sayfaIzle(window.location.pathname);
        },
        { once: true },
      );
    }
    return;
  }
  const olay = sayfaOlayi(pathname);
  const an = Date.now();
  if (!zorla && sonSayfa && sonSayfa.path === olay.path && an - sonSayfa.t < AYNI_SAYFA_PENCERESI_MS) return;
  ilgiGonder(hedef);
  sonSayfa = { path: olay.path, t: an };
  const id = uretKimlik();
  sayfa = {
    id,
    path: olay.path,
    etkilesim: createEtkilesim(an, gorunurMu()),
    sonOzet: null,
    ofke: createOfkeSayaci(),
    tiklama: 0,
    sonKaydirma: 0,
  };
  hedef.ekle({ ...olay, id, pageviewId: id });
}

/**
 * Geçerli sayfa görüntüleme. Alt bileşenlerin etkileri rota izleyicisinden önce çalışabildiği için
 * adres değişmiş ama görüntüleme henüz açılmamışsa burada açılır (izleyicinin sonraki çağrısı tekrar saymaz).
 */
function guncelSayfa(): Sayfa | null {
  if (!sayfa || sayfa.path !== temizYol(window.location.pathname)) sayfaBaslat(window.location.pathname, false);
  return sayfa;
}

/** Olaya istemci kimliği ve sayfa görüntüleme kimliği ekleyip kuyruğa alır. */
function ekle(olay: Olay): void {
  const hedef = kuyrukAl();
  if (!hedef) return;
  const gecerli = guncelSayfa();
  hedef.ekle({ ...olay, id: uretKimlik(), ...(gecerli ? { pageviewId: gecerli.id } : {}) });
}

/** `seat_select` etkinlik ve oturum başına en fazla bir kez gönderilir. */
function secimIlkMi(eventId: string): boolean {
  if (secimGonderilen.has(eventId)) return false;
  secimGonderilen.add(eventId);
  try {
    const anahtar = `${SECIM_ANAHTARI}:${eventId}`;
    if (window.sessionStorage.getItem(anahtar)) return false;
    window.sessionStorage.setItem(anahtar, "1");
  } catch {
    // Depolama yoksa sayfa ömrü boyunca bellekteki küme yeterlidir.
  }
  return true;
}

/** Rota değişiminde sayfa olayını kuyruğa alır ve yeni sayfa görüntülemeyi başlatır. */
export function sayfaIzle(pathname: string): void {
  try {
    sayfaBaslat(pathname, false);
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}

/** İlgi olayı: salon planı açıldı, koltuk seçildi, ödeme akışı başladı, satın alma görüldü. */
export function izle(kind: IlgiOlayi, eventId: string): void {
  try {
    if (!kuyrukAl()) return;
    const id = eventId.toLowerCase();
    if (!UUID_KALIBI.test(id)) return;
    if (kind === "seat_select" && !secimIlkMi(id)) return;
    ekle({ kind, eventId: id, path: temizYol(window.location.pathname) });
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}

/**
 * Masa düzeyi ilgi olayı; her gerçek etkileşimde gönderilir. `table_view` çoğunlukla `masaIncelemeBaslat`
 * üzerinden (süre ve gürültü sınırıyla) gelir; doğrudan çağrı sınırlanmaz.
 */
export function masaIzle(kind: MasaOlayi, eventId: string, tableId: string, extra?: { engagedMs?: number }): void {
  try {
    if (!kuyrukAl()) return;
    const etkinlik = eventId.toLowerCase();
    const masa = tableId.toLowerCase();
    if (!UUID_KALIBI.test(etkinlik) || !UUID_KALIBI.test(masa)) return;
    const engagedMs = extra?.engagedMs;
    ekle({
      kind,
      eventId: etkinlik,
      path: temizYol(window.location.pathname),
      tableId: masa,
      ...(kind === "table_view" && engagedMs !== undefined && Number.isFinite(engagedMs)
        ? { engagedMs: Math.max(0, Math.round(engagedMs)) }
        : {}),
    });
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}

/**
 * Masa incelemesi başlatır (planda üzerinde/odakta kalma ya da ayrıntı penceresi). Dönen işlev incelemeyi
 * bitirir; yeterince sürdüyse (hover ≥300 ms) süresiyle birlikte tek `table_view` gönderilir, masa başına
 * 10 sn'de en çok bir kez. React etkisinin temizleme işlevi olarak kullanılabilir.
 */
export function masaIncelemeBaslat(eventId: string, tableId: string, kaynak: IncelemeKaynagi): () => void {
  try {
    if (!kuyrukAl() || !masalar) return () => undefined;
    const bitir = masalar.baslat(eventId, tableId, kaynak);
    return () => {
      try {
        bitir();
      } catch {
        // Ölçüm hatası kullanıcıya yansımaz.
      }
    };
  } catch {
    return () => undefined;
  }
}

/** Seçili masa kümesi değişince fark kadar `table_select` / `table_deselect` gönderir. */
export function masaSecimEsitle(eventId: string, onceki: ReadonlySet<string>, simdiki: ReadonlySet<string>): void {
  const { eklenen, cikan } = secimFarki(onceki, simdiki);
  for (const tableId of cikan) masaIzle("table_deselect", eventId, tableId);
  for (const tableId of eklenen) masaIzle("table_select", eventId, tableId);
}
