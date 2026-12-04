import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOmsJson, loginUrlFor, OmsAuthError, OmsHttpError } from "@/features/monitor/client-fetch";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fn = vi.fn(async () => response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("fetchOmsJson", () => {
  it("401 → OmsAuthError", async () => {
    stubFetch(new Response("{}", { status: 401 }));
    await expect(fetchOmsJson("/api/oms/events")).rejects.toBeInstanceOf(OmsAuthError);
  });
  it("başarılı yanıt JSON döner; çerez gönderilir, önbellek kullanılmaz", async () => {
    const fn = stubFetch(Response.json({ groups: 1 }));
    await expect(fetchOmsJson<{ groups: number }>("/api/oms/events")).resolves.toEqual({ groups: 1 });
    expect(fn).toHaveBeenCalledWith("/api/oms/events", expect.objectContaining({ credentials: "same-origin", cache: "no-store" }));
  });
  it("diğer hatalar sunucu mesajıyla Error olur (OmsAuthError değil)", async () => {
    stubFetch(Response.json({ message: "Bu işlem için yetkiniz yok" }, { status: 403 }));
    const error = await fetchOmsJson("/api/oms/events").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(OmsAuthError);
    expect((error as Error).message).toBe("Bu işlem için yetkiniz yok");
  });
  it("401 dışı hatalar durum kodunu taşır (404 → bulunamadı ayrımı)", async () => {
    stubFetch(Response.json({ message: "Etkinlik bulunamadı" }, { status: 404 }));
    const error = await fetchOmsJson("/api/oms/events/x/snapshot").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OmsHttpError);
    expect((error as OmsHttpError).status).toBe(404);
    expect((error as Error).message).toBe("Etkinlik bulunamadı");
  });
  it("gövde JSON değilse durum koduyla genel mesaj", async () => {
    stubFetch(new Response("<html>", { status: 500 }));
    await expect(fetchOmsJson("/api/oms/events")).rejects.toThrow("500");
  });
});

describe("loginUrlFor", () => {
  it("giriş adresi", () => expect(loginUrlFor("/oms/e/1/finans")).toBe("/login?next=%2Foms%2Fe%2F1%2Ffinans"));
});
