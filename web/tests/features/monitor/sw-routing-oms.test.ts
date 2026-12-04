import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

type Routing = {
  decide(input: { method: string; url: string; mode?: string; origin: string }): string;
  isWarmable(url: string, origin: string): boolean;
};

// Gerçek service worker dosyası olduğu gibi çalıştırılır (sw-routing.test.ts ile aynı yükleyici).
function loadRouting(): Routing {
  const source = readFileSync(path.resolve(import.meta.dirname, "../../../public/sw-routing.js"), "utf8");
  const self: { efRouting?: Routing } = {};
  vm.runInNewContext(source, { self, URL });
  if (!self.efRouting) throw new Error("sw-routing.js efRouting tanımlamıyor");
  return self.efRouting;
}

const routing = loadRouting();
const ORIGIN = "https://h";
const EVENT = "6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

/** Gerçek `decide` GET + aynı kaynak ister; yalnızca {url, mode} verilirse her şey "bypass" olurdu. */
function decide(input: { url: string; mode?: string }): string {
  return routing.decide({ method: "GET", origin: ORIGIN, ...input });
}

describe("service worker: OMS yönlendirmesi", () => {
  it.each(["/oms", "/oms/", "/oms/satis-sitesi", `/oms/e/${EVENT}`, `/oms/e/${EVENT}/finans`, `/oms/e/${EVENT}/salon`, `/oms/e/${EVENT}/asamalar`, `/oms/e/${EVENT}/rapor`])(
    "%s kabuktur",
    (p) => expect(decide({ url: `https://h${p}`, mode: "navigate" })).toBe("network-first-shell"),
  );

  it("OMS API'si önbelleğe alınmaz", () =>
    expect(decide({ url: "https://h/api/oms/events/x/snapshot" })).toBe("bypass"));

  it.each(["/oms/manifest.webmanifest", "/oms/icons/icon-192.png"])("%s statiktir", (p) =>
    expect(decide({ url: `https://h${p}` })).toBe("cache-first"));

  it.each([`/oms/e/${EVENT}/x`, "/oms/e/not-a-uuid", `/oms/e/${EVENT}/finans/x`, "/oms/baska", "/oms/satis-sitesi/x"])(
    "%s kabuk değildir",
    (p) => expect(decide({ url: `https://h${p}`, mode: "navigate" })).toBe("bypass"),
  );

  it("OMS kabuğu ısıtılabilir, bozuk yol ısıtılamaz", () => {
    expect(routing.isWarmable(`https://h/oms/e/${EVENT}/finans`, ORIGIN)).toBe(true);
    expect(routing.isWarmable("https://h/oms", ORIGIN)).toBe(true);
    expect(routing.isWarmable("https://h/oms/satis-sitesi", ORIGIN)).toBe(true);
    expect(routing.isWarmable(`https://h/oms/e/${EVENT}/x`, ORIGIN)).toBe(false);
  });

  it("check-in kabuğu değişmedi", () => {
    expect(decide({ url: "https://h/check-in", mode: "navigate" })).toBe("network-first-shell");
  });
});
