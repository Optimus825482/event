# Bilet Çekirdeği: Sipariş, Tutma, PNR, Demo Sanal POS, E-bilet, Satış API'si v1 (Faz 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Online masalarda sandalye bazında satışın çekirdeğini kurmak: süreli tutma, veritabanı kısıtıyla çifte satış engeli, satış kuralları (tek kalan sandalye, bütün masa, loca), demo sanal POS ile ödeme, PNR ve kişi başı imzalı QR, e-bilet e-postası, paylaşılan sırla korunan satış API'si v1 (8 uç) ve iç "Siparişler" ekranı.

**Architecture:** Tutma ve bilet aynı satırdır (`tickets`); "bir yuvada tek etkin bilet" kuralını kısmi tekil indeks `tickets_active_seat_uq` zorlar, servis kilitleri (etkinlik `FOR SHARE` → masa satırları kimlik sırasıyla `FOR UPDATE` → sipariş → bilet) yalnızca kural denetimlerini sıralar. Süre dolumu için zamanlayıcı yoktur: okumalar zaman duyarlıdır (`hold_expires_at > clock_timestamp()`), yeni tutma aynı işlemde süresi dolanları süpürür. İş mantığı `src/features/ticketing/` içindedir; `src/features/sales-api/` yalnızca kimlik, hız sınırı, Zod sözleşmesi ve HTTP eşlemesidir; rota dosyaları tek satırlık sarmalayıcıdır. Ödeme tek arayüzün (`PaymentProvider`) arkasındadır; hangi sağlayıcının etkin olduğunu yalnızca `env.PAYMENT_PROVIDER` belirler. Kesin fiyat yalnızca `getSeatPrices` (Faz 4, `src/features/seating/prices.ts`) ile okunur; Faz 5 ile paralel yürür.

**Tech Stack:** Next.js 16.4.6 (App Router, route handlers), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Zod 4, nodemailer, `qrcode`, TanStack Query, Vitest, Playwright. Yeni bağımlılık **yok**.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (bağlayıcı: §0, §1 Faz 6, §2.3, §2.6, §3.2, §4.3–4.6, §6, §7, §8) ve `docs/merit-yeniden-yapilandirma-raporu.md` §1.1, §4.6, §6.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalışır. Şerit `f6` (alt şeritler `f6-a`, `f6-b`…): geliştirme portu `3060 + k`, `E2E_PORT`/`E2E_PROD_PORT` = `3440 + 2k` / `+1`, veritabanları `eventflow_{dev,test,e2e}_f6[_<harf>]` (`TEST_DB_NAME=eventflow_test_f6…`). Ortak `eventflow_test` veritabanında test **koşulmaz**.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; rota işleyicisi, sayfa ya da `after()` yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- **Faz 4 `main`'dedir** ve şunları sağlar (imzalar görevlerin Interfaces bloklarında): `src/domain/seating.ts`, `src/lib/short-code.ts`, `src/features/seating/{settings-service,prices,slots}.ts`, tablolar `event_sale_settings`, `event_seat_prices`, `table_seat_slots`, `event_tables.{sale_category,sellable_seats,allocation}`, boş `src/db/schema/ticketing.ts` (zaten `index.ts`'te), `src/features/ticketing/ready.ts`, `tests/helpers/seating.ts`, modül `ticketing`, canlı olay türleri `seats.changed` / `order.paid`, `PUBLIC_PREFIXES` içinde `/api/sales`. Bunlardan biri kodda yoksa görev **durur** ve entegratöre bildirir; adı ya da imzayı kendisi uydurmaz.
- **Dosya sahipliği (sözleşme §6):** bu faz yalnızca şunlara dokunur: `src/features/ticketing/**`, `src/features/sales-api/**`, `src/lib/name-key.ts`, `src/app/api/sales/v1/**`, `src/app/(app)/events/[id]/orders/**`, `src/db/schema/ticketing.ts`, `drizzle/0020*` (+ `meta`), `src/features/seating/slots.ts`, `src/features/planning/layout-lock.ts`, `src/env.ts`, `.env.example`, `tests/env.test.ts`, `src/lib/rate-limit.ts`, `tests/lib/rate-limit-pg.test.ts`, kökteki `docker-compose*.yml*` ve `DEPLOYMENT.md` (yalnızca web ortam değişkenleri), `tests/helpers/ticketing.ts`, `tests/features/{ticketing,sales-api}/**`, `e2e/orders.spec.ts`, `e2e/support/faz6.ts`. Başka dosya gerekiyorsa (özellikle `package.json`, `next.config.ts`, `playwright.config.ts`, `src/proxy.ts`, `src/features/reservations/**`, `src/features/invitations/**`, `src/features/seating/` altındaki diğer dosyalar, `src/features/planning/preconditions.ts`, `tests/helpers/{factories,actors,db}.ts`, `e2e/support/` altındaki diğer dosyalar) görev durur.
- Fiyat yalnızca `getSeatPrices(ex, eventId)` ile okunur; `event_seat_prices` tablosuna bu fazın üretim kodu **sorgu yazmaz**. Testler fiyatı `setFinalPrices` (`tests/helpers/seating.ts`) ile kurar. `src/features/finance/**` içe aktarılmaz.
- **Migration:** bu fazın tek migration'ı `drizzle/0020_faz6_bilet.sql`'dir ve yalnızca Task 1'e aittir (`temel-w2` dalında Faz 5'in `0019`'undan sonra üretilir). Sonraki görevler `drizzle/` klasörüne dokunmaz. `drizzle/README.md` Kural 1–4 geçerlidir; enum yok, durum alanları `text` + `CHECK`.
- **Para:** veritabanında `numeric(12,2)`, TypeScript'te `string`. `Number()`, `parseFloat`, `+`, `*` para üzerinde **kullanılmaz**; toplama/çarpma `src/features/ticketing/money.ts` (kuruş cinsinden `bigint`) ya da SQL `numeric` ile yapılır. Para birimi etkinlik başına tektir (`SaleSettings.currency`).
- **Zaman:** tutma süresi karşılaştırmaları **veritabanı saatiyle** ve kilit alındıktan sonra yapılır: `hold_expires_at > clock_timestamp()` (`now()` değil; işlem başlangıç saati kilit beklerken eskir). Uygulama saat dilimi `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`); `Europe/Istanbul` yazılmaz. API'de zaman ISO 8601 UTC, para `string`.
- **Kilit sırası:** etkinlik (`lockEvent`, `FOR SHARE`) → masa satırları (kimlik artan, `FOR UPDATE`) → sipariş (`FOR UPDATE`) → bilet. Tutma ve ödeme yazmadan önce etkinliği kilitler (yerleşim kilidi sözleşmesi, `layout-lock.ts` başlığındaki not).
- **Oturumsuz çağrı:** satış API'sinde aktör yoktur. `Actor` isteyen mevcut imzalara (`lockEvent`, `getFloorPlan`) yalnızca `SALES_ACTOR` (`src/features/ticketing/internal.ts`; üyeliksiz, izinsiz, `role: "user"`) geçirilir. İç ekranlarda yetki yalnızca `can/authorize`; sunucu eylemleri `defineAction`; iş kuralı hatası `DomainError` / `SalesError`.
- **Gizlilik ve sır:** hiçbir sır değeri koda, teste, plana ya da commit'e yazılmaz. `.env.local` okunmaz, yazdırılmaz, commit edilmez; yalnızca `.env.example`'a **ad** (boş değerle) eklenir. Testlerdeki sır, test içinde üretilen rastgele değerdir (`randomBytes`). Kart verisi hiçbir uçta kabul edilmez, hiçbir tabloda yoktur. Alıcı adı/e-postası/telefonu satış API'si yanıtlarında **yer almaz**.
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir; tanımlayıcılar İngilizcedir. Sınıf birleştirme `cn()` (`src/lib/utils.ts`) ile yapılır; şablon dizgisiyle sınıf birleştirilmez.
- **Yeni arayüz (Task 14):** renkler tema belirteçleriyle verilir (`text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`, `Badge` varyantları); sabit `text-white` / `slate-*` yazılmaz. Koyu **ve** açık temada her metin/rozet için karşıtlık tarayıcıda denetlenir (normal metin ≥ 4.5:1, büyük metin ve simge ≥ 3:1); 375 px genişlikte sayfa taşmaz.
- **Git:** `git add -A` / `git add .` **kullanılmaz**; yalnızca görevin Files bloğundaki yollar tek tek eklenir. `docs/**`, `ilerleme.html`, `.superpowers/**` hiçbir zaman commit edilmez. Her commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Kararlar

1. Karar: tutma süresi `clock_timestamp()` ile ve kilit alındıktan sonra karşılaştırılır — `now()` işlem başlangıcıdır; kilit bekleyen ödeme, o sırada "süresi doldu" sayılıp yeniden satılan yuvayı ödeyebilirdi — yanlışsa: uygulama ile veritabanı saatleri arasındaki fark artık önemsizdir ama testler süreyi yalnızca `expireOrder` ile (SQL) değiştirebilir.
2. Karar: `createHold` ve `payOrder` sözleşmedeki imzalara ek olarak isteğe bağlı son parametre `deps?: OrderDeps` alır (`provider`, `generatePnr`, `onPaid`); ayrıca `createHoldWithOutcome` (`{ order, created }`) dışa aktarılır — sağlayıcı, PNR çakışması ve "201 mi 200 mü" ayrımı ortam değişkenine ya da yarışa dayanmadan sınanabilsin — yanlışsa: ek parametreler kaldırılır, testler `vi.mock`'a döner; sözleşme imzaları değişmez.
3. Karar: e-bilet e-postası ödeme işlemi commit edildikten sonra, HTTP yanıtından **sonra** (`after()` ile ertelenmiş) gönderilir; `payOrder` yalnızca geçişi yapan çağrıda `onPaid`'i bir kez çağırır — alıcı SMTP zaman aşımını (10–20 sn) beklemesin, yinelenen ödeme isteği ikinci e-posta üretmesin — yanlışsa: süreç yanıt ile gönderim arasında ölürse e-posta gitmez; iç ekrandaki "E-bileti yeniden gönder" bunu kapatır (kabul 10).
4. Karar: reddedilen ödeme denemesi (`payment_attempts.outcome = 'declined'`) commit edilir, `payment_declined` hatası işlemden sonra fırlatılır — deneme izi kaybolmasın — yanlışsa: reddedilen denemeler tabloda görünmez; tek dosya değişikliği.
5. Karar: `orders.status = 'expired'` hem süresi dolan hem `DELETE` ile bırakılan siparişi anlatır; `releaseHold` zaten `expired` olan siparişte sessizce döner (`204`), ödenmişte `already_paid` — sözleşmede ayrı durum yok, `DELETE` idempotent olmalı — yanlışsa: "vazgeçti / süresi doldu" ayrımı raporlanamaz; `text` + `CHECK` olduğu için sonradan değer eklemek tek migration.
6. Karar: aynı `clientKey` ikinci kez gelirse gövde karşılaştırılmadan mevcut sipariş döner (süresi dolmuş olsa bile, `200`); yeni deneme yeni `clientKey` ister — sözleşme "aynı `clientKey` aynı siparişi döndürür" der — yanlışsa: `satis` süresi dolmuş siparişi yeni sanabilir; yanıtın `status` alanı bunu gösterir.
7. Karar: istekte aynı `tableId` iki kez gelirse adetler birleştirilir; "en çok 5 masa" ayrık masa sayısına uygulanır (`limit_exceeded`, şema hatası değil) — hata tablosu 5 masa sınırını `409 limit_exceeded` sayıyor — yanlışsa: Zod şemasına `max(5)` eklenir ve kod `400 invalid` olur.
8. Karar: kural denetim sırası sabittir: satış durumu → sınırlar → masa (kimlik sırasıyla) başına: satışta mı → bütün masa → yeterli boş yuva → tek kalan sandalye → fiyat. Bütün satılan masada adet tüm yuvalara eşit değilse `whole_table_required`, eşitse ama masa dolu/tutuluysa `seats_unavailable` — hata ayrıntıları (`details`) belirli olsun — yanlışsa: yalnızca hangi kodun önce döndüğü değişir.
9. Karar: `prices` ve `minPrice`, en az bir `online` masası **ve** kesin fiyatı olan kategorilerden üretilir; `seats` = masadaki yuva sayısı — satılmayan kategorinin fiyatı gösterilmesin — yanlışsa: `satis` fiyat tablosunda eksik kategori görür; `catalog.ts` tek sorgu.
10. Karar: uç 1–2'nin "önbellek 30 sn"si yanıt başlığıdır (`Cache-Control: private, max-age=30`), çekirdekte süreç içi önbellek yalnızca uç 3'tedir (2 sn, tek uçuş) ve o yanıt `no-store` taşır — §7 çekirdek önbelleğini yalnızca `availability` için tarif ediyor; `satis` zaten önbellekler — yanlışsa: `flight-cache` uç 1–2'ye tek satırla bağlanır.
11. Karar: gövde 16 KB'ı aşarsa ya da JSON bozuksa `400 invalid`; `lookup`'ta biçimi bozuk PNR, eşleşmeyen PNR ve yanlış soyad aynı `404 order_not_found` yanıtını verir; beklenmeyen hata `500 { error: { code: "internal" } }` döner ve `SALES_ERROR_CODES`'a **eklenmez** — sözleşmede 413 ve 500 kodu yok, §4.5 tek yanıt istiyor — yanlışsa: `satis` bilinmeyen kodu genel hata sayar (zaten öyle davranmalı).
12. Karar: hız sınırı sırası: sır doğrulaması → IP sınırı → gövde doğrulaması → (yalnızca `lookup`) PNR sınırı → servis. Sırsız istek sayaç artırmaz; geçersiz gövdeli istek IP sayacını artırır; biçimi bozuk PNR için PNR sayacı tutulmaz — sayaç anahtarı saldırgan girdisiyle şişmesin — yanlışsa: bozuk gövdeyle sayaç tüketilebilir (yalnızca kendi IP kovası).
13. Karar: demo POS koruması sözleşmedeki üç değişkenle sınırlıdır (ek "onay" değişkeni yok): üretimde varsayılan `disabled`, boş değer tanımsız sayılır, tanınmayan değer (`DEMO`, `true`, `Demo`) açılışta hata verir, compose dosyaları `${PAYMENT_PROVIDER:-disabled}` kullanır, `payment/demo.ts` yalnızca `payment/registry.ts` tarafından içe aktarılır (statik test) — sözleşme §8-18 "demo açıkça seçilmeli" der — yanlışsa: operatör bilerek `demo` yazıp unutabilir; her yüzeydeki DEMO ibaresi ve `is_demo` raporlaması tek savunmadır, etkinlik bazında anahtar ayrı iştir.
14. Karar: `ticketCommitments` zaman duyarlıdır (`getSeatOccupancy` üzerinden; süresi dolmuş tutma masayı dondurmaz) — sözleşmedeki "zaman duyarlı okuma" ile tutarlı, süpürülmemiş tutma F&B'yi kilitlemesin — yanlışsa: `held` satırların tamamı sayılır (daha tutucu); tek sorgu koşulu.
15. Karar: `nameKey` Türkçe harfleri eşledikten sonra Unicode harflerini (`\p{L}`) korur, kalan her şeyi atar — yabancı soyadlar (`Søren`, `Müller`) boş anahtara düşmesin — yanlışsa: farklı klavyeyle yazılan aksanlı soyad eşleşmez; misafir e-postadaki bağlantıyı kullanır.
16. Karar: `getSalesTotals.checkedIn` demo biletleri de sayar; `issued`/`revenue`/`byCategory` demo hariçtir — kapı sayısı fiziksel giriştir — yanlışsa: Faz 9 arşivinde katılım oranı demo girişleri içerir; `demoCheckedIn` alanı eklenir.
17. Karar: "Siparişler" listesi ödenmiş ve süresi dolmamış tutmaları gösterir; `expired` siparişler listelenmez — ekran satışı izlemek içindir — yanlışsa: terk edilen sepetler görünmez; sorguya süzgeç eklenir.
18. Karar: E2E'de (`e2e/orders.spec.ts`) sipariş SQL ile tohumlanır (`e2e/support/faz6.ts`), satış API'si üzerinden değil — E2E sunucusunun ortamı `playwright.config.ts`'te tanımlı ve o dosyanın sahibi yok; `SALES_API_SECRET` orada tanımsız — yanlışsa: tarayıcı E2E'si API yolunu kapsamaz; bunu Task 15'teki işleyici düzeyi uçtan uca test kapsar.
19. Karar: `src/features/sales-api/` altına sözleşmenin saydığı dört dosyaya ek olarak `http.ts`, `catalog.ts`, `flight-cache.ts` eklenir; şema testi `tests/features/ticketing/schema.test.ts`'tedir (`tests/db/**` bu fazın değil) — sahiplik `sales-api/**` ve `tests/features/{ticketing,sales-api}/**` olarak verilmiş — yanlışsa: dosyalar `handlers.ts` içine katlanır.
20. Karar: PNR çakışmasında (`23505` + `orders_pnr_uq`) kayıt noktası içinde en çok 5 kez yeni kod denenir; beşi de çakışırsa işlem beklenmeyen hatayla geri alınır — 32⁸ uzayda çakışma pratikte yok, sonsuz döngü olmasın — yanlışsa: yalnızca deneme sayısı değişir.

## Sözleşme sorunları

1. **Oturumsuz `Actor`:** §0 tutmanın `lockEvent` ile kilitlemesini, §4.4 planın (`EventDetail.plan`) mevcut yerleşimden üretilmesini ister; `lockEvent(tx, actor, eventId)` ve `getFloorPlan(db, actor, eventId)` `Actor` alır (gövdede kullanmazlar) ve satış API'sinde oturum yoktur. İki dosya da bu fazın değil. En yakın okuma: izinsiz sentetik `SALES_ACTOR` geçirilir; bu işlevler ileride aktörle yetki denetlerse satış yolu **kapalı** kalır (güvenli taraf). Kalıcı çözüm: imzalardan `actor`'ın kaldırılması (Faz 4/8 sahipliği).
2. **`verifyQrToken` dönüş adı:** §4.3 biletlerin mevcut `signQrToken(ticketId)` / `verifyQrToken` ile imzalanmasını ister; `qr-token.ts` değiştirilemez ve dönüş `{ reservationId }`'dir (bilet kimliği bu alanda gelir), hata metni de "rezervasyon kimliği" der. Olduğu gibi kullanıldı; `findTicketByQr` alanı `ticketId` olarak yeniden adlandırır.
3. **§8-13 uygulanamıyor:** "etkin bileti olan masanın kategorisi değiştirilemez" kuralı `src/features/seating/classification-service.ts` içinde olmalı; dosya Faz 4'ün, Faz 4'te `tickets` tablosu yok, Faz 6 yalnızca `slots.ts`'i değiştirebilir. Bu fazda **uygulanmadı** (bilet `sale_category` ve `unit_price` anlık görüntüsü taşıdığı için satılmış bilet etkilenmez). Entegratör kararı gerekir: ya Faz 6'ya o dosyada tek denetim izni, ya kuralın düşürülmesi.
4. **§7-8 iç ağ yönlendirmesi sahipsiz:** "`/api/sales/*` yalnızca iç ağdan erişilebilir" yönlendirme kuralı (ters vekil etiketi) "yalnızca web ortam değişkenleri" sınırının dışındadır; Dalga 2'de `satis` servisi de yoktur. Bu fazda yapılmadı; `DEPLOYMENT.md`'ye "Faz 7'de yönlendirme kısıtı eklenene dek tek koruma `SALES_API_SECRET`'tır; sır tanımlanmadan uçlar `503` döner" notu düşülür. Faz 7 planı bunu üstlenmelidir.
5. **`e2e/support/<faz>.ts`:** §6.2 fazların `e2e/support/<faz>.ts` eklemesini söyler, §6.1 Faz 6 "Yaratır" listesinde bu dosya yok. §6.2 izlendi: `e2e/support/faz6.ts`.
6. **Varsayılanlı yardımcılar:** §0 para için `money()` yardımcısını gösterir, §2.3 ise `total_amount`, `unit_price`, `amount` ve `currency` sütunlarını varsayılansız tanımlar (`money()` `DEFAULT 0`, `currency()` `DEFAULT 'TRY'` ekler). §2.3 tablosu izlendi: sütunlar yardımcısız, varsayılansız yazılır (tutarı verilmemiş sipariş sessizce 0 olmasın).
7. **`EventSectionNav` imzası yok:** §4.1 bileşenin yolunu verir, özelliklerini vermez. Task 14 `src/app/(app)/events/[id]/tables/page.tsx`'teki kullanımı birebir kopyalar; orada yoksa görev durur.

## Review Focus

1. **Çifte satış:** k boş yuvaya eşzamanlı N tutmada etkin bilet sayısı k'yi aşamaz; kilit atlansa bile indeks yakalar. (Task 1 ham eşzamanlı ekleme; Task 5 `Promise.allSettled` testleri)
2. **Süresi dolan tutma:** yeni tutmayı engellemez, ödenemez; "süresi dolmuşu öde" ile "aynı yuvayı yeniden tut" yarışında ikisi birden başarılı olamaz. (Task 7, Task 8)
3. **Ödeme idempotency'si:** aynı ödeme isteği eşzamanlı beş kez gelse tek `approved` denemesi, tek PNR, tek e-posta; "Reddet" siparişi yeniden denenebilir bırakır. (Task 8, Task 13)
4. **Demo POS'un üretimde kazayla açılması** ve demo siparişin işaretsiz kalması: ortam koruması, compose varsayılanı, statik içe aktarım testi; `is_demo` sağlayıcıdan gelir; API, e-posta ve iç ekran DEMO ibaresi taşır. (Task 4, Task 8, Task 11, Task 13, Task 14)
5. **Herkese açık API sızıntısı:** sırsız/yanlış sırla her uç 401; yanıtlarda alıcı verisi ve tahsis türü yok; PNR tek başına sipariş vermez; `lookup` sınırlayıcısı veritabanı hatasında kapalı kalır. (Task 12, Task 13)

