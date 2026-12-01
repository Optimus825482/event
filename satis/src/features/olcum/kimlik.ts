/**
 * Anonim ölçüm kimlikleri: rastgele üretilir, kişisel bilgi taşımaz.
 * Ziyaretçi kimliği ve oturum kaydı `localStorage`'da tutulur; oturum 30 dakika hareketsizlikte yenilenir
 * ve bütün sekmelerce paylaşılır. Kalıcı ziyaretçi kimliği ayrıca `/api/olcum` rotasının HttpOnly çerezidir.
 */
export const KIMLIK_KALIBI = /^[A-Za-z0-9_-]{16,64}$/;
export const ZIYARETCI_ANAHTARI = "mr_ziyaretci";
export const OTURUM_ANAHTARI = "mr_oturum";

type Depo = Pick<Storage, "getItem" | "setItem">;

/** 16 rastgele bayt → 22 karakterlik base64url. */
export function uretKimlik(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Depolama erişilemediğinde (gizli mod, engelli çerez/depolama) sayfa ömrü boyunca kullanılan kimlikler. */
const bellek = new Map<string, string>();

/**
 * Depodaki kimliği okur; yoksa ya da bozuksa yenisini üretip yazar. `depoAl` atabilir
 * (depolama erişimi engellenmişse erişimin kendisi hata verir); o durumda kimlik bellekte kalır.
 */
export function kimlikOku(depoAl: () => Depo, anahtar: string): string {
  const gecici = bellek.get(anahtar);
  if (gecici) return gecici;
  try {
    const depo = depoAl();
    const mevcut = depo.getItem(anahtar);
    if (mevcut && KIMLIK_KALIBI.test(mevcut)) return mevcut;
    const yeni = uretKimlik();
    depo.setItem(anahtar, yeni);
    return yeni;
  } catch {
    const yeni = uretKimlik();
    bellek.set(anahtar, yeni);
    return yeni;
  }
}

export const ziyaretciKimligi = (): string => kimlikOku(() => window.localStorage, ZIYARETCI_ANAHTARI);

/** Oturum bu kadar hareketsizlikten sonra yenilenir. */
export const OTURUM_SURESI_MS = 30 * 60 * 1000;

type OturumKaydi = { id: string; lastActivity: number };

function oturumCoz(ham: string | null): OturumKaydi | null {
  if (!ham) return null;
  try {
    const kayit = JSON.parse(ham) as Partial<OturumKaydi> | null;
    if (!kayit || typeof kayit.id !== "string" || !KIMLIK_KALIBI.test(kayit.id)) return null;
    if (typeof kayit.lastActivity !== "number" || !Number.isFinite(kayit.lastActivity)) return null;
    return { id: kayit.id, lastActivity: kayit.lastActivity };
  } catch {
    return null;
  }
}

/** Kayıt hâlâ geçerliyse kimliğini korur, değilse yenisini üretir; her durumda son hareket anı güncellenir. */
function oturumYenile(kayit: OturumKaydi | null, simdi: number): OturumKaydi {
  const gecen = kayit ? simdi - kayit.lastActivity : Number.POSITIVE_INFINITY;
  const gecerli = kayit !== null && gecen >= 0 && gecen < OTURUM_SURESI_MS;
  return { id: gecerli ? kayit.id : uretKimlik(), lastActivity: simdi };
}

/** Depolama erişilemediğinde sayfa ömrü boyunca kullanılan oturum kayıtları (aynı 30 dk kuralıyla). */
const bellekOturum = new Map<string, OturumKaydi>();

/**
 * 30 dakika hareketsizlik kurallı oturum kimliği: depodaki `{id, lastActivity}` kaydını okur, süresi
 * dolmuşsa yeniler ve son hareket anını yazar. Her gönderimde çağrılır; depolama engelliyse bellekte tutar.
 */
export function oturumOku(depoAl: () => Depo, simdi: number, anahtar: string = OTURUM_ANAHTARI): string {
  const gecici = bellekOturum.get(anahtar);
  if (gecici) {
    const yeni = oturumYenile(gecici, simdi);
    bellekOturum.set(anahtar, yeni);
    return yeni.id;
  }
  let okunan: OturumKaydi | null = null;
  try {
    const depo = depoAl();
    okunan = oturumCoz(depo.getItem(anahtar));
    const yeni = oturumYenile(okunan, simdi);
    depo.setItem(anahtar, JSON.stringify(yeni));
    return yeni.id;
  } catch {
    const yeni = oturumYenile(okunan, simdi);
    bellekOturum.set(anahtar, yeni);
    return yeni.id;
  }
}

export const oturumKimligi = (simdi: number = Date.now()): string => oturumOku(() => window.localStorage, simdi);
