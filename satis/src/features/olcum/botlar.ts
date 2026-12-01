import { AZAMI_ISARET, BOT_ISARETLERI, type BotIsareti } from "./yol";

/**
 * İstek başlıklarından bot şüphesi işaretleri. User-Agent yalnızca burada, bellekte sınıflandırılır;
 * kendisi hiçbir yere iletilmez ya da saklanmaz. Bağımlılık yok: kalıp listesi elle tutulur.
 */

/** Kendini tanıtan tarayıcılar, önizleme alıcıları ve izleyiciler için genel sözcükler ("CUBOT" telefonları hariç). */
const GENEL_BOT = /(?<!cu)bot(?![a-z])|crawl|spider|slurp|scrape|preview|monitor/i;

/** Genel sözcükleri taşımayan, adıyla bilinen istemciler. */
const ADLI_BOT = new RegExp(
  [
    // Arama motorları ve SEO araçları
    "Mediapartners-Google",
    "APIs-Google",
    "Google-InspectionTool",
    "Google-Extended",
    "GoogleOther",
    "Google-Site-Verification",
    "Google-Read-Aloud",
    "FeedFetcher",
    "Storebot-Google",
    "Yandex(?:Images|Metrika|Accessibility|Favicons|Video)",
    "ia_archiver",
    "Screaming Frog",
    "Exabot",
    "Qwantify",
    "SiteAuditBot",
    "Nutch",
    "HTTrack",
    "W3C_Validator",
    "W3C-checklink",
    // Yapay zekâ tarayıcıları
    "anthropic-ai",
    "Claude-Web",
    "Claude-User",
    "Claude-SearchBot",
    "ChatGPT-User",
    "OAI-SearchBot",
    "cohere-ai",
    "cohere-training-data-crawler",
    "Perplexity-User",
    "meta-externalagent",
    "meta-externalfetcher",
    "Google-CloudVertexBot",
    "YouBot",
    "Diffbot",
    "AI2Bot",
    "Timpibot",
    "ImagesiftBot",
    "omgili",
    // Bağlantı önizleme alıcıları
    "facebookexternalhit",
    "facebookcatalog",
    "WhatsApp/",
    "Slack-ImgProxy",
    "SkypeUriPreview",
    "vkShare",
    "Embedly",
    "Iframely",
    "redditbot",
    "Pinterest/0\\.",
    "Snap URL Preview",
    "Mastodon",
    "BitlyBot",
    "Quora Link Preview",
    // Erişilebilirlik/çalışma süresi izleyicileri ve başarım araçları
    "Pingdom",
    "UptimeRobot",
    "StatusCake",
    "Site24x7",
    "Better ?Uptime",
    "BetterStack",
    "DatadogSynthetics",
    "NewRelicPinger",
    "Nagios",
    "Zabbix",
    "check_http",
    "Uptime-Kuma",
    "GTmetrix",
    "Chrome-Lighthouse",
    "Google Page Speed",
    "PageSpeed",
    "PTST",
    "Checkly",
    "HetrixTools",
    "Cloudflare-Healthchecks",
    "Cloudflare-Traffic-Manager",
    // HTTP kitaplıkları ve komut satırı araçları
    "curl/",
    "Wget",
    "python-requests",
    "python-urllib",
    "python-httpx",
    "aiohttp",
    "httpx",
    "axios",
    "node-fetch",
    "undici",
    "\\bgot \\(",
    "Go-http-client",
    "okhttp",
    "Java/",
    "Apache-HttpClient",
    "libwww-perl",
    "LWP::",
    "Guzzle",
    "\\bRuby\\b",
    "Faraday",
    "PostmanRuntime",
    "insomnia",
    "HTTPie",
    "Scrapy",
    "restsharp",
    "Dart/",
    "\\bPHP/",
    "WinHttp",
    "libcurl",
  ].join("|"),
  "i",
);

/** Başsız/otomasyon tarayıcılarının kendini ele veren sözcükleri. */
const BASSIZ =
  /HeadlessChrome|Headless|PhantomJS|SlimerJS|Puppeteer|Playwright|Cypress|Selenium|WebDriver|jsdom|Nightmare|Splash|Electron|Zombie\.js/i;

/** User-Agent kendini bot/araç olarak tanıtıyor mu? Boş ya da eksik değer de bot sayılır. */
export function uaBotMu(ua: string | null | undefined): boolean {
  const deger = ua?.trim() ?? "";
  if (deger === "") return true;
  return GENEL_BOT.test(deger) || ADLI_BOT.test(deger);
}

export function uaBassizMi(ua: string | null | undefined): boolean {
  return ua ? BASSIZ.test(ua) : false;
}

/** İsteğin başlıklarından sunucu tarafı işaretler: `ua_bot`, `headless`, `no_accept_language`. */
export function sunucuIsaretleri(headers: Headers): BotIsareti[] {
  const ua = headers.get("user-agent");
  const isaretler: BotIsareti[] = [];
  if (uaBotMu(ua)) isaretler.push("ua_bot");
  if (uaBassizMi(ua)) isaretler.push("headless");
  if (!headers.get("accept-language")?.trim()) isaretler.push("no_accept_language");
  return isaretler;
}

/** İstemci ve sunucu işaretlerini birleştirir: tekrarsız, sözleşme sırasında, en çok 8. */
export function isaretleriBirlestir(...listeler: (readonly BotIsareti[] | undefined)[]): BotIsareti[] {
  const hepsi = new Set<BotIsareti>();
  for (const liste of listeler) for (const isaret of liste ?? []) hepsi.add(isaret);
  return BOT_ISARETLERI.filter((isaret) => hepsi.has(isaret)).slice(0, AZAMI_ISARET);
}

/** Tarayıcının ön yükleme/ön işleme (prefetch, prerender) isteği mi? Bunlar gerçek ziyaret sayılmaz. */
export function onYuklemeMi(headers: Headers): boolean {
  const amac = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""}`.toLowerCase();
  return amac.includes("prefetch") || amac.includes("prerender");
}
