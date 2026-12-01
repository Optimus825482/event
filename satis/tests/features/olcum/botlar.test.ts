import { describe, expect, it } from "vitest";
import { isaretleriBirlestir, onYuklemeMi, sunucuIsaretleri, uaBassizMi, uaBotMu } from "@/features/olcum/botlar";

const GERCEK_TARAYICILAR = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.26.89 (iPhone15,2; iOS 17_6; tr_TR; tr; scale=3.00; 1179x2556; 650923811)",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21G80 [FBAN/FBIOS;FBAV/480.0.0.38.107;FBBV/640123456;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBID/phone;FBLC/tr_TR;FBOP/5]",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0",
  "Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 8 Build/TP1A.220624.014) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 YaBrowser/24.10.0.0 Safari/537.36",
  "Mozilla/5.0 (iPad; CPU OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
];

const BOTLAR = [
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
  "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
  "Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)",
  "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)",
  "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
  "Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)",
  "Mozilla/5.0 (compatible; MJ12bot/v1.4.8; http://mj12bot.com/)",
  "Mediapartners-Google",
  "Screaming Frog SEO Spider/20.2",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)",
  "CCBot/2.0 (https://commoncrawl.org/faq/)",
  "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "WhatsApp/2.23.20.0 A",
  "TelegramBot (like TwitterBot)",
  "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  "Twitterbot/1.0",
  "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
  "Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5",
  "Mozilla/5.0 (compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)",
  "Pingdom.com_bot_version_1.4_(http://www.pingdom.com/)",
  "Mozilla/5.0 (compatible; StatusCake)",
  "Site24x7",
  "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse",
  "curl/8.5.0",
  "Wget/1.21.4",
  "python-requests/2.32.3",
  "Python-urllib/3.12",
  "axios/1.7.7",
  "node-fetch/1.0 (+https://github.com/bitinn/node-fetch)",
  "Go-http-client/2.0",
  "okhttp/4.12.0",
  "Java/17.0.9",
  "PostmanRuntime/7.42.0",
  "Scrapy/2.11.2 (+https://scrapy.org)",
  "SomeUnknownCrawler/1.0",
  "acme-site-monitor",
  "",
];

describe("User-Agent sınıflandırması", () => {
  it.each(GERCEK_TARAYICILAR)("gerçek tarayıcı bot sayılmaz: %s", (ua) => {
    expect(uaBotMu(ua)).toBe(false);
    expect(uaBassizMi(ua)).toBe(false);
  });

  it.each(BOTLAR)("bot/araç tanınır: %s", (ua) => {
    expect(uaBotMu(ua)).toBe(true);
  });

  it("eksik User-Agent bot sayılır", () => {
    expect(uaBotMu(null)).toBe(true);
    expect(uaBotMu(undefined)).toBe(true);
    expect(uaBotMu("   ")).toBe(true);
  });

  it.each([
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Cypress/13.6.0 Chrome/118.0.5993.159 Electron/27.1.3 Safari/537.36",
    "Mozilla/5.0 (linux) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/24.0.0",
  ])("başsız/otomasyon tarayıcısı tanınır: %s", (ua) => {
    expect(uaBassizMi(ua)).toBe(true);
  });

  it("başsız tarayıcı tek başına ua_bot sayılmaz; eksik UA başsız sayılmaz", () => {
    const ua =
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36";
    expect(uaBotMu(ua)).toBe(false);
    expect(uaBassizMi(null)).toBe(false);
  });
});

describe("sunucu işaretleri", () => {
  const basliklar = (h: Record<string, string>) => new Headers(h);

  it("olağan tarayıcı isteğinde işaret yok", () => {
    expect(sunucuIsaretleri(basliklar({ "user-agent": GERCEK_TARAYICILAR[0] as string, "accept-language": "tr-TR,tr;q=0.9" }))).toEqual(
      [],
    );
  });

  it("bot UA, başsız UA ve eksik Accept-Language ayrı ayrı işaretlenir", () => {
    expect(sunucuIsaretleri(basliklar({ "user-agent": "curl/8.5.0" }))).toEqual(["ua_bot", "no_accept_language"]);
    expect(
      sunucuIsaretleri(
        basliklar({ "user-agent": "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0.0.0", "accept-language": "en" }),
      ),
    ).toEqual(["headless"]);
    expect(sunucuIsaretleri(basliklar({}))).toEqual(["ua_bot", "no_accept_language"]);
    expect(sunucuIsaretleri(basliklar({ "user-agent": GERCEK_TARAYICILAR[1] as string, "accept-language": " " }))).toEqual([
      "no_accept_language",
    ]);
  });

  it("istemci ve sunucu işaretleri tekrarsız, sözleşme sırasında birleşir", () => {
    expect(isaretleriBirlestir(["webdriver", "no_languages"], ["headless", "ua_bot", "webdriver"])).toEqual([
      "ua_bot",
      "headless",
      "webdriver",
      "no_languages",
    ]);
    expect(isaretleriBirlestir(undefined, [])).toEqual([]);
    expect(
      isaretleriBirlestir(
        ["ua_bot", "headless", "webdriver", "no_accept_language", "zero_viewport", "no_languages"],
        ["ua_bot", "headless", "webdriver", "no_accept_language", "zero_viewport", "no_languages"],
      ).length,
    ).toBeLessThanOrEqual(8);
  });

  it("ön yükleme/ön işleme istekleri tanınır", () => {
    expect(onYuklemeMi(basliklar({ "sec-purpose": "prefetch" }))).toBe(true);
    expect(onYuklemeMi(basliklar({ "sec-purpose": "prefetch;prerender" }))).toBe(true);
    expect(onYuklemeMi(basliklar({ "Sec-Purpose": "Prerender" }))).toBe(true);
    expect(onYuklemeMi(basliklar({ purpose: "prefetch" }))).toBe(true);
    expect(onYuklemeMi(basliklar({}))).toBe(false);
    expect(onYuklemeMi(basliklar({ "sec-purpose": "navigate" }))).toBe(false);
  });
});
