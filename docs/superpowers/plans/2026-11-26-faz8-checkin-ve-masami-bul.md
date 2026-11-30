# Check-in Genişletmesi ve Herkese Açık "Masamı Bul" (Faz 8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kapıda bilet QR'ı ile bilet bazında giriş, PNR ile siparişin biletlerini bulup tek tek/toplu giriş, rezervasyon kodu ile arama, her giriş kaydına kapı numarası ve istatistiklerde bilet sayıları; ayrıca oturumsuz `/masam` sayfası: kod + soyad ile yalnızca etkinlik adı, tarih, masa etiket(ler)i ve vurgulu plan.

**Architecture:** Bilet girişi mevcut `checkIn` hattına ikinci bir hedef türü olarak eklenir: aynı `check_in_events` anahtar deposu, aynı savepoint, aynı toplu uç (`POST /api/check-in`) ve aynı çevrimdışı kuyruk kullanılır; QR belirteci önce `reservations`, bulunamazsa `tickets` üzerinde çözülür ve bilet tek koşullu `UPDATE` ile girer (yazım `features/check-in/**` içinde, `tickets` tablosuna doğrudan). Yanıt türü (`CheckInSuccess`) tek bir Zod şemasında (`result-schema.ts`) durur; sunucudaki saklı yanıt ve istemci taşıyıcısı aynı şemayı kullanır, eski kayıtlar varsayılanlarla okunur. `/masam` ayrı bir özelliktir (`features/find-table/`): hız sınırı (kapalı kip) → kod + soyad eşleşmesi → imzalı, durumsuz belirteç → beyaz listeyle üretilen görünüm; plan bileşenleri `features/venue/**`'dan salt içe aktarılır, 2B varsayılandır.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Better Auth, Zod 4, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (bağlayıcı: §0, §1 "Faz 8", §2.4, §2.6, §3, §4.3, §4.5, §4.6, §4.8, §5, §6, §7, §8 madde 19–21); `docs/merit-yeniden-yapilandirma-raporu.md` §1.1, §4.8, §6.3.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Bu faz Dalga 3'tür: Faz 4, 5, 6 `main`'dedir; Faz 7 ve Faz 9 ile **aynı anda** başka worktree'lerde yürür. Şeritler: `f8` (entegrasyon, k=0), `f8-a` (k=1), `f8-b` (k=2), `f8-c` (k=3). Geliştirme portu `3080 + k`; `E2E_PORT = 3480 + 2k`, `E2E_PROD_PORT = 3481 + 2k`; veritabanları `eventflow_{dev,test,e2e}_f8[_a|_b|_c]`. Ortak `eventflow_test` veritabanında test **koşulmaz**.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa, rota ya da server action yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- **Dosya sahipliği (sözleşme §6.1, Faz 8).** Yaratılabilir: `src/features/find-table/**`, `src/features/check-in/**` altında yeni dosyalar, `src/app/masam/**`, tek migration, `tests/features/find-table/**`, `tests/helpers/door.ts`, `tests/features/check-in/**` ve `tests/features/check-in-offline/**` altında yeni testler, `e2e/{ticket-checkin,masam}.spec.ts`, `e2e/support/faz8*.ts`. Değiştirilebilir: `src/db/schema/reservations.ts`, `src/features/check-in/**`, `src/app/(app)/check-in/**`, `src/app/api/check-in/route.ts`, `public/sw.js`, `public/sw-routing.js` (gerekirse), mevcut check-in testleri ve `e2e/offline-*.spec.ts`. **Başka hiçbir dosyaya dokunulmaz**: `src/features/{ticketing,seating,venue,events,invitations,reservations,realtime,auth,planning}/**`, `src/lib/**`, `src/env.ts`, `src/proxy.ts`, `src/db/schema/` içindeki diğer dosyalar, `tests/helpers/{factories,actors,db,seating,ticketing,planning}.ts`, `e2e/support/{ui,db,fixtures,offline,env,constants}.ts`, `package.json`, `next.config.ts`, `src/lib/csp.ts` yalnızca içe aktarılır. Gerekirse görev durur ve entegratöre not bırakır.
- Başka fazın ürettiği ad yalnızca görevin Interfaces bloğundaki imzayla kullanılır. İmza kodda farklıysa görev durur; ad uydurulmaz, başka fazın dosyası "düzeltilmez".
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir; tanımlayıcılar İngilizcedir. Saat dilimi her yerde `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`); `Europe/Istanbul` yazılmaz.
- Yetki yalnızca `can/authorize` (`features/auth/policy.ts`); sunucu eylemleri `defineAction` (`src/lib/action.ts`); iş kuralı hatası `DomainError`. Bilet/PNR arama ve istatistik `check_in:view`, bilet girişi `check_in:create`. `/masam` oturumsuzdur ve `defineAction` kullanmaz.
- Migration: bu fazın **tek** migration'ı `drizzle/0021_faz8_checkin_bilet.sql`'dir (sözleşme §0.1: Faz 7 migration üretmediği için Faz 8'in numarası 0021'dir) ve yalnızca Task 1'e aittir. Sonraki görevler `drizzle/` klasörüne dokunmaz. `drizzle/README.md` Kural 1–4 geçerlidir; bu migration'da `ALTER TYPE` yoktur.
- Kişisel veri: `/masam` yanıtlarında ve sayfalarında ad, telefon, e-posta, PNR, rezervasyon kodu, başka masaların doluluk/rezervasyon/tahsis/kategori bilgisi **yer almaz**. Kapı ekranında telefon yalnızca son 4 hane (mevcut kural), alıcı e-postası hiç gösterilmez. Canlı olay yükleri yalnızca kimlik taşır.
- Kod ve soyad URL sorgu parametresine, günlüğe ya da hata mesajına yazılmaz.
- Yeni arayüz: sınıf birleştirme yalnızca `cn()` (`src/lib/utils.ts`). Her yeni parça (kapı seçici, sipariş paneli, bilet kutuları, toplu sonuç bandı, `/masam` sayfaları, plan vurgusu) **koyu ve açık temada** renk kontrastı açısından denetlenir (metin ≥ 4.5:1, büyük metin ve simge ≥ 3:1); `/masam` tema belirteçleriyle (`bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`) yazılır, sabit `slate-*` renkleri yalnızca mevcut check-in konsolunun içinde kullanılır. 375 px genişlikte yatay taşma olmaz.
- Commit: `git add -A` / `git add .` **kullanılmaz**; yalnızca görevin dosyaları adlarıyla eklenir. `docs/**`, `ilerleme.html`, `.superpowers/**` hiçbir zaman commit edilmez. Her commit mesajı şu satırla biter: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Kararlar

