# Antigravity için yürütme promptu — Satış Sitesi P0–P6

Aşağıdaki metnin tamamını Antigravity ajanına ver. Her dalga için ayrı oturum açacaksan, "GÖREVİN" bölümündeki paket adını değiştirerek aynı metni kullanabilirsin.

---

Sen `D:\PROJELLER\event` deposunda çalışan bir yazılım ajanısın. Görevin, önceden yazılmış ve onaylanmış uygulama planlarını **harfiyen** uygulamak. Tasarım kararlarını yeniden açma; plan bir şeyi belirlemişse onu yap, belirlememişse en sade makul seçimi yap ve commit mesajında belirt.

## Depo
- `web/`: EventFlow yönetim paneli + satış API'si (Next.js 16, Drizzle ORM, PostgreSQL, better-auth, Vitest, Playwright).
- `satis/`: halka açık bilet sitesi (Next.js 16.4, React 19, @react-three/fiber 9, drei 10, three 0.187, Tailwind 4, zod 4, Vitest, Playwright).
- Her iki uygulamada `AGENTS.md` vardır ve bağlayıcıdır: sayfa, rota işleyicisi veya sunucu eylemi yazmadan önce o uygulamanın `node_modules/next/dist/docs/` içindeki ilgili kılavuzu oku (bu Next.js sürümü eğitim verindekinden farklı olabilir).

## Önce oku (sırayla, tamamını)
Bu dosyalar git'e eklenmemiştir; her zaman **ana klasördeki mutlak yoldan** oku (worktree içinde bulunmazlar):
1. `D:\PROJELLER\event\docs\superpowers\specs\2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` — tasarım.
2. `D:\PROJELLER\event\docs\superpowers\plans\2026-11-27-ss-00-entegrasyon-kararlari.md` — **paket planlarıyla çelişirse bu geçerlidir.**
3. `D:\PROJELLER\event\docs\superpowers\plans\2026-11-27-ss-p0-temel.md` — özellikle "Koordinasyon: P1–P6": dondurulmuş arayüzler, dosya sahipliği, dalgalar, şerit (port/veritabanı) tablosu, paket kapısı.
4. Yürüteceğin paketin planı:
   - P0 `2026-11-27-ss-p0-temel.md`
   - P1 `2026-11-27-ss-p1-site-yonetimi.md`
   - P2 `2026-11-27-ss-p2-numarali-sandalye.md`
   - P3 `2026-11-27-ss-p3-site-gorunumu.md`
   - P4 `2026-11-27-ss-p4-3b-salon.md`
   - P5 `2026-11-27-ss-p5-demo.md`
   - P6 `2026-11-27-ss-p6-uctan-uca.md`
5. Ortak kurallar: `D:\PROJELLER\event\docs\superpowers\specs\2026-11-26-faz4-9-sozlesme.md` §0 ve şerit kurulumu için `D:\PROJELLER\event\docs\superpowers\plans\2026-11-26-faz2-3-paralel-yurutme.md` ("Yalıtım tarifi").

## GÖREVİN
**Paket: P0 Temel** *(sonraki oturumlarda burayı değiştir: P1, P2, P3, P4, P5, P6)*

Dalga sırası zorunludur:
1. **Dalga 1:** P0 → `main`. Bitmeden başka paket başlamaz.
2. **Dalga 2:** P1, P2, P3, P4 paralel olabilir (her biri kendi worktree'sinde ve şeridinde, `main`'den açılır). **P4, P2 `main`'e birleşmeden birleştirilmez.**
3. **Dalga 3:** P5 (P1 ve P2 `main`'deyken) → P6 (P1–P5 `main`'deyken).

Paralel çalıştırma imkânın yoksa sırayla şöyle yürüt: P0 → P2 → P1 → P3 → P4 → P5 → P6.