---

## Paralel yürütme

```
T1 ─┐
T2 ─┤                                   ┌─> T9  ─────────────┐
T3 ─┼─> T5 ─> T6 ─> T7 ─> T8 ───────────┼─> T10 ─────────────┤
T4 ─┘                                   ├─> T11 ─┬─> T13 ────┼─> T15
                                        └─> T12 ─┘           │
                                   (T9 + T11) ─────> T14 ────┘
```

| Dalga | Görevler | Şerit | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f6 (temel dal `temel-w2`) | Faz 4 `main`'de; Faz 5 T1 (`0019`) `temel-w2`'de |
| 2 | T2 ‖ T3 ‖ T4 | f6-a, f6-b, f6-c | T1 `temel-w2`'de, `faz6/main` ondan açılmış |
| 3 | T5 → T6 → T7 → T8 | f6-a (sıralı; hepsi `orders-service.ts`) | Dalga 2 `faz6/main`'de |
| 4 | T9 ‖ T10 ‖ T11 ‖ T12 | f6-a … f6-d | T8 birleşmiş |
| 5 | T13 ‖ T14 | f6-a, f6-b | T11, T12 (T13); T9, T11 (T14) |
| 6 | T15 | f6 | hepsi birleşmiş |

Bir dosya bir dalgada yalnızca bir görevdedir (Files blokları). `tests/helpers/ticketing.ts` ve `tests/features/ticketing/fixtures.ts` T5'te yaratılır, T8 ekler; `tests/features/sales-api/fixtures.ts` T12'de yaratılır, T13 ekler. Arayüz sözleşmesi: bir görev yalnızca kendi Interfaces bloğundaki adlara dayanır; üretici görev henüz birleşmediyse imzayı `// SÖZLEŞME: TaskN` yorumlu geçici bildirimle karşılar ve birleşmeden önce gerçek içe aktarmayla değiştirir (geçici bildirim commit'te kalmaz).

---

### Task 1: Şema ve `0020` migration'ı

**Files:**
- Modify: `src/db/schema/ticketing.ts` (Faz 4'ün bıraktığı `export {}` yerine)
- Create: `tests/features/ticketing/schema.test.ts`
- Create (üretilir): `drizzle/0020_faz6_bilet.sql`, `drizzle/meta/0020_snapshot.json`; Modify: `drizzle/meta/_journal.json`

**Interfaces:**
- Consumes: `pk`, `tstz`, `timestamps`, `createdOnly` (`./columns`); `events`, `eventTables` (`./events`); `tableSeatSlots` (`./seating`, hedef tekil kısıt `table_seat_slots_table_id_id_uq (table_id, id)`); `users` (`./auth`). Şema dosyalarında içe aktarım **göreli**dir (drizzle-kit takma adı çözmez). Test: `createEvent`, `createTable`, `pgErrorCode` (`tests/helpers/factories.ts`), `openOnline(tx, eventId, tableIds)` (`tests/helpers/seating.ts`: masayı `online` yapar ve yuvaları kurar), `pgConstraintOf` (`@/lib/pg-error`), `truncateAll` (`tests/helpers/db.ts`).
- Produces (`ticketing.ts`; sütun/kısıt adları birebir):
  - `orders` (tablo `orders`): `id pk()`; `eventId uuid not null → events.id on delete restrict`; `status text not null default 'pending'`; `pnr text null`; `clientKey uuid not null` (`client_key`); `holdExpiresAt timestamptz not null`; `totalAmount numeric(12,2) not null` (varsayılansız); `currency char(3) not null` (varsayılansız); `buyerFirstName`, `buyerLastName`, `buyerLastNameKey`, `buyerEmail`, `buyerPhone` (`text null`); `termsAcceptedAt timestamptz null`; `paymentProvider text null`; `isDemo boolean not null default false`; `paidAt`, `eticketSentAt` (`timestamptz null`); `...timestamps()`. Kısıtlar: `CHECK orders_status_valid (status IN ('pending','paid','expired'))`, `CHECK orders_total_non_negative (total_amount >= 0)`, `CHECK orders_paid_complete (status <> 'paid' OR (pnr IS NOT NULL AND paid_at IS NOT NULL AND buyer_last_name_key IS NOT NULL AND buyer_email IS NOT NULL AND terms_accepted_at IS NOT NULL AND payment_provider IS NOT NULL))`, `unique orders_pnr_uq (pnr)`, `unique orders_client_key_uq (client_key)`, `index orders_event_status_idx (event_id, status)`, `index orders_pending_expiry_idx (hold_expires_at) WHERE status = 'pending'`.
  - `tickets` (tablo `tickets`): `id pk()`; `orderId uuid not null → orders.id on delete restrict`; `eventId`, `tableId` (`uuid not null`); `seatSlotId uuid null`; `status text not null default 'held'`; `saleCategory text not null`; `unitPrice numeric(12,2) not null`; `qrToken text null`; `checkedInAt timestamptz null`; `checkedInBy uuid → users.id on delete set null`; `checkInGate smallint null`; `...timestamps()`. Kısıtlar: FK `tickets_event_table_fk (event_id, table_id) → event_tables (event_id, id) ON DELETE RESTRICT`; FK `tickets_seat_slot_fk (table_id, seat_slot_id) → table_seat_slots (table_id, id) ON DELETE RESTRICT`; `CHECK tickets_status_valid (status IN ('held','issued','expired'))`; `CHECK tickets_active_has_slot ((status IN ('held','issued')) = (seat_slot_id IS NOT NULL))`; `CHECK tickets_issued_has_qr (status <> 'issued' OR qr_token IS NOT NULL)`; `CHECK tickets_gate_range (check_in_gate BETWEEN 1 AND 9)`; `unique tickets_qr_token_uq (qr_token)`; **`uniqueIndex tickets_active_seat_uq (seat_slot_id) WHERE status IN ('held','issued')`** (mevcut `reservations_active_table_uq` kalıbı: `.where(sql.raw(...))`); `index tickets_order_id_idx (order_id)`; `index tickets_event_table_status_idx (event_id, table_id, status)`.
  - `paymentAttempts` (tablo `payment_attempts`): `id pk()`; `orderId uuid not null → orders.id on delete restrict`; `provider text not null`; `outcome text not null` + `CHECK payment_attempts_outcome_valid (outcome IN ('approved','declined','error'))`; `amount numeric(12,2) not null`; `currency char(3) not null`; `providerRef text null`; `isDemo boolean not null`; `...createdOnly()`; `index payment_attempts_order_id_idx (order_id)`.

- [ ] **Step 1: Başarısız şema testini yaz** (`tests/features/ticketing/schema.test.ts`; `beforeEach(truncateAll)`). Yerel yardımcılar: `onlineTable()` → `{ event, table, slots }` (8 kapasiteli masa, `db.transaction((tx) => openOnline(tx, event.id, [table.id]))`, yuvalar `seat_no` sırasıyla); `order(eventId, o?)` → `orders` satırı (`clientKey: randomUUID()`, `holdExpiresAt` 10 dk sonrası, `totalAmount: "0.00"`, `currency: "TRY"`); `ticket(v)` → `tickets` eklemesi (`saleCategory: "standard"`, `unitPrice: "1500.00"`); `violation(p)` → `{ code: pgErrorCode(e), constraint: pgConstraintOf(e) }`.

```ts
it("aynı yuvaya ikinci etkin bilet eklenemez (çifte satış kısıtı)", async () => {
  const { event, table, slots } = await onlineTable();
  const o = await order(event.id);
  await ticket({ orderId: o.id, eventId: event.id, tableId: table.id, seatSlotId: slots[0].id });
  expect(await violation(ticket({ orderId: o.id, eventId: event.id, tableId: table.id, seatSlotId: slots[0].id })))
    .toEqual({ code: "23505", constraint: "tickets_active_seat_uq" });
});
it("aynı yuvaya 10 eşzamanlı ham ekleme: tam 1 başarı (servis kilidi olmadan indeks tek başına yeter)", async () => {
  const { event, table, slots } = await onlineTable();
  const o = await order(event.id);
  const results = await Promise.allSettled(Array.from({ length: 10 }, () =>
    ticket({ orderId: o.id, eventId: event.id, tableId: table.id, seatSlotId: slots[0].id })));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  for (const r of results) if (r.status === "rejected") expect(pgErrorCode(r.reason)).toBe("23505");
  expect(await db.select().from(tickets)).toHaveLength(1);
});
it("süresi dolan bilet yuvayı bırakır; aynı yuvaya yeni tutma eklenir", /* update status 'expired', seatSlotId null → ikinci held eklenir */);
it("etkin bilet yuvasız, süresi dolan bilet yuvalı olamaz", /* held + seatSlotId null → 23514 tickets_active_has_slot;
  expired + seatSlotId dolu → 23514 tickets_active_has_slot */);
it("issued bilet QR'sız olamaz", /* status 'issued', qrToken null → 23514 tickets_issued_has_qr */);
it("ödenmiş sipariş PNR, alıcı ve onay taşımak zorundadır", /* update orders set status 'paid' (başka alan yok) → 23514 orders_paid_complete;
  pnr, paidAt, buyerLastNameKey, buyerEmail, termsAcceptedAt, paymentProvider dolu → kabul */);
it("sipariş ve bilet durumu sözlük dışı olamaz", /* orders.status 'refunded' → 23514 orders_status_valid; tickets.status 'used' → 23514 tickets_status_valid;
  payment_attempts.outcome 'pending' → 23514 payment_attempts_outcome_valid */);
it("aynı clientKey ve aynı PNR ikinci siparişte reddedilir", /* 23505 orders_client_key_uq; 23505 orders_pnr_uq */);
it("bilet başka masanın yuvasına bağlanamaz", /* tableId = A, seatSlotId = B masasının yuvası → 23503 tickets_seat_slot_fk */);
it("bileti olan yuva ve masa silinemez", /* delete table_seat_slots where id → 23503 tickets_seat_slot_fk;
  delete event_tables where id → 23503 */);
it("siparişi olan etkinlik silinemez", /* delete events → 23503 */);
it("kapı numarası 1-9 dışında olamaz", /* checkInGate 0 → 23514 tickets_gate_range */);
it("hiçbir bilet/sipariş/ödeme sütunu kart verisi taşımaz", () => {
  const names = [orders, tickets, paymentAttempts].flatMap((t) => Object.values(getTableColumns(t)).map((c) => c.name));
  expect(names.filter((n) => /card|pan|cvv|cvc|iban|expiry/i.test(n))).toEqual([]);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/schema.test.ts` → FAIL (tablolar yok).
- [ ] **Step 3:** Şemayı yaz; `npm run db:generate -- --name faz6_bilet`. Üretilen SQL'i oku: üç `CREATE TABLE`, iki bileşik FK, `CREATE UNIQUE INDEX "tickets_active_seat_uq" … WHERE status IN ('held','issued')`, `orders_pending_expiry_idx … WHERE status = 'pending'` bulunmalı; `ALTER TYPE`, `CREATE TYPE`, `DEFAULT 0` (tutar sütunlarında) **bulunmamalı**. Dosya adı `0020_faz6_bilet.sql` değilse (temel dalda `0019_faz5_finans` yoksa ya da numara kaymışsa) entegratöre bildir, numarayı elle değiştirme.
- [ ] **Step 4:** `npm run db:drop-test && npm test` → tümü yeşil (`tests/scripts/migrate-runtime.test.ts`, `migration-journal.test.ts` dahil). `npm run typecheck && npm run lint` temiz.
- [ ] **Step 5:** İki commit: önce `src/db/schema/ticketing.ts` + test (`feat(db): sipariş, bilet ve ödeme denemesi şeması`), sonra **yalnızca** `drizzle/0020_faz6_bilet.sql`, `drizzle/meta/0020_snapshot.json`, `drizzle/meta/_journal.json` (`db: 0020 faz6 bilet migration'ı`). Migration commit'i ayrı tutulur ki entegrasyonda düşürülüp yeniden üretilebilsin.

---

### Task 2: Saf yapı taşları: ad anahtarı, PNR, sipariş belirteci, para

**Files:**
- Create: `src/lib/name-key.ts`, `src/features/ticketing/pnr.ts`, `src/features/ticketing/order-token.ts`, `src/features/ticketing/money.ts`
- Test: `tests/features/ticketing/name-key.test.ts`, `pnr.test.ts`, `order-token.test.ts`, `money.test.ts`

**Interfaces:**
- Consumes: `randomCode(length: number): string`, `normalizeCode(input: string): string` (boşluk/tire atar, büyük harfe çevirir, alfabe dışı karakter varsa `""`), `CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"` (`src/lib/short-code.ts`); `env.BETTER_AUTH_SECRET` (`@/env`); `isUuid` (`@/lib/identifiers`); `signQrToken`, `verifyQrToken` (`@/features/reservations/qr-token`, yalnızca testte, anahtar ayrımını sınamak için). Kalıp: `src/features/invitations/token.ts` (HKDF + HMAC) ve `qr-token.ts` (kanonik base64url, uzunluk sınırı, `timingSafeEqual`).
- Produces:
  - `nameKey(input: string): string` — kırp, `toLocaleUpperCase("tr")`, `İ→I Ş→S Ğ→G Ü→U Ö→O Ç→C`, `\p{L}` dışındaki her şeyi at. `lastNameKeyOf(fullName: string): string` — boşlukla ayrılmış son sözcüğün anahtarı; boş girdi `""`.
  - `PNR_LENGTH = 8`; `generatePnr(): string`; `formatPnr(pnr: string): string` (`XXXX-XXXX`); `parsePnr(input: string): string | null`.
  - `signOrderToken(orderId: string, secret?: string): string`; `verifyOrderToken(token: string, secret?: string): { orderId: string } | null` — biçim `base64url(orderId) + "." + base64url(HMAC-SHA256(HKDF(secret, "order-token-v1"), orderId))`; `secret` varsayılanı `env.BETTER_AUTH_SECRET`; uuid olmayan kimlikte `signOrderToken` `Error` fırlatır; 200 karakterden uzun, kanonik olmayan ya da imzası tutmayan belirteç `null`.
  - `lineTotal(unitPrice: string, quantity: number): string`; `sumMoney(values: readonly string[]): string`; `minMoney(values: readonly string[]): string | null` — hepsi kuruş cinsinden `bigint` ile; girdi `^\d{1,10}(\.\d{1,2})?$` değilse ya da adet pozitif tam sayı değilse `Error`; çıktı her zaman iki ondalıklı.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// name-key.test.ts
it.each([["  Şahin-Öztürk ", "SAHINOZTURK"], ["ışık", "ISIK"], ["İŞÇİ", "ISCI"], ["O'Brien 3", "OBRIEN"],
  ["yılmaz", "YILMAZ"], ["Yilmaz", "YILMAZ"], ["Søren", "SØREN"], ["", ""], ["  12 ", ""]])(
  "nameKey(%j) = %j", (input, key) => expect(nameKey(input)).toBe(key));
it.each([["Ayşe Nur YILMAZ", "YILMAZ"], ["Tek", "TEK"], ["  Ali   Öz  ", "OZ"], ["   ", ""]])(
  "lastNameKeyOf(%j) = %j", (input, key) => expect(lastNameKeyOf(input)).toBe(key));

// pnr.test.ts
it("üretilen PNR 8 karakterdir ve yalnızca kod alfabesini kullanır", () => {
  for (let i = 0; i < 200; i += 1) expect(generatePnr()).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
});
it("gösterim XXXX-XXXX", () => expect(formatPnr("ABCD2345")).toBe("ABCD-2345"));
it.each([["abcd-2345", "ABCD2345"], [" abcd 2345 ", "ABCD2345"], ["ABCD2345", "ABCD2345"],
  ["ABCD234", null], ["ABCD23456", null], ["ABCD234O", null], ["ABCD234!", null], ["", null], ["R234567", null]])(
  "parsePnr(%j) = %j", (input, pnr) => expect(parsePnr(input)).toBe(pnr));

// order-token.test.ts
const ID = "3f2b8c1e-4d5a-4e6f-8a9b-0c1d2e3f4a5b";
it("imzala-doğrula gidiş dönüşü", () => expect(verifyOrderToken(signOrderToken(ID))).toEqual({ orderId: ID }));
it("imzanın tek karakteri değişirse reddedilir", /* son karakteri değiştir → null */);
it("başka kimliğin imzasıyla birleştirilen belirteç reddedilir", /* head(ID) + "." + sig(başka ID) → null */);
it("başka sırla imzalanan belirteç reddedilir", () =>
  expect(verifyOrderToken(signOrderToken(ID, "x".repeat(32)), "y".repeat(32))).toBeNull());
it("QR belirteci sipariş belirteci yerine geçmez; tersi de", () => {
  expect(verifyOrderToken(signQrToken(ID))).toBeNull();
  expect(verifyQrToken(signOrderToken(ID))).toBeNull();
});
it.each(["", "abc", "a.b.c", `${"A".repeat(300)}.x`, "bm90LXV1aWQ.AAAA"])("bozuk belirteç %j → null", (t) =>
  expect(verifyOrderToken(t)).toBeNull());
it("uuid olmayan kimlik imzalanmaz", () => expect(() => signOrderToken("123")).toThrow());

// money.test.ts
it.each([["1250.50", 3, "3751.50"], ["0.10", 3, "0.30"], ["1500", 2, "3000.00"], ["99999999.99", 50, "4999999999.50"]])(
  "lineTotal(%s, %i) = %s", (unit, qty, total) => expect(lineTotal(unit, qty)).toBe(total));
it("toplam kayan nokta hatası üretmez", () => expect(sumMoney(["0.10", "0.20"])).toBe("0.30"));
it("boş toplam 0.00", () => expect(sumMoney([])).toBe("0.00"));
it("en küçük tutar sayısal karşılaştırılır (dizgi sırası değil)", () =>
  expect(minMoney(["1250.00", "900.50", "10000.00"])).toBe("900.50"));
it("boş listede en küçük yoktur", () => expect(minMoney([])).toBeNull());
it.each([["12.345", 1], ["-5.00", 1], ["abc", 1], ["10.00", 0], ["10.00", 1.5]])(
  "geçersiz girdi (%s, %s) hata verir", (unit, qty) => expect(() => lineTotal(unit, qty)).toThrow());
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/name-key.test.ts tests/features/ticketing/pnr.test.ts tests/features/ticketing/order-token.test.ts tests/features/ticketing/money.test.ts` → FAIL (modüller yok).
- [ ] **Step 3:** Dört modülü yaz → aynı komut PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): ad anahtarı, PNR, sipariş belirteci ve para yardımcıları`

---

### Task 3: Satış API sözleşmesi ve satış durumu

**Files:**
- Create: `src/features/sales-api/contract.ts`, `src/features/ticketing/sale-state.ts`
- Test: `tests/features/sales-api/contract.test.ts`, `tests/features/ticketing/sale-state.test.ts`

**Interfaces:**
- Consumes: `zod`; testte `SALE_CATEGORIES` (`@/domain/seating`), `PLANNING_STAGES`/`PlanningStage` (`@/domain/planning-stage`), `EventStatus` (`@/domain/event-status`). **`contract.ts` yalnızca `"zod"` içe aktarır** (`satis/` bu dosyayı birebir kopyalar; `@/` takma adı orada yoktur).
- Produces (`contract.ts`):
  - `SALES_ERROR_CODES = ["invalid","unauthorized","payment_declined","event_not_found","order_not_found","sales_closed","seats_unavailable","leaves_single_seat","whole_table_required","table_not_sellable","limit_exceeded","price_missing","hold_expired","already_paid","rate_limited","payments_disabled","sales_api_disabled"] as const`; `type SalesErrorCode`.
  - `SALES_ERROR_STATUS: Readonly<Record<SalesErrorCode, number>>` — `invalid` 400; `unauthorized` 401; `payment_declined` 402; `event_not_found`, `order_not_found` 404; `sales_closed`, `seats_unavailable`, `leaves_single_seat`, `whole_table_required`, `table_not_sellable`, `limit_exceeded`, `price_missing`, `hold_expired`, `already_paid` 409; `rate_limited` 429; `payments_disabled`, `sales_api_disabled` 503.
  - `SALES_ERROR_MESSAGES: Readonly<Record<SalesErrorCode, string>>` (birebir): `invalid` "İstek geçersiz"; `unauthorized` "Yetkisiz istek"; `payment_declined` "Ödeme reddedildi"; `event_not_found` "Etkinlik bulunamadı"; `order_not_found` "Sipariş bulunamadı"; `sales_closed` "Bu etkinlik için satış açık değil"; `seats_unavailable` "Seçilen masada yeterli boş sandalye yok"; `leaves_single_seat` "Bu adet masada tek boş sandalye bırakıyor; adedi değiştirin ya da kalan sandalyelerin tamamını alın"; `whole_table_required` "Bu masa yalnızca bütün olarak satılır"; `table_not_sellable` "Bu masa satışta değil"; `limit_exceeded` "Sipariş sınırı aşıldı"; `price_missing` "Bu masanın fiyatı henüz belirlenmedi"; `hold_expired` "Tutma süresi doldu"; `already_paid` "Ödenmiş sipariş iptal edilemez"; `rate_limited` "Çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin."; `payments_disabled` "Ödeme şu anda kullanılamıyor"; `sales_api_disabled` "Satış API'si yapılandırılmamış".
  - `DEMO_NOTICE = "DEMO - gerçek ödeme alınmadı"`; `MAX_ORDER_TABLES = 5`; `MAX_BODY_BYTES = 16 * 1024`; `SALES_CATEGORIES = ["standard","premium","vip"] as const`; `SALE_STATES = ["open","not_started","ended","closed"] as const`, `type SaleState`.
  - İstek şemaları (hepsi `z.strictObject`): `createOrderBodySchema` `{ eventId: uuid, items: [{ tableId: uuid, quantity: int 1..50 }] (1..20 öğe), clientKey: uuid }`; `payOrderBodySchema` `{ buyer: { firstName: kırpılmış 1..100, lastName: kırpılmış 1..100, email: z.email ≤ 254, phone?: kırpılmış 1..32 }, acceptTerms: z.literal(true), payment: { provider: z.literal("demo"), action: z.enum(["approve","decline"]) } }`; `lookupBodySchema` `{ pnr: kırpılmış 1..32, lastName: kırpılmış 1..100 }`. Türler `CreateOrderBody`, `PayOrderBody`, `LookupBody`.
  - Yanıt şemaları (hepsi `z.strictObject`; `satis` de bunlarla doğrular): `eventCardSchema`, `eventsResponseSchema` (`{ events }`), `planTablePublicSchema`, `eventDetailSchema`, `availabilitySchema`, `orderResponseSchema`, `lookupResponseSchema` (`{ orderToken }`), `errorBodySchema` (`{ error: { code: string, message: string, details?: record } }`). Türler (şemadan çıkarılır, sözleşme §4.4 ile birebir):
    - `EventCard = { id: string; name: string; startsAt: string; endsAt: string | null; artistName: string | null; eventType: string | null; currency: string; minPrice: string | null; saleState: SaleState }`
    - `PlanTablePublic = { id: string; label: string; x: number; y: number; rotation: number; shape: "round" | "rectangle" | "square"; isLoca: boolean; sellable: boolean; category: "standard" | "premium" | "vip" | null; seats: number | null; wholeOnly: boolean }`
    - `EventDetail = EventCard & { description: string | null; sale: { state: SaleState; opensAt: string | null; closesAt: string | null; holdMinutes: number; maxSeatsPerOrder: number; blockSingleLeftover: boolean; demo: boolean }; prices: { category: "standard" | "premium" | "vip"; label: string; price: string }[]; plan: { canvas: { width: number; height: number }; tables: PlanTablePublic[]; decor: unknown[]; lines: unknown[] } }`
    - `Availability = { at: string; tables: { id: string; free: number }[] }`
    - `OrderResponse = { orderId: string; eventId: string; eventName: string; startsAt: string; status: "pending" | "paid" | "expired"; holdExpiresAt: string; currency: string; total: string; isDemo: boolean; pnr: string | null; items: { tableId: string; tableLabel: string; category: "standard" | "premium" | "vip"; quantity: number; unitPrice: string }[]; tickets: { ticketId: string; tableId: string; tableLabel: string; qrPayload: string }[]; orderToken: string; demoNotice: string | null }`
- Produces (`sale-state.ts`, saf): `saleStateOf(input: { planningStage: PlanningStage; status: EventStatus; saleStartsAt: Date | null; saleEndsAt: Date | null; providerActive: boolean; now: Date }): SaleState | null` — `null` = satış yüzeyinde görünmez (aşama `on_sale`/`sales_closed` değil ya da durum `published`/`active` değil). Sıra: aşama `sales_closed` → `"closed"`; `now < saleStartsAt` → `"not_started"`; `now >= saleEndsAt` → `"ended"`; `!providerActive` → `"closed"`; aksi `"open"`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// contract.test.ts
const UUID = "3f2b8c1e-4d5a-4e6f-8a9b-0c1d2e3f4a5b";
const pay = { buyer: { firstName: "Ayşe", lastName: "Yılmaz", email: "ayse@example.com" }, acceptTerms: true,
  payment: { provider: "demo", action: "approve" } };
it("sözleşme dosyası yalnızca zod içe aktarır (satis birebir kopyalar)", () => {
  const source = readFileSync(path.resolve(import.meta.dirname, "../../../src/features/sales-api/contract.ts"), "utf8");
  const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);
  expect(imports).toEqual(["zod"]);
});
it("her hata kodunun HTTP durumu ve Türkçe mesajı vardır", () => {
  expect(Object.keys(SALES_ERROR_STATUS).sort()).toEqual([...SALES_ERROR_CODES].sort());
  expect(Object.keys(SALES_ERROR_MESSAGES).sort()).toEqual([...SALES_ERROR_CODES].sort());
  expect(SALES_ERROR_STATUS).toMatchObject({ invalid: 400, unauthorized: 401, payment_declined: 402, order_not_found: 404,
    seats_unavailable: 409, hold_expired: 409, rate_limited: 429, payments_disabled: 503, sales_api_disabled: 503 });
});
it("kategori kopyası alan sözlüğüyle aynıdır", () => expect(SALES_CATEGORIES).toEqual(SALE_CATEGORIES));
it("ödeme gövdesi kart alanı kabul etmez", () => {
  expect(payOrderBodySchema.safeParse({ ...pay, payment: { ...pay.payment, cardNumber: "4111111111111111" } }).success).toBe(false);
  expect(payOrderBodySchema.safeParse({ ...pay, card: { number: "4111111111111111" } }).success).toBe(false);
});
it("koşullar onaylanmadan ödeme gövdesi geçersizdir", () =>
  expect(payOrderBodySchema.safeParse({ ...pay, acceptTerms: false }).success).toBe(false));
it("yalnızca demo sağlayıcı ve approve/decline kabul edilir", /* provider "iyzico" → false; action "capture" → false */);
it("ad 100, e-posta 254 karakteri aşamaz; ad kırpılır", /* firstName "a".repeat(101) → false;
  email `${"a".repeat(250)}@x.co` → false; firstName "  Ayşe " → parse sonucu "Ayşe" */);
it("tutma gövdesi: kimlikler uuid, adet 1-50 tam sayı, en az bir kalem, fazladan alan yok", /* quantity 0, 51, 1.5 → false;
  items [] → false; eventId "x" → false; { …, coupon: "X" } → false; 6 kalem → true (5 masa sınırı serviste) */);
it("arama gövdesi fazladan alan kabul etmez", /* { pnr, lastName, email } → false */);
it("sipariş yanıtı şeması alıcı alanı kabul etmez (sızıntı şemada yakalanır)", /* geçerli OrderResponse örneği → true;
  aynı nesne + buyerEmail → false; + buyer → false */);

// sale-state.test.ts
const base = { planningStage: "on_sale", status: "published", saleStartsAt: null, saleEndsAt: null, providerActive: true,
  now: new Date("2027-01-01T10:00:00Z") } as const;
it.each([
  ["satışta, pencere yok", {}, "open"],
  ["aktif etkinlik", { status: "active" }, "open"],
  ["başlangıçtan önce", { saleStartsAt: new Date("2027-01-01T10:00:01Z") }, "not_started"],
  ["bitiş anında", { saleEndsAt: new Date("2027-01-01T10:00:00Z") }, "ended"],
  ["sağlayıcı yok", { providerActive: false }, "closed"],
  ["satış kapalı aşaması", { planningStage: "sales_closed" }, "closed"],
  ["satış kapalı, pencere geçmiş olsa da closed", { planningStage: "sales_closed", saleEndsAt: new Date("2026-12-01T00:00:00Z") }, "closed"],
  ["fiyatlandı aşaması görünmez", { planningStage: "priced" }, null],
  ["taslak görünmez", { status: "draft" }, null],
  ["tamamlanmış görünmez", { status: "completed" }, null],
  ["iptal görünmez", { status: "cancelled" }, null],
])("%s", (_, patch, expected) => expect(saleStateOf({ ...base, ...patch })).toBe(expected));
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-api/contract.test.ts tests/features/ticketing/sale-state.test.ts` → FAIL.
- [ ] **Step 3:** `contract.ts` ve `sale-state.ts` dosyalarını yaz → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(sales-api): v1 sözleşmesi ve satış durumu`

---

### Task 4: Ortam değişkenleri ve ödeme sağlayıcı kaydı (demo POS koruması)

**Files:**
- Modify: `src/env.ts`, `.env.example`, `tests/env.test.ts`, `../docker-compose.yml`, `../docker-compose.coolify.yaml`, `../DEPLOYMENT.md`
- Create: `src/features/ticketing/payment/provider.ts`, `demo.ts`, `registry.ts`
- Test: `tests/features/ticketing/payment.test.ts`

**Interfaces:**
- Consumes: mevcut `envSchema`, `parseEnv(input: Record<string, string | undefined>): Env`, `Env` (`src/env.ts`; boş dizgiyi tanımsız sayan `QR_SIGNING_KEY` ön işleme kalıbı ve `superRefine` içindeki üretim denetimleri — `NODE_ENV === "production"` ve `NEXT_PHASE !== "phase-production-build"`).
- Produces (`env.ts`; üçü de boş/boşluk dizgide tanımsız sayılır):
  - `SALES_API_SECRET?: string` — en az 32 karakter ("en az 32 karakter olmalıdır").
  - `PAYMENT_PROVIDER: "demo" | "disabled"` — verilmezse `NODE_ENV` `development`/`test` iken `"demo"`, `production` iken `"disabled"`; başka her değer (büyük/küçük harf farkı dahil) `parseEnv` hatasıdır.
  - `SALES_SITE_URL?: string` — sondaki `/` atılır; üretimde (derleme evresi dışında) `https://` ile başlamalıdır ("üretimde https:// ile başlamalıdır").
- Produces (`payment/provider.ts`): `type PaymentRequest = { provider: "demo"; action: "approve" | "decline" }`; `type PaymentResult = { outcome: "approved" | "declined"; providerRef: string }`; `interface PaymentProvider { readonly id: string; readonly isDemo: boolean; start(input: { orderId: string; amount: string; currency: string; request: PaymentRequest }): Promise<PaymentResult>; verifyCallback?(payload: unknown): Promise<PaymentResult>; refund?(input: { orderId: string; amount: string }): Promise<void> }`.
- Produces (`payment/demo.ts`): `demoProvider: PaymentProvider` — `id: "demo"`, `isDemo: true`; `start` `request.action`'a göre `approved`/`declined`, `providerRef: "demo-" + randomUUID()`; `verifyCallback`/`refund` **tanımlanmaz**.
- Produces (`payment/registry.ts`): `resolveProvider(setting: Env["PAYMENT_PROVIDER"]): PaymentProvider | null` (saf: `"demo"` → `demoProvider`, `"disabled"` → `null`); `activeProvider(): PaymentProvider | null` (= `resolveProvider(env.PAYMENT_PROVIDER)`).
- `.env.example`: üç ad, **boş değerle** ve birer satır Türkçe açıklamayla (sır üretim komutu: `openssl rand -base64 48`; `PAYMENT_PROVIDER` için "demo | disabled; üretimde varsayılan disabled, demo gerçek ödeme almaz"). Compose dosyalarında web ortamına (`docker-compose.yml` `web.environment`, `docker-compose.coolify.yaml` `x-web-env`): `SALES_API_SECRET: ${SALES_API_SECRET:-}`, `PAYMENT_PROVIDER: ${PAYMENT_PROVIDER:-disabled}`, `SALES_SITE_URL: ${SALES_SITE_URL:-}`. `DEPLOYMENT.md` ortam tablosuna üç satır + not: "Faz 7'de `/api/sales/*` için iç ağ yönlendirme kısıtı eklenene dek tek koruma `SALES_API_SECRET`'tır; sır tanımlanmadan uçlar `503` döner. `PAYMENT_PROVIDER=demo` gerçek ödeme almaz; canlı satışta kullanılmaz."

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/env.test.ts (mevcut `valid` nesnesiyle; yeni describe "satış ve ödeme")
const prod = { ...valid, NODE_ENV: "production", BETTER_AUTH_URL: "https://eventflow.example.com", TRUSTED_IP_HEADER: "x-real-ip" };
it("geliştirme ve testte ödeme sağlayıcı varsayılanı demo", () => {
  expect(parseEnv(valid).PAYMENT_PROVIDER).toBe("demo");
  expect(parseEnv({ ...valid, NODE_ENV: "development" }).PAYMENT_PROVIDER).toBe("demo");
});
it("üretimde PAYMENT_PROVIDER verilmezse ya da boşsa disabled", () => {
  expect(parseEnv(prod).PAYMENT_PROVIDER).toBe("disabled");
  expect(parseEnv({ ...prod, PAYMENT_PROVIDER: "" }).PAYMENT_PROVIDER).toBe("disabled");
  expect(parseEnv({ ...prod, PAYMENT_PROVIDER: "  " }).PAYMENT_PROVIDER).toBe("disabled");
});
it("üretimde demo yalnızca açıkça yazılırsa etkindir", () =>
  expect(parseEnv({ ...prod, PAYMENT_PROVIDER: "demo" }).PAYMENT_PROVIDER).toBe("demo"));
it.each(["DEMO", "Demo", "true", "1", "on", "test"])("tanınmayan PAYMENT_PROVIDER %j açılışta hata verir", (value) =>
  expect(() => parseEnv({ ...prod, PAYMENT_PROVIDER: value })).toThrow(/PAYMENT_PROVIDER/));
it("üretim derleme evresinde de varsayılan disabled", () =>
  expect(parseEnv({ ...valid, NODE_ENV: "production", NEXT_PHASE: "phase-production-build" }).PAYMENT_PROVIDER).toBe("disabled"));
it("SALES_API_SECRET isteğe bağlıdır; 31 karakter reddedilir, boş tanımsız sayılır", () => {
  expect(parseEnv(valid).SALES_API_SECRET).toBeUndefined();
  expect(parseEnv({ ...valid, SALES_API_SECRET: "" }).SALES_API_SECRET).toBeUndefined();
  expect(() => parseEnv({ ...valid, SALES_API_SECRET: "a".repeat(31) })).toThrow(/SALES_API_SECRET/);
  expect(parseEnv({ ...valid, SALES_API_SECRET: "a".repeat(32) }).SALES_API_SECRET).toHaveLength(32);
});
it("SALES_SITE_URL üretimde https:// olmalı; sondaki eğik çizgi atılır", () => {
  expect(() => parseEnv({ ...prod, SALES_SITE_URL: "http://bilet.example.com" })).toThrow(/SALES_SITE_URL/);
  expect(parseEnv({ ...prod, SALES_SITE_URL: "https://bilet.example.com/" }).SALES_SITE_URL).toBe("https://bilet.example.com");
  expect(parseEnv({ ...valid, SALES_SITE_URL: "http://localhost:3370" }).SALES_SITE_URL).toBe("http://localhost:3370");
});

// tests/features/ticketing/payment.test.ts
it("kayıt: disabled → sağlayıcı yok, demo → demo sağlayıcı", () => {
  expect(resolveProvider("disabled")).toBeNull();
  expect(resolveProvider("demo")).toBe(demoProvider);
});
it("demo sağlayıcı kendini demo olarak işaretler ve yalnızca istenen sonucu döner", async () => {
  expect(demoProvider).toMatchObject({ id: "demo", isDemo: true });
  const input = { orderId: randomUUID(), amount: "3000.00", currency: "TRY" };
  const ok = await demoProvider.start({ ...input, request: { provider: "demo", action: "approve" } });
  expect(ok.outcome).toBe("approved");
  expect(ok.providerRef).toMatch(/^demo-/);
  expect((await demoProvider.start({ ...input, request: { provider: "demo", action: "decline" } })).outcome).toBe("declined");
  expect(demoProvider.verifyCallback).toBeUndefined();
  expect(demoProvider.refund).toBeUndefined();
});
it("demo sağlayıcıyı yalnızca kayıt dosyası içe aktarır (başka yoldan etkinleşemez)", () => {
  // src/ altındaki tüm .ts/.tsx dosyalarını gez; /payment\/demo["']|from\s+["']\.\/demo["']/ eşleşenlerin
  // src köküne göreli yolları tam olarak ["features/ticketing/payment/registry.ts"] olmalı.
});
it("compose dosyaları ödeme sağlayıcıyı varsayılan olarak kapalı geçirir", () => {
  const root = path.resolve(import.meta.dirname, "../../../..");
  for (const file of ["docker-compose.yml", "docker-compose.coolify.yaml"]) {
    const text = readFileSync(path.join(root, file), "utf8");
    expect(text).toContain("PAYMENT_PROVIDER: ${PAYMENT_PROVIDER:-disabled}");
    expect(text).not.toMatch(/PAYMENT_PROVIDER:\s*demo/);
    expect(text).toContain("SALES_API_SECRET: ${SALES_API_SECRET:-}");
  }
});
it(".env.example üç adı değersiz taşır", () => {
  const text = readFileSync(path.resolve(import.meta.dirname, "../../../.env.example"), "utf8");
  for (const name of ["SALES_API_SECRET", "PAYMENT_PROVIDER", "SALES_SITE_URL"]) expect(text).toMatch(new RegExp(`^${name}=$`, "m"));
});
```

- [ ] **Step 2:** `npx vitest run tests/env.test.ts tests/features/ticketing/payment.test.ts` → FAIL.
- [ ] **Step 3:** `env.ts`, `payment/*`, `.env.example`, compose dosyaları ve `DEPLOYMENT.md` değişikliklerini yap → PASS. `.env.local` dosyasına **dokunma**, içeriğini yazdırma.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil (mevcut `tests/env.test.ts` ve `tests/scripts/*` testleri değişmeden geçer). Commit (dosyalar tek tek eklenir; kökteki üç dosya `git add ../docker-compose.yml ../docker-compose.coolify.yaml ../DEPLOYMENT.md`): `feat(ticketing): ödeme sağlayıcı arayüzü, demo POS ve ortam koruması`

---

### Task 5: Tutma çekirdeği: `createHold`, sipariş görünümü, eşzamanlılık

**Files:**
- Create: `src/features/ticketing/internal.ts`, `src/features/ticketing/orders-service.ts`, `tests/helpers/ticketing.ts`, `tests/features/ticketing/fixtures.ts`
- Test: `tests/features/ticketing/hold.test.ts`, `tests/features/ticketing/hold-concurrency.test.ts`

**Interfaces:**
- Consumes:
  - Task 1 tabloları `orders`, `tickets`; Task 2 `lineTotal`, `sumMoney`; Task 3 `SalesErrorCode`, `SALES_ERROR_MESSAGES`, `MAX_ORDER_TABLES`, `saleStateOf`; Task 4 `PaymentProvider`, `activeProvider`.
  - Faz 4: `getSaleSettings(ex: Db | Tx, eventId: string): Promise<SaleSettings>` (`type SaleSettings = { eventId: string; sharedTables: boolean; blockSingleLeftover: boolean; locaOnline: boolean; holdMinutes: number; maxSeatsPerOrder: number; saleStartsAt: Date | null; saleEndsAt: Date | null; currency: string }`, `@/features/seating/settings-service`); `getSeatPrices(ex: Db | Tx, eventId: string): Promise<Record<SaleCategory, { finalPrice: string | null; recommendedPrice: string | null; coefficient: string }>>` (`@/features/seating/prices`); `type SaleCategory` (`@/domain/seating`); `eventTables.{saleCategory, allocation, isLoca}`, `tableSeatSlots` (`@/db/schema`).
  - Mevcut: `lockEvent(tx: Tx, actor: Actor, eventId: string, notFound?: string)` (`@/features/reservations/internal`, etkinliği `FOR SHARE` kilitler, yoksa `DomainError("not_found")`); `publish(tx, { type: "seats.changed", eventId, id: tableId })` (`@/features/realtime/publish`); `DomainError` (`@/lib/action`); `pgCodeOf`, `pgConstraintOf` (`@/lib/pg-error`); `Db`, `Tx` (`@/db/client`); `Actor` (`@/features/auth/session`).
  - Test: `createEvent`, `createTable` (`tests/helpers/factories.ts`; `createTable(ex, eventId, { label, capacity, isLoca, saleCategory, sellableSeats, allocation })`), `setStage(ex, eventId, stage)` (`tests/helpers/planning.ts`), `openOnline(tx, eventId, tableIds)`, `setFinalPrices(ex, eventId, prices)`, `setSaleSettings(ex, eventId, patch)` (`tests/helpers/seating.ts`), `watchEvents(eventId)` (`tests/features/realtime/emitted.ts`), `truncateAll`.
- Produces (`internal.ts`): `SALES_ACTOR: Actor` = `{ id: "00000000-0000-0000-0000-000000000000", username: "sales-api", role: "user", staffId: null, memberships: [], permissions: [] }` (yalnızca `Actor` isteyen mevcut imzalar için; hiçbir izni yoktur).
- Produces (`orders-service.ts`):
  - `type HoldItem = { tableId: string; quantity: number }`
  - `type OrderView = { orderId: string; eventId: string; eventName: string; startsAt: string; status: "pending" | "paid" | "expired"; holdExpiresAt: string; currency: string; total: string; isDemo: boolean; pnr: string | null; items: { tableId: string; tableLabel: string; category: SaleCategory; quantity: number; unitPrice: string }[]; tickets: { ticketId: string; tableId: string; tableLabel: string; qrPayload: string }[] }` — `status` zaman duyarlıdır: satır `pending` ve `hold_expires_at <= clock_timestamp()` ise `"expired"`; `items` biletlerden masa başına toplanır (etikete göre sıralı); `tickets` yalnızca `paid` iken doludur.
  - `class SalesError extends DomainError { readonly salesCode: SalesErrorCode; readonly details?: Record<string, unknown>; constructor(salesCode: SalesErrorCode, details?: Record<string, unknown>, message?: string) }` — mesaj varsayılanı `SALES_ERROR_MESSAGES[salesCode]`; `DomainError.code`: `event_not_found`/`order_not_found` → `"not_found"`, `invalid` → `"invalid"`, diğerleri `"conflict"`.
  - `type OrderDeps = { provider?: PaymentProvider | null; generatePnr?: () => string; onPaid?: (orderId: string) => void }` (`provider` verilmezse `activeProvider()`).
  - `createHoldWithOutcome(db: Db, input: { eventId: string; items: HoldItem[]; clientKey: string }, deps?: OrderDeps): Promise<{ order: OrderView; created: boolean }>`
  - `createHold(db: Db, input: { eventId: string; items: HoldItem[]; clientKey: string }, deps?: OrderDeps): Promise<OrderView>`
  - `getOrderView(ex: Db | Tx, orderId: string): Promise<OrderView | null>`
- Produces (`tests/helpers/ticketing.ts`): `createPendingHold(db: Db, input: { eventId: string; items: HoldItem[]; clientKey?: string }): Promise<OrderView>` (anahtar verilmezse `randomUUID()`); `expireOrder(ex: Pick<Db, "execute">, orderId: string): Promise<void>` (`hold_expires_at`'i `clock_timestamp() - interval '1 second'` yapar; satır `pending` kalır — süpürmez).
- Produces (`tests/features/ticketing/fixtures.ts`): `PRICES = { standard: "1500.00", premium: "2500.00", vip: "4000.00" } as const`; `saleEvent(o?: { tables?: { label?: string; capacity?: number; sellableSeats?: number | null; category?: SaleCategory; isLoca?: boolean }[]; settings?: Partial<SaleSettings>; prices?: Partial<Record<SaleCategory, string>>; stage?: PlanningStage; status?: EventStatus }): Promise<{ event: EventRow; tables: EventTableRow[] }>` (varsayılan: `published` + `on_sale`, tek masa `A1` 8 kişilik `standard`, hepsi `allocation: "pending"` ile yaratılıp `openOnline` ile açılır, `PRICES` kesin fiyat, ayarlar varsayılan); `activeTickets(tableId: string)` (durumu `held`/`issued` satırlar); `settle<T>(calls: (() => Promise<T>)[]): Promise<{ ok: PromiseFulfilledResult<T>[]; failed: PromiseRejectedResult[] }>`; `salesCodes(failed: PromiseRejectedResult[]): SalesErrorCode[]` (her nedenin `SalesError` olduğunu `expect` eder); `caughtSales(p: Promise<unknown>): Promise<SalesError>`.

`createHoldWithOutcome` sırası:
1. `clientKey` ile sipariş varsa (işlem dışı okuma) `{ order, created: false }` döner; gövde karşılaştırılmaz.
2. Kalemler masa kimliğine göre birleştirilir (aynı `tableId` adetleri toplanır) ve kimlik artan sıraya konur.
3. Tek işlem: `lockEvent(tx, SALES_ACTOR, eventId)` (`DomainError not_found` → `SalesError("event_not_found")`) → ayarlar → `saleStateOf(...)` (`now` = `new Date()`; `null` → `event_not_found`, `"open"` değilse `sales_closed`) → masa satırları **tek sorguda, kimlik artan sırayla `FOR UPDATE`** → kural denetimleri (bu görevde yalnızca: masa bu etkinlikte yok ya da `allocation !== "online"` → `table_not_sellable`; boş yuva sayısı adetten azsa `seats_unavailable` `{ tableId, free }`; kategori kesin fiyatı yoksa `price_missing` — kalan kurallar Task 6) → sipariş satırı (`status: "pending"`, `hold_expires_at = clock_timestamp() + holdMinutes dakika` SQL'de, `total_amount = sumMoney(kalem toplamları)`, `currency = settings.currency`) → her masa için etkin bileti olmayan yuvalardan `seat_no` sırasıyla `quantity` kadarı seçilip `tickets` satırları (`status: "held"`, `sale_category` ve `unit_price` anlık görüntü) → masa başına `seats.changed`.
4. Hata eşleme (işlem dışında): `23505` + `orders_client_key_uq` → mevcut siparişi oku, `{ created: false }`; `23505` + `tickets_active_seat_uq` → `SalesError("seats_unavailable", { tableId })`. Boş yuva sayımı: yuvayı tutan `held`/`issued` satır varsa yuva doludur (süresi dolanların süpürülmesi Task 7'de eklenir).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// hold.test.ts
it("tutma: bekleyen sipariş, anlık fiyat, tam toplam, süre ayardan", async () => {
  const { event, tables: [a1] } = await saleEvent({ settings: { holdMinutes: 7 } });
  const before = Date.now();
  const order = await createHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 3 }], clientKey: randomUUID() });
  expect(order).toMatchObject({ eventId: event.id, eventName: event.name, status: "pending", currency: "TRY", total: "4500.00",
    isDemo: false, pnr: null, tickets: [],
    items: [{ tableId: a1.id, tableLabel: "A1", category: "standard", quantity: 3, unitPrice: "1500.00" }] });
  const ttl = new Date(order.holdExpiresAt).getTime() - before;
  expect(ttl).toBeGreaterThan(7 * 60_000 - 5_000);
  expect(ttl).toBeLessThan(7 * 60_000 + 5_000);
  const held = await activeTickets(a1.id);
  expect(held).toHaveLength(3);
  expect(new Set(held.map((t) => t.seatSlotId)).size).toBe(3);
  expect(held.every((t) => t.status === "held" && t.qrToken === null && t.unitPrice === "1500.00")).toBe(true);
});
it("iki masalı sipariş: kalemler etikete göre, toplam kuruşu kuruşuna", /* A1 standard ×2 (1500.00) + B1 vip ×1 (4000.50) →
  total "7000.50"; items etiket sırasıyla 2 öğe */);