1. Karar: migration adı `0021_faz8_checkin_bilet`, üretim komutu `npm run db:generate -- --name faz8_checkin_bilet` — §0.1 "Faz 7 üretmezse dosyalar `0021_faz8_checkin_bilet` ve `0022_faz9_arsiv` olur" — yanlışsa (Faz 7 migration ürettiyse) dosya `0022_…` çıkar; Task 1 numarayı elle değiştirmez, entegratöre bildirir.
2. Karar: kapı numarası istek parmak izine (`fingerprint`) girmez; aynı anahtarın tekrarı kapı farklı olsa da saklanan yanıtı alır — dağıtımdan önce kuyruğa girmiş kapısız öğeler aynı anahtarla sorunsuz eşitlensin — yanlışsa: aynı anahtar farklı kapıyla gelirse ilk kapı kalır (kuyruk öğesi kapıyı oluşturulurken sabitlediği için pratikte oluşmaz).
3. Karar: kapı seçimi zorunlu değildir; cihazda `localStorage`'da (`GATE_STORAGE_KEY`) etkinlikten bağımsız saklanır — kapı seçilmedi diye giriş durmasın, cihaz bir kapıda sabit durur — yanlışsa: bazı kayıtlar kapısız kalır; zorunlu kılmak tek bileşen değişikliğidir.
4. Karar: sunucu `gate` için 1–9 kabul eder (sözleşme §2.4, §4.8), arayüz yalnızca `CHECK_IN_GATE_COUNT = 3` kapı sunar — sabit değişince şema ve migration değişmesin — yanlışsa: elle hazırlanmış istek 4–9 yazabilir; raporda "tanımsız kapı" görünür.
5. Karar: `held` bilet "Bu biletin ödemesi tamamlanmamış; giriş yapılamaz", `expired` bilet "Bu biletin süresi dolmuş; giriş yapılamaz" ile `conflict` döner; günlük sonucu mevcut `invalid_status` değeridir (enum'a değer eklenmez) — README Kural 2 ve tek migration — yanlışsa: raporda bilet retleri rezervasyon retlerinden ayrışmaz; `check_in_events.ticket_id` ile ayrılır.
6. Karar: bilet girişi `customers` sayaçlarını değiştirmez — online alıcı `customers`'tan ayrıdır (sözleşme §8 madde 2) — yanlışsa: müşteri kartında bilet katılımı görünmez.
7. Karar: `findOrderAtDoor` başka etkinliğin PNR'ı, ödenmemiş sipariş, biçimsiz ve bilinmeyen PNR için ayrım yapmadan `null` döner; yalnızca `issued` biletleri listeler — sözleşme dönüş türü `… | null`; görevli yanlış etkinlikte bilet içeri almasın — yanlışsa: görevli "başka etkinliğin PNR'ı" ipucunu göremez; ek alan gerekir.
8. Karar: `CheckInSuccess.pnr` ve `findOrderAtDoor().pnr` ham 8 karakterdir; istemci `features/ticketing/pnr.ts`'i **içe aktarmaz** (o modül `short-code.ts` üzerinden `crypto.randomInt` taşır), biçim tanıma ve gösterim `features/check-in/door-code.ts` içinde saf işlevlerle yapılır ve bir sunucu testi `formatPnr`/`generatePnr` ile eşitliği sabitler — istemci paketine Node `crypto` girmesin — yanlışsa (modül istemci için güvenliyse): iki küçük işlev fazladan durur, test onları eşit tutar.
9. Karar: `ticketsIssued = getSalesTotals().issued + demoIssued`, `ticketsCheckedIn = getSalesTotals().checkedIn` — demo biletler de kapıdan girer — yanlışsa (Faz 6 `checkedIn`'i demo hariç sayıyorsa): Task 5'in testi kırmızı kalır, görev durur (bkz. Sözleşme sorunları 4).
10. Karar: "Son girişler" listesine bilet girişleri de eklenir (`RecentCheckIn` `id` ve `kind` kazanır) — içeri alınan biletin listede görünmemesi "giriş olmadı" sanılır — yanlışsa: liste rezervasyonla sınırlı kalmalıysa Task 5'in ilgili adımı çıkarılır.
11. Karar: PNR araması bağlantı ister; çevrimdışıyken yalnızca bilet QR'ı (ve daha önce listelenmiş biletlerin `ticketId` öğeleri) kuyruğa girer — sipariş verisi cihazda saklanmaz (kişisel veri) — yanlışsa: bağlantısız kapıda PNR ile giriş yapılamaz; QR gerekir.
12. Karar: eski istemci sürümü (yenilenmemiş sekme) bilet QR'ı okutursa sunucu girişi yapar ama eski taşıyıcı şeması yanıtı tanımaz ve öğeyi yeniden dener — sunucu idempotent olduğu için mükerrer giriş oluşmaz — yanlışsa: öğe sekme yenilenene dek "bekliyor" görünür; dağıtım notuna "kapı cihazlarını yenileyin" yazılır.
13. Karar: `/masam` formu server action ile gönderilir; başarıda `/masam/<belirteç>`'e, hız sınırında gerçek 429 veren `/masam/limited?r=<sn>` rota işleyicisine yönlendirilir (mevcut `/i/[token]/limited` kalıbı) — sözleşme §5 yalnızca üç yol tanımlar, sayfa durum kodu belirleyemez — yanlışsa: 429 gövdesi düz metindir; tasarımlı sayfa istenirse `limited` sayfaya çevrilir, durum kodu kaybolur.
14. Karar: `/masam` geçerlilik penceresi: etkinlik `published`/`active`/`completed` ve `now() <= coalesce(ends_at, starts_at) + 12 saat`; etkinlikten önce de çalışır; `draft`/`cancelled` hiçbir zaman — kabul 7; `ends_at` boş olabilir — yanlışsa: bitişi girilmemiş uzun etkinlikte bağlantı başlangıçtan 12 saat sonra kapanır; çözüm etkinliğe bitiş girmektir.
15. Karar: `/masam` belirtecinde ayrı süre yoktur; her görüntülemede hedef yeniden okunur (iptal/gelmedi rezervasyon, `issued` bileti kalmamış sipariş, pencere dışı etkinlik → 404) — misafir bağlantıyı gece boyunca yeniden açabilsin — yanlışsa: bağlantıyı ele geçiren kişi etkinlik + 12 saate dek yalnızca etkinlik adı, tarih ve masa etiketini görür.
16. Karar: `/masam/[token]` görüntülemesi IP ile sınırlanmaz; imza doğrulanmadan veritabanına gidilmez — arama sınırı (5 / 10 dk) görüntülemeye uygulanırsa misafir sayfayı yenileyemez; sözleşme yalnızca iki kapsam tanımlar — yanlışsa: geçerli belirteç sahibi sınırsız plan sorgusu üretebilir; cömert üçüncü bir kapsam eklenir.
17. Karar: hız sınırı sırası: (1) IP sayacı her denemede, biçimsiz kod ve boş soyad dahil, başarılı denemeler de sayılır; (2) kod sayacı yalnızca biçimi geçerli kodda, kodun var olup olmadığına bakılmadan; ikisi de veritabanı okumasından önce — kod sayacı varlık bilgisi sızdırmasın — yanlışsa: aynı kodu 10 kez yanlış soyadla deneyen biri gerçek sahibini 60 dk kilitler; sahibi QR'ını ya da davetiye bağlantısını kullanır.
18. Karar: rezervasyon koduyla `/masam` yalnızca `pending`/`confirmed`/`checked_in` rezervasyonda çalışır; soyad `lastNameKeyOf(coalesce(guest_name, customers.full_name))` ile karşılaştırılır; iki taraftan biri boş anahtar üretirse eşleşme **yoktur** — boş soyadla ikinci etken atlatılamasın — yanlışsa: adı rakam/simgeden oluşan kayıt `/masam`'ı kullanamaz (davetiye bağlantısı kalır).
19. Karar: herkese açık plan `getFloorPlan` çıktısından **beyaz listeyle** üretilir (masa başına yalnızca `id, label, capacity, x, y, rotation, isLoca, shape, color`); `getFloorPlan` `Actor` istediği için `find-table/public.ts` izinsiz bir yer tutucu aktör geçirir — bkz. Sözleşme sorunları 2 ve 3 — yanlışsa: `getFloorPlan` ileride aktöre göre süzmeye başlarsa `/masam` boş plan gösterir; Task 8'in görünüm testi bunu yakalar.
20. Karar: `/masam` planı 2B açılır; "3B göster" düğmesi yalnızca `canOffer3d` olumluysa çıkar (WebGL var, `deviceMemory`/`hardwareConcurrency` biliniyorsa ≥ 4, veri tasarrufu ve azaltılmış hareket kapalı); 3B yüklenemez ya da çizim hata verirse 2B'ye dönülür — sözleşme §8 madde 20 — yanlışsa: güçlü ama bu ipuçlarını bildirmeyen cihazlar 3B görür (kullanıcı isteğiyle), zayıf ama bildirmeyen cihazda 3B yavaş olabilir; eşikler tek saf işlevdedir.
21. Karar: kapı görevlisi planında (`/check-in/[eventId]/plan`) masa renkleri rezervasyon durumundan gelmeye devam eder; bilet doluluğu renklendirilmez — kapsamda yok (sözleşme §1 Faz 8) — yanlışsa: online masalar planda "boş" görünür; `plan-queries.ts`'e bilet durumu eklenir.

## Sözleşme sorunları

1. **Migration numarası iki yerde farklı okunuyor.** §0.1 "ayrılmış numara Faz 8 = `0022`" der, aynı paragraf Faz 7 üretmediği için dosyanın `0021_faz8_checkin_bilet` olacağını söyler; §6.1 yalnızca "migration" yazar. Plan `0021_faz8_checkin_bilet` kullanır (Karar 1).
2. **§4.8 "plan `getFloorPlan` çıktısından `group` alanı çıkarılarak üretilir" yetersiz.** §4.1 Faz 4'ün `PlanTable`'a `category?` ve `allocation?` eklediğini söyler; yalnızca `group` çıkarılırsa tahsis türü ve kategori herkese açık yanıta sızar (§7 madde 1 ve §4.4 "tahsis türü sızdırılmaz" ile çelişir). Plan beyaz liste uygular (Karar 19) ve bunu testle sabitler.
3. **`getFloorPlan(db, actor, eventId)` bir `Actor` ister; `/masam` oturumsuzdur ve `features/venue/**` Faz 8'e kapalıdır.** Plan, `find-table/public.ts` içinde izinsiz bir yer tutucu aktör geçirir (işlev bugün aktörü kullanmıyor: `src/features/venue/plan-service.ts`). Kalıcı çözüm (aktörsüz bir okuma işlevi) `venue` sahibinin işidir.
4. **`getSalesTotals` demo kapsamı.** §4.3 "`issued`/`revenue` demo hariç" der; `checkedIn`'in demo biletleri içerip içermediği yazmıyor. Kapı istatistiği tüm `issued` biletleri saymalıdır. Plan `issued + demoIssued` ve `checkedIn` kullanır (Karar 9); `checkedIn` demo hariçse Task 5 durur ve entegratör karar verir (Faz 8'in `tickets`'ı doğrudan sayması ya da Faz 6'nın alan eklemesi).
5. **§6.1 Faz 8 "Yaratır" sütunu `features/check-in/` altında yalnızca `gates.ts`'i sayar.** Plan aynı klasörde `result-schema.ts`, `ticket-check-in.ts`, `order-lookup.ts`, `door-code.ts` ve yeni bileşen dosyaları; `tests/features/check-in/**` ve `tests/features/check-in-offline/**` altında yeni test dosyaları; §6.2'nin izin verdiği `e2e/support/faz8*.ts` dosyalarını yaratır ("Değiştirebilir: `src/features/check-in/**`, mevcut check-in testleri" okumasıyla). Hiçbiri başka fazın alanına girmez.
6. **`findTableByCode` dönüş türü `{ token } | null` hız sınırını taşıyamıyor.** Sınır aşımı `FindTableRateLimitedError` fırlatılarak bildirilir ve işleve test için isteğe bağlı dördüncü `deps` parametresi eklenir (imzanın ilk üç parametresi ve dönüş türü sözleşmedeki gibidir).
7. **`createPgRateLimiter({ onFailure: "closed" })`'ın hata anında döndürdüğü `retryAfterSeconds` değeri sözleşmede yok.** Plan yalnızca `allowed: false` olmasına dayanır ve dönen değeri aynen iletir.
8. **E2E'de ödenmiş sipariş üretmenin paylaşılan yolu tanımlı değil** (`e2e/support/**` donuk, Faz 6'nın E2E yardımcısı sözleşmede yok). Task 10 kendi tohum betiğini (`e2e/support/faz8-seed.ts`) yazar; Faz 6 kullanılabilir bir yardımcı bıraktıysa o içe aktarılır.
9. **`tests/helpers/ticketing.ts` imzaları eksik yazılmış** (§4.3: `createPendingHold(db, …)`, `expireOrder(ex, orderId)`; `createPaidOrder`'ın hangi önkoşulları kendisinin kurduğu yazmıyor). `tests/helpers/door.ts` (Task 1) önkoşulların tamamını kendisi kurar (online masa, kesin fiyat, `on_sale`, etkin etkinlik) ve tutulan siparişin bilet kimliklerini `tickets` tablosundan okur; gerçek imza farklıysa Task 1 yalnızca `door.ts`'i uyarlar.

## Review Focus

1. **Mükerrer bilet girişi.** Aynı `idempotencyKey` ile tekrar (kaybolan yanıt, kuyruk yeniden denemesi) aynı yanıtı döndürür, tek `check_in_events` satırı ve tek yayın üretir; farklı anahtarlı eşzamanlı iki okutmadan yalnızca biri `checked_in` olur. (Task 3; kuyruk tarafı Task 6)
2. **`/masam` veri sızıntısı.** Yanıt yalnızca beyaz listedeki alanları taşır; ad, telefon, e-posta, PNR, grup, tahsis, kategori ve başka masaların rezervasyon bilgisi JSON'da geçmez. (Task 8)
3. **İkinci etkenin atlatılması ve yanıtın tekdüzeliği.** Yalnızca kod, boş soyad, soyadsız kayıt, iptal edilmiş rezervasyon, ödenmemiş sipariş, bilinmeyen/biçimsiz kod ve süresi geçmiş etkinlik aynı sonucu (`null` → "Kod ya da soyad hatalı") verir. (Task 8, Task 9)
4. **Hız sınırının kapalı kalması.** Sayaç veritabanı hatasında ve beklenmeyen istisnada istek reddedilir; sınır aşıldığında rezervasyon/sipariş tablolarına sorgu gitmez; doğru bilgi de 6. denemede 429 alır. (Task 8, Task 9)
5. **Geriye uyum.** Eski saklı yanıtlar ve eski kuyruk öğeleri (`kind`, `ticketId`, `pnr`, `gate` yok) rezervasyon girişi olarak okunur; rezervasyon QR'ı hâlâ önce rezervasyon olarak çözülür; mevcut istatistik alanları değişmez. (Task 2, Task 3, Task 5, Task 6)

---

## Paralel yürütme

```
T1 ──┬──> T2 ──┬──> T3 ──┬──> T5 ──┐
     │         │         └──> T6 ──┼──> T7 ──┐
     │         └──> T4 ────────────┘         ├──> T10
     └──> T8 ──> T9 ─────────────────────────┘
```

| Dalga | Görevler (eşzamanlı) | Şerit | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f8-a | Dalga 2 (Faz 5, 6) `main`'de; `temel-w3` açılmış |
| 2 | T2 ‖ T8 | f8-a, f8-b | T1 `temel-w3`'e birleşmiş, `faz8/main` ondan açılmış |
| 3 | T3 ‖ T4 ‖ T9 | f8-a, f8-c, f8-b | T2 ve T8 `faz8/main`'de |
| 4 | T5 ‖ T6 | f8-c, f8-a | T3 ve T4 `faz8/main`'de |
| 5 | T7 | f8-a | T5 ve T6 birleşmiş |
| 6 | T10 | f8 | Tümü birleşmiş |

Görev → sahip olduğu dosyalar (bir dosya bir dalgada yalnızca bir görevde görünür):

| Görev | Dalga | Sahip olduğu dosyalar |
| --- | --- | --- |
| T1 | 1 | `src/db/schema/reservations.ts`, `drizzle/0021_*.sql`, `drizzle/meta/0021_snapshot.json`, `drizzle/meta/_journal.json`, `tests/helpers/door.ts` (yeni), `tests/features/check-in/schema-faz8.test.ts` (yeni) |
| T2 | 2 | `src/features/check-in/{gates,result-schema}.ts` (yeni), `src/features/check-in/{schemas,internal,service,walk-in-service}.ts`, `tests/features/check-in/{gates,gate}.test.ts` (yeni), kırılan mevcut check-in testleri |
| T3 | 3 | `src/features/check-in/ticket-check-in.ts` (yeni), `src/features/check-in/{internal,service}.ts`, `tests/features/check-in/ticket-check-in.test.ts` (yeni), `tests/features/check-in/route.test.ts` |
| T4 | 3 | `src/features/check-in/{order-lookup,door-code}.ts` (yeni), `src/features/check-in/{read-service,schemas,action-defs,actions}.ts`, `tests/features/check-in/{door-search,door-code}.test.ts` (yeni) |
| T5 | 4 | `src/features/check-in/{stats,read-service}.ts`, `src/features/check-in/components/history-panel.tsx`, `tests/features/check-in/stats.test.ts`, `tests/features/check-in/ticket-stats.test.ts` (yeni) |
| T6 | 4 | `src/features/check-in/offline/{queue-core,transport,runtime,use-offline-queue,queue-panel}.{ts,tsx}`, `src/features/check-in/components/{use-check-in,batch-feedback}.ts`, `tests/features/check-in-offline/{queue-core,transport,flusher}.test.ts`, `…/helpers.ts`, `…/batch-feedback.test.ts` (yeni) |
| T7 | 5 | `src/features/check-in/components/{check-in-console,guest-search,check-in-feedback,stats-panel}.tsx`, `…/components/{gate-select,order-lookup}.tsx` (yeni), `…/components/{use-gate,order-view}.ts` (yeni), `tests/features/check-in/order-view.test.ts` (yeni) |
| T8 | 2 | `src/features/find-table/{token,rate-limit,lookup,public}.ts` (yeni), `tests/features/find-table/{token,lookup,rate-limit,public}.test.ts` (yeni) |
| T9 | 3 | `src/features/find-table/{submit,actions,device,page-meta}.ts` (yeni), `src/features/find-table/components/{find-table-form,public-plan}.tsx` (yeni), `src/app/masam/{page.tsx,[token]/page.tsx,limited/route.ts}` (yeni), `tests/features/find-table/{submit,device,limited-route}.test.ts` (yeni) |
| T10 | 6 | `e2e/support/{faz8,faz8-seed}.ts` (yeni), `e2e/{ticket-checkin,masam}.spec.ts` (yeni), `e2e/offline-checkin.spec.ts` |

Migration sahipliği: yalnızca T1. T1, Faz 9'un T1'i ile aynı dalgadadır; `temel-w3`'e **önce Faz 8 T1** birleşir, Faz 9'unki ardından yeniden üretilir (sözleşme §0.1).

Arayüz sözleşmesi: bir görev üretici görev birleşmeden başlarsa imzayı `// SÖZLEŞME: TaskN` yorumlu geçici tür bildirimiyle karşılar ve birleşmeden önce gerçek içe aktarmayla değiştirir; geçici bildirim commit'te kalmaz.

---

### Task 1: Şema, migration ve kapı test yardımcıları

**Files:**
- Modify: `src/db/schema/reservations.ts`
- Create: `tests/helpers/door.ts`, `tests/features/check-in/schema-faz8.test.ts`
- Create (üretilir): `drizzle/0021_faz8_checkin_bilet.sql`, `drizzle/meta/0021_snapshot.json`; Modify: `drizzle/meta/_journal.json`

**Interfaces:**
- Consumes (Faz 6, `src/db/schema/ticketing.ts`): `tickets` (`id`, `orderId`, `eventId`, `tableId`, `status: "held" | "issued" | "expired"`, `qrToken`, `checkedInAt`, `checkedInBy`, `checkInGate`), `orders`.
- Consumes (mevcut check-in test düzeni, `tests/features/check-in/fixtures.ts`): `bookedGuest()` → `{ event, table, customer, reservation }`, `key()`, `reservationRow(id)`, `rejection(promise)`; `pgErrorCode(err)` (`tests/helpers/factories.ts`).
- Consumes (test yardımcıları): `createEvent(ex, overrides)`, `createTable(ex, eventId, overrides)` (Faz 4 sonrası varsayılan `allocation: "casino"`), `persistActor`, `memberActor` (`tests/helpers/{factories,actors}.ts`); `openOnline(tx, eventId: string, tableIds: string[]): Promise<void>`, `setFinalPrices(ex, eventId: string, prices: Partial<Record<SaleCategory, string>>): Promise<void>` (`tests/helpers/seating.ts`); `setStage(ex, eventId: string, stage: PlanningStage): Promise<void>` (`tests/helpers/planning.ts`); `createPaidOrder(db, { eventId, items, buyer? }): Promise<OrderView>`, `createPendingHold(db, …)`, `expireOrder(ex, orderId)` (`tests/helpers/ticketing.ts`); `type OrderView = { orderId: string; eventId: string; eventName: string; startsAt: string; status: "pending" | "paid" | "expired"; …; pnr: string | null; items: …; tickets: { ticketId: string; tableId: string; tableLabel: string; qrPayload: string }[] }` (`tickets` yalnızca `paid` iken dolu).
- Produces (şema, `reservations.ts`):
  - `reservations.checkInGate`: `smallint("check_in_gate")` null; `check("reservations_gate_range", check_in_gate BETWEEN 1 AND 9)`.
  - `checkInEvents.ticketId`: `uuid("ticket_id")` null, `references((): AnyPgColumn => tickets.id, { onDelete: "restrict" })` (`tickets` `./ticketing`'ten göreli içe aktarılır; tembel başvuru döngüsel içe aktarmaya karşıdır); `index("check_in_events_ticket_id_idx")`.
  - `checkInEvents.gate`: `smallint("gate")` null; `check("check_in_events_gate_range", gate BETWEEN 1 AND 9)`.
  - `check("check_in_events_single_target", reservation_id IS NULL OR ticket_id IS NULL)`.
- Produces (`tests/helpers/door.ts`; `db` `@/db/client`'tan):
  - `type DoorBuyer = { firstName: string; lastName: string; email: string }`; `DEFAULT_BUYER = { firstName: "Deniz", lastName: "Yılmaz", email: "deniz@example.com" }`
  - `type TicketedEvent = { event: typeof events.$inferSelect; tables: { id: string; label: string }[]; order: OrderView; tickets: OrderView["tickets"]; buyer: DoorBuyer }`
  - `ticketedEvent(options?: { status?: "published" | "active"; seats?: readonly number[]; buyer?: DoorBuyer }): Promise<TicketedEvent>` — varsayılan `status: "active"`, `seats: [2, 1]`: `B1`, `B2` etiketli, `allocation: "pending"` yaratılıp `openOnline` ile açılan, kapasitesi `max(4, adet + 2)` masalar; `setFinalPrices(…, { standard: "100.00" })`; `setStage(…, "on_sale")`; tek ödenmiş sipariş (B1'den 2, B2'den 1 bilet).
  - `addPaidOrder(eventId: string, tables: { label: string; quantity: number }[], buyer?: DoorBuyer): Promise<OrderView>` — aynı etkinliğe yeni online masalar + ödenmiş sipariş (yük testi için).
  - `ticketRow(ticketId: string): Promise<typeof tickets.$inferSelect>` (yoksa fırlatır); `ticketIdsOf(orderId: string): Promise<string[]>` (tutulan siparişte de çalışır); `ticketLog(ticketId: string): Promise<(typeof checkInEvents.$inferSelect)[]>` (oluşturulma sırasıyla); `stampTicketCheckIn(ticketId: string, at?: Date): Promise<void>` (doğrudan güncelleme, yalnızca test kurulumu); `doorActor(): Promise<Actor>` (`persistActor(db, memberActor("casino", { check_in: "vc--" }))`).

- [ ] **Step 1: Başarısız şema testini yaz** (`tests/features/check-in/schema-faz8.test.ts`; `setupTestDb`/`truncateAll`, hata kodu için `pgErrorCode`)

```ts
it("yeni sütunlar boş bırakılabilir (eski kayıtlar)", async () => {
  const { reservation } = await bookedGuest();
  expect((await reservationRow(reservation.id)).checkInGate).toBeNull();
  const [log] = await db.insert(checkInEvents).values({ idempotencyKey: key(), outcome: "not_found" }).returning();
  expect([log?.ticketId, log?.gate]).toEqual([null, null]);
});
it.each([0, 10])("kapı %i rezervasyonda ve giriş kaydında reddedilir", async (gate) => {
  const { reservation } = await bookedGuest();
  expect(pgErrorCode(await rejection(db.update(reservations).set({ checkInGate: gate }).where(eq(reservations.id, reservation.id))))).toBe("23514");
  expect(pgErrorCode(await rejection(db.insert(checkInEvents).values({ idempotencyKey: key(), outcome: "not_found", gate })))).toBe("23514");
});
it("bir giriş kaydı hem rezervasyona hem bilete bağlanamaz", /* ticketedEvent + bookedGuest → insert { reservationId, ticketId } → 23514, kısıt check_in_events_single_target */);
it("giriş kaydı olan bilet silinemez", /* insert { ticketId } → delete tickets → 23503 */);
it("ticketedEvent: iki masada üç bilet, hepsi issued ve QR'lı", async () => {
  const te = await ticketedEvent();
  expect(te.tickets.map((t) => t.tableLabel).sort()).toEqual(["B1", "B1", "B2"]);
  for (const t of te.tickets) expect((await ticketRow(t.ticketId)).status).toBe("issued");
  expect(te.order.pnr).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/check-in/schema-faz8.test.ts` → FAIL (sütun ve yardımcı yok).
- [ ] **Step 3:** Şemayı ve `tests/helpers/door.ts`'i yaz; `npm run db:generate -- --name faz8_checkin_bilet`. Üretilen SQL'i oku: üç `ADD COLUMN` (`reservations.check_in_gate`, `check_in_events.ticket_id`, `check_in_events.gate`), bir `ADD CONSTRAINT … FOREIGN KEY … REFERENCES "tickets"("id") ON DELETE restrict`, bir `CREATE INDEX "check_in_events_ticket_id_idx"`, üç `CHECK` bulunmalı; `ALTER TYPE` **bulunmamalı**. Dosya adı `0021_faz8_checkin_bilet.sql` değilse entegratöre bildir, numarayı kendin değiştirme.
- [ ] **Step 4:** Şerit veritabanını sıfırdan kur: `npm run db:drop-test && npm test` → tümü yeşil (`tests/scripts/migrate-runtime.test.ts`, `migration-journal.test.ts` dahil). `npm run typecheck` temiz.
- [ ] **Step 5:** İki commit: önce kod ve testler (`feat(db): check-in kaydına bilet ve kapı sütunları`), sonra **yalnızca** `drizzle/` dosyaları (`db: 0021 faz8 check-in bilet migration'ı`).

---

### Task 2: Giriş yanıtı sözleşmesi ve kapı numarası

**Files:**
- Create: `src/features/check-in/gates.ts`, `src/features/check-in/result-schema.ts`
- Modify: `src/features/check-in/schemas.ts`, `internal.ts`, `service.ts`, `walk-in-service.ts`
- Test: `tests/features/check-in/gates.test.ts`, `tests/features/check-in/gate.test.ts` (yeni); tür değişikliğinin kırdığı mevcut check-in testleri

**Interfaces:**
- Consumes: Task 1 sütunları (`reservations.checkInGate`, `checkInEvents.gate`); mevcut `checkIn`, `registerWalkIn`, `registerWalkInOnce`, `markCheckedIn`, `readCheckIn`, `fingerprint`, `walkInFingerprint`; test düzeni `tests/features/check-in/fixtures.ts` (`bookedGuest`, `actorOf`, `key`, `reservationRow`, `checkInLog`, `expectDomain`).
- Produces (`gates.ts`, saf, istemcide de çalışır): `CHECK_IN_GATE_COUNT = 3`; `CHECK_IN_GATES: readonly number[]` (`[1, 2, 3]`); `gateLabel(gate: number): string` (`` `Kapı ${gate}` ``); `parseGate(raw: unknown): number | null` (1…`CHECK_IN_GATE_COUNT` tam sayı ya da onun metni; diğer her şey `null`); `GATE_STORAGE_KEY = "eventflow.check-in.gate"`.
- Produces (`result-schema.ts`, yalnızca Zod; sunucu ve istemci ortak): `checkInSuccessSchema` — alanlar: `outcome: "checked_in" | "already_checked_in"`, `kind: "reservation" | "ticket"` (**yoksa `"reservation"`**), `reservationId: string | null`, `ticketId: string | null` (yoksa `null`), `pnr: string | null` (yoksa `null`), `gate: number | null` (yoksa `null`), `eventId`, `guestName: string | null`, `guestCount: number`, `tableId`, `tableLabel`, `checkedInAt: string`, `checkedInBy: { id: string; username: string } | null`. `type CheckInSuccess = z.output<typeof checkInSuccessSchema>`; `internal.ts` türü buradan yeniden dışa aktarır (`CheckInSuccess` içe aktaran dosyalar değişmez). `service.ts`'teki `storedResultSchema` başarı kolunda bu şemayı kullanır.
- Produces (`schemas.ts`): `checkInInput` += `ticketId: z.uuid("Geçersiz kimlik").optional()`, `gate` (tam sayı 1–9, isteğe bağlı; hata `"Kapı numarası 1 ile 9 arasında olmalıdır"`); "tam olarak biri" kuralı dört alanı sayar (`token`, `legacyHash`, `reservationId`, `ticketId`), mesaj `"QR kod, eski QR hash'i, rezervasyon kimliği ya da bilet kimliğinden tam olarak biri verilmelidir"`. `walkInInput` += aynı `gate`. Bu görevde `ticketId` ile gelen istek henüz işlenmez (Task 3).
- Produces (davranış): `markCheckedIn` girdisi += `gate: number | null` → `reservations.check_in_gate` yazılır. `readCheckIn` yanıtı `kind: "reservation"`, `ticketId: null`, `pnr: null`, `gate: <rezervasyondaki kapı>` taşır. `checkIn` ve `registerWalkInOnce` anahtar satırını talep ederken `gate: input.gate ?? null` yazar (reddedilen deneme de kapısını taşır); `registerWalkIn` kapıyı `markCheckedIn`'e ve kendi günlük satırına geçirir. `fingerprint` ve `walkInFingerprint` **değişmez** (kapı parmak izine girmez).

- [ ] **Step 1: Başarısız saf testi yaz** (`gates.test.ts`)

```ts
it("kapı sözlüğü", () => {
  expect(CHECK_IN_GATE_COUNT).toBe(3);
  expect(CHECK_IN_GATES).toEqual([1, 2, 3]);
  expect(gateLabel(2)).toBe("Kapı 2");
});
it.each([["2", 2], [3, 3], ["4", null], ["0", null], ["abc", null], [null, null], [1.5, null]] as const)(
  "parseGate(%s) = %s", (raw, expected) => expect(parseGate(raw)).toBe(expected));
it.each([0, 10, 1.5])("checkInInput kapı %s değerini reddeder", (gate) => {
  const r = checkInInput.safeParse({ eventId: randomUUID(), idempotencyKey: randomUUID(), token: "a.b", gate });
  expect(r.success).toBe(false);
});
it("dört hedeften tam olarak biri verilmelidir", () => {
  const base = { eventId: randomUUID(), idempotencyKey: randomUUID() };
  expect(checkInInput.safeParse({ ...base, ticketId: randomUUID() }).success).toBe(true);
  expect(checkInInput.safeParse({ ...base, token: "a.b", ticketId: randomUUID() }).success).toBe(false);
  expect(checkInInput.safeParse(base).success).toBe(false);
});
it("eski yanıt (kind/ticketId/pnr/gate yok) rezervasyon girişi olarak okunur", () => {
  const old = { outcome: "checked_in", reservationId: "r1", eventId: "e1", guestName: null, guestCount: 2,
    tableId: "t1", tableLabel: "A1", checkedInAt: "2026-11-26T18:00:00.000Z", checkedInBy: null };
  expect(checkInSuccessSchema.parse(old)).toEqual({ ...old, kind: "reservation", ticketId: null, pnr: null, gate: null });
});
```

- [ ] **Step 2:** `npx vitest run tests/features/check-in/gates.test.ts` → FAIL; `gates.ts`, `result-schema.ts`, `schemas.ts` değişikliği → PASS.
- [ ] **Step 3: Başarısız DB testlerini yaz** (`gate.test.ts`; aktör `actorOf(memberActor("casino", { check_in: "vc--" }))`)

```ts
it("kapı numarası rezervasyona, giriş kaydına ve yanıta yazılır", async () => {
  const { event, reservation } = await bookedGuest();
  const r = await checkIn(db, door, { eventId: event.id, idempotencyKey: key(), token: reservation.qrToken, gate: 2 });
  expect(r).toMatchObject({ outcome: "checked_in", kind: "reservation", reservationId: reservation.id, ticketId: null, pnr: null, gate: 2 });
  expect((await reservationRow(reservation.id)).checkInGate).toBe(2);
  expect((await checkInLog(reservation.id)).map((l) => l.gate)).toEqual([2]);
});
it("kapı verilmezse null kalır", /* r.gate null; satır null; kayıt null */);
it("zaten giriş yapılmışsa yanıt İLK girişin kapısını, ikinci kayıt kendi kapısını taşır", /* 1. çağrı gate 1, 2. çağrı (yeni anahtar)
  gate 3 → outcome "already_checked_in", r.gate 1; checkInLog kapıları [1, 3]; reservations.check_in_gate 1 */);
it("aynı anahtar farklı kapıyla tekrarlanırsa saklanan yanıt döner", /* k ile gate 1, sonra k ile gate 3 → toEqual(first); tek kayıt, gate 1 */);
it("reddedilen deneme de kapısını kaydeder", /* iptal edilmiş rezervasyon, gate 2 → conflict; kayıt { outcome: "invalid_status", gate: 2 } */);
it("eski saklı yanıtın tekrarı yeni alanları varsayılanlarla döndürür", /* girişten sonra check_in_events.response.data'dan kind, ticketId,
  pnr, gate anahtarlarını sil → aynı anahtarla tekrar → { kind: "reservation", ticketId: null, pnr: null, gate: null, reservationId } */);
it("walk-in kapıyı rezervasyona ve kaydına yazar", /* registerWalkIn(..., gate: 3) → r.gate 3; reservations.check_in_gate 3; `walk-in:<id>` kaydı gate 3 */);
it("kuyruktan gelen walk-in (registerWalkInOnce) kapıyı anahtar satırına yazar", /* gate 1 → check_in_events(idempotencyKey).gate 1 */);
```

- [ ] **Step 4:** Çalıştır → FAIL. `internal.ts`, `service.ts`, `walk-in-service.ts` değişikliği → PASS. Mevcut check-in testlerinde yalnızca yeni alanların gerektirdiği beklentiler güncellenir (ör. tam nesne `toEqual` karşılaştırmaları); davranış beklentisi değiştirilmez.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): giriş yanıtına tür, bilet ve kapı alanları; kapı numarası kaydı`

---

### Task 3: Bilet QR'ı ile bilet bazında giriş

**Files:**
- Create: `src/features/check-in/ticket-check-in.ts`
- Modify: `src/features/check-in/internal.ts`, `src/features/check-in/service.ts`
- Test: `tests/features/check-in/ticket-check-in.test.ts` (yeni); Modify: `tests/features/check-in/route.test.ts`

**Interfaces:**
- Consumes (Faz 6, `src/features/ticketing/tickets-read.ts`, salt okunur): `type TicketLookup = { ticketId: string; orderId: string; eventId: string; tableId: string; tableLabel: string; status: "held" | "issued" | "expired"; buyerName: string | null; pnr: string | null; checkedInAt: Date | null }`; `findTicketByQr(ex: Db | Tx, token: string): Promise<TicketLookup | null>` (`verifyQrToken` + `tickets.qr_token` eşleşmesi). Bilet QR'ı `signQrToken(ticketId)` ile aynı biçimdedir.
- Consumes: `tickets`, `orders` (`buyerFirstName`, `buyerLastName`, `pnr`), `eventTables`, `users` tabloları; Task 1 (`checkInEvents.ticketId`, `gate`, `tests/helpers/door.ts`: `ticketedEvent`, `addPaidOrder`, `ticketRow`, `ticketIdsOf`, `ticketLog`, `doorActor`); Task 2 (`CheckInSuccess`, `checkInInput.ticketId/gate`); `createPendingHold`, `expireOrder` (`tests/helpers/ticketing.ts`); `lockEvent(tx, actor, eventId)` (`features/reservations/internal.ts`); `publishCheckIn(tx, eventId, id)`; `assertCheckInOpen(event)`.
- Produces (`internal.ts`):
  - `ReservationRef` birleşimine `{ kind: "ticketId"; value: string }` eklenir (`fingerprint` aynı işlevle çalışır).
  - `CHECK_IN_MSG` += `ticketNotFound: "Bilet bulunamadı"`, `ticketUnpaid: "Bu biletin ödemesi tamamlanmamış; giriş yapılamaz"`, `ticketExpired: "Bu biletin süresi dolmuş; giriş yapılamaz"`.
  - `type CheckInTargetRef = { kind: "reservation"; id: string } | { kind: "ticket"; id: string }`
  - `resolveTarget(tx: Tx, eventId: string, ref: ReservationRef): Promise<CheckInTargetRef>` — `token`: imza geçersizse `not_found` (`invalidCode`); **önce** `reservations` (kimlik + `qr_token`), bulunamazsa `findTicketByQr`; ikisi de yoksa `not_found` (`invalidCode`). `legacyHash` ve `reservationId` yalnızca rezervasyon arar (mevcut davranış). `ticketId`: bilet yoksa `not_found` (`ticketNotFound`). Hedef başka etkinliğe aitse `conflict` (`otherEvent`).
  - `checkedInAtExpr(clientTimestamp: Date | null): SQL` — mevcut "gelecekte değil ve 24 saatten eski değilse istemci zamanı, yoksa `now()`" ifadesi; `markCheckedIn` ve bilet girişi aynı ifadeyi kullanır.
- Produces (`ticket-check-in.ts`):
  - `markTicketCheckedIn(tx: Tx, input: { ticketId: string; eventId: string; actorId: string; clientTimestamp: Date | null; gate: number | null }): Promise<boolean>` — tek koşullu `UPDATE tickets … WHERE id AND event_id AND status = 'issued' AND checked_in_at IS NULL RETURNING id`; `checked_in_at`, `checked_in_by`, `check_in_gate`, `updated_at` yazar; satır döndüyse `true`.
  - `readTicketCheckIn(tx: Tx, ticketId: string, outcome: CheckInOutcome): Promise<{ status: "held" | "issued" | "expired"; response: CheckInSuccess | null }>` — `response` yalnızca `checked_in_at` doluysa: `kind: "ticket"`, `reservationId: null`, `ticketId`, `pnr` (ham), `gate` (biletteki), `guestCount: 1`, `guestName` = alıcı adı soyadı (boşsa `null`), güncel `tableId`/`tableLabel`, `checkedInBy`.
  - `checkInTicket(sp: Tx, input: { ticketId: string; event: EventRow; actorId: string; clientTimestamp: Date | null; gate: number | null }): Promise<CheckInSuccess>` — giriş yapar ya da "zaten yapıldı" yanıtını döndürür; `held` → `conflict` (`ticketUnpaid`), `expired` → `conflict` (`ticketExpired`); yalnızca durum değiştiyse `publishCheckIn(sp, event.id, ticketId)`.
- Produces (`service.ts`): `checkIn` `resolveTarget` sonucuna göre dallanır; anahtar satırı bilet için `ticketId` (ve `reservationId: null`), rezervasyon için eskisi gibi `reservationId` alır. İmza ve dönüş türü değişmez. `POST /api/check-in` (`http.ts`) **değişmez**: bilet öğeleri mevcut `checkIn` tanımından geçer.

- [ ] **Step 1: Başarısız servis testlerini yaz** (`ticket-check-in.test.ts`; `door = await doorActor()`)

```ts
it("bilet QR'ı yalnızca o bileti içeri alır", async () => {
  const te = await ticketedEvent();
  const [t0, t1, t2] = te.tickets;
  const r = await checkIn(db, door, { eventId: te.event.id, idempotencyKey: key(), token: t0!.qrPayload, gate: 2 });
  expect(r).toMatchObject({ outcome: "checked_in", kind: "ticket", ticketId: t0!.ticketId, reservationId: null, pnr: te.order.pnr,
    gate: 2, guestCount: 1, guestName: "Deniz Yılmaz", tableId: t0!.tableId, tableLabel: t0!.tableLabel, checkedInBy: { id: door.id, username: door.username } });
  expect(await ticketRow(t0!.ticketId)).toMatchObject({ checkedInBy: door.id, checkInGate: 2 });
  expect((await ticketRow(t0!.ticketId)).checkedInAt).not.toBeNull();
  for (const other of [t1!, t2!]) expect((await ticketRow(other.ticketId)).checkedInAt).toBeNull();
  expect((await ticketLog(t0!.ticketId)).map((l) => [l.outcome, l.reservationId, l.gate])).toEqual([["checked_in", null, 2]]);
});
it("ikinci okutma already_checked_in döner (kim, ne zaman); bilet değişmez", /* yeni anahtar, başka kapı görevlisi, gate 3 →
  outcome "already_checked_in", checkedInAt ve checkedInBy İLK girişinki, r.gate 2; tickets satırı aynı; ticketLog sonuçları
  ["checked_in", "already_checked_in"], kapıları [2, 3] */);
it("aynı anahtarla tekrar: aynı yanıt, tek kayıt, bilet satırı değişmez", async () => {
  const te = await ticketedEvent(); const t = te.tickets[0]!; const k = key();
  const input = { eventId: te.event.id, idempotencyKey: k, token: t.qrPayload, gate: 1, clientTimestamp: new Date().toISOString() };
  const first = await checkIn(db, door, input);
  const before = await ticketRow(t.ticketId);
  const again = await checkIn(db, door, input);
  expect(again).toEqual(first);
  expect(await ticketRow(t.ticketId)).toEqual(before);
  expect(await ticketLog(t.ticketId)).toHaveLength(1);
});
it("tekrar yayın üretmez: tek guest.checked_in (id = bilet) + tek stats.updated", /* tests/features/check-in/realtime.test.ts'teki
  collect/settle düzeni; iki çağrıdan sonra olaylar [["guest.checked_in", ticketId], ["stats.updated", undefined]] */);
it("farklı anahtarlı eşzamanlı iki okutma: biri checked_in, diğeri already_checked_in", /* Promise.all → outcome'lar sıralı
  ["already_checked_in", "checked_in"]; ikisinin checkedInAt değeri aynı */);
it("bilet kimliğiyle giriş (PNR listesinden)", /* { ticketId } → kind "ticket", checked_in */);
it("tutulan (ödenmemiş) bilet reddedilir", /* createPendingHold → ticketIdsOf(orderId)[0] → conflict "Bu biletin ödemesi tamamlanmamış;
  giriş yapılamaz"; checkedInAt null; kayıt outcome "invalid_status" */);
it("süresi dolmuş bilet reddedilir", /* expireOrder → conflict "Bu biletin süresi dolmuş; giriş yapılamaz" */);
it("reddedilen bilet isteğinin tekrarı saklanan reddi döndürür", /* aynı anahtar → aynı conflict; tek kayıt */);
it("başka etkinliğin bileti reddedilir", /* iki ticketedEvent; A'nın QR'ı B'de → conflict "Bu QR kod başka bir etkinliğe ait" */);
it("imzası geçerli ama hiçbir rezervasyona ya da bilete ait olmayan belirteç not_found", /* signQrToken(randomUUID()) →
  not_found "QR kod geçersiz veya rezervasyon bulunamadı" */);
it("bilinmeyen bilet kimliği not_found 'Bilet bulunamadı'");
it("rezervasyon QR'ı hâlâ rezervasyon olarak çözülür", /* bookedGuest → kind "reservation", reservationId dolu, ticketId null */);
it("taslak ve iptal edilmiş etkinlikte bilet girişi yapılmaz", /* setEventStatus → conflict; checkedInAt null */);
it("check_in:create yetkisi olmayan aktör bilet girişi yapamaz", /* createAction({ getActor }) + checkInActionDefs.checkIn,
  memberActor("casino", { check_in: "v---" }) → { ok: false, code: "forbidden" }; checkedInAt null */);
```

- [ ] **Step 2:** `npx vitest run tests/features/check-in/ticket-check-in.test.ts` → FAIL. `internal.ts`, `ticket-check-in.ts`, `service.ts` → PASS. Mevcut check-in testleri değişmeden yeşil.
- [ ] **Step 3: Başarısız toplu uç testlerini yaz** (`route.test.ts`, mevcut `post` yardımcısı ve `loginAs` ile)

```ts
it("toplu istek: siparişin üç bileti tek istekte, bilet başına ayrı anahtarla girer", /* items: te.tickets.map(t => ({ eventId,
  idempotencyKey: key(), ticketId: t.ticketId, gate: 1 })) → 200; results 3 öğe, hepsi ok, kind "ticket", outcome "checked_in";
  üç bilet satırı checkedInAt dolu, checkInGate 1 */);
it("toplu isteğin aynen tekrarı (kaybolan yanıt): aynı sonuçlar, bilet başına tek kayıt", /* aynı gövde iki kez → ikinci yanıtın
  results'ı ilkine toEqual; her bilet için ticketLog uzunluğu 1 */);
it("kapı gecesi yükü: üç kapıdan 50'şer öğelik eşzamanlı toplu istek", /* addPaidOrder ile 10'ar biletlik 10 sipariş = 100 bilet;
  kapı 1 ve kapı 2 AYNI ilk 50 bileti (farklı anahtarlarla), kapı 3 diğer 50'yi gönderir; Promise.all(3 POST) → üçü 200;
  150 sonucun hepsi ok; outcome sayıları { checked_in: 100, already_checked_in: 50 }; checked_in_at dolu bilet sayısı 100;
  check_in_events satırı 150 */, 60_000);
```

- [ ] **Step 4:** Çalıştır → PASS olmalı (uç değişmedi; kırmızıysa neden `service.ts`'tedir, `http.ts` değiştirilmez).
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): bilet QR'ı ile bilet bazında giriş`

---

### Task 4: Kapıda rezervasyon kodu ve PNR araması

**Files:**
- Create: `src/features/check-in/order-lookup.ts`, `src/features/check-in/door-code.ts`
- Modify: `src/features/check-in/read-service.ts` (yalnızca `searchCondition`/`searchGuests`), `schemas.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/check-in/door-search.test.ts`, `tests/features/check-in/door-code.test.ts` (yeni)

**Interfaces:**
- Consumes (Faz 4): `reservations.bookingCode` (`booking_code text not null`, tekil; `"R"` + 6 karakter); `normalizeCode(input: string): string` (`src/lib/short-code.ts`: boşluk/tire atılır, büyük harfe çevrilir; alfabe dışı karakter varsa `""`).
- Consumes (Faz 6): `PNR_LENGTH = 8`, `generatePnr(): string`, `formatPnr(pnr: string): string` (`XXXX-XXXX`), `parsePnr(input: string): string | null` (`src/features/ticketing/pnr.ts`; **yalnızca sunucu kodundan** içe aktarılır); `listOrderTickets(ex: Db | Tx, orderId: string): Promise<TicketLookup[]>` (`tickets-read.ts`; `TicketLookup = { ticketId; orderId; eventId; tableId; tableLabel; status: "held" | "issued" | "expired"; buyerName: string | null; pnr: string | null; checkedInAt: Date | null }`); `orders` tablosu (`pnr`, `eventId`, `status`, `buyerFirstName`, `buyerLastName`).
- Consumes: Task 1 `tests/helpers/door.ts` (`ticketedEvent`, `stampTicketCheckIn`, `doorActor`); `createPendingHold`, `expireOrder`; mevcut `searchGuests`, `GuestRow`, `Executor`.
- Produces (`door-code.ts`, saf; Node modülü içe aktarmaz, istemcide çalışır): `looksLikePnr(q: string): boolean` (boşluk ve `-` atıldıktan sonra uzunluk tam 8); `displayPnr(pnr: string): string` (8 karakterse `XXXX-XXXX`, değilse girdi aynen).
- Produces (`read-service.ts`): `searchGuests` — `normalizeCode(q)` 7 karakterse ve `R` ile başlıyorsa mevcut koşullara `booking_code = <normalleştirilmiş>` eşleşmesi **eklenir** (ad/telefon/masa araması aynen sürer). `GuestRow` değişmez.
- Produces (`schemas.ts`): `findOrderInput = z.object({ eventId: <uuid>, pnr: z.string().trim().min(1, "PNR giriniz").max(32, "PNR çok uzun") })`; `type FindOrderInput`.
- Produces (`order-lookup.ts`): `type DoorOrder = { orderId: string; pnr: string; buyerName: string; tickets: { ticketId: string; tableId: string; tableLabel: string; checkedInAt: string | null }[] }`; `findOrderAtDoor(db: Executor, actor: Actor, input: FindOrderInput): Promise<DoorOrder | null>` — etkinlik yoksa `not_found` "Etkinlik bulunamadı"; `parsePnr` `null` ise, sipariş yoksa, başka etkinliğe aitse ya da `paid` değilse `null`; `tickets` yalnızca `issued` biletler, masa etiketi sonra bilet kimliği sırasıyla; `pnr` ham 8 karakter; `buyerName` = ad + soyad. İkinci etken istenmez (oturumlu görevli, sözleşme §4.5).
- Produces: `checkInActionDefs.findOrder` (`module: "check_in"`, `verb: "view"`, `input: findOrderInput`); `actions.ts`: `export const findOrderAtDoorAction = defineAction(checkInActionDefs.findOrder)`.

- [ ] **Step 1: Başarısız saf testi yaz** (`door-code.test.ts`)

```ts
it("looksLikePnr üretilen PNR'ı her yazımda tanır", () => {
  const pnr = generatePnr();
  expect(pnr).toHaveLength(PNR_LENGTH);
  for (const v of [pnr, formatPnr(pnr), pnr.toLowerCase(), ` ${pnr.slice(0, 4)} ${pnr.slice(4)} `]) expect(looksLikePnr(v)).toBe(true);
});
it.each(["R234567", "Ali", "", "ABCDEFGHJ"])("looksLikePnr(%s) = false", (q) => expect(looksLikePnr(q)).toBe(false));
it("displayPnr formatPnr ile aynı çıktıyı verir", () => {
  const pnr = generatePnr();
  expect(displayPnr(pnr)).toBe(formatPnr(pnr));
  expect(displayPnr("kısa")).toBe("kısa");
});
```

- [ ] **Step 2:** Çalıştır → FAIL; `door-code.ts` yaz → PASS.
- [ ] **Step 3: Başarısız DB testlerini yaz** (`door-search.test.ts`)

```ts
it("rezervasyon kodu ile arama rezervasyonu bulur (küçük harf, boşluk, tire yok sayılır)", async () => {
  const { event, reservation } = await bookedGuest();
  const code = (await reservationRow(reservation.id)).bookingCode;
  const typed = ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4).toLowerCase()} `;
  const rows = await searchGuests(db, door, { eventId: event.id, q: typed });
  expect(rows.map((r) => r.reservationId)).toEqual([reservation.id]);
});
it("başka etkinliğin rezervasyon kodu bu etkinlikte bulunmaz", /* iki bookedGuest; A'nın kodu B'de → [] */);
it("kod biçiminde olmayan arama eskisi gibi ad ve masa etiketi arar", /* q "A1" → 1 satır; q "olmayan" → [] */);
it("findOrderAtDoor: PNR siparişin tüm biletlerini masa etiketleriyle listeler", async () => {
  const te = await ticketedEvent();
  const found = await findOrderAtDoor(db, door, { eventId: te.event.id, pnr: te.order.pnr! });
  expect(found).toMatchObject({ orderId: te.order.orderId, pnr: te.order.pnr, buyerName: "Deniz Yılmaz" });
  expect(found?.tickets.map((t) => [t.tableLabel, t.checkedInAt])).toEqual([["B1", null], ["B1", null], ["B2", null]]);
  expect(Object.keys(found ?? {}).sort()).toEqual(["buyerName", "orderId", "pnr", "tickets"]); // e-posta ve telefon yok
});
it("giriş yapmış bilet zamanıyla listelenir", /* stampTicketCheckIn(t0, new Date("2026-11-26T18:00:00Z")) → o biletin
  checkedInAt "2026-11-26T18:00:00.000Z", diğerleri null */);
