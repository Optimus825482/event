import { describe, expect, it } from "vitest";
import { nameInitial } from "@/lib/initial";

describe("nameInitial", () => {
  it("Türkçe büyük harfe çevirir ve baştaki boşluğu atar", () => {
    expect(nameInitial("  ışık")).toBe("I");
    expect(nameInitial("irem")).toBe("İ");
    expect(nameInitial("Şükrü")).toBe("Ş");
  });

  it("emoji ve birleşik karakterle başlayan adı bölmez", () => {
    expect(nameInitial("🦊 Fox")).toBe("🦊");
    expect(nameInitial("👩🏽‍💻 Priya")).toBe("👩🏽‍💻");
    expect(nameInitial("")).toBe("");
  });
});
