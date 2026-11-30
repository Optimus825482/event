/**
 * Anonim ölçüm kimlikleri: rastgele üretilir, kişisel bilgi taşımaz.
 * Ziyaretçi kimliği `localStorage`'da, oturum kimliği `sessionStorage`'da tutulur.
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
export const oturumKimligi = (): string => kimlikOku(() => window.sessionStorage, OTURUM_ANAHTARI);