it("PNR tireli ve küçük harfle yazılabilir", /* displayPnr(pnr).toLowerCase() → aynı sipariş */);
it.each(["ZZZZ-ZZZZ", "12", "!!!!!!!!"])("bilinmeyen ya da biçimsiz PNR %s null döner");
it("başka etkinliğin PNR'ı null döner", /* iki ticketedEvent */);
it("ödenmemiş sipariş bulunmaz; süresi dolmuş bilet listelenmez", /* createPendingHold'un PNR'ı yok; expireOrder sonrası paid olmayan sipariş null */);
it("olmayan etkinlik not_found", /* expectDomain(..., "not_found", "Etkinlik bulunamadı") */);
it("check_in:view yetkisi olmayan aktör PNR arayamaz", /* createAction + checkInActionDefs.findOrder, noAccessActor → forbidden */);
```

- [ ] **Step 4:** Çalıştır → FAIL. `read-service.ts`, `schemas.ts`, `order-lookup.ts`, `action-defs.ts`, `actions.ts` → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): kapıda rezervasyon kodu ve PNR ile arama`

---

### Task 5: İstatistiklerde ve geçmişte bilet

**Files:**
- Modify: `src/features/check-in/stats.ts`, `src/features/check-in/read-service.ts` (`eventStats`, `recentCheckIns`, `RecentCheckIn`), `src/features/check-in/components/history-panel.tsx` (yalnızca liste anahtarı ve tür uyumu)
- Test: `tests/features/check-in/stats.test.ts` (ekleme), `tests/features/check-in/ticket-stats.test.ts` (yeni)