it("aynı masa iki kalemde gelirse adetler birleşir", /* [{a1,2},{a1,1}] → items [{ quantity: 3 }], 3 bilet */);
it("fiyat sonradan değişse de tutulan siparişin birim fiyatı ve toplamı değişmez", /* hold → setFinalPrices standard "9999.00" →
  getOrderView total "4500.00", unitPrice "1500.00"; yeni tutma "9999.00" ile */);
it("aynı clientKey aynı siparişi döndürür ve yeni bilet üretmez", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const input = { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }], clientKey: randomUUID() };
  const first = await createHoldWithOutcome(db, input);
  const again = await createHoldWithOutcome(db, { ...input, items: [{ tableId: a1.id, quantity: 5 }] });
  expect(first.created).toBe(true);
  expect(again.created).toBe(false);
  expect(again.order.orderId).toBe(first.order.orderId);
  expect(await activeTickets(a1.id)).toHaveLength(2);
});
it("online olmayan ya da başka etkinliğin masası satılamaz", /* allocation casino / pending / closed ve başka etkinliğin masası →
  her biri table_not_sellable; sipariş ve bilet tablosu boş */);
it("yeterli boş yuva yoksa seats_unavailable ve kalan sayı", /* 8'lik masada 6 tutulu → 3 iste →
  salesCode "seats_unavailable", details { tableId, free: 2 } */);
