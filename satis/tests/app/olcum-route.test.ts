import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock, tasks } = vi.hoisted(() => {
  process.env.TRUSTED_IP_HEADER = "x-real-ip";
  return { fetchMock: vi.fn(), tasks: [] as Promise<unknown>[] };
});
vi.stubGlobal("fetch", fetchMock);
vi.mock("next/server", () => ({
  after: (fn: () => unknown) => {
    tasks.push(Promise.resolve().then(fn));
  },
}));

import { POST } from "@/app/api/olcum/route";

const ID = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const SITE = "http://localhost:3370";
const TABLO = "11111111-1111-4111-8111-111111111111";
const TARAYICI_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const govde = (ek: Record<string, unknown> = {}) => ({
  visitorId: "v".repeat(22),
  sessionId: "s".repeat(22),
  device: "mobile",
  referrerHost: "www.google.com",
  events: [
    { kind: "page_view", path: "/" },
    { kind: "event_view", eventId: ID, path: `/etkinlik/${ID}` },
  ],
  ...ek,
});

let ipSayaci = 0;
const istek = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request(`${SITE}/api/olcum`, {
      method: "POST",
      headers: {
        origin: SITE,
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
        "x-real-ip": `198.51.100.${++ipSayaci % 250}`,
        "user-agent": TARAYICI_UA,
        "accept-language": "tr-TR,tr;q=0.9",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const bitir = async () => {
  await Promise.all(tasks.splice(0));
};
const iletilen = () => JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify({ accepted: 2 }), { status: 202 })),
  );
});
afterEach(bitir);