**Interfaces:**
- Consumes (Faz 6, `src/features/ticketing/stats.ts`, salt okunur): `getSalesTotals(ex, eventId: string): Promise<{ issued: number; revenue: string; demoIssued: number; demoRevenue: string; checkedIn: number; byCategory: Record<SaleCategory, { issued: number; revenue: string }> }>` (`issued` demo hariç).
- Consumes: `tickets`, `orders`, `eventTables` tabloları (geçmiş listesi için okuma); Task 1 `tests/helpers/door.ts` (`ticketedEvent`, `stampTicketCheckIn`, `doorActor`); `createPendingHold`, `expireOrder`; mevcut `StatusCounts`, `toEventStats`, `eventStats`, `recentCheckIns`.
- Produces (`stats.ts`): `EventStats` += `ticketsIssued: number`, `ticketsCheckedIn: number`; `toEventStats(counts: StatusCounts, tickets?: { issued: number; checkedIn: number }): EventStats` (verilmezse ikisi 0). **Mevcut alanların hesabı değişmez** (`totalExpected`, `remaining`, `checkInPercentage` yalnızca rezervasyondan).
- Produces (`read-service.ts`): `eventStats` → `ticketsIssued = issued + demoIssued`, `ticketsCheckedIn = checkedIn`. `type RecentCheckIn = { id: string; kind: "reservation" | "ticket"; reservationId: string | null; guestName: string; tableLabel: string; guestCount: number; checkedInAt: string | null }`; `recentCheckIns(db, actor, eventId, limit = 10)` rezervasyon girişleriyle `issued` ve `checked_in_at` dolu biletleri (`guestName` = alıcı adı soyadı, yoksa `"Bilet"`; `guestCount: 1`) tek listede, en yeni önce, `limit` birleştirmeden sonra uygulanarak döndürür.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// stats.test.ts (ekleme)
it("toEventStats bilet sayılarını taşır; verilmezse 0", () => {
  const counts = { pending: 1, confirmed: 2, checkedIn: 1, cancelled: 0, noShow: 0, expectedGuests: 8, checkedInGuests: 2 };
  expect(toEventStats(counts)).toMatchObject({ ticketsIssued: 0, ticketsCheckedIn: 0, totalExpected: 4, remaining: 3, checkInPercentage: 25 });
  expect(toEventStats(counts, { issued: 5, checkedIn: 3 })).toMatchObject({ ticketsIssued: 5, ticketsCheckedIn: 3, totalExpected: 4, checkInPercentage: 25 });
});