it("kategorinin kesin fiyatı yoksa price_missing", /* saleEvent({ prices: {} }) → price_missing */);
it("çok kalemli siparişte ikinci kalem başarısızsa hiçbir şey yazılmaz", /* [{a1,2},{casinoMasa,1}] → table_not_sellable;
  orders 0 satır, tickets 0 satır */);
it("olmayan etkinlik event_not_found; satışta olmayan etkinlik sales_closed", /* randomUUID → event_not_found;
  stage "sales_closed" → sales_closed; deps { provider: null } → sales_closed */);
it("tutma seats.changed yayar, masa kimliğiyle", /* watchEvents(event.id) → { type: "seats.changed", id: a1.id } */);
it("getOrderView olmayan sipariş için null", /* randomUUID → null */);

// hold-concurrency.test.ts (her çağrı `db` alır; `db.transaction` havuzdan kendi bağlantısını çeker)
it("3 boş sandalyeli masaya 12 eşzamanlı tekli tutma: tam 3 başarı, etkin bilet 3, hepsi farklı yuvada", async () => {
  const { event, tables: [t] } = await saleEvent({ tables: [{ capacity: 3 }], settings: { blockSingleLeftover: false } });
  const { ok, failed } = await settle(Array.from({ length: 12 }, () => () =>
    createHold(db, { eventId: event.id, items: [{ tableId: t.id, quantity: 1 }], clientKey: randomUUID() })));
  expect(ok).toHaveLength(3);
  expect(salesCodes(failed)).toEqual(Array(9).fill("seats_unavailable"));
  const held = await activeTickets(t.id);
  expect(held).toHaveLength(3);
  expect(new Set(held.map((x) => x.seatSlotId)).size).toBe(3);
  expect(await db.select().from(orders)).toHaveLength(3);
});
it("8 sandalyeli masaya 6 eşzamanlı üçlü tutma: tam 2 başarı, 6 bilet; kalan 2 sandalye satılmadı", /* blockSingleLeftover false;
  ok 2, failed 4 hepsi seats_unavailable; activeTickets 6; başarısız siparişlerden satır yok (orders 2) */);
it("iki masayı ters sırayla isteyen 6 eşzamanlı tutma kilitlenmez", /* A,B 8'lik; 3 istek [A,B], 3 istek [B,A], adet 1 →
  6 fulfilled; hiçbir neden ham pg hatası (40P01) değil; A'da 6, B'de 6 etkin bilet */);
it("aynı clientKey ile 5 eşzamanlı istek: tek sipariş, tek bilet kümesi", /* 5 fulfilled; orderId kümesi 1 elemanlı;
  orders 1 satır; activeTickets 2 */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/hold.test.ts tests/features/ticketing/hold-concurrency.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `internal.ts`, `orders-service.ts`, test yardımcıları ve fixture'ları yaz → PASS. Eşzamanlılık dosyasını art arda 5 kez koştur (`for i in 1 2 3 4 5; do npx vitest run tests/features/ticketing/hold-concurrency.test.ts || break; done`) → beşi de yeşil.
- [ ] **Step 4:** Çift katman kanıtı (commit edilmez): masa satırı sorgusundaki `FOR UPDATE`'i geçici olarak kaldır ve eşzamanlılık dosyasını koştur → "tam 3 başarı" ve "tam 2 başarı" testlerinde etkin bilet sayısı yine kapasiteyi **aşmamalı** (indeks `seats_unavailable`'a çevrilir; başarı sayısı kilitsiz hâlde daha az olabilir). Aşıyorsa hata eşlemesi ya da indeks yanlıştır. Kilidi geri koy.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): süreli tutma ve sipariş görünümü`

---

### Task 6: Satış kuralları: sınırlar, tek kalan sandalye, bütün masa, loca

**Files:**
- Modify: `src/features/ticketing/orders-service.ts`
- Test: `tests/features/ticketing/hold-rules.test.ts`

**Interfaces:**
- Consumes: Task 5 `createHold`, `SalesError`, fixture'lar (`saleEvent`, `caughtSales`, `activeTickets`); `SaleSettings.{sharedTables, blockSingleLeftover, maxSeatsPerOrder}`; `MAX_ORDER_TABLES` (Task 3); `eventTables.isLoca`; `createPendingHold` (`tests/helpers/ticketing.ts`).
- Produces: `createHold` kural denetimleri (imza değişmez). Sıra ve ayrıntılar:
  1. Satış durumu (Task 5).
  2. Sınırlar: ayrık masa sayısı `> MAX_ORDER_TABLES` ya da toplam adet `> maxSeatsPerOrder` → `limit_exceeded` (`details: { maxTables: 5, maxSeats }`).
  3. Masa başına, kimlik artan sırayla, ilk ihlalde durur: (a) `table_not_sellable`; (b) bütün masa: `wholeOnly = !sharedTables || isLoca`; `wholeOnly` ve `quantity !== seats` (`seats` = masanın yuva sayısı) → `whole_table_required` `{ tableId, seats }`; (c) `quantity > free` → `seats_unavailable` `{ tableId, free }`; (d) `blockSingleLeftover` ve `free - quantity === 1` → `leaves_single_seat` `{ tableId }`; (e) `price_missing`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
const hold = (eventId: string, items: HoldItem[]) => createHold(db, { eventId, items, clientKey: randomUUID() });

it("tek kalan sandalye: 8'lik masada 7 reddedilir, 6 ve 8 kabul edilir", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const err = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 7 }]));
  expect(err.salesCode).toBe("leaves_single_seat");
  expect(err.details).toEqual({ tableId: a1.id });
  expect(await activeTickets(a1.id)).toHaveLength(0);
  await hold(event.id, [{ tableId: a1.id, quantity: 6 }]);                    // 2 boş kalır: serbest
  expect((await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 1 }]))).salesCode).toBe("leaves_single_seat");
  await hold(event.id, [{ tableId: a1.id, quantity: 2 }]);                    // kalanın tamamı: serbest
  expect(await activeTickets(a1.id)).toHaveLength(8);
});
it("tek kalan sandalye kuralı kapalıyken 7 alınır", /* settings { blockSingleLeftover: false } → 7 bilet */);
it("masada zaten tek boş sandalye varsa o sandalye alınabilir", /* kural kapalıyken 7 tut → kuralı aç (setSaleSettings) →
  quantity 1 kabul (0 kalır) */);
it("paylaşımlı masa kapalıyken kısmi alım whole_table_required; tamamı alınır", async () => {
  const { event, tables: [a1] } = await saleEvent({ settings: { sharedTables: false } });
  const err = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 3 }]));
  expect(err.salesCode).toBe("whole_table_required");
  expect(err.details).toEqual({ tableId: a1.id, seats: 8 });
  await hold(event.id, [{ tableId: a1.id, quantity: 8 }]);
  const second = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 8 }]));
  expect(second.salesCode).toBe("seats_unavailable");
  expect(second.details).toEqual({ tableId: a1.id, free: 0 });
});
it("loca, paylaşımlı masa açık olsa da yalnızca bütün satılır", /* tables [{ isLoca: true, capacity: 6 }],
  settings { sharedTables: true, locaOnline: true } → 2 iste → whole_table_required { seats: 6 }; 6 → kabul */);
it("bütün masa, satılabilir sandalye sayısına göredir (kapasiteye değil)", /* capacity 8, sellableSeats 6, sharedTables false →
  8 iste → whole_table_required { seats: 6 }; 6 → kabul */);
it("bütün satılan masada tek kalan sandalye kuralı devreye girmez", /* sharedTables false, blockSingleLeftover true, 8 → kabul */);
it("5'ten fazla masa limit_exceeded", /* 6 masa × 1 → limit_exceeded, details { maxTables: 5, maxSeats: 12 }; 5 masa → kabul */);
it("sipariş başına azami adet aşılırsa limit_exceeded", /* settings { maxSeatsPerOrder: 4 }; [{a1,3},{b1,2}] → limit_exceeded;
  [{a1,2},{b1,2}] → kabul */);
it("satış penceresi: başlamadıysa ve bittiyse sales_closed", /* saleStartsAt yarın → sales_closed; saleEndsAt dün → sales_closed */);
it("taslak ya da fiyatlandı aşamasındaki etkinlik event_not_found", /* status "draft" → event_not_found; stage "priced" → event_not_found */);
it("ihlal sırası: sınır, masa kurallarından önce gelir", /* maxSeatsPerOrder 4, sharedTables false, 5 iste → limit_exceeded */);
it("reddedilen her istekte sipariş ve bilet tablosu değişmez", /* yukarıdaki ret durumlarından üçünde orders/tickets satır sayısı aynı */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/hold-rules.test.ts` → FAIL (kurallar yok; 7'lik alım başarılı oluyor).
- [ ] **Step 3:** Kural denetimlerini ekle → PASS. Task 5 testleri (`hold.test.ts`, `hold-concurrency.test.ts`) değişmeden yeşil.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): satış kuralları (tek kalan sandalye, bütün masa, loca, sınırlar)`

---

### Task 7: Süre dolumu, bırakma ve doluluk okuması

**Files:**
- Modify: `src/features/ticketing/orders-service.ts`
- Create: `src/features/ticketing/occupancy.ts`
- Test: `tests/features/ticketing/hold-expiry.test.ts`

**Interfaces:**
- Consumes: Task 5 `createHold`, `getOrderView`, `SalesError`, `createPendingHold`, `expireOrder`, fixture'lar; `publish` (`seats.changed`); `watchEvents`.
- Produces:
  - `expireStaleHolds(ex: Db | Tx, scope?: { eventId?: string; tableIds?: readonly string[] }): Promise<number>` (`orders-service.ts`) — `status = 'pending'` ve `hold_expires_at <= clock_timestamp()` olan, kapsama giren (verilen etkinlikte; `tableIds` verildiyse o masalardan birinde bileti olan) siparişleri `expired` yapar, o siparişlerin **tüm** biletlerini (başka masadakiler dahil) `status = 'expired'`, `seat_slot_id = NULL` yapar; etkilenen her masa için `seats.changed` yayar; süresi dolan sipariş sayısını döner. Sıra: sipariş güncellemesi → bilet güncellemesi (kilit sırası). Kapsam verilmezse tüm etkinlikler.
  - `createHold` masa satırlarını kilitledikten hemen sonra, yuva saymadan önce `expireStaleHolds(tx, { eventId, tableIds })` çağırır.
  - `releaseHold(db: Db, orderId: string): Promise<void>` — sipariş `FOR UPDATE`; yoksa `SalesError("order_not_found")`; `paid` → `SalesError("already_paid")`; `expired` → hiçbir şey yapmaz; `pending` → sipariş `expired`, biletler `expired` + yuvasız, masa başına `seats.changed`.
  - `getSeatOccupancy(ex: Db | Tx, eventId: string): Promise<Map<string, { held: number; issued: number }>>` (`occupancy.ts`) — anahtar masa kimliği; yalnızca en az bir etkin bileti olan masalar; `held` yalnızca siparişi `pending` **ve** `hold_expires_at > clock_timestamp()` olan biletleri sayar; `issued` durumu `issued` olanları.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("süresi dolan tutma yeni tutmayı engellemez; eski sipariş ve biletleri expired olur", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const old = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }] });
  await expireOrder(db, old.orderId);
  const fresh = await createHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }], clientKey: randomUUID() });
  expect(fresh.status).toBe("pending");
  expect(await activeTickets(a1.id)).toHaveLength(8);
  const oldTickets = await db.select().from(tickets).where(eq(tickets.orderId, old.orderId));
  expect(oldTickets.every((t) => t.status === "expired" && t.seatSlotId === null)).toBe(true);
  const [row] = await db.select().from(orders).where(eq(orders.id, old.orderId));
  expect(row?.status).toBe("expired");
});
it("süpürülmemiş olsa da süresi dolan sipariş 'expired' okunur ve doluluğa sayılmaz", /* hold 3 → expireOrder →
  getOrderView status "expired" (satır hâlâ 'pending'); getSeatOccupancy(event.id).get(a1.id) undefined */);
it("doluluk: tutulan ve satılan ayrı sayılır, boş masa haritada yoktur", /* A1'de 3 held → Map { a1 → { held: 3, issued: 0 } }; B1 yok */);
it("expireStaleHolds kapsamı: yalnızca verilen masalara dokunan siparişler", /* A1 ve B1'de ayrı süresi dolmuş siparişler →
  expireStaleHolds(db, { eventId, tableIds: [a1] }) = 1; B1 siparişi hâlâ 'pending' satır */);
it("iki masaya yayılan süresi dolmuş sipariş bütünüyle süpürülür", /* sipariş [A1×2, B1×2], kapsam [a1] → dönen 1;
  B1 biletleri de expired + yuvasız; watchEvents: seats.changed a1 ve b1 */);
it("süresi dolmamış tutma süpürülmez", /* expireStaleHolds(db) = 0; activeTickets 3 */);
it("bırakma: yuvalar hemen boşalır, sipariş expired, seats.changed yayılır", /* hold 8 → releaseHold → activeTickets 0,
  getOrderView status "expired"; yeni 8'lik tutma kabul */);
it("bırakma idempotenttir; olmayan sipariş order_not_found", /* ikinci releaseHold hata vermez; randomUUID → order_not_found */);
it("süresi dolmuş tutmanın yerine 5 eşzamanlı bütün-masa tutması: tam 1 başarı", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const old = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }] });
  await expireOrder(db, old.orderId);
  const { ok, failed } = await settle(Array.from({ length: 5 }, () => () =>
    createHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }], clientKey: randomUUID() })));
  expect(ok).toHaveLength(1);
  expect(salesCodes(failed)).toEqual(Array(4).fill("seats_unavailable"));
  expect(await activeTickets(a1.id)).toHaveLength(8);
  expect(new Set((await activeTickets(a1.id)).map((t) => t.orderId))).toEqual(new Set([ok[0]!.value.orderId]));
});
it("bırakma ile eşzamanlı tutma: etkin bilet sayısı hiçbir anda kapasiteyi aşmaz", /* 8 tutulu; settle([releaseHold(eski),
  createHold 8 × 4]) → sonunda activeTickets ≤ 8 ve tümü tek siparişe ait ya da 0; ham pg hatası yok */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/hold-expiry.test.ts` → FAIL.
- [ ] **Step 3:** `expireStaleHolds`, `releaseHold`, `occupancy.ts` yaz; `createHold`'a süpürmeyi bağla → PASS. Dosyayı art arda 5 kez koştur → beşi de yeşil. Task 5–6 testleri değişmeden yeşil.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): tutma süresi dolumu, bırakma ve doluluk`

---

### Task 8: Ödeme, PNR, bilet kesimi ve PNR ile arama

**Files:**
- Modify: `src/features/ticketing/orders-service.ts`, `tests/helpers/ticketing.ts`
- Test: `tests/features/ticketing/pay.test.ts`, `tests/features/ticketing/pay-concurrency.test.ts`, `tests/features/ticketing/lookup.test.ts`

**Interfaces:**
- Consumes: Task 5–7 (`createHold`, `getOrderView`, `expireStaleHolds`, `SalesError`, `OrderDeps`, `SALES_ACTOR`, yardımcılar); Task 1 `paymentAttempts`; Task 2 `generatePnr`, `parsePnr`, `nameKey`; Task 4 `PaymentProvider`, `PaymentRequest`, `activeProvider`; mevcut `signQrToken(id: string): string` ve `verifyQrToken(token: string): { reservationId: string } | null` (`@/features/reservations/qr-token`; **değiştirilmez** — bilet kimliği `reservationId` alanında döner); `normalizeEmail(raw: string): string | null` (`@/features/customers/normalize`); `lockEvent`; `publish` (`order.paid` `id` = sipariş, `seats.changed` `id` = masa).
- Produces (`orders-service.ts`):
  - `payOrder(db: Db, orderId: string, input: { buyer: { firstName: string; lastName: string; email: string; phone?: string }; acceptTerms: true; payment: PaymentRequest }, deps?: OrderDeps): Promise<OrderView>`
  - `findOrderByPnr(ex: Db | Tx, input: { pnr: string; lastName: string }): Promise<{ orderId: string; eventId: string } | null>` — `parsePnr` `null` ise `null`; yalnızca `paid` sipariş; `buyer_last_name_key` ile `nameKey(lastName)` SHA-256 özetleri üzerinden `timingSafeEqual` ile karşılaştırılır (PNR bulunamasa da sahte bir özetle karşılaştırma yapılır); eşleşmezse `null`.