describe("POST /api/olcum", () => {
  it("geçerli gövdeyi 204 ile kabul eder ve çekirdeğe sır ve IP ile iletir", async () => {
    const res = await istek(govde(), { "x-real-ip": "203.0.113.7" });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    await bitir();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://core.test/api/sales/v1/analytics");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer test-secret-test-secret-test-secret-0123");
    expect(headers["x-sales-client-ip"]).toBe("203.0.113.7");
    expect(headers["content-type"]).toBe("application/json");
    expect(iletilen()).toEqual(govde());
  });

  it("yanıt çekirdeği beklemez", async () => {
    let coz: (r: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => (coz = r)));
    const res = await istek(govde());
    expect(res.status).toBe(204);
    coz(new Response(null, { status: 202 }));
  });

  it("bilinmeyen alanları çekirdeğe taşımaz", async () => {
    await istek(govde({ userAgent: "x", events: [{ kind: "page_view", path: "/", email: "a@b.c" }] }));
    await bitir();
    expect(iletilen().userAgent).toBeUndefined();
    expect(iletilen().events).toEqual([{ kind: "page_view", path: "/" }]);
  });

  it("referrerHost kendi alan adımızsa null yapılır", async () => {
    await istek(govde({ referrerHost: "localhost" }));
    await bitir();
    expect(iletilen().referrerHost).toBeNull();
  });

  it("sipariş belirteci taşıyan yol sunucuda da maskelenir", async () => {
    await istek(govde({ events: [{ kind: "page_view", path: "/odeme/abc.def" }] }));
    await bitir();
    expect(iletilen().events).toEqual([{ kind: "page_view", path: "/odeme/:id" }]);
  });

  it.each([
    ["bozuk JSON", "{"],
    ["boş olay listesi", govde({ events: [] })],
    ["21 olay", govde({ events: Array.from({ length: 21 }, () => ({ kind: "page_view", path: "/" })) })],
    ["kısa kimlik", govde({ visitorId: "kisa" })],
    ["geçersiz kimlik karakteri", govde({ sessionId: "a".repeat(20) + "<>" })],
    ["bilinmeyen cihaz", govde({ device: "tv" })],
    ["bilinmeyen olay türü", govde({ events: [{ kind: "teleport", path: "/" }] })],
    ["eventId olmayan purchase", govde({ events: [{ kind: "purchase", path: "/bilet/:id" }] })],
    ["zone olmayan zone_click", govde({ events: [{ kind: "zone_click", path: "/", x: 1, y: 1 }] })],
    ["tableId olmayan table_select", govde({ events: [{ kind: "table_select", eventId: ID, path: "/" }] })],
    ["id taşıyan page_engage", govde({ events: [{ kind: "page_engage", path: "/", pageviewId: "p".repeat(22), id: "k".repeat(22) }] })],
    ["bilinmeyen bot işareti", govde({ signals: ["robot"] })],
    ["yinelenen bot işareti", govde({ signals: ["webdriver", "webdriver"] })],
    ["eventId olmayan ilgi olayı", govde({ events: [{ kind: "plan_open", path: "/" }] })],
    ["uuid olmayan eventId", govde({ events: [{ kind: "event_view", eventId: "1", path: "/" }] })],
    ["sorgu dizeli yol", govde({ events: [{ kind: "page_view", path: "/takvim?ay=1" }] })],
    ["/ ile başlamayan yol", govde({ events: [{ kind: "page_view", path: "takvim" }] })],
    ["uzun yol", govde({ events: [{ kind: "page_view", path: `/${"a".repeat(200)}` }] })],
    ["büyük harfli referrerHost", govde({ referrerHost: "Google.com" })],
    ["yol içeren referrerHost", govde({ referrerHost: "google.com/x" })],
    ["eksik referrerHost", { ...govde(), referrerHost: undefined }],
  ])("geçersiz gövde 400 ve gövdesiz: %s", async (_ad, body) => {
    const res = await istek(body);
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("");
    await bitir();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("16 KB üstü gövde reddedilir; 20 dolu olay sınırın altında kalır", async () => {
    const dolu = govde({
      events: Array.from({ length: 20 }, () => ({
        kind: "table_view",
        eventId: ID,
        path: `/etkinlik/${ID}/${"a".repeat(140)}`,
        id: "k".repeat(64),
        pageviewId: "p".repeat(64),
        tableId: TABLO,
        engagedMs: 3_600_000,
      })),
    });
    expect((await istek(dolu)).status).toBe(204);
    await bitir();
    fetchMock.mockClear();
    const res = await istek(govde({ dolgu: "x".repeat(17_000) }));
    expect(res.status).toBe(413);
    await bitir();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["yabancı origin", { origin: "https://kotu.example", "sec-fetch-site": "cross-site" }],
    ["same-site alt alan", { origin: "http://baska.localhost:3370", "sec-fetch-site": "same-site" }],
    ["origin yabancı, sec-fetch-site yok", { origin: "https://kotu.example" }],
    ["hiçbir köken bilgisi yok", {}],
    ["sec-fetch-site same-origin ama origin yabancı", { origin: "https://kotu.example", "sec-fetch-site": "same-origin" }],
  ] as [string, Record<string, string>][])("cross-origin 403: %s", async (_ad, headers) => {
    const res = await POST(
      new Request(`${SITE}/api/olcum`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(govde()),
      }),
    );
    expect(res.status).toBe(403);
    await bitir();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["404", () => Promise.resolve(new Response("yok", { status: 404 }))],
    ["500", () => Promise.resolve(new Response(JSON.stringify({ error: { code: "internal" } }), { status: 500 }))],
    ["ağ hatası", () => Promise.reject(new TypeError("fetch failed"))],
  ] as [string, () => Promise<Response>][])("çekirdek hatasında yine 204: %s", async (_ad, yanit) => {
    fetchMock.mockImplementationOnce(yanit);
    const res = await istek(govde());
    expect(res.status).toBe(204);
    await expect(bitir()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("v2 alanlarını (kimlikler, masa, bölge, ilgi) çekirdeğe olduğu gibi iletir", async () => {
    const K = "k".repeat(22);
    const P = "p".repeat(22);
    const events = [
      { kind: "page_view", path: "/", id: P, pageviewId: P },
      { kind: "page_engage", path: "/", pageviewId: P, engagedMs: 4200, scrollPct: 60, interacted: true },
      { kind: "zone_click", path: "/", id: K, pageviewId: P, zone: "hero-cta", x: 512, y: 40, flag: "dead" },
      { kind: "table_view", eventId: ID, path: `/etkinlik/${ID}/salon`, id: K, pageviewId: P, tableId: TABLO, engagedMs: 900 },
      { kind: "table_select", eventId: ID, path: `/etkinlik/${ID}/salon`, id: K, tableId: TABLO },
      { kind: "table_deselect", eventId: ID, path: `/etkinlik/${ID}/salon`, id: K, tableId: TABLO },
      { kind: "purchase", eventId: ID, path: "/bilet/abc.def", id: K },
    ];
    expect((await istek(govde({ events }))).status).toBe(204);
    await bitir();
    expect(iletilen().events).toEqual([...events.slice(0, 6), { ...events[6], path: "/bilet/:id" }]);
    expect(iletilen().signals).toBeUndefined();
  });

  describe("bot işaretleri", () => {
    it("olağan tarayıcı isteğinde signals iletilmez", async () => {
      await istek(govde());
      await bitir();
      expect(iletilen()).not.toHaveProperty("signals");
    });

    it("istemci işaretleri sunucu işaretleriyle tekrarsız birleşir", async () => {
      await istek(govde({ signals: ["webdriver", "no_languages"] }), {
        "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0.0.0 Safari/537.36",
      });
      await bitir();
      expect(iletilen().signals).toEqual(["headless", "webdriver", "no_languages"]);
    });

    it.each([
      ["Googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
      ["GPTBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)"],
      ["curl", "curl/8.5.0"],
    ])("bot User-Agent ua_bot olarak işaretlenir, olay yine iletilir: %s", async (_ad, ua) => {
      const res = await istek(govde(), { "user-agent": ua });
      expect(res.status).toBe(204);
      await bitir();
      expect(iletilen().signals).toEqual(["ua_bot"]);
      expect(iletilen().events).toHaveLength(2);
    });

    it("Accept-Language yoksa no_accept_language; User-Agent yoksa ua_bot", async () => {
      const res = await POST(
        new Request(`${SITE}/api/olcum`, {
          method: "POST",
          headers: { origin: SITE, "sec-fetch-site": "same-origin", "x-real-ip": "198.51.100.251" },
          body: JSON.stringify(govde({ signals: ["ua_bot"] })),
        }),
      );
      expect(res.status).toBe(204);
      await bitir();
      expect(iletilen().signals).toEqual(["ua_bot", "no_accept_language"]);
    });

    it("User-Agent değeri çekirdeğe hiçbir biçimde iletilmez", async () => {
      await istek(govde(), { "user-agent": "OzelIzBirakan-Bot/9.9 (gizli-deger)" });
      await bitir();
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const giden = JSON.stringify({ body: init.body, headers: init.headers });
      expect(giden).not.toContain("OzelIzBirakan");
      expect(giden).not.toContain("gizli-deger");
      expect(giden.toLowerCase()).not.toContain("user-agent");
    });
  });

  describe("ön yükleme / ön işleme", () => {
    it.each([
      ["sec-purpose: prefetch", { "sec-purpose": "prefetch" }],
      ["sec-purpose: prefetch;prerender", { "sec-purpose": "prefetch;prerender" }],
      ["sec-purpose: prerender", { "sec-purpose": "Prerender" }],
    ] as [string, Record<string, string>][])("204 döner ve hiçbir şey iletmez: %s", async (_ad, headers) => {
      const res = await istek(govde(), headers);
      expect(res.status).toBe(204);
      expect(res.headers.get("set-cookie")).toBeNull();
      await bitir();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("ziyaretçi çerezi (mr_z)", () => {
    const CEREZ = "c".repeat(22);

    it("çerez yoksa gövdedeki kimliği benimser ve HttpOnly çerez yazar", async () => {
      const res = await istek(govde());
      const cerez = res.headers.get("set-cookie") ?? "";
      expect(cerez).toContain(`mr_z=${"v".repeat(22)}`);
      expect(cerez).toContain("HttpOnly");
      expect(cerez).toContain("SameSite=Lax");
      expect(cerez).toContain("Path=/");
      expect(cerez).toContain(`Max-Age=${395 * 24 * 60 * 60}`);
      expect(cerez).not.toContain("Secure");
      await bitir();
      expect(iletilen().visitorId).toBe("v".repeat(22));
    });

    it("https isteğinde çerez Secure olur", async () => {
      const res = await POST(
        new Request("https://bilet.example/api/olcum", {
          method: "POST",
          headers: {
            origin: "https://bilet.example",
            host: "bilet.example",
            "sec-fetch-site": "same-origin",
            "user-agent": TARAYICI_UA,
            "accept-language": "tr",
            "x-real-ip": "198.51.100.252",
          },
          body: JSON.stringify(govde()),
        }),
      );
      expect(res.status).toBe(204);
      expect(res.headers.get("set-cookie")).toMatch(/; Secure$/);
    });

    it("geçerli çerez gövdedeki kimliğin yerine geçer ve yenilenmez", async () => {
      const res = await istek(govde(), { cookie: `tema=koyu; mr_z=${CEREZ}; baska=1` });
      expect(res.status).toBe(204);
      expect(res.headers.get("set-cookie")).toBeNull();
      await bitir();
      expect(iletilen().visitorId).toBe(CEREZ);
      expect(iletilen().sessionId).toBe("s".repeat(22));
    });

    it.each([
      ["kısa", "mr_z=kisa"],
      ["geçersiz karakter", `mr_z=${"a".repeat(20)}<>`],
      ["boş", "mr_z="],
      ["benzer adlı başka çerez", `xmr_z=${CEREZ}`],
    ])("kalıba uymayan çerez yok sayılır ve yeniden yazılır: %s", async (_ad, cookie) => {
      const res = await istek(govde(), { cookie });
      expect(res.headers.get("set-cookie")).toContain(`mr_z=${"v".repeat(22)}`);
      await bitir();
      expect(iletilen().visitorId).toBe("v".repeat(22));
    });

    it("reddedilen istekte çerez yazılmaz", async () => {
      const res = await istek(govde({ device: "tv" }));
      expect(res.status).toBe(400);
      expect(res.headers.get("set-cookie")).toBeNull();
    });
  });

  it("aynı IP dakikada 120 isteği aşınca iletilmez", async () => {
    const ip = { "x-real-ip": "192.0.2.99" };
    for (let i = 0; i < 120; i++) expect((await istek(govde(), ip)).status).toBe(204);
    const res = await istek(govde(), ip);
    expect(res.status).toBe(429);
    await bitir();
    expect(fetchMock).toHaveBeenCalledTimes(120);
    expect((await istek(govde(), { "x-real-ip": "192.0.2.100" })).status).toBe(204);
  });
});