// ticket-stats.test.ts
it("eventStats bilet sayılarını döner; rezervasyon alanları değişmez", async () => {
  const te = await ticketedEvent(); // test siparişleri demo sağlayıcıyla ödenir: demo biletler de sayılmalı
  const before = await eventStats(db, door, te.event.id);
  expect(before).toMatchObject({ ticketsIssued: 3, ticketsCheckedIn: 0, totalExpected: 0, checkedIn: 0, checkInPercentage: 0 });
  await stampTicketCheckIn(te.tickets[0]!.ticketId);
  expect(await eventStats(db, door, te.event.id)).toMatchObject({ ticketsIssued: 3, ticketsCheckedIn: 1, checkedIn: 0, checkedInGuests: 0 });
});
it("tutulan ve süresi dolmuş biletler sayılmaz", /* createPendingHold (2 bilet) + expireOrder edilmiş başka sipariş → ticketsIssued yine 3 */);
it("bileti olmayan etkinlikte ikisi de 0", /* bookedGuest → { ticketsIssued: 0, ticketsCheckedIn: 0, totalExpected: 1 } */);
it("recentCheckIns: bilet ve rezervasyon girişleri tek listede, en yeni önce", /* aynı etkinlikte casino masasında rezervasyon girişi
  (18:00) ve iki bilet girişi (stampTicketCheckIn 18:05, 17:55) → kind sırası ["ticket", "reservation", "ticket"]; bilet satırı
  { kind: "ticket", reservationId: null, guestName: "Deniz Yılmaz", guestCount: 1, tableLabel: "B1" }; id'ler tekil */);
it("recentCheckIns sınırı birleşik listeye uygular", /* limit 2 → 2 satır, en yeni ikisi */);
```

- [ ] **Step 2:** `npx vitest run tests/features/check-in/stats.test.ts tests/features/check-in/ticket-stats.test.ts` → FAIL. Uygula → PASS. "eventStats bilet sayılarını döner" testi `ticketsCheckedIn` için kırmızı kalıyorsa (Faz 6 `checkedIn`'i demo hariç sayıyor) **dur** ve entegratöre bildir (Sözleşme sorunları 4); `features/ticketing/**` değiştirilmez.
- [ ] **Step 3:** `history-panel.tsx`: liste anahtarı `r.id`; başka görsel değişiklik yok.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): istatistik ve son girişlerde bilet`

---

### Task 6: Çevrimdışı kuyrukta bilet ve kapı; toplu gönderim

**Files:**
- Modify: `src/features/check-in/offline/queue-core.ts`, `transport.ts`, `runtime.ts`, `use-offline-queue.ts`, `queue-panel.tsx` (yalnızca `targetLabel`), `src/features/check-in/components/use-check-in.ts`
- Create: `src/features/check-in/components/batch-feedback.ts`
- Test: `tests/features/check-in-offline/queue-core.test.ts`, `transport.test.ts`, `flusher.test.ts`, `helpers.ts` (ekleme); `tests/features/check-in-offline/batch-feedback.test.ts` (yeni)

**Interfaces:**
- Consumes: Task 2 `checkInSuccessSchema`, `CheckInSuccess` (`../result-schema`); mevcut `createItem`, `applyOutcome`, `createFlusher`, `createMemoryStore`, `sendBatch`, `SettledEvent`, `QueueItem`; sunucu sözleşmesi: toplu öğe `{ eventId, idempotencyKey, clientTimestamp, gate?, ve tam olarak biri: token | legacyHash | reservationId | ticketId }`, walk-in öğesi `{ kind: "walk_in", …, gate? }`.
- Produces (`queue-core.ts`): `QueueTarget` += `{ ticketId: string }`; `QueueItem` += `gate?: number | null` (eski kayıtlarda alan yoktur = kapısız); `createItem` girdisi += `gate?: number | null`. `itemKind` bilet hedefi için `"check_in"` döner. Anahtar, zaman damgası ve kapı öğe oluşturulurken sabitlenir; hiçbir yeniden denemede değişmez.
- Produces (`transport.ts`): tel biçimi kapıyı yalnızca doluysa taşır (`gate` alanı; `null`/eksikse alan gönderilmez); yanıt başarı kolu `checkInSuccessSchema` ile doğrulanır (yerel kopya şema kaldırılır).
- Produces (`runtime.ts`, `use-offline-queue.ts`): `enqueue(eventId: string, target: QueueTarget, meta?: { gate?: number | null }): Promise<QueueItem>`; `enqueueMany(eventId: string, targets: readonly QueueTarget[], meta?: { gate?: number | null }): Promise<QueueItem[]>` (öğe başına ayrı `crypto.randomUUID()`, tek `putMany`); ikisi de `QueueRuntime` ve `OfflineQueue` türlerinde.
- Produces (`queue-panel.tsx`): `targetLabel` bilet hedefi için `"Bilet"`.
- Produces (`batch-feedback.ts`, saf): `type BatchTally = { checkedIn: number; already: number; failed: number; queued: number }`; `tallyBatch(keys: readonly string[], events: readonly SettledEvent[]): BatchTally` — `keys` içindeki her anahtar için son olay sayılır (`done` + `checked_in` → `checkedIn`; `done` + `already_checked_in` → `already`; `failed` → `failed`; `deferred` ya da olayı gelmemiş → `queued`); `batchMessage(t: BatchTally): string` — sıfır olmayan parçalar `" · "` ile: `"N bilet içeri alındı"`, `"N zaten giriş yapmıştı"`, `"N reddedildi"`, `"N kuyruğa alındı"`.
- Produces (`use-check-in.ts`): `CheckInTarget` += `{ ticketId: string }`; `CheckInFeedback` += `{ kind: "batch"; tally: BatchTally }`; `useCheckIn(eventId: string, queue: OfflineQueue, gate: number | null = null)` — `submit(target)` kapıyı öğeye yazar; yeni `submitMany(targets: readonly { ticketId: string }[]): void` hepsini `enqueueMany` ile yazar, **tek** `flushNow()` çağırır (25 öğeye kadar tek HTTP isteği) ve sonunda `{ kind: "batch" }` geri bildirimi verir; çevrimdışıysa hepsi `queued` sayılır. Dönüş nesnesi += `submitMany`.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// queue-core.test.ts (ekleme)
it("bilet hedefi check_in öğesidir; kapı öğede saklanır", () => {
  const i = createItem({ idempotencyKey: uuid(), ownerId: USER_ID, eventId: EVENT_ID, target: { ticketId: "t-1" }, clientTimestamp: "2026-11-26T18:00:00.000Z", now: 1, gate: 2 });
  expect(itemKind(i)).toBe("check_in");
  expect(i.gate).toBe(2);
});
it("yeniden denemelerde anahtar, zaman damgası ve kapı değişmez", /* claim → applyOutcome({ kind: "network" }) → claim:
  idempotencyKey, clientTimestamp, gate, target ilk öğeyle aynı; attempts 2 */);
it("kapı alanı olmayan eski öğe olduğu gibi gönderilebilir", /* gate'siz QueueItem → selectDue onu seçer; migrateStoredItem değiştirmez */);

// transport.test.ts (ekleme)
it("bilet öğesi ticketId ve kapıyla gönderilir", async () => {
  const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 }));
  await sendBatch([ticketItem({ ticketId: "t-1", gate: 2, key: "k-1" })], fetchImpl);
  const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
  expect(body.items).toEqual([{ eventId: EVENT_ID, idempotencyKey: "k-1", clientTimestamp: expect.any(String), ticketId: "t-1", gate: 2 }]);
});
it("kapısız öğede gate alanı gönderilmez", /* items[0] içinde "gate" anahtarı yok */);
it("bilet yanıtı (reservationId null, kind ticket) results olarak kabul edilir", /* 200 gövdesi → outcome.kind "results";
  result.data { kind: "ticket", ticketId: "t-1", reservationId: null, pnr: "ABCD2345", gate: 2 } */);
it("eski biçimli yanıt (kind yok) rezervasyon olarak okunur", /* data.kind "reservation", ticketId null, gate null */);

// flusher.test.ts (ekleme)
it("kaybolan yanıttan sonra bilet öğesi AYNI anahtarla yeniden gönderilir", /* send: 1. çağrı { kind: "network" }, 2. çağrı results ok;
  iki çağrının items[0].idempotencyKey değeri aynı; öğe done olup depodan çıkar; done olayı bir kez */);
it("on bilet tek toplu istekte gider", /* 10 bilet öğesi → send bir kez, 10 öğeyle çağrılır */);

// batch-feedback.test.ts
it("tallyBatch her anahtarın son olayını sayar", /* keys [a,b,c,d]; olaylar a: done/checked_in, b: done/already_checked_in,
  c: failed, d: olay yok → { checkedIn: 1, already: 1, failed: 1, queued: 1 } */);
it("batchMessage sıfır olmayan parçaları birleştirir", () => {
  expect(batchMessage({ checkedIn: 3, already: 0, failed: 0, queued: 0 })).toBe("3 bilet içeri alındı");
  expect(batchMessage({ checkedIn: 2, already: 1, failed: 1, queued: 0 })).toBe("2 bilet içeri alındı · 1 zaten giriş yapmıştı · 1 reddedildi");
  expect(batchMessage({ checkedIn: 0, already: 0, failed: 0, queued: 3 })).toBe("3 kuyruğa alındı");
});
```

`helpers.ts`'e `ticketItem(overrides: { ticketId: string; gate?: number | null; key?: string }): QueueItem` eklenir.

- [ ] **Step 2:** `npx vitest run tests/features/check-in-offline` → FAIL. `queue-core.ts`, `transport.ts`, `batch-feedback.ts` → saf testler PASS.
- [ ] **Step 3:** `runtime.ts`, `use-offline-queue.ts`, `queue-panel.tsx`, `use-check-in.ts` değişikliği. `useCheckIn` çağıranı (`check-in-console.tsx`) Task 7'ye aittir ve bu görevde **değiştirilmez**: üçüncü parametrenin varsayılanı `null` olduğu için mevcut çağrı derlenir; gerçek kapı değerini Task 7 geçirir (Task 10 senaryo 1 `gate === 2` ile sabitler).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): çevrimdışı kuyrukta bilet, kapı ve toplu gönderim`

---

### Task 7: Kapı konsolu arayüzü: kapı seçimi, PNR paneli, bilet sonucu