- Produces (`tests/helpers/ticketing.ts`): `createPaidOrder(db: Db, input: { eventId: string; items: HoldItem[]; buyer?: { firstName: string; lastName: string; email: string; phone?: string } }): Promise<OrderView>` (varsayılan alıcı `Ayşe Yılmaz`, `ayse@example.com`; `createHold` + `payOrder` onay).

`payOrder` sırası:
1. `provider = deps.provider !== undefined ? deps.provider : activeProvider()`; `null` ya da `provider.id !== input.payment.provider` → `SalesError("payments_disabled")` (hiçbir şey yazılmaz). E-posta `normalizeEmail` ile; `null` ise `SalesError("invalid")`.
2. Tek işlem: sipariş kimliğinden etkinliği bul (yoksa `order_not_found`) → `lockEvent(tx, SALES_ACTOR, eventId)` → sipariş `FOR UPDATE` → `paid` ise hiçbir şey yazmadan görünümü döndür (idempotent; gövde farklı olsa da) → `expired` ya da `hold_expires_at <= clock_timestamp()` ise `hold_expired` → `provider.start({ orderId, amount: order.totalAmount, currency: order.currency, request: input.payment })` → `payment_attempts` satırı (`provider: provider.id`, `outcome`, `amount`, `currency`, `provider_ref`, `is_demo: provider.isDemo`).
3. `declined`: işlem **commit edilir** (deneme satırı kalır, sipariş `pending`, biletler `held`), ardından `SalesError("payment_declined")` fırlatılır.
4. `approved`: PNR, iç kayıt noktasında (`tx.transaction`) yazılır; `23505` + `orders_pnr_uq` ise yeni kodla en çok 5 deneme (`deps.generatePnr ?? generatePnr`), beşi de çakışırsa `Error`. Sipariş: `status: "paid"`, `pnr`, `paid_at`, `buyer_first_name`, `buyer_last_name`, `buyer_last_name_key = nameKey(lastName)`, `buyer_email`, `buyer_phone`, `terms_accepted_at`, `payment_provider = provider.id`, `is_demo = provider.isDemo`. Biletler: `status: "issued"`, `qr_token = signQrToken(ticket.id)`. Yayın: `order.paid` + masa başına `seats.changed`.
5. Commit'ten sonra, yalnızca bu çağrı geçişi yaptıysa `deps.onPaid?.(orderId)` bir kez çağrılır (yinelenen istekte çağrılmaz). `onPaid` hata fırlatırsa yutulur ve `logError("ticketing.onPaid", error)` ile günlüğe yazılır; ödeme geçerlidir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// pay.test.ts
const buyer = { firstName: "Ayşe", lastName: "Yılmaz", email: " Ayse@Example.com " };
const approve = { buyer, acceptTerms: true as const, payment: { provider: "demo" as const, action: "approve" as const } };
const decline = { ...approve, payment: { provider: "demo" as const, action: "decline" as const } };

it("onay: sipariş paid, biletler issued, PNR ve kişi başı imzalı QR; demo işaretli", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const hold = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 3 }] });
  const paid = await payOrder(db, hold.orderId, approve);
  expect(paid).toMatchObject({ orderId: hold.orderId, status: "paid", isDemo: true, total: "4500.00" });
  expect(paid.pnr).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
  expect(paid.tickets).toHaveLength(3);
  expect(new Set(paid.tickets.map((t) => t.qrPayload)).size).toBe(3);
  for (const t of paid.tickets) {
    expect(verifyQrToken(t.qrPayload)).toEqual({ reservationId: t.ticketId });   // qr-token.ts alan adı (bilet kimliği)
    expect(t).toMatchObject({ tableId: a1.id, tableLabel: "A1" });
  }
  const [row] = await db.select().from(orders).where(eq(orders.id, hold.orderId));
  expect(row).toMatchObject({ status: "paid", buyerFirstName: "Ayşe", buyerLastName: "Yılmaz", buyerLastNameKey: "YILMAZ",
    buyerEmail: "ayse@example.com", paymentProvider: "demo", isDemo: true });
  expect(row?.paidAt).toBeInstanceOf(Date);
  expect(row?.termsAcceptedAt).toBeInstanceOf(Date);
  const attempts = await db.select().from(paymentAttempts);
  expect(attempts).toHaveLength(1);
  expect(attempts[0]).toMatchObject({ orderId: hold.orderId, provider: "demo", outcome: "approved", amount: "4500.00", currency: "TRY", isDemo: true });
  expect((await activeTickets(a1.id)).every((t) => t.status === "issued")).toBe(true);
});
it("aynı ödeme isteği tekrarlanırsa aynı sonuç döner; yeni deneme ve yeni PNR yok, onPaid bir kez", async () => {
  /* onPaid = vi.fn(); payOrder ×2 (ikincisi decline gövdesiyle de) → aynı pnr, aynı qrPayload kümesi;
     payment_attempts 1 satır; onPaid 1 kez, hold.orderId ile */
});
it("reddet: payment_declined; sipariş bekler, deneme kaydı kalır, sonra onaylanabilir", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const hold = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }] });
  expect((await caughtSales(payOrder(db, hold.orderId, decline))).salesCode).toBe("payment_declined");
  expect((await getOrderView(db, hold.orderId))?.status).toBe("pending");
  expect((await activeTickets(a1.id)).every((t) => t.status === "held" && t.qrToken === null)).toBe(true);
  expect((await db.select().from(paymentAttempts)).map((a) => a.outcome)).toEqual(["declined"]);
  expect((await payOrder(db, hold.orderId, approve)).status).toBe("paid");
  expect((await db.select().from(paymentAttempts)).map((a) => a.outcome).sort()).toEqual(["approved", "declined"]);
});
it("süresi dolmuş ya da bırakılmış sipariş ödenemez (hold_expired); deneme kaydı ve sağlayıcı çağrısı yok", /* expireOrder → hold_expired;
  releaseHold → hold_expired; casus sağlayıcının start'ı 0 kez; payment_attempts 0 */);
it("sağlayıcı kapalıyken payments_disabled; sipariş ve biletler değişmez", /* deps { provider: null } → payments_disabled;
  status pending, payment_attempts 0 */);
it("is_demo sağlayıcıdan gelir, sabit yazılmaz", /* deps.provider = { id: "demo", isDemo: false, start: onaylar } →
  OrderView.isDemo false; orders.is_demo false; payment_attempts.is_demo false */);
it("istekteki sağlayıcı etkin sağlayıcıyla eşleşmezse payments_disabled", /* deps.provider = { id: "other", … } → payments_disabled */);
it("ödenen tutar tutma anındaki toplamdır", /* hold → setFinalPrices standard "9999.00" → pay → attempt.amount "4500.00", total "4500.00" */);
it("PNR çakışırsa yeni kod denenir; beş çakışmada işlem geri alınır", /* mevcut paid siparişin PNR'ı P;
  generatePnr: [P, "ZZZZ2222"] → pnr "ZZZZ2222"; generatePnr: hep P → reddeder (SalesError değil), sipariş pending, deneme 0 */);
it("geçersiz e-posta invalid; olmayan sipariş order_not_found", /* email "x" → salesCode "invalid"; randomUUID → order_not_found */);
it("ödeme order.paid ve seats.changed yayar", /* watchEvents → { type: "order.paid", id: orderId } ve { type: "seats.changed", id: a1.id } */);
it("onPaid hata fırlatsa da ödeme geçerlidir", /* onPaid: () => { throw new Error("smtp") } → OrderView status paid */);

// pay-concurrency.test.ts
it("aynı siparişe 5 eşzamanlı ödeme: tek approved denemesi, tek PNR, sağlayıcı bir kez çağrılır", async () => {
  /* casus sağlayıcı (start sayacı); settle(5 × payOrder) → 5 fulfilled; pnr kümesi 1 elemanlı; payment_attempts 1;
     start 1 kez; onPaid 1 kez */
});
it("süresi dolmuşu ödeme ile aynı yuvaları yeniden tutma yarışı: ikisi birden başarılı olamaz", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const old = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }] });
  await expireOrder(db, old.orderId);
  const { ok, failed } = await settle<OrderView>([
    () => payOrder(db, old.orderId, approve),
    () => createHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 8 }], clientKey: randomUUID() }),
  ]);
  expect(salesCodes(failed)).toEqual(["hold_expired"]);
  expect(ok).toHaveLength(1);
  expect(ok[0]!.value.orderId).not.toBe(old.orderId);
  expect((await activeTickets(a1.id)).every((t) => t.orderId !== old.orderId)).toBe(true);
});
it("süresi dolmamış siparişte ödeme ile süpürme yarışı: ödeme kazanır, biletler issued kalır", /* settle([payOrder, expireStaleHolds(db)]) →
  ikisi de fulfilled; status paid; activeTickets 8 issued */);

// lookup.test.ts
it("PNR + soyad eşleşirse siparişi bulur (biçim ve harf duyarsız)", /* createPaidOrder (soyad "Yılmaz") →
  findOrderByPnr({ pnr: formatPnr(pnr).toLowerCase(), lastName: " yilmaz " }) → { orderId, eventId };
  lastName "YILMAZ" ve "Yılmaz" da bulur */);
it("yanlış soyad, olmayan PNR ve biçimi bozuk PNR null döner", /* "Kaya" → null; "ABCD2345" → null; "123" → null */);
it("ödenmemiş siparişin PNR'ı yoktur; soyadı tek başına sipariş bulmaz", /* yalnızca pending sipariş varken her arama null */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/pay.test.ts tests/features/ticketing/pay-concurrency.test.ts tests/features/ticketing/lookup.test.ts` → FAIL.
- [ ] **Step 3:** `payOrder`, `findOrderByPnr`, `createPaidOrder` yaz → PASS. `pay-concurrency.test.ts` art arda 5 kez yeşil.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): demo ödeme, PNR ve bilet kesimi`

---

### Task 9: Diğer fazlar için okuma arayüzleri: bilet okuma ve satış toplamları

**Files:**
- Create: `src/features/ticketing/tickets-read.ts`, `src/features/ticketing/stats.ts`
- Test: `tests/features/ticketing/tickets-read.test.ts`, `tests/features/ticketing/stats.test.ts`

**Interfaces:**
- Consumes: Task 1 tabloları; `verifyQrToken(token): { reservationId: string } | null` (`@/features/reservations/qr-token`); `createPaidOrder`, `createPendingHold`, `expireOrder` (`tests/helpers/ticketing.ts`); `saleEvent`, `PRICES` (`tests/features/ticketing/fixtures.ts`); `payOrder(db, orderId, input, deps?)` ve `OrderDeps.provider` (demo olmayan sahte sağlayıcı için); `signQrToken`; `SaleCategory`, `SALE_CATEGORIES` (`@/domain/seating`).
- Produces (`tickets-read.ts`; Faz 8 tüketir, **salt okur**):
  - `type TicketLookup = { ticketId: string; orderId: string; eventId: string; tableId: string; tableLabel: string; status: "held" | "issued" | "expired"; buyerName: string | null; pnr: string | null; checkedInAt: Date | null }` — `status` zaman duyarlıdır (süresi dolmuş `held` → `"expired"`); `buyerName` = `ad soyad` (ödenmemişse `null`).
  - `findTicketByQr(ex: Db | Tx, token: string): Promise<TicketLookup | null>` — `verifyQrToken` geçersizse `null`; bilet kimliği **ve** `tickets.qr_token = token` eşleşmeli.
  - `listOrderTickets(ex: Db | Tx, orderId: string): Promise<TicketLookup[]>` — masa etiketi, sonra `created_at` sırası.
- Produces (`stats.ts`; Faz 8 ve 9 tüketir): `getSalesTotals(ex: Db | Tx, eventId: string): Promise<{ issued: number; revenue: string; demoIssued: number; demoRevenue: string; checkedIn: number; byCategory: Record<SaleCategory, { issued: number; revenue: string }> }>` — yalnızca `issued` biletler; `issued`/`revenue`/`byCategory` `orders.is_demo = false`, `demo*` `true`; `checkedIn` = `checked_in_at` dolu `issued` bilet sayısı (demo dahil); tutarlar SQL `numeric` toplamı, iki ondalıklı `string`; üç kategori anahtarı her zaman vardır.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tickets-read.test.ts
it("QR ile bilet bulunur: masa, alıcı, PNR", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const paid = await createPaidOrder(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }] });
  const found = await findTicketByQr(db, paid.tickets[0]!.qrPayload);
  expect(found).toEqual({ ticketId: paid.tickets[0]!.ticketId, orderId: paid.orderId, eventId: event.id, tableId: a1.id,
    tableLabel: "A1", status: "issued", buyerName: "Ayşe Yılmaz", pnr: paid.pnr, checkedInAt: null });
});
it("geçerli imzalı ama bilete ait olmayan belirteç bulunmaz", /* signQrToken(randomUUID()) → null; "çöp" → null;
  rezervasyon QR'ı (createReservation qrToken) → null */);
it("QR'ı değiştirilmiş bilet eski belirteçle bulunmaz", /* tickets.qr_token'ı başka değere güncelle → eski qrPayload → null */);
it("siparişin biletleri masa etiketine göre listelenir; tutulan bilet held, süresi dolan expired okunur", /* paid [B1×1, A1×2] →
  etiketler ["A1","A1","B1"], hepsi issued; pending sipariş → hepsi held, buyerName null, pnr null; expireOrder → hepsi expired */);

// stats.test.ts
it("gerçek ve demo satış ayrı toplanır; kategori kırılımı demo içermez", async () => {
  const real = { id: "demo", isDemo: false, start: async () => ({ outcome: "approved" as const, providerRef: "r" }) };
  /* A1 standard, B1 vip (4000.50). Gerçek sağlayıcıyla: A1×2. Demo ile: A1×1, B1×1. Bekleyen tutma: A1×1. */
  expect(await getSalesTotals(db, event.id)).toEqual({ issued: 2, revenue: "3000.00", demoIssued: 2, demoRevenue: "5500.50",
    checkedIn: 0, byCategory: { standard: { issued: 2, revenue: "3000.00" }, premium: { issued: 0, revenue: "0.00" },
      vip: { issued: 0, revenue: "0.00" } } });
});
it("satışsız etkinlikte tüm toplamlar sıfırdır", /* issued 0, revenue "0.00", demoRevenue "0.00", üç kategori sıfır */);
it("giriş yapan bilet sayılır (demo dahil)", /* iki biletin checked_in_at'ini doldur (biri demo sipariş) → checkedIn 2 */);
it("başka etkinliğin satışları karışmaz", /* ikinci etkinlikte satış → ilk etkinliğin toplamı değişmez */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/tickets-read.test.ts tests/features/ticketing/stats.test.ts` → FAIL.
- [ ] **Step 3:** İki modülü yaz → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): bilet okuma ve satış toplamları (Faz 8-9 arayüzü)`

---

### Task 10: Yerleşim kilidine bilet kaynağı ve yuva azaltmanın satılanı koruması

**Files:**
- Modify: `src/features/planning/layout-lock.ts` (yalnızca kaynak eklenir), `src/features/seating/slots.ts` (yalnızca silinecek yuva seçimi)
- Test: `tests/features/ticketing/layout-lock.test.ts`, `tests/features/ticketing/seat-slots.test.ts`

**Interfaces:**
- Consumes: `CommitmentSource = (ex: Db | Tx, eventId: string) => Promise<{ tableId: string; reason: "reservation" | "casino_allocation" | "ticket"; seats: number }[]>`, `COMMITMENT_SOURCES`, `loadCommitments(ex, eventId): Promise<Map<string, { tableId: string; reasons: CommitmentReason[]; minCapacity: number }>>` (`layout-lock.ts`); `getSeatOccupancy` (Task 7); `expireStaleHolds(tx, { eventId, tableIds })` (Task 7); Faz 4 `syncSeatSlots(tx: Tx, eventId: string, tableIds?: readonly string[]): Promise<void>` (masa satırını `FOR UPDATE` tutar; `online` masada yuva sayısını `effectiveSellable`'a getirir; fazlayı silemezse `DomainError("conflict", "Satılmış ya da tutulan sandalye sayısının altına inilemez: <etiketler>")`), `setSaleAllocation(db, actor, { eventId, tableIds, allocation: "online" | "pending" | "closed" })` (`@/features/seating/allocation-service`); `saveLayout(db: Db, actor: Actor, input: { eventId: string; tables: TableInput[]; decor })` (`@/features/venue/service`; test girdisi için `tests/features/venue/layout-lock-save.test.ts` içindeki `toInput` ve `decor` kalıbı test dosyasına kopyalanır); `listEventTables(db, eventId)` (`@/features/events/service`); `managerActor`, `persistActor` (`tests/helpers/actors.ts`); `setStage`; Task 5–8 yardımcıları.
- Produces:
  - `ticketCommitments: CommitmentSource` (`layout-lock.ts`) — `getSeatOccupancy` sonucundan masa başına `{ tableId, reason: "ticket", seats: held + issued }`; `COMMITMENT_SOURCES` dizisinin **sonuna** eklenir (mevcut kaynaklar ve sıra değişmez). Dosyada başka değişiklik yapılmaz.
  - `syncSeatSlots` davranış değişikliği (imza aynı): fazla yuvaları silmeden önce `expireStaleHolds(tx, { eventId, tableIds })` çağrılır; silinecek yuvalar **etkin (`held`/`issued`) bileti olmayan** yuvalardan, `seat_no` büyükten küçüğe seçilir; boş yuva yetmezse mevcut `conflict` mesajı. Kalan yuvaların `seat_no` değerleri değiştirilmez. `slots.ts` `orders-service.ts`'i içe aktarır; tersi **yasak** (döngü olmasın).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// layout-lock.test.ts
it("bilet kaynağı: tutulan ve satılan biletler masayı taahhütlü yapar, koltuk sayısı toplamdır", async () => {
  const { event, tables: [a1, b1] } = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
  await createPaidOrder(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 3 }] });
  await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }] });
  expect(await ticketCommitments(db, event.id)).toEqual([{ tableId: a1.id, reason: "ticket", seats: 5 }]);
  const commitments = await loadCommitments(db, event.id);
  expect(commitments.get(a1.id)).toMatchObject({ reasons: ["ticket"], minCapacity: 5 });
  expect(commitments.has(b1.id)).toBe(false);
});
it("süresi dolmuş tutma masayı dondurmaz", /* yalnızca süresi dolmuş tutma → ticketCommitments [] */);
it("satıştayken biletli (tutulan dahil) masa taşınamaz; biletsiz online masa taşınır", /* F&B yöneticisi; A1'de 2 tutulu →
  saveLayout A1 x+40 → conflict, mesaj "A1" içerir, konum değişmemiş; B1 x+40 → kabul */);
it("satıştayken kapasite etkin bilet sayısının altına inemez", /* A1'de 5 etkin → capacity 4 → conflict; capacity 5 → kabul
  (satılabilir sayı da 5'e iner) */);
it("yerleşim kaydı ile eşzamanlı tutma: tutulan masa taşınmış olamaz", async () => {
  /* 10 tur: settle([saveLayout(A1 x+40), createHold(A1×2)]) → her turda ya (taşıma başarılı VE tutma başarılı VE taşıma
     tutmadan önce commit olmuş) ya da (tutma başarılı VE taşıma conflict). Doğrulama: taşıma reddedildiyse x değişmemiş;
     hiçbir turda "taşıma conflict + tutma reddedildi" yok; ham pg hatası yok. Tur sonunda releaseHold ve x'i geri al. */
});

// seat-slots.test.ts
it("satılabilir sayı düşürülünce yalnızca boş yuvalar silinir; biletler yerinde kalır", async () => {
  /* 8'lik online masa; 3 tutma ×1 → ortadaki bırakılır (boşluk oluşur) → 2 etkin bilet (yuva 1 ve 3).
     event_tables.sellable_seats = 2 yap, db.transaction((tx) => syncSeatSlots(tx, event.id, [a1.id])) →
     yuva sayısı 2; kalan yuvalar tam olarak etkin biletlerin yuvaları; activeTickets 2 değişmemiş */
});
it("satılabilir sayı etkin bilet sayısının altına inemez", /* 5 etkin (3 issued + 2 held) → sellable_seats 4 → syncSeatSlots →
  DomainError conflict, mesaj "Satılmış ya da tutulan sandalye sayısının altına inilemez: A1"; yuva sayısı 8, biletler değişmemiş */);
it("süresi dolmuş tutma yuva azaltmayı engellemez", /* 8'lik masada 8 tutulu → expireOrder → sellable_seats 2 → syncSeatSlots kabul;
  yuva 2, eski biletler expired */);
