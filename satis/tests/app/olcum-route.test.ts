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
    ["bilinmeyen olay türü", govde({ events: [{ kind: "purchase", path: "/" }] })],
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

  it("8 KB üstü gövde reddedilir", async () => {
    const res = await istek(govde({ dolgu: "x".repeat(9000) }));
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