**Files:**
- Create: `src/features/check-in/components/gate-select.tsx`, `use-gate.ts`, `order-lookup.tsx`, `order-view.ts`
- Modify: `src/features/check-in/components/check-in-console.tsx`, `guest-search.tsx`, `check-in-feedback.tsx`, `stats-panel.tsx`
- Test: `tests/features/check-in/order-view.test.ts` (yeni)

**Interfaces:**
- Consumes: Task 2 `CHECK_IN_GATES`, `gateLabel`, `parseGate`, `GATE_STORAGE_KEY`, `CheckInSuccess` (`kind`, `ticketId`, `pnr`, `gate`); Task 4 `findOrderAtDoorAction`, `type DoorOrder = { orderId: string; pnr: string; buyerName: string; tickets: { ticketId: string; tableId: string; tableLabel: string; checkedInAt: string | null }[] }`, `looksLikePnr`, `displayPnr`; Task 5 `EventStats.ticketsIssued`, `ticketsCheckedIn`; Task 6 `useCheckIn(eventId, queue, gate)` → `{ submit, submitMany, pending, feedback, setFeedback, clear, onEvents }`, `CheckInFeedback` (`{ kind: "batch"; tally: BatchTally }` dahil), `batchMessage`; mevcut `realtimeKeys`, `unwrap`, `useOnline` (`offline/use-offline-queue.ts`), `components/ui` (`Button`, `Input`, `Label`, `Badge`), `cn()`.
- Produces (`order-view.ts`, saf):
  - `selectableTicketIds(order: DoorOrder): string[]` (giriş yapmamış biletler, liste sırasıyla)
  - `orderSummary(order: DoorOrder): string` — `"3 bilet · 1 giriş yaptı"`
  - `resultLine(result: CheckInSuccess): string` — bilet: `` `${guestName ?? "Misafir"} · Bilet · PNR ${displayPnr(pnr)}` `` (PNR yoksa o parça yok); rezervasyon: `` `${guestName ?? "Misafir"} · ${guestCount} kişi` ``; kapı doluysa sonuna `` ` · ${gateLabel(gate)}` ``.
- Produces (`use-gate.ts`): `useGate(): { gate: number | null; setGate(next: number | null): void }` — `localStorage[GATE_STORAGE_KEY]` (`useSyncExternalStore`; sunucuda ve depolama kullanılamıyorsa `null`; değer `parseGate` ile okunur).
- Produces (bileşenler):
  - `<GateSelect gate={number | null} onChange={(g: number | null) => void} />` — etiket `Kapı`, seçenekler `Seçilmedi`, `Kapı 1`, `Kapı 2`, `Kapı 3`; seçilmemişken altında `Kapı seçilmedi; girişler kapı bilgisi olmadan kaydedilir.`
  - `<OrderLookup eventId query canWrite pending onCheckIn={(ticketId: string) => void} onCheckInMany={(ticketIds: string[]) => void} />` — `looksLikePnr(query)` iken `findOrderAtDoorAction` sorgusu (anahtar `[...realtimeKeys.checkIns(eventId), "order", query]`, canlı girişlerle yenilenir). Başlık `` `Sipariş · PNR ${displayPnr(pnr)} · ${buyerName}` ``, alt satır `orderSummary`; her bilet satırı `Masa <etiket>`, giriş yapmışsa `Giriş yaptı <saat>` (`APP_TIME_ZONE`), değilse onay kutusu (varsayılan seçili) ve `Giriş yap`; düğme `` `Seçilenleri içeri al (${n})` `` (n = 0 iken devre dışı). Sipariş yoksa ve misafir listesi de boşsa `Bu PNR ile ödenmiş sipariş bulunamadı.`; çevrimdışıyken `PNR araması için bağlantı gerekir; bilet QR'ı çevrimdışı da okutulabilir.`
  - `GuestSearch`: yer tutucu `Ad, telefon, masa, rezervasyon kodu ya da PNR`; listenin üstünde `<OrderLookup>`; yeni prop'lar `onCheckInTicket`, `onCheckInTickets`.
  - `CheckInFeedbackBanner`: başarı/zaten bandında kişi satırı `resultLine(result)`; `kind: "batch"` için `role="status"` bandı, metin `batchMessage(tally)` (yalnızca `failed`/`queued` varsa sarı, yoksa yeşil).
  - `StatsPanel`: `ticketsIssued > 0` iken mevcut ızgaranın **altında ayrı** iki kutu: `Bilet` (`ticketsIssued`), `Bilet girişi` (`ticketsCheckedIn`). Mevcut altı kutunun DOM yapısı ve sırası değişmez (E2E bunlara bağlıdır).
  - `CheckInConsole`: akış göstergesinin yanında `<GateSelect>`; `useGate()` değeri `useCheckIn(eventId, queue, gate)`'e geçer; `GuestSearch`'e `onCheckInTicket={(ticketId) => submit({ ticketId })}`, `onCheckInTickets={(ids) => submitMany(ids.map((ticketId) => ({ ticketId })))}`.

- [ ] **Step 1: Başarısız testi yaz** (`order-view.test.ts`)

```ts
const order: DoorOrder = { orderId: "o1", pnr: "ABCD2345", buyerName: "Deniz Yılmaz", tickets: [
  { ticketId: "t1", tableId: "b1", tableLabel: "B1", checkedInAt: "2026-11-26T18:00:00.000Z" },
  { ticketId: "t2", tableId: "b1", tableLabel: "B1", checkedInAt: null },
  { ticketId: "t3", tableId: "b2", tableLabel: "B2", checkedInAt: null }] };
it("yalnızca giriş yapmamış biletler seçilebilir", () => expect(selectableTicketIds(order)).toEqual(["t2", "t3"]));
it("özet satırı", () => expect(orderSummary(order)).toBe("3 bilet · 1 giriş yaptı"));
it("bilet sonucu satırı PNR ve kapıyı gösterir", () =>
  expect(resultLine({ ...base, kind: "ticket", ticketId: "t1", reservationId: null, pnr: "ABCD2345", gate: 2, guestName: "Deniz Yılmaz", guestCount: 1 }))
    .toBe("Deniz Yılmaz · Bilet · PNR ABCD-2345 · Kapı 2"));
it("rezervasyon sonucu satırı eskisi gibidir; kapı yoksa eklenmez", () =>
  expect(resultLine({ ...base, kind: "reservation", ticketId: null, reservationId: "r1", pnr: null, gate: null, guestName: null, guestCount: 4 }))
    .toBe("Misafir · 4 kişi"));
```

- [ ] **Step 2:** Çalıştır → FAIL; `order-view.ts` yaz → PASS.
- [ ] **Step 3:** `use-gate.ts` ve bileşenleri yaz (mevcut konsolun görsel dili; yeni tasarım dili yok).
- [ ] **Step 4:** Tarayıcıda doğrula (şerit dev sunucusu, port `3081`; veri: `tests/helpers/door.ts` düzeninde dev veritabanına bir etkinlik + ödenmiş sipariş + bir rezervasyon): kapı `Kapı 2` seçilir ve sayfa yenilenince seçili kalır; Ara sekmesine PNR yazılınca üç bilet listelenir; iki bilet seçilip `Seçilenleri içeri al (2)` → ağ sekmesinde **tek** `POST /api/check-in`, band `2 bilet içeri alındı`; kalan bilet `Giriş yap` ile girer, band `… · Bilet · PNR XXXX-XXXX · Kapı 2`; rezervasyon kodu yazılınca tek misafir satırı çıkar; `Bilet` / `Bilet girişi` kutuları 3 / 3; 375 px genişlikte taşma yok; koyu ve açık temada yeni parçaların kontrastı denetlenir (Global Constraints).
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(check-in): kapı seçimi, PNR ile sipariş paneli ve bilet sonucu`

---

### Task 8: "Masamı bul" çekirdeği: belirteç, hız sınırı, arama, herkese açık görünüm

**Files:**
- Create: `src/features/find-table/token.ts`, `rate-limit.ts`, `lookup.ts`, `public.ts`
- Test: `tests/features/find-table/token.test.ts`, `lookup.test.ts`, `rate-limit.test.ts`, `public.test.ts`

**Interfaces:**
- Consumes (Faz 4): `normalizeCode(input: string): string` (`src/lib/short-code.ts`); `reservations.bookingCode`.
- Consumes (Faz 6): `nameKey(input: string): string`, `lastNameKeyOf(fullName: string): string` (`src/lib/name-key.ts`); `parsePnr(input: string): string | null` (`features/ticketing/pnr.ts`); `findOrderByPnr(ex: Db | Tx, input: { pnr: string; lastName: string }): Promise<{ orderId: string; eventId: string } | null>` (`features/ticketing/orders-service.ts`; yalnızca `paid`, sabit zamanlı karşılaştırma); `tickets`, `orders` tabloları; `createPgRateLimiter({ db, scope, limit, windowMs, onFailure?: "open" | "closed" })` (`src/lib/rate-limit.ts`; `"closed"`: veritabanı hatasında `{ allowed: false, … }`), `type AsyncRateLimiter = { check(key: string): Promise<RateLimitDecision> }`, `type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }`, `createRateLimiter` (süreç içi, testte sahte).
- Consumes (mevcut, salt içe aktarım): `getFloorPlan(db: Db | Tx, actor: Actor, eventId: string): Promise<{ eventName: string } & FloorPlanData>` (`features/venue/plan-service.ts`); `type FloorPlanData = { canvas: { width: number; height: number }; tables: PlanTable[]; decor: DecorElement[]; lines?: DecorLine[] }`, `PlanTable` (`features/venue/plan-types.ts`); `formatEventWhen(date: Date): { date: string; time: string }` (`features/invitations/public.ts`); `env.BETTER_AUTH_SECRET`; `isUuid` (`src/lib/identifiers.ts`); kalıp: `features/invitations/token.ts` (HKDF + HMAC).
- Consumes (test): Task 1 `tests/helpers/door.ts` (`ticketedEvent`, `DEFAULT_BUYER`), `bookedGuest`, `reservationRow`, `setReservationStatus`, `setEventStatus` (`tests/features/check-in/fixtures.ts`), `createTableGroup`, `createCustomer`, `createPendingHold`, `expireOrder`.
- Produces (`token.ts`): `type FindTableTarget = { kind: "order" | "reservation"; id: string }`; `signFindTableToken(kind: "order" | "reservation", id: string): string`; `verifyFindTableToken(token: string): FindTableTarget | null` — biçim `base64url("<o|r>:<uuid>") + "." + base64url(HMAC-SHA256(HKDF(BETTER_AUTH_SECRET, "find-table-v1"), "<o|r>:<uuid>"))`; 200 karakterden uzun, biçimi bozuk, uuid olmayan ya da imzası tutmayan girdi `null` (`timingSafeEqual`).
- Produces (`rate-limit.ts`): `FIND_TABLE_IP_LIMIT = { limit: 5, windowMs: 600_000 } as const`; `FIND_TABLE_CODE_LIMIT = { limit: 10, windowMs: 3_600_000 } as const`; `type FindTableLimiters = { ip: AsyncRateLimiter; code: AsyncRateLimiter }`; `createFindTableLimiters(db: Pick<Db, "execute">): FindTableLimiters` (kapsamlar `find_table_ip`, `find_table_code`; ikisi de `onFailure: "closed"`); `class FindTableRateLimitedError extends Error { readonly retryAfterSeconds: number }`.
- Produces (`lookup.ts`): `findTableByCode(db: Db, input: { code: string; lastName: string }, ctx: { ip: string }, deps?: { limiters?: FindTableLimiters }): Promise<{ token: string } | null>`. Sıra: (1) `limiters.ip.check(ctx.ip)` — izin yoksa **ya da sınırlayıcı istisna fırlatırsa** `FindTableRateLimitedError`; (2) `normalizeCode(code)`: uzunluk 8 → PNR, uzunluk 7 ve `R` ile başlıyor → rezervasyon kodu, diğerleri `null`; (3) `limiters.code.check(<normalleştirilmiş kod>)` — aynı kapalı kural; (4) `nameKey(lastName)` boşsa `null`; (5) PNR: `findOrderByPnr`; rezervasyon: `booking_code` eşleşen, durumu `pending|confirmed|checked_in` olan satır + `lastNameKeyOf(coalesce(guest_name, customers.full_name))` anahtarı boş değil ve girilenle sabit zamanlı eşit (kod bulunmasa da sahte bir anahtarla karşılaştırma yapılır); (6) etkinlik penceresi (aşağıda); (7) `{ token: signFindTableToken(kind, id) }`. Eşleşmeyen her durum `null`; hiçbir ret nedeni dışarı verilmez, kod ve soyad günlüğe yazılmaz.
- Produces (`public.ts`): `type PublicTableView = { eventName: string; eventDate: string; tables: { id: string; label: string; seats: number }[]; plan: FloorPlanData }`; `getPublicTableView(db: Db | Tx, token: string): Promise<PublicTableView | null>` — imza doğrulanmadan veritabanına **gidilmez**; sipariş: `paid` sipariş + `issued` biletler masaya göre gruplanır (`seats` = o masadaki bilet sayısı, etiket sırasıyla), `issued` bilet kalmamışsa `null`; rezervasyon: durumu `pending|confirmed|checked_in`, tek masa, `seats = guest_count`; `eventDate = formatEventWhen(startsAt).date`; `plan` = `getFloorPlan` çıktısından **beyaz listeyle**: `canvas`, `decor`, `lines` aynen; her masa yalnızca `{ id, label, capacity, x, y, rotation, isLoca, shape, color }`.
- Etkinlik penceresi (arama ve görüntülemede aynı, tek yardımcı): durum `published|active|completed` **ve** `now() <= coalesce(ends_at, starts_at) + interval '12 hours'`.

- [ ] **Step 1: Başarısız belirteç testini yaz** (`token.test.ts`)

```ts
const ID = "11111111-1111-4111-8111-111111111111";
it("imzala → doğrula", () => {
  expect(verifyFindTableToken(signFindTableToken("order", ID))).toEqual({ kind: "order", id: ID });
  expect(verifyFindTableToken(signFindTableToken("reservation", ID))).toEqual({ kind: "reservation", id: ID });
});
it("tür imzaya dahildir: sipariş belirteci rezervasyon olarak okunamaz", () => {
  const [, mac] = signFindTableToken("order", ID).split(".");
  expect(verifyFindTableToken(`${Buffer.from(`r:${ID}`).toString("base64url")}.${mac}`)).toBeNull();
});
it.each(["", "a", "a.b", "a.b.c", "x".repeat(201)])("bozuk girdi %s null", (t) => expect(verifyFindTableToken(t)).toBeNull());
it("başka anahtarla imzalanmış belirteçler kabul edilmez", () => {
  expect(verifyFindTableToken(signQrToken(ID))).toBeNull();          // giriş QR'ı
  expect(verifyFindTableToken(signInvitationToken(ID, ID))).toBeNull(); // davetiye bağlantısı
});
```

- [ ] **Step 2:** Çalıştır → FAIL; `token.ts` yaz → PASS.
- [ ] **Step 3: Başarısız arama ve hız sınırı testlerini yaz** (`lookup.test.ts`, `rate-limit.test.ts`; her testten önce `truncateAll()` ve `delete from public_rate_limits`; `open = { ip: allowAll, code: allowAll }` sahte sınırlayıcılar; `ctx = { ip: "203.0.113.7" }`)

```ts
// lookup.test.ts
it.each(["Yılmaz", "yilmaz", "YILMAZ", "  Yılmaz  "])("doğru PNR + soyad (%s) sipariş belirteci verir", async (lastName) => {
  const te = await ticketedEvent();
  const found = await findTableByCode(db, { code: te.order.pnr!, lastName }, ctx, { limiters: open });
  expect(verifyFindTableToken(found!.token)).toEqual({ kind: "order", id: te.order.orderId });
});
it("PNR tireli ve küçük harfle yazılabilir");
it("doğru PNR + yanlış soyad null", /* lastName "Kaya" → null */);
it("doğru kod + boş ya da yalnızca simge soyad null", /* "" , "   ", "!!!" → null */);
it("rezervasyon kodu + soyad: guest_name yoksa müşteri adının son sözcüğü", /* createCustomer({ fullName: "Zeynep Kaya" }) →
  kod + "kaya" → { kind: "reservation", id }; kod + "Zeynep" → null */);