it("bileti olan masa satıştan çekilemez; satırlar değişmez", /* setSaleAllocation(db, entertainment yöneticisi,
  { eventId, tableIds: [a1], allocation: "closed" }) reddeder (hata türü Faz 4 servisine bağlı: yalnızca rejects);
  event_tables.allocation "online", yuva 8, activeTickets aynı */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/layout-lock.test.ts tests/features/ticketing/seat-slots.test.ts` → FAIL.
- [ ] **Step 3:** `ticketCommitments` ekle; `slots.ts`'te yuva seçimini değiştir → PASS. Faz 4'ün `tests/features/seating/**` ve `tests/features/planning/layout-lock.test.ts`, `tests/features/venue/layout-lock-save.test.ts` testleri **değişmeden** yeşil.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): yerleşim kilidine bilet kaynağı; yuva azaltma satılanı korur`

---

### Task 11: E-bilet e-postası

**Files:**
- Create: `src/features/ticketing/eticket-mail.ts`
- Test: `tests/features/ticketing/eticket-mail.test.ts`

**Interfaces:**
- Consumes: `getSmtpConfig(db): Promise<SmtpConfig | null>` (`@/features/settings/smtp`); `createSmtpTransport`, `type TransportFactory = (config: SmtpConfig) => { sendMail(message: MailMessage): Promise<unknown> }`, `type MailMessage = { from: string; to: string; subject: string; text: string; html: string; attachments: { filename: string; content: Buffer; cid: string }[] }` (`@/features/invitations/delivery`, salt içe aktarım); `formatEventWhen(date: Date): { date: string; time: string }` (`@/features/invitations/public`, Kıbrıs saati); `systemSettings.companyName`; `QRCode.toBuffer` (`qrcode`); `signOrderToken` (Task 2); `formatPnr` (Task 2); `DEMO_NOTICE` (Task 3); `env.SALES_SITE_URL` (Task 4); `logError` (`@/lib/log`); `DomainError`; Task 1 tabloları; `createPaidOrder`, `createPendingHold`; `systemSettings` eklemesi için `tests/features/invitations/delivery.test.ts` içindeki `configureSmtp` kalıbı (parolasız: `smtpHost`, `smtpPort`, `smtpFromEmail`).
- Produces: `sendOrderEmail(db: Db, orderId: string, createTransport?: TransportFactory, options?: { siteUrl?: string | undefined }): Promise<{ sentTo: string }>` — `options.siteUrl` verilmezse `env.SALES_SITE_URL`.
  - Sipariş yoksa `DomainError("not_found", "Sipariş bulunamadı")`; `paid` değilse `DomainError("conflict", "Yalnızca ödenmiş sipariş için e-bilet gönderilir")`.
  - SMTP yapılandırılmamışsa `DomainError("conflict", "E-posta gönderilemiyor: SMTP ayarları yapılandırılmamış. Ayarlar sayfasından sunucu ve gönderen adresini girin.")`; taşıyıcı hata verirse `logError("ticketing.sendOrderEmail", error)` + `DomainError("conflict", "E-posta gönderilemedi: SMTP sunucusuna ulaşılamadı ya da gönderim reddedildi")`.
  - İleti: alıcı `orders.buyer_email`; konu `` `E-biletiniz - ${eventName}` `` (demo ise sonuna ` (DEMO)`; satır sonları boşluğa çevrilir); metin ve HTML: "Sayın {ad soyad}", etkinlik adı, tarih + saat, PNR (`formatPnr`), masa etiketleri ve adetleri ("A1: 2 kişi"), toplam + para birimi, her bilet için QR (`cid: ticket-<n>`, dosya `bilet-<n>.png`, `n` 1'den; içerik bilet `qr_token`'ı), "Girişte her misafir kendi QR kodunu gösterir.", `siteUrl` varsa `` `${siteUrl}/bilet/${signOrderToken(orderId)}` `` bağlantısı, demo ise `DEMO_NOTICE` (metnin ve HTML'in başında). HTML'e giren her değer kaçırılır.
  - Başarıda `orders.eticket_sent_at = now()` yazılır; başarısızlıkta değişmez.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
function capture() {
  const sent: MailMessage[] = [];
  const factory: TransportFactory = () => ({ sendMail: async (m) => { sent.push(m); } });
  return { sent, factory };
}
it("ödenmiş sipariş için tek e-posta: özet, PNR, kişi başı QR, bağlantı, demo ibaresi", async () => {
  await configureSmtp();
  const { event, tables: [a1, b1] } = await saleEvent({ tables: [{ label: "A1" }, { label: "B1" }] });
  const paid = await createPaidOrder(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }, { tableId: b1.id, quantity: 1 }] });
  const { sent, factory } = capture();
  const res = await sendOrderEmail(db, paid.orderId, factory, { siteUrl: "https://bilet.example.test" });
  expect(res).toEqual({ sentTo: "ayse@example.com" });
  expect(sent).toHaveLength(1);
  const mail = sent[0]!;
  expect(mail.to).toBe("ayse@example.com");
  expect(mail.subject).toBe(`E-biletiniz - ${event.name} (DEMO)`);
  expect(mail.attachments.map((a) => a.cid)).toEqual(["ticket-1", "ticket-2", "ticket-3"]);
  for (const body of [mail.text, mail.html]) {
    expect(body).toContain(formatPnr(paid.pnr!));
    expect(body).toContain("DEMO - gerçek ödeme alınmadı");
    expect(body).toContain("A1");
    expect(body).toContain("B1");
    expect(body).toContain(`https://bilet.example.test/bilet/${signOrderToken(paid.orderId)}`);
  }
  expect(mail.html.match(/cid:ticket-\d/g)).toHaveLength(3);
  const [row] = await db.select().from(orders).where(eq(orders.id, paid.orderId));
  expect(row?.eticketSentAt).toBeInstanceOf(Date);
});
it("ek QR'lar biletlerin belirteçlerini kodlar", /* her ekin PNG'si boş değil ve üç ek birbirinden farklı;
  QRCode.toBuffer(qr_token) ile bayt bayt eşit */);
it("gerçek (demo olmayan) siparişte DEMO ibaresi ve konu eki yoktur", /* sahte isDemo:false sağlayıcıyla ödenmiş →
  subject "(DEMO)" içermez; text/html DEMO_NOTICE içermez */);
it("satış sitesi adresi yoksa bağlantı eklenmez", /* options { siteUrl: undefined } → html "/bilet/" içermez */);
it("etkinlik adı ve alıcı adı HTML'de kaçırılır", /* etkinlik adı `<b>Gala</b> & "Yıl"`, soyad `<script>` →
  html "<b>Gala</b>" ve "<script>" içermez; "&lt;b&gt;Gala&lt;/b&gt; &amp;" içerir */);
it("tarih Kıbrıs saatiyle yazılır", /* startsAt 2027-01-10T18:00:00Z → text "10 Ocak 2027" ve "20:00" içerir */);
it("ödenmemiş sipariş için gönderilmez", /* pending → conflict "Yalnızca ödenmiş sipariş için e-bilet gönderilir"; taşıyıcı çağrılmaz */);
it("SMTP yapılandırılmamışsa anlaşılır hata; taşıyıcı oluşturulmaz, gönderim zamanı yazılmaz", /* conflict mesajı birebir; eticketSentAt null */);
it("taşıyıcı hata verirse ayrıntı sızdırmadan conflict; gönderim zamanı yazılmaz", /* sendMail reject("535 auth failed") →
  mesaj "E-posta gönderilemedi: SMTP sunucusuna ulaşılamadı ya da gönderim reddedildi" ("535" içermez); eticketSentAt null */);
