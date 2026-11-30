import { after } from "next/server";
import { createHizSiniri } from "@/features/olcum/hiz-siniri";
import { olcumGovdesi } from "@/features/olcum/sema";
import { temizYol } from "@/features/olcum/yol";
import { clientIp } from "@/lib/client-ip";
import { getCore } from "@/lib/core/client";
import { env } from "@/lib/env";

/**
 * Anonim ziyaret/ilgi ölçümü ucu: tarayıcıdan gelen olayları doğrular ve çekirdeğe sunucudan iletir.
 * Yanıt çekirdeği beklemez (`after`); çekirdek hatası kullanıcıya yansımaz.
 */
export const dynamic = "force-dynamic";

const AZAMI_GOVDE_BAYT = 8 * 1024;
const sinir = createHizSiniri({ limit: 120, pencereMs: 60_000 });

const bos = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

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
  const govde = {
    ...sonuc.data,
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

  return bos(204);
}