it("guest_name doluysa onun son sözcüğü geçerlidir", /* guestName "Ali Öztürk" → "ozturk" eşleşir, müşteri soyadı eşleşmez */);
it("soyad anahtarı boş olan kayıt hiçbir girdiyle eşleşmez", /* guestName "123" → kod + "123" → null; kod + "" → null */);
it.each(["cancelled", "no_show"] as const)("%s rezervasyon null", /* setReservationStatus */);
it("ödenmemiş (tutulan) ve süresi dolmuş sipariş null", /* PNR'sız; expireOrder */);
it("bilinmeyen kod, biçimsiz kod ve yanlış soyad ayırt edilemez: hepsi null", /* "ZZZZZZZZ", "R222222", "abc", "O0O0O0O0" → null */);
it("etkinlik bitişinden 12 saat sonra null; 11 saat sonra hâlâ geçerli", /* events.ends_at = now() - 13h (starts_at ondan önce) →
  null; now() - 11h → belirteç */);
it("ends_at boşsa başlangıç + 12 saat esas alınır", /* starts_at = now() - 13h, ends_at null → null; now() - 11h → belirteç */);
it("etkinlik başlamadan önce de çalışır", /* starts_at = now() + 3 gün → belirteç */);
it.each(["draft", "cancelled"] as const)("%s etkinlikte null", /* setEventStatus */);

// rate-limit.test.ts
it("sabitler sözleşmedeki gibidir", () => {
  expect(FIND_TABLE_IP_LIMIT).toEqual({ limit: 5, windowMs: 600_000 });
  expect(FIND_TABLE_CODE_LIMIT).toEqual({ limit: 10, windowMs: 3_600_000 });
});
it("aynı IP'den 5 denemeden sonra 6. deneme DOĞRU bilgiyle bile sınırlanır (gerçek sayaç)", async () => {
  const te = await ticketedEvent(); const limiters = createFindTableLimiters(db);
  for (let i = 0; i < 5; i += 1) expect(await findTableByCode(db, { code: `ZZZZZZZ${(i % 8) + 2}`, lastName: "x" }, ctx, { limiters })).toBeNull();
  const err = await rejection(findTableByCode(db, { code: te.order.pnr!, lastName: "Yılmaz" }, ctx, { limiters }));
  expect(err).toBeInstanceOf(FindTableRateLimitedError);
  expect((err as FindTableRateLimitedError).retryAfterSeconds).toBeGreaterThan(0);
});
it("farklı IP'ler birbirini etkilemez", /* 5 deneme .7'den; .8'den ilk deneme doğru bilgiyle belirteç verir */);
it("biçimsiz kod da IP sayacını artırır", /* 5 kez code "abc" → 6. deneme sınırlı */);
it("aynı koda farklı IP'lerden 10 denemeden sonra 11. deneme sınırlanır", /* her deneme ayrı IP; 11. FindTableRateLimitedError */);
it("kod sayacı yalnızca biçimi geçerli kodda işler", /* sahte code sınırlayıcı casusu: "abc" için check çağrılmaz, 8 karakterlik kodda çağrılır */);
it("sınır aşıldığında iş tablolarına sorgu gitmez", /* limiters.ip her zaman reddeder; db yerine her erişimde fırlatan bir Proxy →
  hata FindTableRateLimitedError (Proxy'nin hatası değil) */);
it("sayaç veritabanı hatasında kapalı kalır", async () => {
  const broken = createFindTableLimiters({ execute: async () => { throw new Error("db yok"); } } as never);
  expect((await broken.ip.check("203.0.113.7")).allowed).toBe(false);
  expect((await broken.code.check("ABCD2345")).allowed).toBe(false);
});
it("sınırlayıcı beklenmedik biçimde fırlatırsa arama yine reddedilir", /* limiters.ip.check = async () => { throw new Error("x") } →
  FindTableRateLimitedError; iş tablosuna gidilmez */);
```

- [ ] **Step 4:** Çalıştır → FAIL; `rate-limit.ts`, `lookup.ts` yaz → PASS.
- [ ] **Step 5: Başarısız görünüm testlerini yaz** (`public.test.ts`)

```ts
it("sipariş: yalnızca etkinlik adı, tarih, masalar ve plan", async () => {
  const te = await ticketedEvent();
  const view = await getPublicTableView(db, signFindTableToken("order", te.order.orderId));
  expect(Object.keys(view!).sort()).toEqual(["eventDate", "eventName", "plan", "tables"]);
  expect(view!.eventName).toBe(te.event.name);
  expect(view!.eventDate).toBe(formatEventWhen(te.event.startsAt).date);
  expect(view!.tables.map((t) => [t.label, t.seats])).toEqual([["B1", 2], ["B2", 1]]);
  expect(Object.keys(view!.tables[0]!).sort()).toEqual(["id", "label", "seats"]);
  for (const t of view!.plan.tables) expect(Object.keys(t).sort()).toEqual(["capacity", "color", "id", "isLoca", "label", "rotation", "shape", "x", "y"]);
});
it("yanıtın JSON'unda kişisel veri, PNR, grup, tahsis ve başka masaların rezervasyon bilgisi yok", async () => {
  // Aynı etkinlikte: masa grubu ("Ekip Kırmızı") B1'e bağlı; casino masası "C1" üzerinde "Zeynep Kaya" (telefon 05551234567) rezervasyonu.
  const json = JSON.stringify(await getPublicTableView(db, token));
  for (const secret of ["Deniz", "Yılmaz", "deniz@example.com", pnr, "Zeynep", "Kaya", "5551234567", bookingCode,
    "Ekip Kırmızı", "group", "allocation", "category", "casino", "online", "sellable", "status", "customer"]) expect(json).not.toContain(secret);
  expect(json).toContain("C1"); // başka masanın yalnızca etiketi ve konumu planda vardır
});
it("rezervasyon: tek masa, kişi sayısı kadar yer", /* bookedGuest (A1, 2 kişi) → tables [{ label: "A1", seats: 2 }] */);
it("rezervasyon görünümünde misafir adı ve telefonu yok", /* JSON'da guestName, müşteri adı, telefon geçmez */);
it("belirteç üretildikten sonra iptal edilen rezervasyon null", /* setReservationStatus cancelled */);
it("issued bileti kalmamış sipariş null");
it("pencere dışındaki etkinlikte eski belirteç null", /* ends_at = now() - 13h */);
it("imzası bozuk belirteçte veritabanına gidilmez", async () => {
  const exploding = new Proxy({}, { get() { throw new Error("veritabanına dokunuldu"); } }) as never;
  expect(await getPublicTableView(exploding, "a.b")).toBeNull();
  expect(await getPublicTableView(exploding, `${signFindTableToken("order", ID)}x`)).toBeNull();
});
```

- [ ] **Step 6:** Çalıştır → FAIL; `public.ts` yaz → PASS.
- [ ] **Step 7:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(find-table): kod + soyad araması, hız sınırı ve kişisel verisiz görünüm`

---

### Task 9: `/masam` sayfaları ve 2B öncelikli plan sarmalayıcısı

**Files:**
- Create: `src/features/find-table/submit.ts`, `actions.ts`, `device.ts`, `page-meta.ts`, `components/find-table-form.tsx`, `components/public-plan.tsx`
- Create: `src/app/masam/page.tsx`, `src/app/masam/[token]/page.tsx`, `src/app/masam/limited/route.ts`
- Test: `tests/features/find-table/submit.test.ts`, `device.test.ts`, `limited-route.test.ts`

**Interfaces:**
- Consumes: Task 8 `findTableByCode(db, input: { code: string; lastName: string }, ctx: { ip: string }, deps?: { limiters?: FindTableLimiters }): Promise<{ token: string } | null>`, `FindTableRateLimitedError` (`retryAfterSeconds`), `FindTableLimiters`, `getPublicTableView(db, token): Promise<PublicTableView | null>`, `type PublicTableView = { eventName: string; eventDate: string; tables: { id: string; label: string; seats: number }[]; plan: FloorPlanData }`.
- Consumes (mevcut, salt içe aktarım): `invitationClientKey(headers: Headers, trustedHeader: string | undefined): string` (IP çözülemezse `"unknown"`), `parseRetryAfter(raw: string | null): number`, `tooManyRequestsResponse(retryAfterSeconds: number): Response` (`features/invitations/rate-limit.ts`); `env.TRUSTED_IP_HEADER`; `FloorPlanView`, `type FloorPlanViewProps` (`plan`, `selectedId?`, `disabledIds?`, `colorByTable?: Record<string, "#RRGGBB">`, `outlinedIds?`, `height?`, `ariaLabel?`) (`features/venue/components/floor-plan-view.tsx`); `FloorPlan3D` (aynı prop'lar; three.js'i kendi içinde tembel yükler) (`…/floor-plan-3d.tsx`); `cn()`; `db` (`@/db/client`). `/masam`, `src/proxy.ts`'te Faz 4 T0 ile herkese açıktır (`PUBLIC_PREFIXES`); bu görev `proxy.ts`'e dokunmaz.
- Produces (`submit.ts`): `FIND_TABLE_MISMATCH = "Kod ya da soyad hatalı"`; `type FindTableOutcome = { kind: "found"; token: string } | { kind: "mismatch" } | { kind: "limited"; retryAfterSeconds: number }`; `submitFindTable(db: Db, raw: { code: unknown; lastName: unknown }, headers: Headers, deps?: { limiters?: FindTableLimiters; trustedHeader?: string | undefined }): Promise<FindTableOutcome>` — metin olmayan değer `""` sayılır, `code` 64, `lastName` 100 karaktere kırpılır; IP `invitationClientKey(headers, trustedHeader ?? env.TRUSTED_IP_HEADER)`; **her** çağrı `findTableByCode`'dan geçer (boş girdi de IP sayacına yazılır); `FindTableRateLimitedError` → `limited`, başka istisna yeniden fırlatılır.
- Produces (`actions.ts`, `"use server"`): `type FindTableFormState = { error: string | null }`; `findTableAction(prev: FindTableFormState, formData: FormData): Promise<FindTableFormState>` — `found` → `redirect(/masam/<encodeURIComponent(token)>)`; `limited` → `redirect(/masam/limited?r=<sn>)`; `mismatch` → `{ error: FIND_TABLE_MISMATCH }`. Kod ve soyad hiçbir URL'ye yazılmaz.
- Produces (`device.ts`, saf): `type DeviceHints = { webgl: boolean; deviceMemory?: number; hardwareConcurrency?: number; saveData?: boolean; reducedMotion?: boolean }`; `canOffer3d(h: DeviceHints): boolean` (Karar 20: `webgl` ve `!saveData` ve `!reducedMotion` ve (`deviceMemory` tanımsız ya da ≥ 4) ve (`hardwareConcurrency` tanımsız ya da ≥ 4)); `readDeviceHints(): DeviceHints` (yalnızca tarayıcıda; WebGL bağlamı açılamazsa `webgl: false`).
- Produces (`page-meta.ts`): `FIND_TABLE_METADATA: Metadata = { title: "Masamı bul", robots: { index: false, follow: false }, referrer: "no-referrer" }`.
- Produces (bileşenler ve sayfalar):
  - `<FindTableForm />` (istemci, `useActionState(findTableAction, { error: null })`): başlık `Masamı bul`; alanlar `Rezervasyon kodu ya da PNR` (`name="code"`, `autoComplete="off"`, `autoCapitalize="characters"`), `Soyad` (`name="lastName"`, `autoComplete="family-name"`); düğme `Masamı göster`; hata `role="alert"` ile; açıklama `E-biletinizdeki PNR kodunu ya da rezervasyon kodunuzu ve soyadınızı girin.`
  - `<PublicPlan plan={FloorPlanData} highlightIds={string[]} ariaLabel={string} />` (istemci): **2B (`FloorPlanView`) ile açılır**; kendi masaları `colorByTable` + `outlinedIds` ile vurgulu, ilki `selectedId`, diğer masalar `disabledIds`; `canOffer3d(readDeviceHints())` olumluysa `3B göster` / `2B'ye dön` düğmesi; 3B çizimi hata verirse (hata sınırı) 2B'ye dönülür ve `3B görünüm bu cihazda açılamadı; 2B plan gösteriliyor.` yazılır.
  - `src/app/masam/page.tsx`: `metadata = FIND_TABLE_METADATA`, `dynamic = "force-dynamic"`; yalnızca formu çizer, veritabanına dokunmaz.
  - `src/app/masam/[token]/page.tsx`: aynı `metadata` ve `dynamic`; `getPublicTableView(db, token)` `null` ise `notFound()`; içerik: etkinlik adı (`h1`), tarih, tek masa `Masanız: B1`, çok masa `Masalarınız: B1 (2 kişi), B2 (1 kişi)`, `<PublicPlan>`, bağlantı `Başka bir kodla ara` (`/masam`). Sayfada ad, kod, PNR **gösterilmez**.
  - `src/app/masam/limited/route.ts`: `GET` → `tooManyRequestsResponse(parseRetryAfter(new URL(request.url).searchParams.get("r")))` (429 + `Retry-After` + `Cache-Control: no-store`).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// device.test.ts
it.each([
  [{ webgl: true }, true],
  [{ webgl: true, deviceMemory: 8, hardwareConcurrency: 8 }, true],
  [{ webgl: false, deviceMemory: 8 }, false],
  [{ webgl: true, deviceMemory: 2 }, false],
  [{ webgl: true, hardwareConcurrency: 2 }, false],
  [{ webgl: true, saveData: true }, false],
  [{ webgl: true, reducedMotion: true }, false],
] as const)("canOffer3d(%o) = %s", (hints, expected) => expect(canOffer3d(hints)).toBe(expected));

