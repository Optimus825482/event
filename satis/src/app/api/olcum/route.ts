import { after } from "next/server";
import { isaretleriBirlestir, onYuklemeMi, sunucuIsaretleri } from "@/features/olcum/botlar";
import { createHizSiniri } from "@/features/olcum/hiz-siniri";
import { KIMLIK_KALIBI } from "@/features/olcum/kimlik";
import { olcumGovdesi } from "@/features/olcum/sema";
import { temizYol } from "@/features/olcum/yol";
import { clientIp } from "@/lib/client-ip";
import { getCore } from "@/lib/core/client";
import { env } from "@/lib/env";

/**
 * Anonim ziyaret/ilgi ölçümü ucu: tarayıcıdan gelen olayları doğrular ve çekirdeğe sunucudan iletir.
 * Yanıt çekirdeği beklemez (`after`); çekirdek hatası kullanıcıya yansımaz.
 *
 * Kalıcı ziyaretçi kimliği birinci taraf, HttpOnly `mr_z` çerezidir: varsa gövdedeki kimliğin yerine geçer,
 * yoksa gövdedeki kimlik benimsenip çereze yazılır. Bot şüphesi istek başlıklarından işaretlenir;
 * User-Agent değeri iletilmez ve saklanmaz.
 */
export const dynamic = "force-dynamic";

/** 20 olay × (yol + kimlikler) en kötü durumda ~10 KB tutar. */
const AZAMI_GOVDE_BAYT = 16 * 1024;
const ZIYARETCI_CEREZI = "mr_z";
/** 13 ay (395 gün); sonraki ziyaretlerde yenilenmez. */
const ZIYARETCI_CEREZ_OMRU_SN = 395 * 24 * 60 * 60;
const sinir = createHizSiniri({ limit: 120, pencereMs: 60_000 });

const bos = (status: number, ek?: Record<string, string>) =>
  new Response(null, { status, headers: { "cache-control": "no-store", ...ek } });

/** `Cookie` başlığından geçerli ziyaretçi kimliği; yoksa ya da kalıba uymuyorsa `null`. */
function cerezKimligi(request: Request): string | null {
  const baslik = request.headers.get("cookie");
  if (!baslik) return null;
  for (const parca of baslik.split(";")) {
    const esit = parca.indexOf("=");
    if (esit === -1 || parca.slice(0, esit).trim() !== ZIYARETCI_CEREZI) continue;
    const deger = parca.slice(esit + 1).trim();
    if (KIMLIK_KALIBI.test(deger)) return deger;
  }
  return null;
}

/** İstek tarayıcıdan https ile mi geldi? (`Origin` tarayıcının gerçek şemasını taşır; vekil arkasında da doğrudur.) */
function httpsMi(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin !== null) return origin.startsWith("https://");
  const iletilen = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (iletilen) return iletilen === "https";
  return request.url.startsWith("https://");
}

function ziyaretciCerezi(kimlik: string, guvenli: boolean): string {
  return [
    `${ZIYARETCI_CEREZI}=${kimlik}`,
    "Path=/",
    `Max-Age=${ZIYARETCI_CEREZ_OMRU_SN}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(guvenli ? ["Secure"] : []),
  ].join("; ");
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/**
 * Yalnızca kendi sayfalarımızdan gelen istek kabul edilir. Tarayıcı `Sec-Fetch-Site` gönderiyorsa
 * `same-origin` olmalı; `Origin` varsa sitemizin (ya da isteğin geldiği sunucunun) adresiyle eşleşmeli.
 * İkisi de yoksa istek tarayıcıdan gelmiyordur ve reddedilir.
 */
function ayniKoken(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (fetchSite === null && origin === null) return false;
  if (fetchSite !== null && fetchSite !== "same-origin") return false;
  if (origin !== null) {
    const host = hostOf(origin);
    if (host === null) return false;
    return host === hostOf(env.SITE_URL) || host === request.headers.get("host");
  }
  return true;
}

/** Gövdeyi sınırı aşmadan okur; aşarsa `null`. */
async function sinirliOku(request: Request): Promise<string | null> {
  const bildirilen = Number(request.headers.get("content-length"));
  if (Number.isFinite(bildirilen) && bildirilen > AZAMI_GOVDE_BAYT) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    toplam += value.byteLength;
    if (toplam > AZAMI_GOVDE_BAYT) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parcalar.push(value);
  }
  const hepsi = new Uint8Array(toplam);
  let konum = 0;
  for (const parca of parcalar) {
    hepsi.set(parca, konum);
    konum += parca.byteLength;
  }
  return new TextDecoder().decode(hepsi);
}

export async function POST(request: Request): Promise<Response> {
  if (!ayniKoken(request)) return bos(403);
  // Ön yükleme/ön işleme istekleri gerçek ziyaret değildir: kabul edilmiş gibi yanıtlanır, hiçbir şey iletilmez.
  if (onYuklemeMi(request.headers)) return bos(204);

  const ip = clientIp(request.headers, env.TRUSTED_IP_HEADER);
  if (!sinir.izinVer(ip ?? "bilinmeyen", Date.now())) return bos(429);

  let metin: string | null;
  try {
    metin = await sinirliOku(request);
  } catch {
    return bos(400);
  }
  if (metin === null) return bos(413);

  let ham: unknown;
  try {
    ham = JSON.parse(metin);
  } catch {
    return bos(400);
  }
  const sonuc = olcumGovdesi.safeParse(ham);
  if (!sonuc.success) return bos(400);

  const kendiAlani = new URL(env.SITE_URL).hostname.toLowerCase();
  const cerezdeki = cerezKimligi(request);
  const signals = isaretleriBirlestir(sonuc.data.signals, sunucuIsaretleri(request.headers));
  const { signals: _istemciIsaretleri, ...veri } = sonuc.data;
  void _istemciIsaretleri;
  const govde = {
    ...veri,
    visitorId: cerezdeki ?? veri.visitorId,
    ...(signals.length > 0 ? { signals } : {}),
    referrerHost: sonuc.data.referrerHost === kendiAlani ? null : sonuc.data.referrerHost,
    // Tarayıcı zaten maskeler; sipariş belirteci çekirdeğe hiçbir koşulda gitmesin diye burada da uygulanır.
    events: sonuc.data.events.map((olay) => ({ ...olay, path: temizYol(olay.path) })),
  };

  after(async () => {
    try {
      await getCore().sendAnalytics(govde, { clientIp: ip });
    } catch {
      // Çekirdek ulaşılamaz/ucu henüz yok: ölçüm sessizce düşer.
    }
  });

  // Çerez yalnız ilk kez yazılır (yenilenmez); gövdedeki kimlik benimsenir ki eski yerel kimlikler sürsün.
  if (cerezdeki !== null) return bos(204);
  return bos(204, { "set-cookie": ziyaretciCerezi(veri.visitorId, httpsMi(request)) });
}
