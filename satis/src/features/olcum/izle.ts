import { okuCihaz } from "./cihaz";
import { createKuyruk, tarayiciGonder, type Kuyruk } from "./gonder";
import { tarayicidaOlcumYapilir } from "./karar";
import { oturumKimligi, ziyaretciKimligi } from "./kimlik";
import { sayfaOlayi, temizYol, UUID_KALIBI, yonlendirenAlan, type Olay } from "./yol";

/**
 * Tarayıcı tarafı ölçüm girişi. Sunucuda, "Do Not Track"/GPC açıkken ve otomasyonda hiçbir şey yapmaz;
 * hiçbir çağrı hata fırlatmaz.
 */
type IlgiOlayi = "plan_open" | "seat_select" | "checkout_start";

const SECIM_ANAHTARI = "mr_olcum_secim";

let kuyruk: Kuyruk | null | undefined;
const secimGonderilen = new Set<string>();

function govdeOlustur(olaylar: Olay[]): string {
  return JSON.stringify({
    visitorId: ziyaretciKimligi(),
    sessionId: oturumKimligi(),
    device: okuCihaz(),
    referrerHost: yonlendirenAlan(document.referrer, window.location.hostname),
    events: olaylar,
  });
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
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") yeni.bosalt();
  });
  window.addEventListener("pagehide", () => yeni.bosalt());
  kuyruk = yeni;
  return yeni;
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

/** Rota değişiminde sayfa olayını kuyruğa alır. */
export function sayfaIzle(pathname: string): void {
  try {
    kuyrukAl()?.ekle(sayfaOlayi(pathname));
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}

/** İlgi olayı: salon planı açıldı, koltuk seçildi, ödeme akışı başladı. */
export function izle(kind: IlgiOlayi, eventId: string): void {
  try {
    const hedef = kuyrukAl();
    if (!hedef) return;
    const id = eventId.toLowerCase();
    if (!UUID_KALIBI.test(id)) return;
    if (kind === "seat_select" && !secimIlkMi(id)) return;
    hedef.ekle({ kind, eventId: id, path: temizYol(window.location.pathname) });
  } catch {
    // Ölçüm hatası kullanıcıya yansımaz.
  }
}