// submit.test.ts (DB; sahte sınırlayıcılar; trustedHeader "x-real-ip")
const h = (ip: string) => new Headers({ "x-real-ip": ip, "x-forwarded-for": "198.51.100.9" });
it("doğru bilgi → found", /* outcome { kind: "found", token }; verifyFindTableToken(token).kind "order" */);
it.each([[pnr, "Kaya"], ["ZZZZZZZZ", "Yılmaz"], ["", ""], [undefined, null], [pnr, ""]])("eşleşmeyen girdi (%s, %s) → mismatch", /* hepsi { kind: "mismatch" } */);
it("hız sınırı → limited ve Retry-After süresi", /* ip sınırlayıcı reddeder (retryAfterSeconds 120) → { kind: "limited", retryAfterSeconds: 120 } */);
it("sayaç anahtarı yalnızca güvenilir başlıktaki IP'dir", /* ip.check casusu "203.0.113.7" ile çağrılır; x-forwarded-for değeri kullanılmaz */);
it("boş girdi de IP sayacına yazılır", /* code "" → ip.check bir kez çağrılır */);
it("aşırı uzun girdi kırpılır, hata vermez", /* code "A".repeat(5000) → mismatch */);
it("mesaj sabiti", () => expect(FIND_TABLE_MISMATCH).toBe("Kod ya da soyad hatalı"));

// limited-route.test.ts
it("429, Retry-After ve no-store döner", async () => {
  const res = GET(new Request("http://localhost/masam/limited?r=120"));
  expect([res.status, res.headers.get("retry-after"), res.headers.get("cache-control")]).toEqual([429, "120", "no-store"]);
});
it("bozuk r değeri 60 sn sayılır", /* ?r=abc → "60" */);
it("sayfa üst verisi arama motoruna ve yönlendirene kapalıdır", () =>
  expect(FIND_TABLE_METADATA).toMatchObject({ robots: { index: false, follow: false }, referrer: "no-referrer" }));
```

- [ ] **Step 2:** `npx vitest run tests/features/find-table/submit.test.ts tests/features/find-table/device.test.ts tests/features/find-table/limited-route.test.ts` → FAIL; `submit.ts`, `device.ts`, `page-meta.ts`, `limited/route.ts` yaz → PASS.
- [ ] **Step 3:** `node_modules/next/dist/docs/` altında server action + `useActionState` + `redirect` ve `metadata` kılavuzlarını oku; `actions.ts`, bileşenler ve iki sayfayı yaz.
- [ ] **Step 4:** Tarayıcıda doğrula (şerit dev sunucusu, port `3082`, **oturumsuz** gizli pencere): `/masam` girişe yönlendirmeden açılır; yanlış soyad ve bilinmeyen kod aynı `Kod ya da soyad hatalı` mesajını verir; doğru bilgi `/masam/<belirteç>`'e götürür, plan 2B açılır ve kendi masaları vurguludur; `3B göster` 3B'yi açar; DevTools'ta `navigator.deviceMemory` 1 iken düğme çıkmaz; yanıt başlıklarında `Cache-Control` `no-store` içerir, sayfada `<meta name="robots" content="noindex, nofollow">` ve `<meta name="referrer" content="no-referrer">` vardır; 375 px genişlikte taşma yok; koyu ve açık temada form, hata metni, masa satırı ve plan vurgusunun kontrastı denetlenir (Global Constraints). Dev sunucusunda 5 denemeden sonra 6. deneme `/masam/limited`'e gider ve 429 döner (denemeden önce ve sonra `delete from public_rate_limits where scope like 'find_table_%'`).
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(find-table): herkese açık /masam sayfaları`

---

### Task 10: Uçtan uca doğrulama

**Files:**
- Create: `e2e/support/faz8.ts`, `e2e/support/faz8-seed.ts`, `e2e/ticket-checkin.spec.ts`, `e2e/masam.spec.ts`
- Modify: `e2e/offline-checkin.spec.ts` (tek senaryo ekleme)

**Interfaces:**
- Consumes: Task 1–9'un tamamı; `tests/helpers/door.ts` (`ticketedEvent`, `DEFAULT_BUYER`); mevcut E2E yardımcıları (salt içe aktarım): `test`, `expect`, `loginAs`, `adminUsername`, `adminPassword`, `EMPTY_STATE` (`e2e/support/fixtures.ts`), `withDb` (`e2e/support/db.ts`), `openConsoleTab(page, "Tarama" | "Ara" | "Geçmiş" | "Walk-in")`, `scanCode(page, code)`, `openDevice`, `signIn`, `openConsoleAndWarm`, `expectPending` (`e2e/support/offline.ts`), `E2E_DATABASE_URL` (`e2e/support/constants.ts`).
- Produces (`e2e/support/faz8.ts`):
  - `type DoorSeed = { eventId: string; eventName: string; pnr: string; buyerFirstName: string; buyerLastName: string; buyerEmail: string; tickets: { ticketId: string; qrPayload: string; tableLabel: string }[]; reservation: { bookingCode: string; guestName: string; lastName: string; tableLabel: string } }`
  - `seedDoorEvent(name: string): Promise<DoorSeed>` — `faz8-seed.ts` betiğini ayrı süreçte (`tsx`) çalıştırır ve yazdırdığı JSON'u döndürür. Betik, `playwright.config.ts`'in web sunucusuna verdiği ortamın **aynısıyla** (aynı `BETTER_AUTH_SECRET`/`QR_SIGNING_KEY`, `DATABASE_URL = E2E_DATABASE_URL`, `PAYMENT_PROVIDER=demo`) koşar; aksi halde QR ve `/masam` imzaları sunucuda doğrulanmaz. İçerik: `ticketedEvent()` (B1'de 2, B2'de 1 bilet) + aynı etkinlikte `casino` tahsisli `C1` masasında "Zeynep Kaya" adına rezervasyon. Faz 6 `e2e/orders.spec.ts` yeniden kullanılabilir bir sipariş tohumu bıraktıysa betik yerine o kullanılır.
  - `clearFindTableLimits(): Promise<void>` (`delete from public_rate_limits where scope like 'find_table_%'`); `ticketGates(eventId: string): Promise<(number | null)[]>`; `expireEvent(eventId: string): Promise<void>` (`starts_at = now() - interval '20 hours'`, `ends_at = now() - interval '13 hours'`).

- [ ] **Step 1:** `e2e/support/faz8.ts` ve tohum betiğini yaz; tek başına çalıştırıp JSON'un `tickets` alanında 3 öğe döndüğünü doğrula.
- [ ] **Step 2:** `e2e/ticket-checkin.spec.ts` (şerit E2E portu/veritabanı; yönetici oturumu):
  1. *PNR ile toplu ve tek tek giriş:* `/check-in/<eventId>` → `Kapı` seçicisinden `Kapı 2`; `Ara` sekmesi; arama kutusuna PNR küçük harfle ve tiresiz yazılır → `Sipariş · PNR XXXX-XXXX · Deniz Yılmaz` ve `Masa B1`, `Masa B1`, `Masa B2` satırları görünür; bir onay kutusu kaldırılır → `Seçilenleri içeri al (2)`; tıklamada `page.waitForRequest("**/api/check-in")` ile **tek** istek yakalanır: `postDataJSON().items` 2 öğe, `idempotencyKey` değerleri farklı, ikisinde `gate === 2`, ikisinde `ticketId` var; band `2 bilet içeri alındı`; kalan bilet `Giriş yap` ile girer; `Bilet girişi` kutusu `3`; `ticketGates(eventId)` → `[2, 2, 2]`.
  2. *Bilet QR'ı iki kez:* `Tarama` sekmesi, `scanCode(page, tickets[0].qrPayload)` → `Giriş yapıldı`, `Masa B1`; aynı kod yeniden → `Bu misafir zaten giriş yaptı`.
  3. *Rezervasyon kodu:* `Ara` sekmesine rezervasyon kodu → tek satır `Zeynep Kaya`, `Masa C1`; `Giriş yap` → `Giriş yapıldı`.
  4. *Kapı hatırlanır:* sayfa yenilenir → `Kapı` seçicisi `Kapı 2`.
- [ ] **Step 3:** `e2e/masam.spec.ts` (oturumsuz bağlam: `storageState: EMPTY_STATE`; dosya seri kipte, her testten önce `clearFindTableLimits()`):
  1. *Doğru PNR + soyad:* `/masam` açılır (URL `/login` değildir); kod ve `yilmaz` girilir → URL `/masam/<belirteç>`; sayfada etkinlik adı, `B1`, `B2` var; `page.content()` içinde `Deniz`, `deniz@example.com`, PNR (ham ve tireli), `Zeynep`, rezervasyon kodu **yok**; `meta[name="robots"]` `noindex` içerir; belge yanıtının `cache-control` başlığı `no-store` içerir; URL'de kod ya da soyad geçmez; `[aria-label$="(3B)"]` sayısı 0 (plan 2B açılır).
  2. *Tekdüze hata:* doğru kod + `Kaya` ve `ZZZZZZZZ` + `Yılmaz` → ikisinde de `Kod ya da soyad hatalı`, URL `/masam` kalır.
  3. *Rezervasyon kodu + soyad:* kod + `Kaya` → `Masanız: C1`; sayfada `Zeynep` yok.
  4. *Hız sınırı:* 5 hatalı deneme, 6. denemede doğru bilgi → `/masam/limited` yanıtı (`page.waitForResponse`) durum 429, `retry-after` başlığı dolu; `/masam/<belirteç>`'e ulaşılmaz.
  5. *Düşük donanım:* `addInitScript` ile `navigator.deviceMemory = 1` → sonuç sayfasında `3B göster` düğmesi yok, 2B plan görünür.
  6. *Mobil:* 375×812 görünümde form ve sonuç sayfasında `document.documentElement.scrollWidth <= clientWidth`.
  7. *Süre:* belirteç alındıktan sonra `expireEvent(eventId)` → aynı URL 404; aynı kod + soyadla arama `Kod ya da soyad hatalı`.
- [ ] **Step 4:** `e2e/offline-checkin.spec.ts`'e senaryo: *çevrimdışı okutulan bilet QR'ı bağlantı gelince tek giriş olarak eşitlenir* — konsol ısıtılır, ağ kesilir, bilet QR'ı okutulur → `Çevrimdışı — kuyruğa alındı`, bekleyen 1; ağ açılır → bekleyen 0; veritabanında o biletin `checked_in_at` dolu ve `check_in_events` içinde o bilet için **tek** satır.
- [ ] **Step 5:** Tam doğrulama (entegrasyon şeridi `f8`): `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e -- e2e/ticket-checkin.spec.ts e2e/masam.spec.ts e2e/offline-checkin.spec.ts` → hepsi yeşil; ardından `npm run test:e2e` (tüm E2E) yeşil. `git status` yalnızca bu planın dosyalarını gösterir; `docs/**`, `ilerleme.html`, `.superpowers/**` eklenmemiştir.
- [ ] **Step 6:** Commit: `test(e2e): bilet check-in ve masamı bul uçtan uca`

---

## Kapsam dışı

Kapıda bilet satışı ve bilet için walk-in; kapı tanımlama ekranı (kapı sayısı sabit 3); misafire ad/telefon gösterimi; `/check-in/[eventId]/plan` üzerinde bilet doluluk renkleri ve masa ayrıntısında bilet listesi (Karar 21); çevrimdışı PNR araması (Karar 11); `/masam` için çoklu dil, CAPTCHA, davetiye/e-bilet içine `/masam` bağlantısı koymak (Faz 6/7'nin dosyaları); `public/sw.js` değişikliği (kabuk yalnızca `/check-in` yollarını önbelleğe alır, `/masam` önbelleğe girmez); arşivde kapı dağılımı (Faz 9 `check_in_events.gate`'i okur); `features/ticketing/**`, `features/venue/**`, `src/proxy.ts`, `src/lib/rate-limit.ts` değişiklikleri.

## Self-review notları

- Spec kapsamı (sözleşme §1 Faz 8): kabul 1 → Task 3; kabul 2 → Task 4 (arama), Task 3 (toplu uç), Task 6–7 (tek istek), Task 10; kabul 3 → Task 3 (sunucu çözer), Task 6 (kuyruk), Task 10 Step 4; kabul 4 → Task 2 (kayıt), Task 7 (cihazda hatırlama); kabul 5 → Task 8–9, Task 10; kabul 6 → Task 8 (beyaz liste testleri), Task 10; kabul 7 → Task 8, Task 10. §2.4 → Task 1; §4.8 adlarının tamamı Task 2, 4, 5, 8'de birebir; §7 yük notu (3 kapı × 50) → Task 3 Step 3; §3.2 yetkileri → Task 3 ve Task 4 yetki testleri.
- Tür tutarlılığı: `CheckInSuccess` (Task 2) → Task 3, 6, 7; `DoorOrder` (Task 4) → Task 7; `EventStats.ticketsIssued/ticketsCheckedIn` (Task 5) → Task 7; `FindTableLimiters`, `FindTableRateLimitedError`, `PublicTableView` (Task 8) → Task 9; `useCheckIn(eventId, queue, gate)` ve `submitMany` (Task 6) → Task 7; `enqueue(eventId, target, meta?)` Task 6 içinde tutarlı.
- Review Focus 1 → Task 3 ("aynı anahtarla tekrar", "tekrar yayın üretmez", "eşzamanlı iki okutma", toplu tekrar) ve Task 6 (flusher aynı anahtar); 2 → Task 8 görünüm testleri; 3 → Task 8 `lookup.test.ts`, Task 9 `submit.test.ts`; 4 → Task 8 `rate-limit.test.ts`, Task 9 `submit.test.ts`, Task 10 senaryo 4; 5 → Task 2 (eski yanıt), Task 3 (rezervasyon QR'ı), Task 5 (mevcut alanlar), Task 6 (eski öğe ve eski biçimli yanıt).
- Dosya çakışması: dalga tablosunda hiçbir dosya aynı dalgada iki görevde yok; `read-service.ts` Task 4 (dalga 3) ve Task 5 (dalga 4), `internal.ts`/`service.ts` Task 2 (dalga 2) ve Task 3 (dalga 3), `schemas.ts` Task 2 ve Task 4 ayrı dalgalarda; `check-in-console.tsx` yalnızca Task 7'dedir (Task 6 `useCheckIn`'in yeni parametresine varsayılan verdiği için ona dokunmaz).
- Yer tutucu taraması: "TBD/sonra" yok; başka fazlardan gelen her ad sözleşmedeki imzayla Interfaces bloklarında yazılı; imza belirsiz olan üç yer (`createPendingHold` argümanları, `onFailure: "closed"` dönüşü, `getSalesTotals.checkedIn` kapsamı) "Sözleşme sorunları" 4, 7 ve 9'da, ilgili adımda "dur ve bildir" ya da "yalnızca kendi dosyanı uyarla" kuralıyla karşılandı.
