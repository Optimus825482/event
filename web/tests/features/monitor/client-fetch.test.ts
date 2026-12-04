import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOmsJson, loginUrlFor, OmsAuthError } from "@/features/monitor/client-fetch";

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
  it("gövde JSON değilse durum koduyla genel mesaj", async () => {
    stubFetch(new Response("<html>", { status: 500 }));
    await expect(fetchOmsJson("/api/oms/events")).rejects.toThrow("500");
  });
});

describe("loginUrlFor", () => {
  it("giriş adresi", () => expect(loginUrlFor("/oms/e/1/finans")).toBe("/login?next=%2Foms%2Fe%2F1%2Ffinans"));
});
