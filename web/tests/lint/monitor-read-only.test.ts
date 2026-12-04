import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../../src");
const ROOTS = ["features/monitor", "app/(oms)", "app/api/oms"].map((p) => path.join(SRC, p));

const FORBIDDEN: ReadonlyArray<{ name: string; pattern: RegExp }> = [
  { name: "server action", pattern: /["']use server["']/ },
  { name: "action modülü içe aktarımı", pattern: /from\s+["'][^"']*\/(actions|action-defs|[\w-]+-actions)["']/ },
  { name: "realtime publish", pattern: /from\s+["']@\/features\/realtime\/publish["']/ },
  { name: "veritabanı yazma çağrısı", pattern: /\b(?:db|tx|ex)\s*\.(insert|update|delete)\(/ },
];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function isSource(file: string): boolean {
  return /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file);
}

function violations(): string[] {
  return ROOTS.flatMap(walk)
    .filter(isSource)
    .flatMap((file) => {
      // Tüm dosya üzerinde eşleşir: satırlara bölünmüş Drizzle zincirleri (`db` + satır sonu + `.insert(`) da yakalanır.
      const source = readFileSync(file, "utf8");
      return FORBIDDEN.flatMap((f) =>
        [...source.matchAll(new RegExp(f.pattern.source, "g"))].map((m) => {
          const line = source.slice(0, m.index).split("\n").length;
          return `${path.relative(SRC, file)}:${line} ${f.name}`;
        }),
      );
    });
}

describe("OMS kodu salt-okunurdur", () => {
  it("OMS kodu yazma yapmaz", () => expect(violations()).toEqual([]));
  it.each([
    ["use server", `"use server";`],
    ["actions içe aktarımı", `import { x } from "@/features/events/actions";`],
    ["kebab actions", `import { x } from "./check-in-actions";`],
    ["action-defs", `import { x } from "./action-defs";`],
    ["publish", `import { publish } from "@/features/realtime/publish";`],
    ["db.insert", `await db.insert(t).values({});`],
    ["tx.update", `await tx.update(t).set({});`],
    ["ex.delete", `await ex.delete(t);`],
    ["çok satırlı zincir", "await db\n  .insert(t)\n  .values({});"],
    ["çok satırlı tx zinciri", "await tx\n    .update(t)\n    .set({});"],
  ])("desen yakalar: %s", (_n, code) => {
    expect(FORBIDDEN.some((f) => f.pattern.test(code))).toBe(true);
  });
  it.each([`cache.delete(key);`, `seen.delete(id);`, `const rows = await db.select().from(t);`])(
    "okuma ve Map/Set çağrılarına dokunmaz: %s",
    (code) => expect(FORBIDDEN.some((f) => f.pattern.test(code))).toBe(false),
  );
});