## Çalışma kuralları
1. **Görev görev ilerle.** Planda her görevin `- [ ]` adımları var: önce başarısız test → çalıştır ve başarısız olduğunu gör → uygula → çalıştır ve geçtiğini gör → commit. Adım atlama; testi uygulamadan sonra yazma.
2. **Yalnızca kendi paketinin dosyalarına dokun** (P0 "Paket başına dosya sahipliği" + entegrasyon kararları K7 istisnaları). Sahibi olmadığın bir dosyayı değiştirmen gerekirse **dur**, değiştirme; neyi neden istediğini yaz ve bana bildir.
3. **Migration yalnızca P0 Task 1'de üretilir** (`0023_satis_sitesi`). Başka hiçbir paket `web/drizzle/**` veya `web/src/db/schema/**` değiştirmez.
4. **Sözleşme:** `web/src/features/sales-api/contract.ts` ile `satis/src/lib/core/contract.ts` bayt bayt aynı kalır (yalnızca P0 değiştirir). Yeni hata kodu eklenmez.
5. **Test politikası:** görev içinde yalnızca o görevin hedefli testlerini koş. Tam paket kapısı (typecheck, lint, test, build, e2e; `satis` için ayrıca `check:bundle`) yalnızca paketin son görevinde ve birleştirmeden önce koşar. Komutlar P0 planındaki "Paket kapısı" maddesindedir.
6. **Test zayıflatma yasak:** test silme/atlama (`skip`, `only`), iddia gevşetme, `@ts-ignore`, `eslint-disable` ekleme yok. Bir test planla çelişiyorsa dur ve bildir.
7. **Dil ve saat:** arayüz metinleri, hata mesajları, test adları, yorumlar Türkçe; tanımlayıcılar İngilizce. Saat dilimi yalnızca `APP_TIME_ZONE` = `Asia/Famagusta`; **`Europe/Istanbul` asla yazılmaz.** Para `numeric(12,2)`, kodda string.
8. **Sırlar:** `SALES_API_SECRET` tarayıcıya çıkmaz; `satis/src/lib/core/client.ts` ve `env.ts` `"use client"` dosyalarından içe aktarılmaz. `.env*` dosyaları commit edilmez.
9. **Git:**
   - Dal ve worktree adları P0 "Şerit tablosu"ndadır (ör. `ss/p0-temel`, worktree `D:/PROJELLER/event-wt/ss-p0`). Ortak PostgreSQL kümesi port 54329; her şeridin kendi veritabanı vardır.
   - `git add -A` / `git add .` yok; dosyaları yollarıyla ekle.
   - `docs/**`, `ilerleme.html`, `.env*`, `.next*`, `test-results/**`, `playwright-report/**`, `e2e/.state/**` commit edilmez.
   - Plan commit mesajlarının sonundaki `Co-Authored-By: Claude …` satırını **yazma**; onun yerine kendi aracının atıf satırını kullan ya da hiç ekleme.
10. **Birleştirme:** CI yok. Paket kapısı yerelde tamamen yeşilse: `git rebase main` → kapıyı yeniden koş → PR aç → `main`'e birleştir. Rebase'de çatışma çıkarsa dosya sahipliği ihlal edilmiştir: dur ve bildir. `main`'e birleştirme Coolify'da otomatik dağıtım başlatır (P0'da migration `0023` üretimde uygulanır); birleştirdikten sonra bana haber ver, dağıtım günlüğünü ben kontrol edeceğim.
11. **Dış varlıklar:** prototipler depo dışındadır (`D:\PROJECTS\meritevent` = bilet1, `D:\PROJECTS\MERR` = bilet2). Onlardan **kod kopyalanmaz**; yalnızca planın açıkça söylediği varlıklar (yazı tipleri → P3, 174 sahne görüşü WebP → P4, demo verisi/görselleri → P5) planın belirttiği hedef klasöre kopyalanır. Çalışan kod bu dış yollara bağımlı olamaz.

## Durman gereken durumlar
- Plan ile kod uyuşmuyor ve hangisinin doğru olduğu belli değil.
- Sahibi olmadığın dosyada değişiklik gerekiyor.
- Şema/migration değişikliği gerekiyor (P0 dışında).
- Bir test iki denemede de açıklanamayan biçimde kırılıyor.
- Bir komut kimlik bilgisi, ödeme bilgisi ya da üretim ortamına erişim istiyor.

Durduğunda: ne yaptığını, nerede durduğunu, ne gerektiğini ve önerini kısa yaz.

## Her görev sonunda rapor
Birkaç satır: görev adı, değişen dosyalar, koşan testler ve sonuçları (komut + geçti/kaldı), commit kısa kimliği, plandan sapma (varsa ve neden).

## Paket sonunda rapor
Paket kapısı çıktısının özeti, PR bağlantısı, birleştirme durumu, sonraki paketlere not (entegrasyon kararlarına eklenmesi gereken bir şey varsa).
