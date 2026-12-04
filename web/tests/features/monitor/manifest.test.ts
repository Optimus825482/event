import { describe, expect, it } from "vitest";
import { GET as iconGET } from "@/app/(oms)/oms/icons/[name]/route";
import { GET } from "@/app/(oms)/oms/manifest.webmanifest/route";

describe("OMS manifesti", () => {
  it("kendi kapsamı, adı ve ikonlarıyla döner", async () => {
    const res = await GET();
    expect(res.headers.get("content-type")).toContain("application/manifest+json");
    const m = await res.json();
    expect(m).toMatchObject({
      id: "/oms",
      start_url: "/oms",
      scope: "/oms",
      display: "standalone",
      orientation: "portrait",
      lang: "tr",
      name: "Eventflow OMS (Operation Monitoring System)",
      short_name: "Eventflow OMS",
      background_color: "#0f172a",
      theme_color: "#0f172a",
    });
    expect(m.icons.map((i: { src: string }) => i.src)).toEqual([
      "/oms/icons/icon-192.png",
      "/oms/icons/icon-512.png",
      "/oms/icons/icon-maskable-512.png",
    ]);
    expect(m.icons[2]).toMatchObject({ purpose: "maskable", sizes: "512x512" });
  });
});

describe("OMS ikon rotası", () => {
  it("bilinmeyen ikon 404", async () => {
    const res = await iconGET(new Request("http://x/oms/icons/x.png"), { params: Promise.resolve({ name: "x.png" }) });
    expect(res.status).toBe(404);
  });

  it("bilinen ikon PNG olarak önbellek başlığıyla döner", async () => {
    const res = await iconGET(new Request("http://x/oms/icons/icon-192.png"), {
      params: Promise.resolve({ name: "icon-192.png" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/png");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(100);
  });
});
