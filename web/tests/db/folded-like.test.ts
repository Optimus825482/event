import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { foldedLike } from "@/db/folded-like";
import { escapeLike } from "@/lib/identifiers";
import { db } from "@/db/client";

async function matches(value: string, term: string): Promise<boolean> {
  const result = await db.execute(sql`select ${foldedLike(sql`${value}::text`, `%${escapeLike(term)}%`)} as hit`);
  return (result.rows[0] as { hit: boolean }).hit;
}

describe("foldedLike", () => {
  it("Türkçe karakterleri ve büyük/küçük harfi yok sayar", async () => {
    expect(await matches("Işık Şükrü Çağlayan", "isik")).toBe(true);
    expect(await matches("Işık Şükrü Çağlayan", "SUKRU")).toBe(true);
    expect(await matches("Işık Şükrü Çağlayan", "caglayan")).toBe(true);
    expect(await matches("İstanbul Gecesi", "istanbul")).toBe(true);
    expect(await matches("istanbul gecesi", "İSTANBUL")).toBe(true);
    expect(await matches("Gökhan Öztürk", "gokhan ozturk")).toBe(true);
  });

  it("aksansız kayıt aksanlı aramayla da bulunur; ilgisiz kayıt bulunmaz", async () => {
    expect(await matches("Sukru Caglayan", "Şükrü")).toBe(true);
    expect(await matches("Ayşe Yılmaz", "mehmet")).toBe(false);
  });

  it("kaçırılmış joker karakterler düz metin olarak aranır", async () => {
    expect(await matches("%50 indirim", "%50")).toBe(true);
    expect(await matches("150 indirim", "%50")).toBe(false);
    expect(await matches("a_b", "a_b")).toBe(true);
    expect(await matches("axb", "a_b")).toBe(false);
  });
});
