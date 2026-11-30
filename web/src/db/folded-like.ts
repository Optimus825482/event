import { sql, type AnyColumn, type SQL } from "drizzle-orm";

/**
 * Büyük/küçük harf ve Türkçe karakter duyarsız `LIKE`: "isik" → "Işık", "sukru" → "Şükrü".
 * Önce `unaccent` (İ→I, ı→i, ş→s…), sonra `lower` uygulanır; sıra önemlidir, çünkü `lower('İ')`
 * tek başına "i" vermez. `pattern` çağıran tarafından `escapeLike` ile kaçırılmış olmalıdır.
 * `unaccent` eklentisi 0039 migration'ı ile kurulur.
 */
export function foldedLike(column: AnyColumn | SQL, pattern: string): SQL {
  return sql`lower(unaccent(${column})) like lower(unaccent(${pattern}))`;
}