it("olmayan sipariş not_found", /* randomUUID → not_found "Sipariş bulunamadı" */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/eticket-mail.test.ts` → FAIL.
- [ ] **Step 3:** `eticket-mail.ts` yaz → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): e-bilet e-postası`

---

### Task 12: Satış API'si: kimlik, hata çerçevesi ve okuma uçları (1–3)

**Files:**
- Create: `src/features/sales-api/auth.ts`, `http.ts`, `flight-cache.ts`, `catalog.ts`, `handlers.ts`
- Create: `src/app/api/sales/v1/events/route.ts`, `src/app/api/sales/v1/events/[eventId]/route.ts`, `src/app/api/sales/v1/events/[eventId]/availability/route.ts`
- Create: `tests/features/sales-api/fixtures.ts`
- Test: `tests/features/sales-api/auth.test.ts`, `http.test.ts`, `flight-cache.test.ts`, `read-routes.test.ts`

**Interfaces:**
- Consumes: Task 3 `contract.ts` (şemalar, `SALES_ERROR_STATUS`, `SALES_ERROR_MESSAGES`, `MAX_BODY_BYTES`, türler), `saleStateOf`; Task 2 `minMoney`; Task 4 `PaymentProvider`, `activeProvider`, `env.SALES_API_SECRET`; Task 5 `SalesError`, `SALES_ACTOR`; Task 7 `getSeatOccupancy`; Faz 4 `getSaleSettings`, `getSeatPrices`, `SALE_CATEGORY_LABELS` (`@/domain/seating`: `Standart`, `Premium`, `VIP`), `eventTables.{saleCategory, allocation}`, `tableSeatSlots`; mevcut `getFloorPlan(db, actor, eventId): Promise<{ eventName: string; canvas: { width: number; height: number }; tables: { id; label; capacity; x; y; rotation; isLoca; shape; color; group? }[]; decor: unknown[]; lines?: unknown[] }>` (`@/features/venue/plan-service`); `isUuid`; `logError`; `Db` ve `db` (`@/db/client`). Rota dosyası kalıbı: `src/app/api/check-in/route.ts` (`dynamic = "force-dynamic"`, `runtime = "nodejs"`, işleyiciye tek satır yönlendirme); dinamik parça parametreleri için `node_modules/next/dist/docs/` rota işleyicisi kılavuzu okunur.
- Produces (`auth.ts`):
  - `type SalesAuth = { ok: true } | { ok: false; code: "unauthorized" | "sales_api_disabled" }`
  - `checkSalesAuth(headers: Headers, secret: string | undefined): SalesAuth` — `secret` tanımsızsa `sales_api_disabled`; başlık tam olarak `Authorization: Bearer <secret>` olmalı; karşılaştırma iki değerin SHA-256 özeti üzerinde `timingSafeEqual`.
  - `salesClientIp(headers: Headers): string` — `x-sales-client-ip` başlığı `node:net` `isIP` ile geçerliyse o değer, değilse `"unknown"`. Yalnızca kimlik doğrulandıktan sonra çağrılır.
- Produces (`http.ts`):
  - `salesJson(status: number, body: unknown, headers?: Record<string, string>): Response` — varsayılan `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`; CORS başlığı **yok**.
  - `salesFailure(code: SalesErrorCode, options?: { message?: string; details?: Record<string, unknown>; headers?: Record<string, string> }): Response` — gövde `{ error: { code, message, details? } }`, durum `SALES_ERROR_STATUS[code]`.
  - `toSalesResponse(error: unknown): Response` — `SalesError` → `salesFailure(salesCode, { message, details })`; diğer her şey `logError("sales-api", error)` + `500 { error: { code: "internal", message: "Beklenmeyen bir hata oluştu" } }` (ayrıntı sızmaz).
  - `readJsonBody<S extends z.ZodType>(request: Request, schema: S): Promise<{ ok: true; data: z.infer<S> } | { ok: false; response: Response }>` — gövde `MAX_BODY_BYTES`'ı aşarsa, JSON bozuksa ya da şema tutmazsa `400 invalid` (`details.fieldErrors`: alan yolu → mesajlar).
- Produces (`flight-cache.ts`): `createFlightCache<T>(options: { ttlMs: number; now?: () => number; maxKeys?: number }): { get(key: string, load: () => Promise<T>): Promise<T> }` — aynı anahtara eşzamanlı çağrılar tek `load` paylaşır; sonuç `ttlMs` boyunca döner; reddedilen `load` önbelleğe alınmaz; `maxKeys` (varsayılan 500) aşılırsa en eski anahtar atılır.
- Produces (`catalog.ts`; hepsi kişisel veri ve tahsis türü içermez):
  - `listSaleEvents(ex: Db | Tx, ctx: { provider: PaymentProvider | null; now: Date }): Promise<EventCard[]>` — aşaması `on_sale`/`sales_closed` ve durumu `published`/`active` etkinlikler, `starts_at` sırasıyla.
  - `getSaleEventDetail(ex: Db | Tx, eventId: string, ctx: { provider: PaymentProvider | null; now: Date }): Promise<EventDetail | null>` — görünür değilse `null`. `prices`: en az bir `online` masası ve kesin fiyatı olan kategoriler (`standard`, `premium`, `vip` sırasıyla, `label` = `SALE_CATEGORY_LABELS`); `minPrice` = bunların en küçüğü (`minMoney`); `sale.demo` = `provider?.isDemo ?? false`; `plan` = `getFloorPlan(ex, SALES_ACTOR, eventId)` çıktısından: masa başına yalnızca `PlanTablePublic` alanları (`capacity`, `color`, `group` **atılır**); `sellable` yalnızca `allocation === "online"`; `sellable` değilse `category: null`, `seats: null`, `wholeOnly: false`; `sellable` ise `seats` = yuva sayısı, `wholeOnly = !sharedTables || isLoca`.
  - `computeAvailability(ex: Db | Tx, eventId: string): Promise<Availability | null>` — görünür değilse `null`; yalnızca `online` masalar; `free = yuva sayısı − (held + issued)` (`getSeatOccupancy`, zaman duyarlı); `at` = ISO şimdi.
- Produces (`handlers.ts`):
  - `type SalesDeps = { db: Db; secret: string | undefined; provider: () => PaymentProvider | null; now: () => number }`
  - `type SalesReadHandlers = { listEvents(request: Request): Promise<Response>; getEvent(request: Request, eventId: string): Promise<Response>; getAvailability(request: Request, eventId: string): Promise<Response> }`
  - `createSalesHandlers(deps: SalesDeps): SalesReadHandlers` (Task 13 dönüş türünü genişletir); `salesHandlers` = varsayılan bağımlılıklarla (`db`, `env.SALES_API_SECRET`, `activeProvider`, `Date.now`) tek örnek.
  - Her işleyici önce `checkSalesAuth`; başarısızsa `salesFailure(code)` ve **hiçbir veritabanı sorgusu yapılmaz**. Uç 1–2 yanıtı `Cache-Control: private, max-age=30`; uç 3 `no-store` ve `createSalesHandlers` örneğine ait 2 sn'lik `createFlightCache` (anahtar etkinlik kimliği, `now` = `deps.now`). Uuid olmayan ya da görünmeyen etkinlik → `404 event_not_found`. İşleyici gövdesi `try/catch` ile `toSalesResponse`'a bağlanır.
- Produces (`tests/features/sales-api/fixtures.ts`): `TEST_SECRET` (`randomBytes(24).toString("hex")`, her koşuda yeni); `makeApi(overrides?: Partial<SalesDeps>)` → `createSalesHandlers({ db, secret: TEST_SECRET, provider: () => demoProvider, now: Date.now, ...overrides })`; `req(method: string, path: string, o?: { body?: unknown; raw?: string; auth?: string | null; ip?: string }): Request` (`auth` verilmezse `Bearer TEST_SECRET`, `null` ise başlıksız; `ip` verilirse `X-Sales-Client-Ip`); `bodyOf<T>(res: Response): Promise<T>`.

- [ ] **Step 1: Başarısız birim testlerini yaz**

```ts
// auth.test.ts
const secret = randomBytes(24).toString("hex");
const h = (value?: string) => new Headers(value === undefined ? {} : { authorization: value });
it("doğru sır kabul edilir", () => expect(checkSalesAuth(h(`Bearer ${secret}`), secret)).toEqual({ ok: true }));
it.each([undefined, "", secret, `Bearer ${secret}x`, `Bearer ${secret.slice(1)}`, `bearer ${secret}`, `Basic ${secret}`, "Bearer "])(
  "başlık %j → unauthorized", (value) => expect(checkSalesAuth(h(value), secret)).toEqual({ ok: false, code: "unauthorized" }));
it("sunucuda sır tanımsızsa doğru görünen başlık da sales_api_disabled", () =>
  expect(checkSalesAuth(h(`Bearer ${secret}`), undefined)).toEqual({ ok: false, code: "sales_api_disabled" }));
it.each([["203.0.113.7", "203.0.113.7"], ["2001:db8::1", "2001:db8::1"], [" 203.0.113.7 ", "203.0.113.7"],
  ["1.2.3.4, 5.6.7.8", "unknown"], ["'; drop table", "unknown"], ["x".repeat(500), "unknown"]])(
  "istemci IP'si %j → %j", (value, key) => expect(salesClientIp(new Headers({ "x-sales-client-ip": value }))).toBe(key));
it("başlık yoksa anahtar unknown", () => expect(salesClientIp(new Headers())).toBe("unknown"));

// http.test.ts
it("hata gövdesi ve durum sözleşmedeki gibidir", async () => {
  const res = salesFailure("seats_unavailable", { details: { tableId: "t", free: 2 } });
  expect(res.status).toBe(409);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("access-control-allow-origin")).toBeNull();
  expect(await res.json()).toEqual({ error: { code: "seats_unavailable", message: "Seçilen masada yeterli boş sandalye yok", details: { tableId: "t", free: 2 } } });
});
it("SalesError kendi koduna, beklenmeyen hata ayrıntısız 500'e çevrilir", /* toSalesResponse(new SalesError("hold_expired")) → 409;
  toSalesResponse(new Error("select * from orders patladı")) → 500, gövde { error: { code: "internal",
  message: "Beklenmeyen bir hata oluştu" } }, metin "orders" içermez */);
it("gövde okuma: bozuk JSON, şema hatası ve 16 KB üstü 400 invalid", /* raw "{" → invalid; şema hatası → details.fieldErrors dolu;
  raw 17 KB geçerli JSON → invalid; geçerli gövde → { ok: true, data } */);

// flight-cache.test.ts
it("eşzamanlı 50 çağrı tek yükleme paylaşır", /* load sayacı 1; hepsi aynı değer */);
it("süre dolana dek aynı değer, sonra yeniden yüklenir", /* sahte now: 0 → 1999 aynı, 2000 → yeni yükleme */);
it("başarısız yükleme önbelleğe alınmaz", /* ilk load reddeder → ikinci çağrı yeniden yükler */);
it("anahtarlar bağımsızdır; sınır aşılınca en eski atılır", /* maxKeys 2 */);
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-api/auth.test.ts tests/features/sales-api/http.test.ts tests/features/sales-api/flight-cache.test.ts` → FAIL; `auth.ts`, `http.ts`, `flight-cache.ts` yaz → PASS.
- [ ] **Step 3: Başarısız uç testlerini yaz** (`read-routes.test.ts`; `beforeEach(truncateAll)`)

```ts
const api = () => makeApi();
it("sırsız ya da yanlış sırlı istek her okuma ucunda 401 alır ve veritabanına dokunmaz", async () => {
  const spyDb = new Proxy(db, { get() { throw new Error("veritabanına dokunuldu"); } });
  const guarded = makeApi({ db: spyDb as typeof db });
  const id = randomUUID();
  for (const auth of [null, "Bearer yanlis", `Bearer ${TEST_SECRET}x`]) {
    for (const res of [await guarded.listEvents(req("GET", "/api/sales/v1/events", { auth })),
      await guarded.getEvent(req("GET", `/api/sales/v1/events/${id}`, { auth }), id),
      await guarded.getAvailability(req("GET", `/api/sales/v1/events/${id}/availability`, { auth }), id)]) {
      expect(res.status).toBe(401);
      expect((await bodyOf<SalesErrorBody>(res)).error.code).toBe("unauthorized");
    }
  }
});
it("sunucuda sır tanımsızsa her uç 503 sales_api_disabled", /* makeApi({ secret: undefined }) → üç uç 503 */);
it("etkinlik listesi yalnızca satıştaki/satışı kapanmış yayımlanmış etkinlikleri döner", async () => {
  /* E1 on_sale+published (standard 1500.00, vip 4000.00 online masalı), E2 sales_closed+active, E3 priced+published,
     E4 on_sale+draft, E5 on_sale+cancelled */
  const res = await api().listEvents(req("GET", "/api/sales/v1/events"));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("private, max-age=30");
  const body = eventsResponseSchema.parse(await res.json());        // strictObject: fazladan alan testi düşürür
  expect(body.events.map((e) => e.id)).toEqual([e1.id, e2.id]);
  expect(body.events[0]).toMatchObject({ name: e1.name, currency: "TRY", minPrice: "1500.00", saleState: "open" });
  expect(body.events[1]?.saleState).toBe("closed");
});
it("sağlayıcı kapalıyken satış durumu closed", /* makeApi({ provider: () => null }) → saleState "closed" */);
it("etkinlik ayrıntısı: fiyatlar, satış ayarları, plan; tahsis türü ve kişisel veri sızmaz", async () => {
  /* Etkinlik: A1 online standard 8/6 satılabilir, L1 online loca vip 6, C1 casino (rezervasyonlu: misafir "Gizli Misafir",
     telefon "05321112233"), P1 pending premium. Fiyatlar üçü de girili. Masa grubu ve tip rengi tanımlı. */
  const res = await api().getEvent(req("GET", `/api/sales/v1/events/${event.id}`), event.id);
  const text = await res.clone().text();
  const detail = eventDetailSchema.parse(await res.json());
  expect(detail.prices).toEqual([{ category: "standard", label: "Standart", price: "1500.00" }, { category: "vip", label: "VIP", price: "4000.00" }]);
  expect(detail.minPrice).toBe("1500.00");
  expect(detail.sale).toMatchObject({ state: "open", holdMinutes: 10, maxSeatsPerOrder: 12, blockSingleLeftover: true, demo: true });
  const byLabel = Object.fromEntries(detail.plan.tables.map((t) => [t.label, t]));
  expect(byLabel.A1).toMatchObject({ sellable: true, category: "standard", seats: 6, wholeOnly: false });
  expect(byLabel.L1).toMatchObject({ sellable: true, category: "vip", seats: 6, wholeOnly: true, isLoca: true });
  for (const label of ["C1", "P1"]) expect(byLabel[label]).toMatchObject({ sellable: false, category: null, seats: null, wholeOnly: false });
  for (const leak of ["Gizli Misafir", "05321112233", "casino", "allocation", "pending", "group", "capacity"]) expect(text).not.toContain(leak);
});
it("paylaşımlı masa kapalıyken tüm satılabilir masalar wholeOnly", /* settings { sharedTables: false } → A1 wholeOnly true */);
it("görünmeyen, olmayan ya da uuid olmayan etkinlik 404 event_not_found", /* priced aşaması, randomUUID, "abc" → 404 (ayrıntı ve availability) */);
it("doluluk yalnızca online masaları ve boş sayıyı döner; tutma ve satış düşer, süresi dolan geri gelir", async () => {
  /* A1 online 8, C1 casino. createPaidOrder A1×3; createPendingHold A1×2 (h); */
  const a = makeApi();
  const first = availabilitySchema.parse(await (await a.getAvailability(req("GET", path), event.id)).json());
  expect(first.tables).toEqual([{ id: a1.id, free: 3 }]);
  await expireOrder(db, h.orderId);
  const fresh = availabilitySchema.parse(await (await makeApi().getAvailability(req("GET", path), event.id)).json());
  expect(fresh.tables).toEqual([{ id: a1.id, free: 5 }]);
});
it("doluluk etkinlik başına 2 sn önbelleklenir; süre dolunca yenilenir", /* sahte now: t=0 → free 8; createPendingHold 2;
  t=1999 → hâlâ 8; t=2000 → 6; yanıt başlığı no-store */);
it("rota dosyaları yalnızca GET dışa aktarır ve işleyiciye bağlıdır", async () => {
  const mod = await import("@/app/api/sales/v1/events/route");
  expect(Object.keys(mod).sort()).toEqual(["GET", "dynamic", "runtime"]);
  /* aynısı [eventId]/route ve [eventId]/availability/route için; test ortamında SALES_API_SECRET tanımsız olduğundan
     mod.GET(new Request("http://localhost/api/sales/v1/events")) → 503 sales_api_disabled */
});
```

- [ ] **Step 4:** `npx vitest run tests/features/sales-api/read-routes.test.ts` → FAIL; `catalog.ts`, `handlers.ts`, üç rota dosyası ve fixture'ları yaz → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(sales-api): kimlik, hata çerçevesi ve okuma uçları`

---

### Task 13: Satış API'si: sipariş uçları (4–8) ve hız sınırları

**Files:**
- Modify: `src/lib/rate-limit.ts`, `tests/lib/rate-limit-pg.test.ts`, `src/features/sales-api/handlers.ts`, `tests/features/sales-api/fixtures.ts`
- Create: `src/features/sales-api/rate-limits.ts`
- Create: `src/app/api/sales/v1/orders/route.ts`, `orders/lookup/route.ts`, `orders/[orderToken]/route.ts`, `orders/[orderToken]/pay/route.ts`
- Test: `tests/features/sales-api/rate-limits.test.ts`, `order-routes.test.ts`, `security.test.ts`

**Interfaces:**
- Consumes: Task 12 (`checkSalesAuth`, `salesClientIp`, `salesJson`, `salesFailure`, `toSalesResponse`, `readJsonBody`, `SalesDeps`, `createSalesHandlers`, fixture'lar); Task 3 şemaları (`createOrderBodySchema`, `payOrderBodySchema`, `lookupBodySchema`, `orderResponseSchema`, `lookupResponseSchema`), `DEMO_NOTICE`; Task 2 `signOrderToken`, `verifyOrderToken`, `parsePnr`; Task 5 `createHoldWithOutcome`, `getOrderView`, `OrderView`, `SalesError`; Task 7 `releaseHold`; Task 8 `payOrder(db, orderId, input, deps?)`, `findOrderByPnr`; Task 11 `sendOrderEmail(db, orderId)`; mevcut `createPgRateLimiter(options: PgRateLimiterOptions): PgRateLimiter`, `AsyncRateLimiter = { check(key: string): Promise<RateLimitDecision> }`, `RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }` (`@/lib/rate-limit`); `createRateLimiter` (süreç içi, testte sahte olarak); `logError`. Yanıttan sonra iş erteleme: `after` (`next/server`) — kullanmadan önce `node_modules/next/dist/docs/` içindeki `after` kılavuzu okunur.
- Produces (`src/lib/rate-limit.ts`): `PgRateLimiterOptions.onFailure?: "open" | "closed"` (varsayılan `"open"`, mevcut davranış aynen). `"closed"` iken veritabanı hatasında `onError` çağrılır ve `{ allowed: false, retryAfterSeconds: Math.min(windowSeconds, 60) }` döner.
- Produces (`rate-limits.ts`):
  - `SALES_RATE_LIMITS = { sales_hold: { limit: 6, windowMs: 600_000, onFailure: "open" }, sales_pay: { limit: 10, windowMs: 600_000, onFailure: "open" }, sales_lookup_ip: { limit: 5, windowMs: 600_000, onFailure: "closed" }, sales_lookup_pnr: { limit: 10, windowMs: 3_600_000, onFailure: "closed" } } as const`; `type SalesRateScope = keyof typeof SALES_RATE_LIMITS`.
  - `createSalesLimiters(db: Pick<Db, "execute">): Record<SalesRateScope, AsyncRateLimiter>` (kapsam adı = anahtar adı).
- Produces (`handlers.ts`):
  - `SalesDeps` += `limiters: Record<SalesRateScope, AsyncRateLimiter>; defer: (task: () => Promise<void>) => void; sendEmail: (orderId: string) => Promise<unknown>` (varsayılanlar: `createSalesLimiters(db)`, `after` tabanlı erteleme, `(id) => sendOrderEmail(db, id)`).
  - `type SalesHandlers = SalesReadHandlers & { createOrder(request: Request): Promise<Response>; getOrder(request: Request, orderToken: string): Promise<Response>; payOrder(request: Request, orderToken: string): Promise<Response>; cancelOrder(request: Request, orderToken: string): Promise<Response>; lookupOrder(request: Request): Promise<Response> }`; `createSalesHandlers(deps: SalesDeps): SalesHandlers`.
  - `toOrderResponse(order: OrderView, provider: PaymentProvider | null): OrderResponse` — `orderToken = signOrderToken(order.orderId)`; `demoNotice = DEMO_NOTICE` eğer `order.isDemo` ya da (`order.status === "pending"` ve `provider?.isDemo`), aksi `null`. Alıcı alanı eklenmez.
  - Ortak sıra: kimlik → IP sınırı (varsa) → gövde → (yalnızca `lookup`) PNR sınırı → servis → yanıt. Sınır aşılırsa `429 rate_limited` + `Retry-After: <saniye>`.
    - `createOrder` (`POST /orders`): sınır `sales_hold` (anahtar `salesClientIp`); `createHoldWithOutcome`; `created` ise `201`, değilse `200`.
    - `getOrder` (`GET /orders/{orderToken}`): sınır yok; `verifyOrderToken` `null` ya da sipariş yoksa `404 order_not_found`; `200`.
    - `payOrder` (`POST …/pay`): sınır `sales_pay`; belirteç geçersizse `404`; `payOrder(deps.db, orderId, body, { provider: deps.provider(), onPaid: (id) => deps.defer(async () => { try { await deps.sendEmail(id); } catch (error) { logError("sales-api.eticket", error); } }) })`; `200`.
    - `cancelOrder` (`DELETE /orders/{orderToken}`): sınır yok; `releaseHold`; `204` (gövdesiz, `no-store`).
    - `lookupOrder` (`POST /orders/lookup`): sınır `sales_lookup_ip`; gövde; `parsePnr(pnr)` `null` ise doğrudan `404 order_not_found`; değilse sınır `sales_lookup_pnr` (anahtar normalleştirilmiş PNR), sonra `findOrderByPnr`; bulunursa `200 { orderToken }`, bulunamazsa `404 order_not_found` — üç başarısızlık yolu bayt bayt aynı gövdeyi döner.
- Produces (`fixtures.ts`): `makeApi` varsayılanlarına `limiters` (dört kapsam için `allowAll` sahte sınırlayıcı), `defer` (görevleri diziye toplar; `runDeferred(): Promise<void>` hepsini çalıştırır), `sendEmail` (`vi.fn`) eklenir; `countingLimiter()` (çağrı anahtarlarını kaydeder), `denyLimiter(retryAfterSeconds)`.

- [ ] **Step 1: Başarısız hız sınırı testlerini yaz**

```ts
// tests/lib/rate-limit-pg.test.ts (mevcut dosyaya; mevcut `limiter` yardımcısıyla)
it("kapalı kipte veritabanı hatasında isteği reddeder ve hatayı bildirir", async () => {
  const onError = vi.fn();
  const closed = limiter({ onFailure: "closed", onError,
    db: { execute: () => Promise.reject(new Error("bağlantı koptu")) } as unknown as typeof db });
  expect(await closed.check("ip-1")).toEqual({ allowed: false, retryAfterSeconds: 60 });
  expect(onError).toHaveBeenCalledTimes(1);
});
it("kapalı kip sağlıklı veritabanında açık kiple aynı sayar", /* limit 3 → 3 izin, 4. ret */);
it("varsayılan kip açık kalır", /* onFailure verilmeden hatalı db → { allowed: true } (mevcut test değişmeden geçer) */);

// tests/features/sales-api/rate-limits.test.ts
it("sınırlar sözleşmedeki gibidir", () => expect(SALES_RATE_LIMITS).toEqual({
  sales_hold: { limit: 6, windowMs: 600_000, onFailure: "open" }, sales_pay: { limit: 10, windowMs: 600_000, onFailure: "open" },
  sales_lookup_ip: { limit: 5, windowMs: 600_000, onFailure: "closed" }, sales_lookup_pnr: { limit: 10, windowMs: 3_600_000, onFailure: "closed" } }));
it("arama sınırlayıcıları veritabanı hatasında kapalı, tutma ve ödeme açık kalır", async () => {
  const broken = createSalesLimiters({ execute: () => Promise.reject(new Error("x")) } as never);
  expect((await broken.sales_lookup_ip.check("k")).allowed).toBe(false);
  expect((await broken.sales_lookup_pnr.check("k")).allowed).toBe(false);
  expect((await broken.sales_hold.check("k")).allowed).toBe(true);
  expect((await broken.sales_pay.check("k")).allowed).toBe(true);
});
it("gerçek veritabanında tutma sınırı IP başına 6'dır ve kapsamlar karışmaz", /* createSalesLimiters(db): sales_hold "ip" 6 izin, 7. ret;
  sales_pay "ip" hâlâ izinli */);
```

- [ ] **Step 2:** `npx vitest run tests/lib/rate-limit-pg.test.ts tests/features/sales-api/rate-limits.test.ts` → FAIL; `rate-limit.ts` seçeneğini ve `rate-limits.ts`'i yaz → PASS.
- [ ] **Step 3: Başarısız uç ve güvenlik testlerini yaz**

```ts
// order-routes.test.ts
const buyer = { firstName: "Ayşe", lastName: "Yılmaz", email: "ayse@example.com" };
const payBody = (action: "approve" | "decline") => ({ buyer, acceptTerms: true, payment: { provider: "demo", action } });
it("tutma 201, aynı clientKey 200; yanıt sözleşme şemasına uyar ve DEMO ibaresi taşır", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const a = makeApi();
  const body = { eventId: event.id, items: [{ tableId: a1.id, quantity: 2 }], clientKey: randomUUID() };
  const first = await a.createOrder(req("POST", "/api/sales/v1/orders", { body }));
  expect(first.status).toBe(201);
  const order = orderResponseSchema.parse(await first.json());
  expect(order).toMatchObject({ status: "pending", total: "3000.00", pnr: null, tickets: [], demoNotice: "DEMO - gerçek ödeme alınmadı" });
  expect(verifyOrderToken(order.orderToken)).toEqual({ orderId: order.orderId });
  const again = await a.createOrder(req("POST", "/api/sales/v1/orders", { body }));
  expect(again.status).toBe(200);
  expect(orderResponseSchema.parse(await again.json()).orderId).toBe(order.orderId);
});
it("kural hataları koduyla ve ayrıntısıyla döner", /* 7/8 → 409 leaves_single_seat details { tableId };
  dolu masa → 409 seats_unavailable details { tableId, free }; casino masa → 409 table_not_sellable;
  satış kapalı → 409 sales_closed; olmayan etkinlik → 404 event_not_found */);
it("sipariş okunur; geçersiz ya da başkasının imzasıyla belirteç 404", /* GET → 200 aynı sipariş;
  "çöp", signQrToken(orderId), signOrderToken(randomUUID()) → 404 order_not_found */);
it("ödeme: 200 paid, PNR ve QR; e-posta yanıttan sonra bir kez ertelenir", async () => {
  /* tutma → pay approve → 200; orderResponseSchema.parse; status "paid", isDemo true, demoNotice dolu, tickets.length 2,
     pnr 8 karakter. sendEmail henüz çağrılmamış → runDeferred() → sendEmail 1 kez, orderId ile.
     Aynı ödeme isteği yeniden → 200, aynı pnr; runDeferred() → sendEmail hâlâ 1 kez. */
});
it("e-posta gönderimi başarısız olsa da ödeme yanıtı 200'dür", /* sendEmail reject → pay 200; runDeferred() hata fırlatmaz */);
it("reddet 402 payment_declined; sipariş bekler ve yeniden ödenebilir", /* decline → 402; GET → status "pending"; approve → 200 */);
it("süresi dolmuş sipariş 409 hold_expired; okuma 'expired' gösterir", /* expireOrder → pay 409; GET → status "expired", tickets [] */);
it("sağlayıcı kapalıyken ödeme 503 payments_disabled; sipariş değişmez", /* tutma (demo ile) → makeApi({ provider: () => null })
  ile pay → 503; payment_attempts 0; GET (aynı api) demoNotice null */);
it("bırakma 204; ikinci bırakma 204; ödenmiş sipariş 409 already_paid", /* DELETE → 204, gövde boş; activeTickets 0;
  tekrar → 204; paid sipariş → 409 */);
it("arama: PNR + soyad → belirteç; yanlış soyad, olmayan PNR ve bozuk PNR aynı 404", async () => {
  /* paid sipariş; POST lookup { pnr: formatPnr(pnr), lastName: "yilmaz" } → 200 { orderToken }, verifyOrderToken → orderId.
     Üç başarısızlık: { pnr, lastName: "Kaya" }, { pnr: "ABCD2345", lastName: "Yılmaz" }, { pnr: "123", lastName: "Yılmaz" } →
     hepsi 404 ve gövde metinleri birbirine eşit */
});
it("rota dosyaları yalnızca beklenen yöntemleri dışa aktarır", /* orders/route: POST; orders/lookup/route: POST;
  orders/[orderToken]/route: DELETE, GET; orders/[orderToken]/pay/route: POST (+ dynamic, runtime) */);

// security.test.ts
it("sırsız ya da yanlış sırlı istek beş sipariş ucunda 401 alır; sayaç ve veritabanı değişmez", async () => {
  const counters = { sales_hold: countingLimiter(), sales_pay: countingLimiter(), sales_lookup_ip: countingLimiter(), sales_lookup_pnr: countingLimiter() };
  /* geçerli bir bekleyen sipariş ve belirteci hazır; auth null ve "Bearer yanlis" ile createOrder, getOrder, payOrder,
     cancelOrder, lookupOrder → hepsi 401 unauthorized; sayaçların hiçbiri çağrılmamış; orders satır sayısı ve durumu aynı */
});
it("sunucuda sır tanımsızsa beş uç 503 sales_api_disabled", /* makeApi({ secret: undefined }) */);
it("hız sınırı anahtarı X-Sales-Client-Ip'tir; başlık yoksa ya da geçersizse unknown", /* createOrder ip "203.0.113.7" → sales_hold
  anahtarı "203.0.113.7"; başlıksız → "unknown"; "1.2.3.4, 5.6.7.8" → "unknown" */);
it("sınır aşılınca 429 rate_limited ve Retry-After; servis çalışmaz", /* limiters.sales_hold = denyLimiter(42) → 429,
  Retry-After "42", orders 0 satır; sales_pay ve sales_lookup_ip için de */);
it("arama: IP sınırı gövdeden önce, PNR sınırı yalnızca biçimi geçerli PNR'da sayılır", /* geçerli PNR → sales_lookup_ip 1,
  sales_lookup_pnr 1 (anahtar normalleştirilmiş PNR); "123" → sales_lookup_ip 1, sales_lookup_pnr 0; bozuk gövde → sales_lookup_ip 1 */);
it("PNR başına sınır soyad denemesini keser", /* limiters.sales_lookup_pnr = createRateLimiter({ limit: 10, windowMs: 3_600_000 })
  sarmalayıcısı; aynı PNR'a 10 yanlış soyad → 404; 11. → 429 (doğru soyadla bile) */);
it("ödeme gövdesinde kart alanı 400 invalid; hiçbir şey yazılmaz", /* payment: { …, cardNumber: "4111111111111111" } → 400;
  payment_attempts 0; sipariş pending */);
it("16 KB'ı aşan ve JSON olmayan gövde 400 invalid", /* createOrder raw 17 KB → 400; raw "x" → 400 */);
it("hiçbir sipariş yanıtında alıcı bilgisi yoktur", async () => {
  /* paid sipariş (e-posta "ayse@example.com", telefon "05321112233"): pay yanıtı, GET yanıtı, lookup yanıtı metinlerinde
     "ayse@example.com", "Ayşe", "Yılmaz", "05321112233", "buyer" geçmez */
});
it("yanıtlar no-store taşır ve CORS başlığı içermez", /* beş ucun başarı ve hata yanıtlarında cache-control "no-store",
  access-control-allow-origin null */);
it("PNR tek başına sipariş vermez", /* lookup { pnr } (soyadsız) → 400 invalid; GET /orders/<PNR> → 404 */);
```

- [ ] **Step 4:** `npx vitest run tests/features/sales-api/order-routes.test.ts tests/features/sales-api/security.test.ts` → FAIL; işleyicileri, dört rota dosyasını ve fixture eklerini yaz → PASS. Task 12 testleri değişmeden yeşil.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(sales-api): sipariş uçları ve hız sınırları`

---

### Task 14: İç "Siparişler" ekranı

**Files:**
- Create: `src/features/ticketing/queries.ts`, `view-model.ts`, `schemas.ts`, `action-defs.ts`, `actions.ts`, `loaders.ts`
- Create: `src/features/ticketing/components/orders-table.tsx`, `occupancy-list.tsx`, `order-detail.tsx`, `resend-button.tsx`
- Create: `src/app/(app)/events/[id]/orders/page.tsx`, `src/app/(app)/events/[id]/orders/[orderId]/page.tsx`
- Test: `tests/features/ticketing/queries.test.ts`, `view-model.test.ts`, `actions.test.ts`

**Interfaces:**
- Consumes: Task 1 tabloları; Task 7 `getSeatOccupancy`; Task 9 `getSalesTotals`; Task 11 `sendOrderEmail(db, orderId, createTransport?, options?)`; Task 2 `formatPnr`; Task 3 `DEMO_NOTICE`; `authorize`, `can` (`@/features/auth/policy`; modül `ticketing`: liste/ayrıntı `view`, yeniden gönderim `edit`); `requirePolicyActor` (`@/features/auth/permissions`); `defineAction`, `createAction`, `ActionOptions`, `DomainError` (`@/lib/action`); eylem düzeni `src/features/planning/action-defs.ts` + `actions.ts` (`actions.ts` yalnızca `defineAction(...)` dışa aktarır: `tests/lint/actions-use-define-action.test.ts`); yükleyici düzeni `src/features/planning/queries.ts` (`loadPlanningPanel`); `EventSectionNav` (`@/features/events/components/event-section-nav` — kullanımı `src/app/(app)/events/[id]/tables/page.tsx`'ten birebir kopyalanır); `PageContainer`, `Badge`, `Button`, `Table`, toast (`@/components/ui/*`); `cn` (`@/lib/utils`); `QRCode.toDataURL` (kalıp: `src/app/(app)/reservations/[eventId]/[reservationId]/page.tsx`); `useEventStream(eventId)` + `realtimeKeys.orders(eventId)` / `realtimeKeys.seats(eventId)` (`@/features/realtime/*`, T0'da eklendi); `APP_TIME_ZONE`; `SALE_CATEGORY_LABELS`; test: `managerActor`, `memberActor`, `noAccessActor`, `persistActor`, Task 5–8 yardımcıları.
- Produces (`queries.ts`):
  - `type OrderListRow = { orderId: string; status: "pending" | "paid"; pnr: string | null; buyerName: string | null; buyerEmail: string | null; seatCount: number; tableLabels: string[]; total: string; currency: string; isDemo: boolean; paidAt: string | null; holdExpiresAt: string; eticketSentAt: string | null; createdAt: string }`
  - `type TableOccupancyRow = { tableId: string; label: string; category: SaleCategory; seats: number; held: number; issued: number }` (yalnızca `online` masalar, etiket sırasıyla; `seats` = yuva sayısı)
  - `type OrdersOverview = { eventId: string; eventName: string; currency: string; orders: OrderListRow[]; occupancy: TableOccupancyRow[]; totals: { issued: number; revenue: string; demoIssued: number; demoRevenue: string } }`
  - `getOrdersOverview(ex: Db | Tx, actor: Actor, eventId: string): Promise<OrdersOverview>` — `ticketing:view`; etkinlik yoksa `not_found` "Etkinlik bulunamadı"; `orders`: `paid` ve süresi dolmamış `pending` (en yeni önce); `expired` ve süresi dolmuş tutmalar listelenmez.
  - `type OrderDetail = OrderListRow & { eventId: string; buyerPhone: string | null; tickets: { ticketId: string; tableLabel: string; category: SaleCategory; unitPrice: string; status: "held" | "issued" | "expired"; qrPayload: string | null; checkedInAt: string | null }[]; attempts: { outcome: "approved" | "declined" | "error"; provider: string; amount: string; isDemo: boolean; at: string }[] }`
  - `getOrderDetail(ex: Db | Tx, actor: Actor, input: { eventId: string; orderId: string }): Promise<OrderDetail>` — `ticketing:view`; sipariş yoksa ya da başka etkinliğinse `not_found` "Sipariş bulunamadı".
- Produces (`view-model.ts`, saf): `occupancyLabel(row: { held: number; issued: number; seats: number }): string` (`"5/8"`; pay = `held + issued`); `occupancyTone(row): "empty" | "partial" | "full"`; `orderStatusLabel(status: "pending" | "paid"): string` (`"Tutuluyor"`, `"Ödendi"`); `DEMO_BADGE = "DEMO"`; `formatMoney(amount: string, currency: string): string` (`"3.000,00 TRY"`; binlik ayırıcı dizgi işlemiyle, `Number` kullanılmaz).
- Produces: `resendOrderEmailSchema` (`schemas.ts`): `z.strictObject({ orderId: z.uuid("Geçersiz sipariş") })`; `ticketingActionDefs.resendEmail` (`action-defs.ts`; modül `ticketing`, fiil `edit`; `sendOrderEmail(db, input.orderId)` → `{ sentTo }`); `resendOrderEmailAction` (`actions.ts`); `loadOrdersOverview(eventId: string): Promise<OrdersOverview>` ve `loadOrderDetail(eventId: string, orderId: string): Promise<OrderDetail>` (`loaders.ts`; `requirePolicyActor` + uuid denetimi; `not_found` → `notFound()`).

Ekran: `/events/[id]/orders` — üstte `EventSectionNav`, başlık "Siparişler", özet kartları (Satılan bilet, Gelir, Demo bilet, Demo gelir — demo kartları yalnızca `demoIssued > 0` iken), "Masa doluluğu" listesi (etiket, kategori, `occupancyLabel`), sipariş tablosu (PNR `formatPnr` ile, alıcı, masalar, adet, tutar, durum rozeti, demo siparişte `DEMO` rozeti ve satır altında `DEMO_NOTICE`, e-bilet gönderim zamanı). Boş durum: "Henüz sipariş yok". PNR hücresi ayrıntıya bağlanır. `/events/[id]/orders/[orderId]` — alıcı bilgisi, PNR, ödeme denemeleri, bilet kartları (masa, kategori, durum, `issued` ise QR görseli), demo ise üstte `DEMO_NOTICE` şeridi, `ticketing:edit` sahibi ve sipariş `paid` ise "E-bileti yeniden gönder" düğmesi (başarıda toast `` `E-bilet gönderildi: ${sentTo}` ``, hatada sunucu mesajı). Liste istemci tarafında `useEventStream` ile `order.paid` / `seats.changed` olaylarında yenilenir (mevcut rezervasyon listesi düzeni: TanStack Query + `realtimeKeys`).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// view-model.test.ts
it.each([[{ held: 2, issued: 3, seats: 8 }, "5/8", "partial"], [{ held: 0, issued: 0, seats: 6 }, "0/6", "empty"],
  [{ held: 0, issued: 8, seats: 8 }, "8/8", "full"]])("doluluk %j → %s (%s)", (row, label, tone) => {
  expect(occupancyLabel(row)).toBe(label);
  expect(occupancyTone(row)).toBe(tone);
});
it("durum etiketleri", () => { expect(orderStatusLabel("pending")).toBe("Tutuluyor"); expect(orderStatusLabel("paid")).toBe("Ödendi"); });
it.each([["3000.00", "3.000,00 TRY"], ["1234567.50", "1.234.567,50 TRY"], ["0.00", "0,00 TRY"], ["999.90", "999,90 TRY"]])(
  "formatMoney(%s) = %s", (amount, text) => expect(formatMoney(amount, "TRY")).toBe(text));

// queries.test.ts (aktör: persistActor(db, managerActor("entertainment")))
it("liste: ödenmiş ve süresi dolmamış tutmalar; doluluk ve toplamlar", async () => {
  /* A1 8'lik, B1 8'lik online. createPaidOrder A1×3 (demo); createPendingHold A1×2; createPendingHold B1×1 + expireOrder. */
  const view = await getOrdersOverview(db, actor, event.id);
  expect(view.orders.map((o) => o.status)).toEqual(["pending", "paid"]);
  expect(view.orders[1]).toMatchObject({ buyerName: "Ayşe Yılmaz", buyerEmail: "ayse@example.com", seatCount: 3, tableLabels: ["A1"],
    total: "4500.00", isDemo: true });
  expect(view.occupancy).toEqual([
    { tableId: a1.id, label: "A1", category: "standard", seats: 8, held: 2, issued: 3 },
    { tableId: b1.id, label: "B1", category: "standard", seats: 8, held: 0, issued: 0 }]);
  expect(view.totals).toEqual({ issued: 0, revenue: "0.00", demoIssued: 3, demoRevenue: "4500.00" });
});
it("ayrıntı: biletler QR'larıyla, ödeme denemeleri sırayla", /* decline + approve → attempts ["declined","approved"];
  tickets 3, hepsi issued ve qrPayload dolu; bekleyen siparişte qrPayload null */);
