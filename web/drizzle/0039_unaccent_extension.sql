-- Türkçe karakter duyarsız arama (ı/i, ş/s, ğ/g, ü/u, ö/o, ç/c) için. Şema farkı değil, eklenti kurulumudur;
-- bu yüzden `drizzle-kit generate --custom` ile üretilmiştir.
CREATE EXTENSION IF NOT EXISTS "unaccent";
