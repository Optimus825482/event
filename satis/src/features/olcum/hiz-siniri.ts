export type HizSiniri = { izinVer(anahtar: string, simdi: number): boolean };

/**
 * Bellek içi sabit pencereli hız sınırı (süreç başına). Kötüye kullanımı törpüler; kesin sayaç değildir.
 * Anahtar sayısı sınırlıdır: sınır aşılınca süresi dolan kayıtlar, yetmezse tümü atılır.
 */
export function createHizSiniri(options: { limit: number; pencereMs: number; azamiAnahtar?: number }): HizSiniri {
  const { limit, pencereMs, azamiAnahtar = 10_000 } = options;
  const kayitlar = new Map<string, { adet: number; bitis: number }>();

  return {
    izinVer(anahtar, simdi) {
      const kayit = kayitlar.get(anahtar);
      if (kayit && simdi < kayit.bitis) {
        kayit.adet += 1;
        return kayit.adet <= limit;
      }
      if (kayitlar.size >= azamiAnahtar) {
        for (const [k, v] of kayitlar) if (simdi >= v.bitis) kayitlar.delete(k);
        if (kayitlar.size >= azamiAnahtar) kayitlar.clear();
      }
      kayitlar.set(anahtar, { adet: 1, bitis: simdi + pencereMs });
      return true;
    },
  };
}