it("başka etkinliğin siparişi bulunamaz", /* getOrderDetail({ eventId: başka, orderId }) → not_found "Sipariş bulunamadı" */);
it("ticketing:view izni olmayan göremez; F&B ve Casino yöneticisi göremez", /* noAccessActor, managerActor("fnb"),
  managerActor("casino") → ForbiddenError; memberActor("entertainment", { ticketing: "v---" }) görür */);

// actions.test.ts (createAction({ getActor }) test bağımlılığıyla; SMTP yapılandırılmamış)
it("yeniden gönderim ticketing:edit ister", /* memberActor("entertainment", { ticketing: "v---" }) → { ok: false, code: "forbidden" } */);
it("SMTP yokken anlaşılır hata döner", /* yönetici → { ok: false, code: "conflict", message: "E-posta gönderilemiyor: SMTP ayarları yapılandırılmamış. …" } */);
it("geçersiz sipariş kimliği invalid", /* { orderId: "x" } → code "invalid", fieldErrors.orderId ["Geçersiz sipariş"] */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/view-model.test.ts tests/features/ticketing/queries.test.ts tests/features/ticketing/actions.test.ts` → FAIL; `view-model.ts`, `queries.ts`, `schemas.ts`, `action-defs.ts`, `actions.ts` yaz → PASS.
- [ ] **Step 3:** `loaders.ts`, bileşenler ve iki sayfayı yaz (mevcut `components/ui` bileşenleri; yeni tasarım dili yok; sınıflar `cn()` ile, renkler tema belirteçleriyle). Sayfa parametreleri ve `notFound()` için `node_modules/next/dist/docs/` okunur.
- [ ] **Step 4:** Tarayıcıda doğrula (şerit geliştirme sunucusu; geliştirme veritabanında bir demo sipariş `tests/helpers` üzerinden değil, geçici bir betikle ya da Task 13 uçlarına şerit ortamındaki sırla istek atılarak oluşturulur; sır değeri çıktıya yazdırılmaz): liste ve ayrıntı koyu **ve** açık temada açılır; DEMO rozeti, durum rozetleri, doluluk etiketleri ve `DEMO_NOTICE` şeridi için karşıtlık her iki temada ≥ 4.5:1 (geliştirici araçlarının karşıtlık göstergesiyle ölçülür, sonuç commit mesajına değil görev notuna yazılır); 375 px genişlikte tablo yatay kaydırılır, sayfa taşmaz; "E-bileti yeniden gönder" SMTP yokken hata toast'u gösterir. `TICKETING_READY` henüz `false` olduğundan sayfaya adres çubuğundan gidilir.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(ticketing): iç Siparişler ekranı`

---

### Task 15: Hazır bayrağı, uçtan uca doğrulama

**Files:**
- Modify: `src/features/ticketing/ready.ts` (`TICKETING_READY = true`)
- Create: `tests/features/sales-api/purchase-flow.test.ts`, `e2e/support/faz6.ts`, `e2e/orders.spec.ts`

**Interfaces:**
- Consumes: `salesHandlers` yerine `makeApi` (Task 12–13 fixture'ları: `TEST_SECRET`, `req`, `bodyOf`, `runDeferred`, sahte `sendEmail`); sözleşme şemaları (Task 3); `saleEvent`, `activeTickets` (Task 5); `findTicketByQr` (Task 9); `getSalesTotals` (Task 9); `getOrdersOverview` (Task 14); `ticketCommitments` (Task 10); `verifyQrToken`; rota modülleri `@/app/api/sales/v1/**`. E2E: `withDb<T>(fn: (pool: Pool) => Promise<T>)` (`e2e/support/db.ts`), `test`, `expect` (`e2e/support/fixtures.ts`), `createEvent(page, name)`, `addTablesAndSave(page, eventId, tables)`, `publishEvent(page, eventId)` (`e2e/support/ui.ts`); bu dosyalar **değiştirilmez**.
- Produces: `TICKETING_READY = true` (menü/bölüm çubuğunda "Siparişler" görünür). `e2e/support/faz6.ts`: `seedPaidDemoOrder(input: { eventName: string; tableLabel: string; seats: number; pnr: string; buyer: { firstName: string; lastName: string; email: string } }): Promise<{ orderId: string }>` — `withDb` ile ham SQL: masayı `allocation = 'online'` yapar, eksik yuvaları (`table_seat_slots`, `seat_no` 1…kapasite) ekler, `paid` + `is_demo = true` sipariş (`client_key`, `hold_expires_at`, `total_amount`, `currency 'TRY'`, alıcı alanları, `buyer_last_name_key`, `terms_accepted_at`, `payment_provider 'demo'`, `paid_at`) ve `seats` adet `issued` bilet (`qr_token` = `e2e-` + rastgele uuid) yazar.

- [ ] **Step 1: Başarısız API uçtan uca testini yaz** (`purchase-flow.test.ts`; tek senaryo, gerçek veritabanı, gerçek işleyiciler, her yanıt sözleşme şemasıyla `parse` edilir)

```ts
it("satın alma: listele → ayrıntı → doluluk → tut → öde → e-bilet → PNR ile bul", async () => {
  const { event, tables: [a1] } = await saleEvent();
  const api = makeApi();
  // 1) Etkinlik listede ve ayrıntıda satışa açık görünür.
  const list = eventsResponseSchema.parse(await bodyOf(await api.listEvents(req("GET", "/api/sales/v1/events"))));
  expect(list.events.map((e) => e.id)).toContain(event.id);
  const detail = eventDetailSchema.parse(await bodyOf(await api.getEvent(req("GET", `/api/sales/v1/events/${event.id}`), event.id)));
  expect(detail.sale.state).toBe("open");
  expect(detail.plan.tables.find((t) => t.id === a1.id)).toMatchObject({ sellable: true, seats: 8 });
  // 2) Tutma.
  const hold = orderResponseSchema.parse(await bodyOf(await api.createOrder(req("POST", "/api/sales/v1/orders", { ip: "203.0.113.7",
    body: { eventId: event.id, items: [{ tableId: a1.id, quantity: 3 }], clientKey: randomUUID() } }))));
  expect(hold).toMatchObject({ status: "pending", total: "4500.00" });
  // 3) Doluluk tutmayı yansıtır (yeni işleyici örneği: önbelleksiz).
  const avail = availabilitySchema.parse(await bodyOf(await makeApi().getAvailability(req("GET", `/api/sales/v1/events/${event.id}/availability`), event.id)));
  expect(avail.tables).toEqual([{ id: a1.id, free: 5 }]);
  // 4) Ödeme (demo onay).
  const paid = orderResponseSchema.parse(await bodyOf(await api.payOrder(req("POST", `/api/sales/v1/orders/${hold.orderToken}/pay`, { ip: "203.0.113.7",
    body: { buyer: { firstName: "Ayşe", lastName: "Yılmaz", email: "ayse@example.com" }, acceptTerms: true, payment: { provider: "demo", action: "approve" } } }), hold.orderToken)));
  expect(paid).toMatchObject({ status: "paid", isDemo: true, demoNotice: "DEMO - gerçek ödeme alınmadı" });
  expect(paid.tickets).toHaveLength(3);
  // 5) Her QR kapıda çözülebilir bir bilete karşılık gelir.
  for (const t of paid.tickets) {
    expect(verifyQrToken(t.qrPayload)).toEqual({ reservationId: t.ticketId });
    expect(await findTicketByQr(db, t.qrPayload)).toMatchObject({ ticketId: t.ticketId, status: "issued", tableLabel: "A1", pnr: paid.pnr });
  }
  // 6) E-bilet yanıttan sonra bir kez gönderilir.
  await runDeferred();
  expect(sendEmail).toHaveBeenCalledTimes(1);
  // 7) E-bilet sayfası belirteçle açılır; "biletimi bul" PNR + soyadla aynı siparişe götürür.
  const viaToken = orderResponseSchema.parse(await bodyOf(await api.getOrder(req("GET", `/api/sales/v1/orders/${paid.orderToken}`), paid.orderToken)));
  expect(viaToken.pnr).toBe(paid.pnr);
  const found = lookupResponseSchema.parse(await bodyOf(await api.lookupOrder(req("POST", "/api/sales/v1/orders/lookup", { ip: "203.0.113.7",
    body: { pnr: formatPnr(paid.pnr!), lastName: "yilmaz" } }))));
  expect(verifyOrderToken(found.orderToken)).toEqual({ orderId: paid.orderId });
  // 8) Çekirdek durumu: yuvalar dolu, toplamlar demo sütununda, iç ekran siparişi gösterir, masa yerleşimde taahhütlü.
  expect((await activeTickets(a1.id)).filter((t) => t.status === "issued")).toHaveLength(3);
  expect(await getSalesTotals(db, event.id)).toMatchObject({ issued: 0, revenue: "0.00", demoIssued: 3, demoRevenue: "4500.00" });
  expect((await getOrdersOverview(db, entertainmentManager, event.id)).orders[0]).toMatchObject({ pnr: paid.pnr, isDemo: true, seatCount: 3 });
  expect(await ticketCommitments(db, event.id)).toEqual([{ tableId: a1.id, reason: "ticket", seats: 3 }]);
});
it("ödenmiş sipariş bırakılamaz; tükenen masaya yeni tutma seats_unavailable", /* DELETE → 409 already_paid;
  kalan 5 sandalyeye 6'lık istek → 409 seats_unavailable details { free: 5 } */);
it("rota modülleri gerçek işleyiciye bağlıdır: sır tanımsız ortamda 503", /* test ortamında SALES_API_SECRET yok →
  her rota modülünün her yöntemi (uygun Request ve params ile) 503 sales_api_disabled döner */);
it("hazır bayrağı açık", () => expect(TICKETING_READY).toBe(true));
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-api/purchase-flow.test.ts` → FAIL (yalnızca "hazır bayrağı açık"; diğerleri önceki görevlerin birleşimiyle yeşil olmalıdır — kırmızıysa ilgili görev eksiktir, burada **yamalanmaz**, görev sahibine döner). `ready.ts`'i `true` yap → PASS.
- [ ] **Step 3:** `e2e/support/faz6.ts` ve `e2e/orders.spec.ts` yaz (şerit E2E portu/veritabanı; yönetici oturumu): etkinlik oluştur, `A1` (8 kişilik) masasını ekle ve kaydet, yayımla; `seedPaidDemoOrder({ eventName, tableLabel: "A1", seats: 5, pnr: "E2EPNR23", buyer: … })`; etkinlik sayfasındaki bölüm çubuğunda "Siparişler" bağlantısı görünür ve `/events/<id>/orders`'a götürür; listede `E2EP-NR23`, `DEMO` rozeti, "DEMO - gerçek ödeme alınmadı" ve doluluk `5/8` görünür; PNR'a tıklanınca ayrıntıda 5 QR görseli (`getByRole("img", { name: /QR/ })`) ve alıcı adı görünür; "E-bileti yeniden gönder" tıklanınca "SMTP ayarları yapılandırılmamış" içeren toast çıkar. Ayrıca oturumsuz bağlamda `request.get("/api/sales/v1/events")` → `503`, JSON `error.code === "sales_api_disabled"` (giriş sayfasına yönlendirme **değil**: `PUBLIC_PREFIXES` içinde `/api/sales` vardır ve E2E sunucusunda sır tanımsızdır).
- [ ] **Step 4:** Tam doğrulama (hepsi şerit ortamında): `npm run db:drop-test && npm test` → tümü yeşil; `npm run typecheck`; `npm run lint`; `npm run build` → hatasız (derleme evresinde `PAYMENT_PROVIDER` varsayılanı `disabled`, ortam doğrulaması derlemeyi düşürmez); `npm run test:e2e -- e2e/orders.spec.ts` → yeşil; eşzamanlılık dosyaları art arda 5 kez: `for i in 1 2 3 4 5; do npx vitest run tests/features/ticketing/hold-concurrency.test.ts tests/features/ticketing/hold-expiry.test.ts tests/features/ticketing/pay-concurrency.test.ts || break; done` → beşi de yeşil.
- [ ] **Step 5:** Sır taraması: `git diff --stat temel-w2...HEAD` çıktısındaki dosyalarda `SALES_API_SECRET=` ardından değer, `Bearer ` ardından sabit dizgi ve `.env.local` **bulunmamalı** (`git grep -nE "SALES_API_SECRET=.+|BETTER_AUTH_SECRET=.+" -- . ":!web/vitest.config.ts"` boş döner; `git status` içinde `.env.local`, `docs/`, `ilerleme.html`, `.superpowers/` yok).
- [ ] **Step 6:** Commit: `feat(ticketing): Siparişler bölümünü aç; satın alma uçtan uca testi`

---

## Kapsam dışı

`satis/` uygulaması ve yük betiği (Faz 7), `/api/sales/*` için iç ağ yönlendirme kısıtı (Sözleşme sorunu 4), bilet check-in'i ve PNR ile kapı araması (Faz 8; bu faz yalnızca `tickets-read.ts` ve giriş sütunlarını sağlar), arşiv ve raporlar (Faz 9; `getSalesTotals` hazır), iade/iptal, gerçek ödeme sağlayıcısı ve `verifyCallback`/`refund` uygulaması, kupon/indirim, fatura, alıcı hesabı, belirli sandalye seçimi, davetiye tasarımcısıyla e-bilet şablonu, süresi dolmuş tutma satırlarını silen temizlik işi, CAPTCHA, etkin biletli masanın kategori değişikliği engeli (Sözleşme sorunu 3), yeni canlı olay ya da bildirim türü, kesin fiyat girişi ve `priced` önkoşulu (Faz 5).

## Self-review notları

- **Sözleşme kapsamı (§1 Faz 6 kabul davranışları):** 1 → Task 1 (ham eşzamanlı ekleme) + Task 5 (`Promise.allSettled`); 2 → Task 7 (engellemez) + Task 8 (`hold_expired`); 3 → Task 6; 4 → Task 6; 5 → Task 8 (idempotency, reddet) + Task 13 (HTTP); 6 → Task 4 (ortam) + Task 8 (`is_demo`) + Task 11 (e-posta) + Task 13 (`demoNotice`, `payments_disabled`) + Task 14 (rozet); 7 → Task 1 (sütun taraması) + Task 3 (şema) + Task 13 (uç); 8 → Task 12 + Task 13 (sekiz uç); 9 → Task 10; 10 → Task 8 (`onPaid` hatası) + Task 13 (ertelenmiş gönderim) + Task 14 (yeniden gönderim). §4.3 dışa aktarımları: `name-key`, `pnr`, `order-token` → Task 2; `orders-service` → Task 5–8; `occupancy` → Task 7; `tickets-read`, `stats` → Task 9; `payment/*` → Task 4; `eticket-mail` → Task 11; `ticketCommitments` → Task 10; `tests/helpers/ticketing.ts` → Task 5, 8. §4.4: sekiz uç, hata tablosu, hız sınırları, ortam değişkenleri → Task 3, 4, 12, 13. §3.2: `ticketing:view` / `ticketing:edit` → Task 14. §2.6 değişmezleri: çifte satış (Task 1, 5), tutma süresi (Task 7, 8), kurallar (Task 6), satılanın altına inememe (Task 10), kilit sırası (Global Constraints; Task 5 ters sıra testi).
- **Adım taraması:** her görev "başarısız test → kırmızı → uygulama → yeşil → commit" sırasındadır; migration yalnızca Task 1'dedir; Task 15 Step 2 bilerek yalnızca bayrak için kırmızıdır (bütünleşik senaryonun kırmızısı önceki görevin eksiğidir). Task 5 Step 4, kilidin değil indeksin son savunma olduğunu elle kanıtlar.
- **Tür tutarlılığı:** `OrderView`, `HoldItem`, `OrderDeps`, `SalesError(salesCode, details?, message?)`, `SalesErrorCode`, `SaleState`, `PaymentProvider`, `SalesDeps` (Task 12 tanımlar, Task 13 genişletir), `SalesRateScope`, `TicketLookup`, `OrdersOverview` adları tüm görevlerde aynıdır. `OrderResponse` (Task 3 şeması) ile `OrderView & { orderToken; demoNotice }` uyumu Task 13 ve 15'te `orderResponseSchema.parse` (strict) ile çalışma zamanında sınanır. `verifyQrToken` dönüş alanı her yerde `reservationId` olarak geçer (Sözleşme sorunu 2).
- **Review Focus eşlemesi:** 1 → Task 1 "10 eşzamanlı ham ekleme", Task 5 "12 eşzamanlı tekli tutma" / "6 eşzamanlı üçlü tutma"; 2 → Task 7 "süresi dolmuş tutmanın yerine 5 eşzamanlı…", Task 8 "süresi dolmuşu ödeme ile aynı yuvaları yeniden tutma yarışı"; 3 → Task 8 "5 eşzamanlı ödeme" + "reddet", Task 13 "e-posta … bir kez ertelenir"; 4 → Task 4 ortam/compose/statik içe aktarım testleri, Task 8 "is_demo sağlayıcıdan gelir", Task 11 demo ibaresi, Task 13 `demoNotice`; 5 → Task 12 "401 … veritabanına dokunmaz" + "tahsis türü ve kişisel veri sızmaz", Task 13 `security.test.ts`.
- **Orantı:** 15 görev; en ağır üçü (5, 8, 13) para ve çifte satış yolundadır ve eşzamanlılık/güvenlik testlerini taşır; arayüz tek görevdir (14). Yeni bağımlılık, yeni enum, yeni olay/bildirim türü yoktur; `drizzle/` yalnızca Task 1'de değişir.
