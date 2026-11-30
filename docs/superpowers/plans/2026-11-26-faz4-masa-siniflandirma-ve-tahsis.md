# Masa Kategorisi, Satılabilir Sandalye ve Tahsis (Faz 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Masaya satış kategorisi (Standart/Premium/VIP), satılabilir sandalye sayısı ve tahsis (`beklemede / casino / online satış / kapalı`) kazandırmak; Entertainment'a sınıflandırma ve satış kuralları ekranını, Casino'ya tahsis ekranını vermek; rezervasyon, walk-in ve içe aktarmayı yalnızca Casino'ya ayrılmış masalara bağlamak; rezervasyona kısa kod eklemek. İlk görev (T0), Faz 5–9'un paylaşılan dosyalara dokunmaması için tüm ortak kayıtları (yetki modülleri, menü, canlı olay türleri, herkese açık yol önekleri, boş şema dosyaları) tek seferde yapar.

**Architecture:** Bir masanın hangi doluluk modelinde olduğu tek sütundur (`event_tables.allocation`); iki bileşik yabancı anahtar bu sütuna bağlanır: etkin rezervasyon yalnızca `casino` masaya (üretilmiş `reservations.allocation_lock` sütunu üzerinden), sandalye yuvası yalnızca `online` masaya yazılabilir. Böylece "bir masa aynı anda iki modelde olamaz" kuralını servis değil veritabanı tutar. Servisler (`src/features/seating/`) yetki, kilit sırası (etkinlik `FOR SHARE` → masa satırları kimlik sırasıyla `FOR UPDATE`), Türkçe hata mesajı ve canlı olay yayınını ekler. Yuva sayısı (`table_seat_slots`) üç yazıcıdan (sınıflandırma, satış tahsisi, yerleşim kaydı) tek işlevle (`syncSeatSlots`) `effectiveSellable`'a eşitlenir. Casino tahsisi yerleşim kilidine yeni bir taahhüt kaynağı olarak eklenir.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM 0.45 + drizzle-kit 0.31, Better Auth, Zod 4, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (bağlayıcı; §0, §1 "Faz 4", §2.1, §2.6, §3, §4.1, §4.6, §4.7, §5, §6, §7, §8) ve `docs/merit-yeniden-yapilandirma-raporu.md` §1.1, §4.3, §4.5, §6.1–6.3. Mekanizma: `docs/superpowers/plans/2026-11-26-faz2-3-paralel-yurutme.md` ("Yalıtım tarifi", "Migration numaralama").

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Faz dalı `faz4/main` (`main`'den), görev dalları `faz4/t<N>-<kısa-ad>`. Şerit `f4`: `TEST_DB_NAME=eventflow_test_f4`, geliştirme veritabanı `eventflow_dev_f4`, dev portu 3040, `E2E_DB_NAME=eventflow_e2e_f4`, `E2E_PORT`/`E2E_PROD_PORT` = 3400/3401 (alt şeritler `f4-a`: 3041, 3402/3403; `f4-b`: 3042, 3404/3405; veritabanı adlarına `_a`/`_b` eklenir). Ortak `eventflow_test` veritabanında test **koşulmaz**.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa/eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Arayüz metni, hata mesajı, test adı ve kod yorumu Türkçedir; tanımlayıcılar İngilizcedir. Saat dilimi her yerde `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`); `Europe/Istanbul` yazılmaz. Sınıf birleştirme yalnızca `cn()` (`src/lib/utils.ts`) ile yapılır.
- Yetki yalnızca `can/authorize` (`src/features/auth/policy.ts`); `actor.role ===` karşılaştırması yazılmaz. Sunucu eylemleri `defineAction` (`src/lib/action.ts`; `tests/lint/actions-use-define-action.test.ts` bunu sınar); iş kuralı hatası `DomainError`.
- Tahsis ya da yuva yazan her işlem önce etkinliği `lockEvent` (`src/features/reservations/internal.ts`, `FOR SHARE`) ile kilitler, sonra masa satırlarını **kimlik artan sırayla** `FOR UPDATE` kilitler. Bu sıra bozulmaz (kilitlenme önleme).
- Migration: bu fazın **tek** migration'ı `drizzle/0018_faz4_masa_satis_tahsis.sql`'dir ve yalnızca Task 1'e aittir (`npm run db:generate -- --name faz4_masa_satis_tahsis`). Başka hiçbir görev `drizzle/` klasörüne dokunmaz; ihtiyaç doğarsa görev durur ve entegratöre bildirir. `drizzle/README.md` Kural 1–4 geçerlidir: `ADD VALUE` ile eklenen değerler (`ticketing`, `finance`, `archive`, `casino_tables_released`) hiçbir SQL'de sabit olarak geçmez; yeni durum/kategori alanları enum değil `text` + `CHECK`'tir.
- Dosya sahipliği sözleşme §6.1 "Faz 4" satırıdır. Dokunulmayanlar: `web/package.json`, `package-lock.json`, `next.config.ts`, `src/lib/csp.ts`, `src/features/notifications/**`, `invitations/**`, `customers/**`, `reservations/qr-token.ts`, `src/domain/planning-stage.ts`, `src/features/venue/components/**`, `venue/editor/**`, `planning/{allowed,notify,view-model,schemas,queries}.ts`, `import/reservation-rows.ts`, `check-in/**` (`walk-in-service.ts` ve `action-defs.ts` dışında). Listede olmayan bir dosya gerekiyorsa görev durur.
- Paylaşılan test yardımcıları: `tests/helpers/factories.ts`'te **yalnızca** `createTable` varsayılanı değişir (Task 1); `actors.ts`, `db.ts` değişmez. Bu fazın yardımcıları `tests/helpers/seating.ts` dosyasındadır.
- Bildirim satırı işlem içinde `insertNotification` ile yazılır, işlem bittikten sonra eylem içinde `publishNotifications` ile yayılır. Canlı olaylar `publish(tx, …)` ile işlem içinde yayılır (commit'te teslim edilir).
- Yeni arayüz mevcut `src/components/ui` bileşenleriyle kurulur; yeni bağımlılık eklenmez. Her yeni ekran **koyu ve açık temada** (kök öğede `dark` sınıfı varken ve yokken) gözle denetlenir: metin kontrastı en az 4,5:1, simge/kenarlık en az 3:1; bilgi yalnızca renkle verilmez (rozetlerde etiket metni her zaman görünür). 375 px genişlikte sayfa yatay taşmaz.
- Commit: `git add -A` **kullanılmaz**; dosyalar tek tek eklenir. `docs/**`, `ilerleme.html`, `.superpowers/**` hiçbir commit'e girmez. Her commit mesajı şu satırla biter: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil. **Mevcut E2E'ler Task 1'den Task 9'a kadar kırmızıdır** (arayüzden yaratılan masa `pending` doğar, tahsis ekranı Task 9'da gelir); bu beklenen durumdur ve `faz4/main` Task 10 bitmeden `main`'e birleşmez. Task 0 da tek başına `main`'e birleşmez (bkz. Sözleşme sorunları 1).
- Bir görev, üretici görev birleşmeden başlarsa imzayı `// SÖZLEŞME: TaskN` yorumlu geçici bildirimle karşılar; geçici bildirim commit'te kalmaz.

## Kararlar

Sözleşmenin Faz 4 için açık bıraktığı noktalar:

1. Karar: toplu tahsis işlemleri (`allocateToCasino`, `releaseFromCasino`, `setSaleAllocation`) atomiktir; kaynak durumu uymayan ya da etkin rezervasyonu olan tek bir masa tüm isteği `conflict` ile reddeder, mesaj masa etiketlerini listeler — yerleşim kaydındaki "Hiçbir değişiklik kaydedilmedi" alışkanlığıyla aynı; yarım uygulanmış seçim kullanıcıyı yanıltır — yanlışsa: "uygun olanları uygula" isteği gelirse üç işlevde süzme + atlananlar listesi eklenir (`allocation-service.ts`, iki ekranın toast metni).
2. Karar: toplu işlem tek canlı olay yayar (`id`'siz); yalnızca tek masa değiştiyse olay masa kimliğini taşır — 500 masalık seçimde 500 `NOTIFY` yerine 1; istemci zaten anahtarları geçersiz kılıp yeniden çeker — yanlışsa: masa bazında ince güncelleme isteyen bir istemci (Faz 7 değil; o sorgulama kullanır) çıkarsa döngüyle yayın eklenir.
3. Karar: `saveSaleSettings`, online satışta loca varken `locaOnline`'ı kapatmayı reddeder ("Online satıştaki localar var: … Önce bu locaları satıştan çıkarın."); etkinlik satırını `FOR UPDATE` kilitler — aksi halde ayar ile masa durumu çelişir ve Faz 6 "loca online" kuralını iki yerden okumak zorunda kalır — yanlışsa: ayar kapatılırken locaların otomatik `pending`'e çekilmesi istenir (tek işlev).
4. Karar: sınıflandırma ve satış ayarı, tahsis gibi aşamaya bağlı değildir; yalnızca tamamlanmış/iptal etkinlikte reddedilir — sözleşme §8.5 tahsis için bunu söyler, sınıflandırma için susar; aynı kural tek zihinsel model verir — yanlışsa: `classification-service.ts`'e aşama kapısı (tek dosya).
5. Karar: `getSeatingOverview` yetkisi "`ticketing:view` **ya da** `reservations:view`"dir — aynı okuma modelini iki ekran (Entertainment, Casino) kullanır; Casino'nun `ticketing` izni yoktur — yanlışsa: Casino satış kurallarını (tutma süresi vb.) görmemeli denirse Casino için ayrı, ayarsız bir görünüm türü eklenir.
6. Karar: para birimi Faz 4 formunda düzenlenmez (`event_sale_settings.currency` varsayılan `TRY` kalır) — sözleşmenin teslimat listesinde yok — yanlışsa: `saleSettingsSchema`'ya bir alan ve forma bir seçim kutusu eklenir.
7. Karar: `0018` geri doldurma içermez; `reservations.booking_code not null` ve yeni yabancı anahtar boş `reservations` tablosu varsayar — rapor §1.1 "taşıma yok, boş veritabanı"; test/E2E veritabanları boş kurulur — yanlışsa: rezervasyon içeren bir geliştirme veritabanında migration bütünüyle geri alınır (yarım uygulanmaz); o veritabanı `npm run db:reset` ile sıfırlanır.
8. Karar: `createReservation`, `reservations_booking_code_uq` çakışmasında eklemeyi kayıt noktasıyla en çok 3 kez yeniden dener — 32⁶ ≈ 1,07 milyar kod; 100 bin rezervasyonda birkaç çakışma beklenir ve çakışma kullanıcıya "Kayıt zaten mevcut" olarak çıkardı — yanlışsa: gereksiz 10 satır.
9. Karar: yerleşim kilidinin sunucu mesajı "Satış başladı; rezervasyonlu ya da Casino'ya ayrılmış masalar değiştirilemez: …. Hiçbir değişiklik kaydedilmedi." olur — rezervasyonsuz Casino masası için "(rezervasyonlu)" yanlış bilgi verir — yanlışsa: yalnızca metin ve bir test değişir (Faz 6 bilet kaynağını eklerken metni yeniden yazacak).
10. Karar: bölüm çubuğu (`EventSectionNav`) görünür bölüm sayısı 2'den azsa çizilmez — F&B/Casino kullanıcısı tek öğeli çubuk görmesin — yanlışsa: bileşende bir koşul kalkar.
11. Karar: bu fazın E2E'si için `createManager`/`openSession` yardımcıları `e2e/planning-stages.spec.ts`'ten `e2e/support/departments.ts`'e taşınır — sözleşme `e2e/support/**`'u Faz 4'ten sonra donduruyor; sonraki beş faz aynı yardımcılara ihtiyaç duyacak — yanlışsa: fazlar kendi `e2e/support/<faz>.ts` dosyasında yineler.

## Sözleşme sorunları

Sessizce sapılmadı; en yakın okuma uygulandı, entegratörün bilmesi gerekenler:

1. **T0/T1 dosya sahipliği çelişkisi.** §0.2 ve §3.1 `src/db/schema/index.ts` ile `permissionModule`'ü (`people.ts`) T0'a verir; §2.1 ve §6.2 aynı dosyaları T1'e verir. `MODULES` genişleyip `permissionModule` genişlemezse `typecheck` düşer (`PermissionRow.module` → `user_permissions.module`). Uygulanan okuma: T0 `people.ts` enum dizisini ve `index.ts`'i **TypeScript'te** değiştirir, migration'ı T1 üretir. Sonuç: T0 ile T1 arasında şema dosyası veritabanının önündedir; T0 testleri yeni modüllerle izin satırı **yazmaz**, T0 tek başına `main`'e birleşmez.
2. **§0.2, T0 listesine §4.7'yi (bildirim türü) koyuyor**, oysa `casino_tables_released` bir enum değeridir (`system.ts`, §6.2'de T1). Task 1'e alındı.
3. **`least(sellable_seats, v.capacity)` (§4.1) `null`'ı bozar.** PostgreSQL `LEAST` `NULL` bağımsız değişkeni yok sayar; ifade `null` olan satılabilir sayıyı kapasiteye çevirir ve "`null` = kapasitenin tamamı" (§2.1, kabul 1) kuralı ilk yerleşim kaydında kaybolur (sonradan kapasite artınca satılabilir eski değerde kalır). Uygulanan okuma: `null` ise `null` kalır, değilse `least(…)`. Task 6 testle sabitler.
4. **`online`'dan çıkışta yuvaları silen adlı bir işlev yok.** `syncSeatSlots` yalnızca `online` masaları eşitler; yabancı anahtar yuvası olan masanın `allocation`'ını değiştirtmez, yani yuvalar tahsis değişmeden **önce** silinmelidir. Faz 6'nın dokunabildiği tek dosya `slots.ts` olduğu için silme oraya, `removeSeatSlots(tx, eventId, tableIds)` adıyla kondu (sözleşmede olmayan tek yeni dışa aktarım). Faz 6 planı bu adı bilmelidir.
5. **§8.13'ün sahibi yok.** "Satış başladıktan sonra etkin bileti olan masanın kategorisi değiştirilemez" kuralı `classification-service.ts`'te (Faz 4'ün dosyası) uygulanmalı, bilet ise Faz 6'da doğuyor ve Faz 6 bu dosyaya dokunamıyor. Faz 4 denetimi `loadCommitments` üzerinden yazar (`ticket` nedeni taşıyan masa); Faz 6 `ticketCommitments` kaynağını eklediği an kural kendiliğinden devreye girer. Faz 6 planı bu fazdaki testi kendi verisiyle yinelemelidir.
6. **Kapsam dışı dosyalarda eskiyen metinler.** `src/features/venue/components/venue-editor.tsx` ("taahhütlü (rezervasyonlu) masalar kilitli") ve `src/features/planning/view-model.ts` (satış açma onayı) Casino tahsisini anmıyor; iki dosya da Faz 4 listesinde değil, değiştirilmedi. Ayrı küçük bir düzeltme gerekir.
7. **`PlanTable.allocation`/`category` herkese açık plana sızabilir.** §4.8 `/masam` planını "`getFloorPlan` çıktısından `group` çıkarılarak" tarif ediyor; Faz 4'ten sonra aynı çıktı tahsis ve kategori de taşır, §7.1 ise tahsis türünün sızmasını yasaklar. Faz 8 planı bu iki alanı da çıkarmalıdır.
8. **§8.3 yedek planı Task 5'i büyütür.** drizzle-kit üretilmiş sütunlu yabancı anahtarı üretemezse (Task 1 Step 6) görev durur; yedek (düz `allocation_lock` + `CHECK`) seçilirse sütunu `createReservation`, `changeReservationStatus`, `markNoShows` ve check-in yazıcısı (`check-in/internal.ts`, Faz 4 listesinde değil) elle yönetmek zorunda kalır. Karar entegratöründür.

## Review Focus

1. **Tahsis ile etkin rezervasyonun ayrışması**: `casino` olmayan masaya rezervasyon, rezervasyonlu masanın serbest bırakılması, eşzamanlı "rezervasyon yap" ∥ "serbest bırak", masası serbest bırakılmış iptal rezervasyonun yeniden etkinleştirilmesi. (Task 1 DB testleri; Task 4 eşzamanlılık testi; Task 5 yeniden etkinleştirme ve FK çevirisi testleri)
2. **Yuva sayısının `effectiveSellable`'dan sapması**: üç yazıcı (sınıflandırma, satış tahsisi, yerleşim kaydı) ve eşzamanlı iki eşitleme. (Task 2 idempotentlik + eşzamanlılık; Task 3; Task 4; Task 6)
3. **`null` satılabilir sayının kapasiteye dönüşmesi ve kapasite düşünce `CHECK` ihlali**: yerleşim kaydı `23514`'ü "Masa bilgileri geçersiz" diye gösterir. (Task 6 `sellable-sync.test.ts`)
4. **Elle hazırlanmış istekle yetki ve kural aşımı**: Casino'nun sınıflandırması/satışa açması, Entertainment'ın Casino'ya ayırması, `setSaleAllocation`'ın `casino` masaya dokunması, `locaOnline` kapalıyken locanın açılması. Düğmenin gizlenmesi yetmez. (Task 3, Task 4 servis testleri)
5. **Fabrika varsayılanının gerçeği gizlemesi**: `createTable` `casino` üretir, şema `pending`; testler yeşilken arayüzden yaratılan masa rezervasyon alamaz, ve `on_sale` aşamasında her fabrika masası Casino taahhüdüyle donar. (Task 1 şema varsayılanı testi; Task 5 açıkça `pending` masayla servis testleri; Task 6 kilit testleri açık tahsisle; Task 9 mevcut E2E'ler gerçek arayüz akışıyla)

---

## Yürütme sırası

```
T0 ─> T1 ─┬─> T2 ─> T3 ─> T4 ─┬─> T7 ─> T8 ─┐
          │      └──────> T6 ─┤             ├─> T10
          └─> T5 ─────────────┴─> T9 ───────┘
```

| Dalga | Görevler | Şerit | Önkoşul |
| --- | --- | --- | --- |
| 1 | T0 → T1 | f4 | `faz4/main` açılmış |
| 2 | T2 → T3 → T4 ‖ T5 | f4-a ‖ f4-b | T1 `faz4/main`'de |
| 3 | T7 → T8 ‖ T6 → T9 | f4-a ‖ f4-b | T4 ve T5 birleşmiş (T6 için T2, T9 için T7 yeter) |
| 4 | T10 | f4 | hepsi birleşmiş |

`src/features/seating/action-defs.ts` ve `actions.ts` T2'de doğar; T3, T4, T7 sırayla ekler (aynı şerit). `tests/helpers/seating.ts` T1'de doğar, T2 bir işlev ekler. Bunların dışında bir dosya bir dalgada tek görevde görünür.

---

### Task 0: Paylaşılan kayıtlar (T0)

**Files:**
- Create: `src/features/finance/ready.ts`, `src/features/ticketing/ready.ts`, `src/features/archive/ready.ts`, `src/db/schema/finance.ts`, `src/db/schema/ticketing.ts`, `src/db/schema/archive.ts`, `tests/features/auth/nav-ready.test.ts`
- Modify: `src/features/auth/policy.ts`, `src/features/auth/departments.ts`, `src/features/auth/nav.ts`, `src/components/layout/nav-icons.tsx`, `src/features/dashboard/modules.ts`, `src/features/users/schemas.ts`, `src/features/users/form-model.ts`, `src/db/schema/people.ts` (yalnızca `permissionModule` dizisi), `src/db/schema/index.ts`, `src/features/realtime/events.ts`, `keys.ts`, `access.ts`, `src/proxy.ts`
- Test (Modify): `tests/features/auth/{policy,departments,nav}.test.ts`, `tests/features/users/{form-model,memberships}.test.ts`, `tests/features/dashboard/modules.test.ts`, `tests/features/realtime/{keys,stream}.test.ts`, `tests/proxy.test.ts`

**Interfaces:**
- Consumes: yok (mevcut kod).
- Produces:
  - `MODULES` sonuna `"ticketing", "finance", "archive"` (bu sırayla); `PERMISSION_MODULES` sonuna aynı üçü; `permissionModule` enum dizisine aynı üçü (yalnızca TypeScript; migration Task 1).
  - `CEILING.entertainment` += `ticketing`, `finance`, `archive`: her biri `["view","create","edit","delete"]`. `fnb` ve `casino` değişmez.
  - `MODULE_LABELS` += `ticketing: "Bilet ve Satış"`, `finance: "Finans"`, `archive: "Arşiv ve Raporlar"`.
  - `export const FINANCE_READY = false` (`finance/ready.ts`), `TICKETING_READY = false`, `ARCHIVE_READY = false`.
  - `src/db/schema/{finance,ticketing,archive}.ts`: `export {};` — `index.ts`'e üç `export *` satırı eklenir.
  - `NavIconName` += `"archive" | "music"` (lucide `Archive`, `Music`); `NavItem` += `ready?: boolean`; `NAV_ITEMS`'ta `/templates` satırından sonra, bu sırayla: `{ href: "/archive", label: "Arşiv", module: "archive", group: "entertainment", icon: "archive", ready: ARCHIVE_READY }`, `/artists` "Sanatçılar" (`music`), `/reports` "Raporlar" (`bar-chart`); `visibleNavItems` `ready === false` öğeyi göstermez.
  - Başlatıcı (`dashboard/modules.ts`) Entertainment açıklaması: `"Etkinlik, masa sınıflandırma, satış, finans ve arşiv"`.
  - `REALTIME_EVENT_TYPES` sonuna `"allocation.changed", "seats.changed", "order.paid", "sales.changed"`; dördü de `realtimeEventSchema`'da etkinlik kapsamlı (`{ type, eventId, id?, at }`).
  - `realtimeKeys.seats(eventId) = ["events", eventId, "seats"]`, `orders(eventId) = ["events", eventId, "orders"]`, `sales(eventId) = ["events", eventId, "sales"]`; `keysToInvalidate`: `allocation.changed` → `[tables, reservations, seats]`, `seats.changed` → `[seats, tables]`, `order.paid` → `[orders, stats, seats]`, `sales.changed` → `[sales, event]`.
  - `authorizeStream` koşulu: `check_in:view || reservations:view || ticketing:view || venues:view`.
  - `PUBLIC_PREFIXES` += `"/api/sales"`, `"/masam"`.

- [ ] **Step 1: Başarısız testleri yaz / güncelle**

```ts
// policy.test.ts
it("yeni modüller sıranın sonundadır", () => expect(MODULES.slice(-3)).toEqual(["ticketing", "finance", "archive"]));
it.each(["ticketing", "finance", "archive"] as const)("%s: Entertainment yöneticisi dört fiili de alır, asistan silemez", (m) => {
  for (const v of VERBS) expect(can(managerActor("entertainment"), m, v)).toBe(true);
  expect(can(assistantActor("entertainment"), m, "edit")).toBe(true);
  expect(can(assistantActor("entertainment"), m, "delete")).toBe(false);
});
it.each(["fnb", "casino"] as const)("%s yöneticisi yeni modüllerin hiçbirini göremez", (d) => {
  for (const m of ["ticketing", "finance", "archive"] as const) expect(can(managerActor(d), m, "view")).toBe(false);
});
it("Entertainment kullanıcısı yalnızca izin satırındaki bayrağı alır", () => {
  const a = memberActor("entertainment", { ticketing: "v---" });
  expect([can(a, "ticketing", "view"), can(a, "ticketing", "edit"), can(a, "finance", "view")]).toEqual([true, false, false]);
});

// departments.test.ts — matris testine entertainment için üç satır eklenir; fnb/casino satırları değişmez.
// memberships.test.ts:128 — PERMISSION_MODULES beklenen dizinin sonuna "ticketing","finance","archive".
// form-model.test.ts
it("Entertainment kullanıcısı için izin tablosu yeni modülleri etiketleriyle içerir", () => {
  const grid = permissionGrid([{ department: "entertainment", level: "member" }]);
  expect(grid.slice(-3).map((r) => [r.module, r.label])).toEqual([
    ["ticketing", "Bilet ve Satış"], ["finance", "Finans"], ["archive", "Arşiv ve Raporlar"]]);
});

// nav.test.ts — sıra testine /templates'ten sonra üç satır eklenir, ayrıca:
it("arşiv öğeleri hazır bayrağına bağlıdır ve bayrak kapalıyken kimseye görünmez", () => {
  const items = NAV_ITEMS.filter((i) => i.module === "archive");
  expect(items.map((i) => [i.href, i.label, i.icon, i.ready])).toEqual([
    ["/archive", "Arşiv", "archive", false], ["/artists", "Sanatçılar", "music", false], ["/reports", "Raporlar", "bar-chart", false]]);
  expect(hrefs(adminActor())).not.toContain("/archive");
});
// nav-ready.test.ts — vi.mock("@/features/archive/ready", () => ({ ARCHIVE_READY: true }))
it("bayrak açıkken Entertainment yöneticisi üç öğeyi görür, F&B yöneticisi görmez", () => {
  expect(hrefs(managerActor("entertainment"))).toEqual(expect.arrayContaining(["/archive", "/artists", "/reports"]));
  expect(hrefs(managerActor("fnb"))).not.toContain("/archive");
});

// dashboard/modules.test.ts
it("Entertainment kartının açıklaması yeni kapsamı anlatır", /* description === "Etkinlik, masa sınıflandırma, satış, finans ve arşiv" */);

// realtime/keys.test.ts
it("yeni olay türleri sözleşmedeki anahtarları geçersiz kılar", () => {
  const k = realtimeKeys;
  expect(keysToInvalidate({ type: "allocation.changed", eventId, at }, eventId)).toEqual([k.tables(eventId), k.reservations(eventId), k.seats(eventId)]);
  expect(keysToInvalidate({ type: "seats.changed", eventId, at }, eventId)).toEqual([k.seats(eventId), k.tables(eventId)]);
  expect(keysToInvalidate({ type: "order.paid", eventId, at }, eventId)).toEqual([k.orders(eventId), k.stats(eventId), k.seats(eventId)]);
  expect(keysToInvalidate({ type: "sales.changed", eventId, at }, eventId)).toEqual([k.sales(eventId), k.event(eventId)]);
});
it("yeni olaylar kodlanır; etkinliksiz yük reddedilir", /* encodeRealtimeEvent({ type: "seats.changed", eventId }) çözülür;
  { type: "sales.changed" } (eventId yok) → RealtimePayloadError */);

// realtime/stream.test.ts — mevcut 403 testi korunur, ayrıca:
it("ticketing:view ya da venues:view izni olan kullanıcı akışa bağlanır", /* memberActor("entertainment", { ticketing: "v---" }) → 200;
  memberActor("fnb", { venues: "v---" }) → 200 */);

// proxy.test.ts
it.each(["/api/sales/v1/events", "/masam", "/masam/abc"])("%s çerezsiz erişilebilir", /* 200, location yok */);
it("/masamx korunur", () => expect(proxy(request("/masamx")).status).toBe(307));
```

- [ ] **Step 2:** `npx vitest run tests/features/auth tests/features/users/form-model.test.ts tests/features/users/memberships.test.ts tests/features/dashboard tests/features/realtime/keys.test.ts tests/features/realtime/stream.test.ts tests/proxy.test.ts` → FAIL.
- [ ] **Step 3:** Interfaces bloğundaki kayıtları yaz → aynı komut PASS. `Record<Module, …>` / `Record<NavIconName, …>` türündeki tüm eşlemeler `typecheck` ile bulunur ve tamamlanır (yeni eşleme uydurulmaz; yalnızca derleyicinin istediği yerler).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Bu görevde veritabanına yeni modülle izin satırı yazan test **eklenmez** (enum değerleri veritabanına Task 1'de girer).
- [ ] **Step 5:** Commit: `feat(core): faz 4–9 paylaşılan kayıtları (modüller, menü, canlı olaylar, açık yollar)`

---

### Task 1: Şema, sözlükler ve `0018` migration'ı (T1)

**Files:**
- Create: `src/domain/seating.ts`, `src/lib/short-code.ts`, `src/db/schema/seating.ts`, `tests/helpers/seating.ts`, `tests/domain/seating.test.ts`, `tests/lib/short-code.test.ts`, `tests/db/seating-schema.test.ts`
- Modify: `src/db/schema/events.ts`, `src/db/schema/reservations.ts`, `src/db/schema/system.ts`, `src/db/schema/index.ts` (`export * from "./seating";`), `tests/helpers/factories.ts` (yalnızca `createTable`)
- Modify (kırmızıya dönen mevcut testler): `tests/features/venue/{actions,capacity-guard,layout,layout-lock-save,templates}.test.ts`
- Create (üretilir): `drizzle/0018_faz4_masa_satis_tahsis.sql`, `drizzle/meta/0018_snapshot.json`; Modify: `drizzle/meta/_journal.json`

**Interfaces:**
- Consumes: Task 0 `permissionModule` dizisi (migration bu üç değeri de üretir); `pk`, `tstz`, `timestamps`, `createdOnly`, `currency` (`src/db/schema/columns.ts`); `ACTIVE_RESERVATION_STATUSES` (`src/domain/reservation-status.ts`).
- Produces (`src/domain/seating.ts`, saf):
  - `SALE_CATEGORIES = ["standard","premium","vip"] as const`, `type SaleCategory`, `SALE_CATEGORY_LABELS: Record<SaleCategory, string>` (`Standart`, `Premium`, `VIP`)
  - `TABLE_ALLOCATIONS = ["pending","casino","online","closed"] as const`, `type TableAllocation`, `ALLOCATION_LABELS: Record<TableAllocation, string>` (`Beklemede`, `Casino`, `Online satış`, `Kapalı`)
  - `effectiveSellable(t: { capacity: number; sellableSeats: number | null }): number`
- Produces (`src/lib/short-code.ts`, saf; yalnızca `node:crypto`):
  - `CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"`, `randomCode(length: number): string` (`crypto.randomInt`), `randomBookingCode(): string` (`"R"` + 6 karakter), `normalizeCode(input: string): string` (boşluk ve tire atılır, büyük harfe çevrilir; alfabe dışı karakter kalırsa `""`).
- Produces (şema; adlar ve kısıtlar sözleşme §2.1 ile **birebir**):
  - `eventTables.saleCategory` (`sale_category text not null default 'standard'`, `CHECK event_tables_sale_category_valid`), `eventTables.sellableSeats` (`sellable_seats integer null`, `CHECK event_tables_sellable_within_capacity`: `sellable_seats IS NULL OR (sellable_seats >= 1 AND sellable_seats <= capacity)`), `eventTables.allocation` (`text not null default 'pending'`, `CHECK event_tables_allocation_valid`); `unique event_tables_event_id_id_allocation_uq (event_id, id, allocation)`. Sütun türleri `.$type<SaleCategory>()` / `.$type<TableAllocation>()` ile daraltılır.
  - `reservations.bookingCode` (`booking_code text not null`, `unique reservations_booking_code_uq`, `$defaultFn(() => randomBookingCode())`, **göreli** içe aktarım `../../lib/short-code`); `reservations.allocationLock` (`allocation_lock text GENERATED ALWAYS AS (CASE WHEN status IN ('pending', 'confirmed', 'checked_in') THEN 'casino' END) STORED`; liste mevcut `ACTIVE_STATUS_LIST`'ten); FK `reservations_casino_table_fk (event_id, table_id, allocation_lock) → event_tables (event_id, id, allocation)`, `ON DELETE RESTRICT`.
  - `eventSaleSettings` (`event_sale_settings`), `eventSeatPrices` (`event_seat_prices`, PK `(event_id, category)`), `tableSeatSlots` (`table_seat_slots`) — sütun, varsayılan, `CHECK`, FK ve indeks adları §2.1 tablolarındaki gibi (`event_sale_settings_hold_minutes_range`, `…_max_seats_range`, `…_window_valid`; `event_seat_prices_category_valid`, `…_final_positive`, `…_recommended_non_negative`, `…_coefficient_positive`; `table_seat_slots_allocation_online`, `…_seat_no_positive`, `table_seat_slots_online_table_fk … ON DELETE CASCADE`, `table_seat_slots_table_seat_uq`, `table_seat_slots_table_id_id_uq`, `table_seat_slots_event_table_idx`).
  - `notificationType` sonuna `casino_tables_released`.
- Produces (test yardımcıları):
  - `createTable` varsayılanı `allocation: "casino"` olur (tek satır; geçersiz kılınabilir).
  - `tests/helpers/seating.ts`: `setAllocation(ex, tableIds: string[], allocation: TableAllocation): Promise<void>` (doğrudan güncelleme; yuva yaratmaz/silmez), `setFinalPrices(ex, eventId: string, prices: Partial<Record<SaleCategory, string>>): Promise<void>` (upsert), `setSaleSettings(ex, eventId: string, patch: Partial<SaleSettings>): Promise<void>` (upsert; `SaleSettings` türü Task 2'de doğar — burada `// SÖZLEŞME: Task2` ile aynı alanlar yerel tür olarak yazılır, Task 2 gerçek içe aktarmayla değiştirir).

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// tests/domain/seating.test.ts
it("sözlükler ve etiketler sabittir", () => {
  expect(SALE_CATEGORIES).toEqual(["standard", "premium", "vip"]);
  expect(SALE_CATEGORY_LABELS).toEqual({ standard: "Standart", premium: "Premium", vip: "VIP" });
  expect(TABLE_ALLOCATIONS).toEqual(["pending", "casino", "online", "closed"]);
  expect(ALLOCATION_LABELS).toEqual({ pending: "Beklemede", casino: "Casino", online: "Online satış", closed: "Kapalı" });
});
it.each([[8, null, 8], [8, 5, 5], [8, 8, 8]] as const)("effectiveSellable(%i, %s) = %i", (capacity, sellableSeats, n) =>
  expect(effectiveSellable({ capacity, sellableSeats })).toBe(n));

// tests/lib/short-code.test.ts
it("alfabe karışan karakterleri içermez", () => expect(CODE_ALPHABET).toBe("23456789ABCDEFGHJKLMNPQRSTUVWXYZ"));
it("randomCode istenen uzunlukta ve alfabeden üretir", () => {
  const codes = Array.from({ length: 200 }, () => randomCode(8));
  for (const c of codes) expect(c).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
  expect(new Set(codes).size).toBe(200);
});
it("rezervasyon kodu R ile başlar ve 7 karakterdir", () => expect(randomBookingCode()).toMatch(/^R[2-9A-HJ-NP-Z]{6}$/));
it.each([[" r7k-2m9 q ", "R7K2M9Q"], ["R7K2M9Q", "R7K2M9Q"], ["RO7K2M9", ""], ["R17K2M9", ""], ["", ""]])(
  "normalizeCode(%j) = %j", (input, out) => expect(normalizeCode(input)).toBe(out));
```

- [ ] **Step 2:** `npx vitest run tests/domain/seating.test.ts tests/lib/short-code.test.ts` → FAIL; iki modülü yaz → PASS.
- [ ] **Step 3: Başarısız şema testini yaz** (`tests/db/seating-schema.test.ts`; `tests/db/constraints.test.ts` düzeni: `inRollback` + kayıt noktasında SQLSTATE bekleyen yerel `expectPgError`; kısıt adı `pgConstraintOf` ile doğrulanır)

```ts
it("masa varsayılanları: standard, satılabilir null, pending", /* doğrudan db.insert(eventTables) (fabrika değil) →
  { saleCategory: "standard", sellableSeats: null, allocation: "pending" } */);
it("satılabilir sandalye kapasiteyi aşamaz", /* kapasite 8: 9 → 23514 event_tables_sellable_within_capacity; 0 → 23514; 8 ve null kabul */);
it("kategori ve tahsis yalnızca sözlük değerlerini alır", /* 'gold' → 23514 …_sale_category_valid; 'sold' → 23514 …_allocation_valid */);
it("etkin rezervasyon yalnızca casino masada olabilir", /* pending masa + confirmed → 23503 reservations_casino_table_fk;
  aynı masaya cancelled rezervasyon kabul */);
it("pending masadaki iptal rezervasyon etkinleştirilemez", /* update status = 'confirmed' → 23503 reservations_casino_table_fk */);
it("etkin rezervasyonlu masa casino'dan çıkamaz; iptalden sonra çıkar", /* update allocation = 'pending' → 23503; iptal → kabul */);
it("allocation_lock üretilmiş sütundur", /* confirmed → 'casino'; cancelled ve no_show → null; doğrudan yazma → hata 428C9 */);
it("booking_code kendiliğinden üretilir ve tekildir", /* fabrika rezervasyonu → /^R[2-9A-HJ-NP-Z]{6}$/; aynı kodla ikinci satır → 23505 reservations_booking_code_uq */);
it("yuva yalnızca online masada bulunur", /* casino masaya yuva → 23503 table_seat_slots_online_table_fk; allocation 'casino' yazılan yuva → 23514 */);
it("yuvası olan masa online'dan çıkamaz; yuvalar silinince çıkar", /* 23503, sonra delete + update kabul */);
it("masa silinince yuvaları da silinir; aynı masada sıra numarası tekildir", /* cascade → 0 satır; (table_id, seat_no) tekrar → 23505 */);
it("satış ayarı varsayılanları ve aralıkları", /* yalnızca event_id ile insert → { sharedTables: true, blockSingleLeftover: true,
  locaOnline: false, holdMinutes: 10, maxSeatsPerOrder: 12, currency: "TRY" }; hold 4 ve 31 → 23514; adet 0 ve 51 → 23514;
  bitiş <= başlangıç → 23514 event_sale_settings_window_valid; ikinci satır → 23505 */);
it("fiyat satırı kuralları", /* kategori 'gold' → 23514; final 0 → 23514; katsayı 0 → 23514; (event, kategori) tekrar → 23505;
  varsayılan katsayı "1.000" */);
it("yeni enum değerleri veritabanındadır", /* notifications.type = 'casino_tables_released' ve user_permissions.module ∈
  {ticketing, finance, archive} eklenir */);
```

- [ ] **Step 4:** `npx vitest run tests/db/seating-schema.test.ts` → FAIL. Şemayı yaz (`seating.ts` + üç mevcut dosya + `index.ts`); `createTable` varsayılanını ve `tests/helpers/seating.ts`'i yaz.
- [ ] **Step 5:** `npm run db:generate -- --name faz4_masa_satis_tahsis`. Dosya adı `0018_faz4_masa_satis_tahsis.sql` değilse dur, entegratöre bildir (numarayı kendin değiştirme).
- [ ] **Step 6: Üretilen SQL'i oku.** Bulunması gerekenler: üç `CREATE TABLE`; `event_tables`'a üç `ADD COLUMN` ve üç `CHECK`; `reservations`'a `booking_code` ve `allocation_lock … GENERATED ALWAYS AS (…) STORED`; dört `ALTER TYPE … ADD VALUE` (`permission_module` × 3, `notification_type` × 1). Denetle: (a) `event_tables_event_id_id_allocation_uq` kısıtı, ona dayanan iki yabancı anahtardan **önce** yaratılıyor; (b) üretilmiş ifade `status IN ('pending', 'confirmed', 'checked_in')` biçiminde, `::text` dönüşümü yok; (c) eklenen dört enum değeri SQL'de başka yerde geçmiyor. (a) tutmuyorsa README'nin izin verdiği tek elle düzeltme yapılır: ifadelerin sırası değiştirilir ve dosyanın başına nedeni yorum olarak yazılır (`0003` örneği). (b) tutmuyorsa ya da drizzle-kit üretilmiş sütunlu yabancı anahtarı hiç üretemiyorsa görev **durur** (Sözleşme sorunları 8).
- [ ] **Step 7:** `npm run db:drop-test && npm test`. `seating-schema.test.ts` PASS. Beklenen kırmızılar: masayı servisle (`saveLayout`, `applyVenueTemplate`) yaratıp ardından etkin rezervasyon ekleyen testler (`23503`). Düzeltme tek biçimdedir: masa yaratıldıktan hemen sonra `setAllocation(db, [id…], "casino")`; hiçbir beklenti gevşetilmez, test silinmez. Bu kalıba uymayan bir kırmızı varsa dur ve bildir.
- [ ] **Step 8:** `npm run typecheck && npm run lint && npm test` → yeşil (`migrate-runtime.test.ts`, `migration-journal.test.ts` dahil).
- [ ] **Step 9:** İki commit: önce kod ve testler (`feat(db): masa kategorisi, tahsis ve sandalye yuvası şeması`), sonra **yalnızca** `drizzle/` dosyaları (`db: 0018 faz4 masa satış tahsis migration'ı`). `git status` ile `0018*.sql`'in izlendiğini doğrula (README Kural 3).

---

### Task 2: Satış ayarları, fiyat okuma ve sandalye yuvaları

**Files:**
- Create: `src/features/seating/schemas.ts`, `settings-service.ts`, `prices.ts`, `slots.ts`, `action-defs.ts`, `actions.ts`
- Modify: `tests/helpers/seating.ts` (`openOnline` eklenir; `SaleSettings` gerçek içe aktarmaya çevrilir)
- Test: `tests/features/seating/settings.test.ts`, `prices.test.ts`, `slots.test.ts`

**Interfaces:**
- Consumes: Task 1 şeması, `effectiveSellable`, `SaleCategory`; `lockEvent` olmadan doğrudan `events` satırı (`FOR UPDATE`, aşağıda); `authorize`; `publish` (`src/features/realtime/publish.ts`); `zonedWallClockToDate` (`src/lib/time-zone.ts`); `pgCodeOf` (`src/lib/pg-error.ts`); `watchEvents` (`tests/features/realtime/emitted.ts`).
- Produces:
  - `type SaleSettings = { eventId: string; sharedTables: boolean; blockSingleLeftover: boolean; locaOnline: boolean; holdMinutes: number; maxSeatsPerOrder: number; saleStartsAt: Date | null; saleEndsAt: Date | null; currency: string }`
  - `DEFAULT_SALE_SETTINGS: Omit<SaleSettings, "eventId">` = `{ sharedTables: true, blockSingleLeftover: true, locaOnline: false, holdMinutes: 10, maxSeatsPerOrder: 12, saleStartsAt: null, saleEndsAt: null, currency: "TRY" }`
  - `saleSettingsSchema` (`schemas.ts`): `eventId: z.uuid("Geçersiz etkinlik")`; üç `boolean`; `holdMinutes` tam sayı 5–30, hata `"Tutma süresi 5 ile 30 dakika arasında olmalı"`; `maxSeatsPerOrder` tam sayı 1–50, hata `"Sipariş başına adet 1 ile 50 arasında olmalı"`; `saleStartsAt`/`saleEndsAt`: `Date`, ya da `datetime-local` metni (`zonedWallClockToDate` ile Kıbrıs duvar saati olarak çözülür; çözülemezse `"Geçersiz tarih"`), boş metin → `null`; bitiş başlangıçtan sonra değilse `saleEndsAt` alanında `"Satış bitişi başlangıçtan sonra olmalı"`. `type SaleSettingsInput = z.infer<typeof saleSettingsSchema>`.
  - `getSaleSettings(ex: Db | Tx, eventId: string): Promise<SaleSettings>` — satır yoksa varsayılanlar; yetki denetimi çağıranın.
  - `saveSaleSettings(db: Db, actor: Actor, input: SaleSettingsInput): Promise<SaleSettings>` — `authorize(ticketing, edit)` → tek işlem: etkinlik satırı `FOR UPDATE` (yoksa `not_found` "Etkinlik bulunamadı") → `completed`/`cancelled` ise `conflict` "Tamamlanmış veya iptal edilmiş etkinliğin satış kuralları değiştirilemez" → `locaOnline === false` ve `online` tahsisli loca varsa `conflict` `` `Online satıştaki localar var: ${labels}. Önce bu locaları satıştan çıkarın.` `` → upsert (`updated_by = actor.id`) → `publish(tx, { type: "sales.changed", eventId })`.
  - `type SeatPrice = { finalPrice: string | null; recommendedPrice: string | null; coefficient: string }`; `getSeatPrices(ex: Db | Tx, eventId: string): Promise<Record<SaleCategory, SeatPrice>>` — satırı olmayan kategori `{ finalPrice: null, recommendedPrice: null, coefficient: "1.000" }`.
  - `syncSeatSlots(tx: Tx, eventId: string, tableIds?: readonly string[]): Promise<void>` — kapsamdaki `online` masaları kimlik sırasıyla `FOR UPDATE` kilitler; yuva sayısını `effectiveSellable`'a getirir: eksikse en büyük `seat_no`'dan devam ederek ekler, fazlaysa en büyük `seat_no`'dan başlayarak siler; `online` olmayan masaya dokunmaz. Silme `23503` ile düşerse `DomainError("conflict", "Satılmış ya da tutulan sandalye sayısının altına inilemez: <etiketler>")` (etiketler `localeCompare("tr", { numeric: true })` sıralı, `", "` ile).
  - `removeSeatSlots(tx: Tx, eventId: string, tableIds: readonly string[]): Promise<void>` — verilen masaların tüm yuvalarını siler; `23503` aynı `conflict` mesajına çevrilir. (Sözleşme sorunları 4.)
  - `seatingActionDefs.saveSettings` (`ticketing`/`edit`, `saleSettingsSchema`) ve `actions.ts`: `"use server"` + `export const saveSaleSettingsAction`.
  - `tests/helpers/seating.ts`: `openOnline(tx: Tx, eventId: string, tableIds: string[]): Promise<void>` (`setAllocation(…, "online")` + `syncSeatSlots`).

- [ ] **Step 1: Başarısız testleri yaz** (aktörler `persistActor` ile; masalar fabrikadan, tahsis **açıkça** verilir)

```ts
// settings.test.ts
it("satır yokken varsayılanlar döner", /* getSaleSettings → toEqual({ eventId, ...DEFAULT_SALE_SETTINGS }) */);
it("Entertainment yöneticisi kaydeder; ikinci kayıt aynı satırı günceller", /* holdMinutes 15 → 20; event_sale_settings 1 satır,
  updatedBy = aktör; dönen değer getSaleSettings ile aynı */);
it("Casino yöneticisi kaydedemez", /* ForbiddenError; satır yok */);
it("yalnızca görüntüleme izni olan Entertainment kullanıcısı kaydedemez", /* memberActor("entertainment", { ticketing: "v---" }) → ForbiddenError */);
it("şema: tutma süresi ve adet aralıkları", /* 4 ve 31 → "Tutma süresi 5 ile 30 dakika arasında olmalı"; 0 ve 51 → "Sipariş başına adet 1 ile 50 arasında olmalı" */);
it("şema: tarih Kıbrıs duvar saatiyle çözülür, boş metin null olur", () => {
  const ok = saleSettingsSchema.parse({ ...base, saleStartsAt: "2027-01-10T20:00", saleEndsAt: "" });
  expect(ok.saleStartsAt?.toISOString()).toBe("2027-01-10T18:00:00.000Z");
  expect(ok.saleEndsAt).toBeNull();
});
it("şema: bitiş başlangıçtan sonra olmalı", /* fieldErrors.saleEndsAt = ["Satış bitişi başlangıçtan sonra olmalı"] */);
it("online loca varken locaOnline kapatılamaz", /* isLoca L1 online → conflict
  "Online satıştaki localar var: L1. Önce bu locaları satıştan çıkarın."; satır değişmemiş */);
it("tamamlanmış etkinlikte kaydedilemez", /* conflict "Tamamlanmış veya iptal edilmiş etkinliğin satış kuralları değiştirilemez" */);
it("kayıt sales.changed yayar; reddedilen kayıt yaymaz", /* watchEvents → ["sales.changed"]; Forbidden sonrası [] */);
it("eylem: geçersiz girdi alan hatalarıyla döner", /* createAction + saveSettings def; holdMinutes 99 → { ok:false, code:"invalid", fieldErrors.holdMinutes } */);

// prices.test.ts
it("satır yokken üç kategori de boş fiyat ve 1.000 katsayı döner");
it("yalnızca girilen kategori dolu gelir", /* setFinalPrices({ vip: "2500.00" }) → vip.finalPrice "2500.00", standard.finalPrice null */);

// slots.test.ts (inRollback; eşzamanlılık testi hariç)
it("online masada effectiveSellable kadar yuva oluşur", /* kapasite 8 / null → seat_no [1..8]; kapasite 8 / 5 → [1..5] */);
it("azaltınca en yüksek numaralar silinir, artırınca devamı eklenir", /* 8 → 5: [1..5]; 5 → 7: [1..7] */);
it("yeniden çağırmak yuva kimliklerini değiştirmez", /* iki çağrı sonrası id listesi aynı */);
it("online olmayan masaya dokunmaz", /* casino, pending, closed → 0 yuva, hata yok */);
it("tableIds verilirse yalnızca o masalar eşitlenir", /* A1, A2 online; syncSeatSlots(tx, e, [A1]) → A1 8, A2 0 */);
it("removeSeatSlots masanın tüm yuvalarını siler", /* 8 → 0; diğer masanın yuvaları durur */);
it("silinemeyen yuva conflict'e çevrilir", /* işlem içinde yuvaya (table_id, id) ile bağlanan geçici bir tablo yaratılır (DDL geri alınır),
  8 numaralı yuva referanslanır; satılabilir 8 → 5 → DomainError conflict
  "Satılmış ya da tutulan sandalye sayısının altına inilemez: A1"; removeSeatSlots da aynı mesajı verir */);
it("eşzamanlı iki eşitleme yuva sayısını bozmaz", /* iki ayrı işlemde Promise.all → ikisi de fulfilled; 8 satır, seat_no tekil */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating` → FAIL. `schemas.ts`, `settings-service.ts`, `prices.ts`, `slots.ts`, `action-defs.ts`, `actions.ts` ve `openOnline`'ı yaz → PASS.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(seating): satış kuralları, fiyat okuma ve sandalye yuvası eşitleme`

---

### Task 3: Sınıflandırma servisi

**Files:**
- Create: `src/features/seating/classification-service.ts`
- Modify: `src/features/seating/schemas.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/seating/classification.test.ts`

**Interfaces:**
- Consumes: Task 2 `syncSeatSlots`; `lockEvent` (`reservations/internal.ts`: `lockEvent(tx, actor, eventId)` → `EventRow`, `FOR SHARE`); `loadCommitments(ex, eventId): Promise<Map<string, { tableId; reasons: ("reservation" | "casino_allocation" | "ticket")[]; minCapacity: number }>>` (`planning/layout-lock.ts`); `isLayoutLockedStage` (`domain/planning-stage.ts`); `MAX_TABLES`, `MAX_TABLE_CAPACITY` (`venue/schemas.ts`); `SaleCategory`, `SALE_CATEGORIES`.
- Produces:
  - `classifyTablesSchema`: `{ eventId: z.uuid("Geçersiz etkinlik"), items: z.array({ tableId: z.uuid("Geçersiz masa"), category: z.enum(SALE_CATEGORIES, "Geçersiz kategori").optional(), sellableSeats: tam sayı 1..MAX_TABLE_CAPACITY | null, isteğe bağlı }).min(1, "En az bir masa seçin").max(MAX_TABLES) }`; aynı `tableId` iki kez → `"Masa iki kez gönderildi"`; ne `category` ne `sellableSeats` taşıyan öğe → `"Değişiklik belirtilmedi"`. `sellableSeats: null` "kapasitenin tamamı" demektir; alanın hiç verilmemesi "dokunma" demektir.
  - `classifyTables(db: Db, actor: Actor, input: { eventId: string; items: { tableId: string; category?: SaleCategory; sellableSeats?: number | null }[] }): Promise<{ updated: number }>`
  - `seatingActionDefs.classify` (`ticketing`/`edit`), `classifyTablesAction`.

`classifyTables` sırası (tek işlem): `authorize(ticketing, edit)` → `lockEvent` → `completed`/`cancelled` ise `conflict` "Tamamlanmış veya iptal edilmiş etkinlikte masalar sınıflandırılamaz" → masalar kimlik sırasıyla `FOR UPDATE`; etkinlikte olmayan kimlik → `not_found` "Masa bu etkinlikte bulunamadı" → satılabilir > kapasite olanlar → `conflict` `` `Satılabilir sandalye kapasiteyi aşamaz: ${"A1 (kapasite 8), B2 (kapasite 6)"}` `` → etkinlik kilitli aşamadaysa (`isLayoutLockedStage`) ve kategorisi **değişen** masalardan biri `ticket` taahhüdü taşıyorsa `conflict` `` `Bileti satılmış masanın kategorisi değiştirilemez: ${labels}` `` → yalnızca gerçekten değişen satırlar güncellenir → satılabilir sayısı değişen masalar için `syncSeatSlots(tx, eventId, ids)` → en az bir satır değiştiyse `publish(tx, { type: "seats.changed", eventId, id? })` (`id` yalnızca tek masa değiştiyse) → `{ updated }` = değişen satır sayısı. Her tahsisteki masa sınıflandırılabilir (Casino masası dahil; kategori satışa açılınca kullanılır).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it("tek masa VIP yapılır ve satılabilir sandalye 6'ya iner", /* → { updated: 1 }; satır { saleCategory: "vip", sellableSeats: 6 } */);
it("toplu: üç masa birlikte Premium olur", /* { updated: 3 } */);
it("sellableSeats null kapasitenin tamamına döner; alan verilmezse satılabilir korunur", /* 6 → null; yalnızca category verilen çağrıda 6 kalır */);
it("kapasiteyi aşan satılabilir reddedilir ve hiçbir masa değişmez", /* A1 (8) için 9, A2 için category vip birlikte →
  conflict "Satılabilir sandalye kapasiteyi aşamaz: A1 (kapasite 8)"; A2 hâlâ standard */);
it("başka etkinliğin masası not_found", /* "Masa bu etkinlikte bulunamadı" */);
it("online masada satılabilir değişince yuvalar eşitlenir", /* openOnline A1 (8) → sellable 5 → 5 yuva; null → 8 yuva */);
it("casino masası da sınıflandırılır; yuva oluşmaz", /* saleCategory premium, 0 yuva */);
it("Casino ve F&B yöneticisi sınıflandıramaz", /* it.each → ForbiddenError; satır değişmemiş */);
it("Entertainment kullanıcısı: edit izniyle sınıflar, yalnızca view ile sınıflayamaz", /* { ticketing: "v-e-" } ok; { ticketing: "v---" } ForbiddenError */);
it("iptal edilmiş etkinlikte reddedilir", /* conflict "Tamamlanmış veya iptal edilmiş etkinlikte masalar sınıflandırılamaz" */);
it("satıştayken bileti olan masanın kategorisi değişmez, satılabilir sayısı ayrı kuraldır", /* setStage on_sale;
  vi.spyOn ile loadCommitments → Map([[A1, { tableId: A1, reasons: ["ticket"], minCapacity: 3 }]]);
  category vip → conflict "Bileti satılmış masanın kategorisi değiştirilemez: A1"; aynı masada yalnızca sellableSeats 6 → kabul;
  priced aşamasında aynı taahhütle category değişir */);
it("değişmeyen satır sayılmaz ve olay yayılmaz", /* aynı kategori → { updated: 0 }; watchEvents [] */);
it("tek masa değişince seats.changed masa kimliğiyle, çoklu değişimde kimliksiz yayılır");
it("eylem: tekrarlı masa ve boş değişiklik şemada reddedilir", /* "Masa iki kez gönderildi", "Değişiklik belirtilmedi" */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/classification.test.ts` → FAIL; şemayı, servisi ve eylemi yaz → PASS.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(seating): masa kategorisi ve satılabilir sandalye sınıflandırması`

---

### Task 4: Tahsis servisleri (Casino ve satış)

**Files:**
- Create: `src/features/seating/allocation-service.ts`, `src/features/seating/notify.ts`
- Modify: `src/features/seating/schemas.ts`, `action-defs.ts`, `actions.ts`, `src/features/planning/stage-service.ts` (yalnızca: özel `actorName` işlevi dışa aktarılır)
- Test: `tests/features/seating/allocation.test.ts`, `tests/features/seating/notify.test.ts`

**Interfaces:**
- Consumes: Task 2 `syncSeatSlots`, `removeSeatSlots`, `getSaleSettings`; `lockEvent`, `ACTIVE_STATUSES` (`reservations/internal.ts`); `insertNotification(executor, input: NewNotification): Promise<NotificationRow>`, `NotificationRow`, `NewNotification` (`notifications/service.ts`); `publishNotifications(rows)` (`notifications/publish.ts`); `actorName(ex, actor): Promise<string>` (`planning/stage-service.ts`); `createReservation` (`reservations/service.ts`, yalnızca eşzamanlılık testinde).
- Produces:
  - `allocationInputSchema`: `{ eventId: z.uuid("Geçersiz etkinlik"), tableIds: z.array(z.uuid("Geçersiz masa")).min(1, "En az bir masa seçin").max(MAX_TABLES) }` (tekrarlar tekilleştirilir); `saleAllocationSchema` = aynısı + `allocation: z.enum(["online", "pending", "closed"], "Geçersiz tahsis")`.
  - `allocateToCasino(db: Db, actor: Actor, input: { eventId: string; tableIds: string[] }): Promise<{ updated: number }>` — yalnızca `pending` → `casino`.
  - `releaseFromCasino(db: Db, actor: Actor, input: { eventId: string; tableIds: string[] }): Promise<{ updated: number; notification: NotificationRow | null }>` — `casino` → `pending`; `notification` yalnızca `updated === 0` iken `null`.
  - `setSaleAllocation(db: Db, actor: Actor, input: { eventId: string; tableIds: string[]; allocation: "online" | "pending" | "closed" }): Promise<{ updated: number }>` — `pending`/`online`/`closed` arasında her yönde; `updated` = durumu değişen masa sayısı.
  - `buildReleaseNotification(args: { event: { id: string; name: string }; actorId: string; actorName: string; tables: { id: string; label: string }[] }): NewNotification` (`notify.ts`, saf).
  - `seatingActionDefs.allocateToCasino`, `.releaseFromCasino` (ikisi `reservations`/`edit`), `.setSaleAllocation` (`ticketing`/`edit`); `allocateToCasinoAction`, `releaseFromCasinoAction` (işlemden sonra `publishNotifications([notification])`, `{ updated }` döner), `setSaleAllocationAction`.

Ortak sıra (tek işlem): `authorize` (Casino işlevleri `reservations:edit`, `setSaleAllocation` `ticketing:edit`) → `lockEvent` → `completed`/`cancelled` ise `conflict` "Tamamlanmış veya iptal edilmiş etkinlikte masa tahsisi değiştirilemez" → masalar kimlik sırasıyla `FOR UPDATE`; eksik kimlik → `not_found` "Masa bu etkinlikte bulunamadı" → kural denetimi → yazma → `publish(tx, { type: "allocation.changed", eventId, id? })` (`id` yalnızca tek masa değiştiyse; hiç değişmediyse yayın yok). Aşama kapısı yoktur. Etiket listeleri Türkçe sayısal sıralı, `", "` ile.

Kural mesajları (birebir):
- `allocateToCasino`: `pending` olmayan masa → `` `Yalnızca beklemedeki masalar Casino'ya ayrılabilir: ${labels}` ``
- `releaseFromCasino`: `casino` olmayan masa → `` `Yalnızca Casino'ya ayrılmış masalar serbest bırakılabilir: ${labels}` ``; etkin (`pending|confirmed|checked_in`) rezervasyonu olan masa → `` `Etkin rezervasyonu olan masalar serbest bırakılamaz: ${labels}` `` (masa kilidi alındıktan **sonra** okunur). `23503` + `reservations_casino_table_fk` de aynı koda çevrilir (etiketsiz: "Etkin rezervasyonu olan masalar serbest bırakılamaz").
- `setSaleAllocation`: `casino` masa → `` `Casino'ya ayrılmış masaların satış durumu değiştirilemez: ${labels}` ``; hedef `online`, masa loca ve `getSaleSettings(tx).locaOnline === false` → `` `Localar bu etkinlikte online satışa kapalı: ${labels}` ``. Yazma sırası: `online`'dan çıkanlar için önce `removeSeatSlots`, sonra `allocation` güncellemesi, `online`'a girenler için en son `syncSeatSlots`.

Bildirim (`buildReleaseNotification`, birebir): `type: "casino_tables_released"`, `audience: "entertainment"`, `priority: "medium"`, `eventId`, `createdById: actorId`, `actionUrl: /events/${event.id}/tables`, `title: `` `Casino masaları serbest bıraktı: ${event.name}` ``, `message: `` `${actorName}, "${event.name}" etkinliğinde ${tables.length} masayı serbest bıraktı. Bu masaları satışa açabilirsiniz.` ``, `metadata: { tableIds, labels }` (ikisi de etiket sırasıyla).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// notify.test.ts
it("serbest bırakma bildirimi sözleşmedeki alanları taşır", () =>
  expect(buildReleaseNotification({ event: { id: "e1", name: "Yılbaşı Galası" }, actorId: "u1", actorName: "Ayşe K.",
    tables: [{ id: "t2", label: "A2" }, { id: "t1", label: "A1" }] })).toEqual({
    type: "casino_tables_released", audience: "entertainment", priority: "medium", eventId: "e1", createdById: "u1",
    actionUrl: "/events/e1/tables", title: "Casino masaları serbest bıraktı: Yılbaşı Galası",
    message: 'Ayşe K., "Yılbaşı Galası" etkinliğinde 2 masayı serbest bıraktı. Bu masaları satışa açabilirsiniz.',
    metadata: { tableIds: ["t1", "t2"], labels: ["A1", "A2"] } }));

// allocation.test.ts — Casino
it("Casino yöneticisi beklemedeki masaları ayırır", /* A1, A2 pending → { updated: 2 }; ikisi casino */);
it("online ya da kapalı masa Casino'ya ayrılamaz; hiçbir masa değişmez", /* A1 pending + A2 online →
  conflict "Yalnızca beklemedeki masalar Casino'ya ayrılabilir: A2"; A1 hâlâ pending */);
it("Entertainment ve F&B yöneticisi Casino'ya ayıramaz, serbest bırakamaz", /* it.each → ForbiddenError; tahsis değişmemiş */);
it("rezervasyonsuz masa serbest kalır ve Entertainment'a bildirim yazılır", /* A1 casino → { updated: 1 }; A1 pending;
  notifications 1 satır { type: "casino_tables_released", audience: "entertainment", eventId, actionUrl: `/events/${id}/tables`,
  metadata: { tableIds: [A1], labels: ["A1"] } } */);
it("etkin rezervasyonlu masa serbest bırakılamaz; hiçbiri değişmez, bildirim yazılmaz", /* A1 (confirmed), A2 →
  conflict "Etkin rezervasyonu olan masalar serbest bırakılamaz: A1"; A2 hâlâ casino; 0 bildirim */);
it("iptal ve gelmedi rezervasyonu serbest bırakmayı engellemez");
it("casino olmayan masa serbest bırakılamaz", /* "Yalnızca Casino'ya ayrılmış masalar serbest bırakılabilir: A3" */);
it("eşzamanlı rezervasyon ve serbest bırakma tutarsızlık bırakmaz", /* Promise.allSettled([createReservation(A1), releaseFromCasino([A1])]) →
  tam olarak biri fulfilled; sonuç ya (etkin rezervasyon var ve A1 casino) ya da (rezervasyon yok ve A1 pending);
  reddedilen taraf DomainError conflict (ham 23503 değil) */);
it("tamamlanmış etkinlikte üç işlev de reddedilir", /* conflict "Tamamlanmış veya iptal edilmiş etkinlikte masa tahsisi değiştirilemez" */);
it("allocation.changed: tek masada kimlikli, toplu işlemde kimliksiz tek olay", /* watchEvents.events() */);

// allocation.test.ts — satış
it("online yapılan masada effectiveSellable kadar yuva oluşur", /* A1 (8, sellable 6), A2 (8, null) → 6 ve 8 yuva; { updated: 2 } */);
it("online'dan çıkarılan masanın yuvaları silinir", /* online → closed: 0 yuva; online → pending: 0 yuva */);
it("casino masanın satış durumu değiştirilemez", /* conflict "Casino'ya ayrılmış masaların satış durumu değiştirilemez: A1"; A2 de değişmemiş */);
it("locaOnline kapalıyken loca online yapılamaz; açılınca yapılır", /* conflict "Localar bu etkinlikte online satışa kapalı: L1";
  setSaleSettings({ locaOnline: true }) sonrası kabul; loca closed/pending yapılabilir (ayar kapalıyken de) */);
it("Casino yöneticisi satışa açamaz", /* ForbiddenError */);
it("zaten aynı durumdaki masa sayılmaz", /* online → online: { updated: 0 }, olay yok, yuva kimlikleri aynı */);
it("eylem: serbest bırakma bildirimi işlemden sonra yayılır; reddedilen istekte yayılmaz", /* vi.mock("@/features/notifications/publish");
  createAction({ getActor }) → publishNotifications 1 çağrı, audience "entertainment"; conflict sonrası çağrı yok */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/notify.test.ts tests/features/seating/allocation.test.ts` → FAIL; `notify.ts`, şemalar, servis ve eylemleri yaz → PASS.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(seating): Casino tahsisi, serbest bırakma ve satış tahsisi`

---

### Task 5: Rezervasyon yalnızca Casino masasına ve kısa rezervasyon kodu

**Files:**
- Modify: `src/features/reservations/internal.ts`, `read-service.ts`, `service.ts`, `status-service.ts`, `queries.ts`, `src/features/import/reservations-import.ts`
- Test: Create `tests/features/reservations/casino-allocation.test.ts`, `tests/features/reservations/booking-code.test.ts`; Modify `tests/features/check-in/walk-in.test.ts`, `tests/features/check-in/actions.test.ts`, `tests/features/import/reservations.test.ts`

**Interfaces:**
- Consumes: Task 1 `eventTables.allocation`, `reservations.bookingCode`, `reservations_casino_table_fk`, `reservations_booking_code_uq`, `TableAllocation`, `randomBookingCode`; `setAllocation` (`tests/helpers/seating.ts`); `pgCodeOf`, `pgConstraintOf` (`src/lib/pg-error.ts`).
- Produces:
  - `MSG.notCasinoTable = "Bu masa Casino'ya ayrılmamış"`; `assertCasinoTable(table: Pick<EventTableRow, "allocation">): void` (`internal.ts`).
  - `inTransaction` hata çevirisi: `23503` + kısıt `reservations_casino_table_fk` → `DomainError("conflict", MSG.notCasinoTable)` (genel `23503` kuralından **önce**).
  - `AvailableTable` += `allocation: TableAllocation`; `available` yalnızca `allocation === "casino"` **ve** etkin rezervasyon yokken `true`.
  - `createReservation`: `lockTable`'dan hemen sonra `assertCasinoTable`; ekleme `bookingCode: randomBookingCode()` ile yapılır ve `23505` + `reservations_booking_code_uq` olursa kayıt noktası içinde en çok 3 kez yeni kodla yeniden denenir (üçüncüde de çakışırsa hata yukarı çıkar).
  - `updateReservation`: masa değişiyorsa hedef masa için `assertCasinoTable`.
  - `changeReservationStatus`: `cancelled` → etkin duruma dönüşte kilitlenen masa için `assertCasinoTable`.
  - `listReservations` öğeleri += `bookingCode: string`; `getReservationDetail().reservation.bookingCode` (satır zaten tüm sütunları taşır).
  - `previewReservationImport`: tahsisi `casino` olmayan masanın satırı `status: "error"`, `message: "Bu masa Casino'ya ayrılmamış"` (kapasite denetiminden önce). `importReservations` satırı `createReservation` mesajıyla `skipped` yapar (değişiklik gerekmez; testle sabitlenir).
  - `check-in`: kod değişikliği gerekmez (`freeTables` `available`'ı süzer, walk-in `createReservation`'dan geçer); davranış testle sabitlenir. Test geçmezse `walk-in-service.ts` / `action-defs.ts` bu görevin dosyasıdır.

- [ ] **Step 1: Başarısız testleri yaz** (masalar `createTable(db, eventId, { allocation: … })` ile **açıkça** tahsisli yaratılır; fabrika varsayılanına güvenilmez)

```ts
// casino-allocation.test.ts
it.each(["pending", "online", "closed"] as const)("%s masaya rezervasyon yapılamaz; müşteri kaydı da yazılmaz", /* createReservation →
  conflict "Bu masa Casino'ya ayrılmamış"; reservations 0, customers 0 satır */);
it("casino masaya rezervasyon yapılır", /* status confirmed */);
it("rezervasyon casino olmayan masaya taşınamaz", /* updateReservation({ tableId: pendingMasa }) → conflict; tableId değişmemiş */);
it("masası serbest bırakılmış iptal rezervasyon yeniden etkinleştirilemez", /* cancel → setAllocation pending →
  changeReservationStatus confirmed → conflict "Bu masa Casino'ya ayrılmamış"; durum hâlâ cancelled, total_reservations artmamış */);
it("servis denetimi atlansa da yabancı anahtar aynı mesaja çevrilir", /* inTransaction(db, tx => tx.insert(reservations) … pending masa) →
  DomainError conflict "Bu masa Casino'ya ayrılmamış" ("Masa veya müşteri artık mevcut değil" değil) */);
it("olmayan müşteri hâlâ genel mesajı alır", /* customerId rastgele uuid ile doğrudan ekleme → "Masa veya müşteri artık mevcut değil" */);
it("availableTables tahsisi döner; yalnızca rezervasyonsuz casino masası müsaittir", /* A1 casino boş, A2 casino dolu, A3 pending, A4 online →
  [["A1","casino",true],["A2","casino",false],["A3","pending",false],["A4","online",false]] */);

// booking-code.test.ts
it("yeni rezervasyon R ile başlayan 7 karakterlik kod alır", /* /^R[2-9A-HJ-NP-Z]{6}$/ */);
it("kod çakışırsa yeni kodla yeniden denenir", /* vi.mock("@/lib/short-code", …) randomBookingCode sırasıyla mevcut kod, mevcut kod, "RNEW234" →
  rezervasyon oluşur, bookingCode "RNEW234"; müşteri sayacı yalnızca 1 artmış */);
it("üç denemede de çakışırsa işlem geri alınır", /* hep aynı kod → reddedilir; reservations ve customers değişmemiş */);
it("liste ve ayrıntı kodu döner", /* listReservations(...).items[0].bookingCode === satır.bookingCode; getReservationDetail(...).reservation.bookingCode aynı */);

// check-in/walk-in.test.ts
it("walk-in casino olmayan masaya yapılamaz ve hiçbir şey yazılmaz", /* pending masa → conflict "Bu masa Casino'ya ayrılmamış";
  reservations, customers, check_in_events 0 satır */);
// check-in/actions.test.ts
it("freeTables yalnızca rezervasyonsuz casino masalarını listeler", /* casino boş, casino dolu, pending, online → yalnızca ilki */);

// import/reservations.test.ts
it("önizleme casino olmayan masayı hata gösterir; onayda o satır atlanır, diğeri oluşur", /* X1 casino, X2 pending →
  önizleme X2 { status: "error", message: "Bu masa Casino'ya ayrılmamış" }; içe aktarma createdCount 1, X2 skipped aynı mesaj */);
```

- [ ] **Step 2:** `npx vitest run tests/features/reservations tests/features/check-in/walk-in.test.ts tests/features/check-in/actions.test.ts tests/features/import/reservations.test.ts` → yeni testler FAIL. Değişiklikleri yaz → PASS; mevcut rezervasyon/check-in/içe aktarma testleri değişmeden yeşil.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(reservations): rezervasyon yalnızca Casino masasına; kısa rezervasyon kodu`

---

### Task 6: Yerleşim ve aşama bağlantıları

**Files:**
- Modify: `src/features/planning/layout-lock.ts`, `preconditions.ts`, `stage-service.ts`, `src/features/venue/layout-core.ts`, `service.ts`, `plan-types.ts`, `plan-service.ts`
- Test: Create `tests/features/venue/sellable-sync.test.ts`; Modify `tests/features/planning/{layout-lock,stage-service}.test.ts`, `tests/features/venue/{layout-lock-save,plan-service}.test.ts`

**Interfaces:**
- Consumes: Task 2 `syncSeatSlots`; Task 1 şeması, `SaleCategory`, `TableAllocation`; `openOnline`, `setAllocation` (`tests/helpers/seating.ts`); `setStage` (`tests/helpers/planning.ts`); `CommitmentSource = (ex: Db | Tx, eventId: string) => Promise<{ tableId: string; reason: "reservation" | "casino_allocation" | "ticket"; seats: number }[]>`.
- Produces:
  - `casinoAllocationCommitments: CommitmentSource` (`layout-lock.ts`): `allocation = 'casino'` olan her masa için `{ reason: "casino_allocation", seats: 0 }`; `COMMITMENT_SOURCES = [reservationCommitments, casinoAllocationCommitments]`.
  - Kilit mesajı (birebir): `` `Satış başladı; rezervasyonlu ya da Casino'ya ayrılmış masalar değiştirilemez: ${labels}. Hiçbir değişiklik kaydedilmedi.` ``
  - `writeLayout` güncellemesi: `sellable_seats = CASE WHEN t.sellable_seats IS NULL THEN NULL ELSE least(t.sellable_seats, v.capacity) END` (Sözleşme sorunları 3).
  - `saveLayout`: `writeLayout`'tan sonra aynı işlemde `syncSeatSlots(tx, eventId)` ve mevcut `table.updated`'a ek olarak `publish(tx, { type: "seats.changed", eventId })`. `syncSeatSlots`'tan çıkan `DomainError` olduğu gibi yükselir (`mapLayoutDbError`'a düşmez).
  - `PlanTable` += `category?: SaleCategory; allocation?: TableAllocation`; `getFloorPlan` her masada ikisini de doldurur.
  - `PRECONDITION_MESSAGES.noOnlineTables = "Satışa açık en az bir masa olmalı"`; `checkPreconditions(…, "on_sale")` karşılanmayan mesajları şu sırayla döndürür: `notSellable`, `noOnlineTables` (ileri ve yeniden açma). Ölçüt: etkinlikte `allocation = 'online'` en az bir masa.
  - `transitionStage`: hedef `on_sale` ya da `sales_closed` iken aynı işlemde `publish(tx, { type: "sales.changed", eventId })`.

- [ ] **Step 1: Başarısız testleri yaz / güncelle**

```ts
// planning/layout-lock.test.ts
it("loadCommitments: Casino'ya ayrılmış rezervasyonsuz masa sıfır koltukla taahhütlüdür", /* A1 casino + 6 kişilik confirmed,
  B1 casino boş, C1 pending, D1 online, E1 closed → a1 { reasons: ["reservation", "casino_allocation"], minCapacity: 6 },
  b1 { reasons: ["casino_allocation"], minCapacity: 0 }; c1, d1, e1 yok */);

// venue/layout-lock-save.test.ts — mevcut "taahhütsüz masa" testinde B1 açıkça { allocation: "pending" } yaratılır; mesaj beklentisi yeni metne çekilir; ayrıca:
it("satıştayken Casino'ya ayrılmış rezervasyonsuz masa taşınamaz ve silinemez", /* setStage on_sale; B1 casino → x+40 →
  conflict "Satış başladı; rezervasyonlu ya da Casino'ya ayrılmış masalar değiştirilemez: B1. Hiçbir değişiklik kaydedilmedi.";
  B1'siz kayıt da aynı mesajla reddedilir */);
it("satıştayken serbest bırakılmış ve online masalar taşınır", /* pending ve online (biletsiz) masa x+40 → ok */);
it("fiyatlandı aşamasında Casino masası taşınabilir", /* setStage priced → ok */);
it("getVenueLayout dondurulmuş masalara Casino masalarını da katar", /* on_sale → frozenTableIds ⊇ [b1] */);

// venue/sellable-sync.test.ts (aktör managerActor("fnb"))
it("kapasite satılabilirin altına inince satılabilir kapasiteye çekilir ve yuvalar eşitlenir", /* online A1: kapasite 8, sellable 6, 6 yuva →
  saveLayout kapasite 4 → sellableSeats 4, 4 yuva (seat_no [1..4]) */);
it("satılabilir null ise kapasite değişince null kalır; yuvalar yeni kapasiteyi izler", /* 8 → 6: sellableSeats null, 6 yuva;
  6 → 10: null, 10 yuva */);
it("kapasite artınca kayıtlı satılabilir sayı değişmez", /* sellable 6, kapasite 8 → 10: 6, 6 yuva */);
it("online olmayan masada kapasite düşünce de satılabilir çekilir, yuva oluşmaz", /* pending, sellable 6, kapasite 4 → 4; 0 yuva */);
it("online masa yerleşimden silinince yuvaları da silinir");
it("saveLayout seats.changed yayar", /* watchEvents içinde "table.updated" ve "seats.changed" */);

// venue/plan-service.test.ts
it("plan masaları kategori ve tahsis taşır", /* A1 vip/online, A2 standard/casino → tables.map(t => [t.label, t.category, t.allocation]) */);

// planning/stage-service.test.ts — mevcut on_sale / reopen testlerinin kurulumuna openOnline ile bir online masa eklenir; ayrıca:
it("online masa yokken satış açılamaz", /* published, priced, yalnızca casino masa → conflict "Satışa açık en az bir masa olmalı"; aşama priced */);
it("taslak ve online masasız etkinlikte iki önkoşul birlikte döner", /* conflict
  "Satış yalnızca yayımlanmış ya da aktif etkinlikte açılabilir Satışa açık en az bir masa olmalı" */);
it("yeniden açmada da online masa aranır", /* sales_closed + online masa yok → conflict */);
it("getPlanningState fiyatlandı aşamasında eksik online masayı engel olarak listeler", /* blockers ["Satışa açık en az bir masa olmalı"] */);
it("satış açma ve kapama sales.changed yayar; diğer geçişler yaymaz", /* watchEvents: priced → on_sale → ["sales.changed", …];
  defined → layout_ready → "sales.changed" yok */);
```

- [ ] **Step 2:** `npx vitest run tests/features/planning tests/features/venue` → yeni/güncellenen testler FAIL. Değişiklikleri yaz → PASS. Kırmızıya dönen mevcut kilit testlerinde tek düzeltme "taahhütsüz" masayı açıkça `pending` yaratmaktır (fabrika artık `casino` üretir ve Casino masası taahhütlüdür).
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(planning): Casino tahsisi yerleşim kilidinde; satış önkoşulu ve yuva eşitleme`

---

### Task 7: Okuma modeli ve etkinlik bölüm çubuğu

**Files:**
- Create: `src/features/seating/queries.ts`, `src/features/events/sections.ts`, `src/features/events/components/event-section-nav.tsx`
- Modify: `src/features/seating/action-defs.ts`, `actions.ts`, `src/app/(app)/events/[id]/page.tsx`
- Test: `tests/features/seating/queries.test.ts`, `tests/features/events/sections.test.ts`, `tests/features/events/sections-ready.test.ts`

**Interfaces:**
- Consumes: Task 2 `getSaleSettings`, `SaleSettings`; Task 6 `getFloorPlan` (masalar `category`/`allocation` taşır); `FINANCE_READY`, `TICKETING_READY` (Task 0); `can`, `Module`, `PolicyActor`; `requirePolicyActor` (`features/auth/permissions.ts`); `getEventOrThrow`; `FloorPlanData`; `PlanningStage`.
- Produces:
  - `type SeatingTable = { id: string; label: string; capacity: number; sellableSeats: number | null; effectiveSellable: number; category: SaleCategory; allocation: TableAllocation; isLoca: boolean; hasActiveReservation: boolean }`
  - `type SeatingOverview = { eventName: string; stage: PlanningStage; settings: SaleSettings; tables: SeatingTable[]; plan: FloorPlanData }`
  - `getSeatingOverview(ex: Db | Tx, actor: Actor, eventId: string): Promise<SeatingOverview>` — `ticketing:view` ya da `reservations:view` yoksa `ForbiddenError`; etkinlik yoksa `not_found`; `tables` etikete göre (`localeCompare("tr", { numeric: true })`).
  - `loadSeatingOverview(eventId: string): Promise<{ actor: Actor } & SeatingOverview>` — `requirePolicyActor`; geçersiz kimlik ya da `not_found` → `notFound()` (`reservations/queries.ts` kalıbı).
  - `seatingActionDefs.overview` (`ticketing`/`view`) ve `.casinoOverview` (`reservations`/`view`), ikisi de girdi `{ eventId: z.uuid("Geçersiz etkinlik") }`, `getSeatingOverview` döner; `seatingOverviewAction`, `casinoOverviewAction`.
  - `type EventSectionKey = "overview" | "tables" | "finance" | "orders"`; `type EventSection = { key: EventSectionKey; label: string; href: (eventId: string) => string; module: Module; ready: boolean }`
  - `EVENT_SECTIONS: readonly EventSection[]` — sırayla: `overview` "Genel" `/events/[id]` (`events`, hazır), `tables` "Masalar ve Satış" `/events/[id]/tables` (`ticketing`, hazır), `finance` "Finans" `/events/[id]/finance` (`finance`, `FINANCE_READY`), `orders` "Siparişler" `/events/[id]/orders` (`ticketing`, `TICKETING_READY`).
  - `visibleEventSections(actor: PolicyActor): EventSection[]` — hazır **ve** modülünde `view` yetkisi olanlar.
  - `<EventSectionNav eventId={string} sections={EventSection[]} active={EventSectionKey} />` — `<nav aria-label="Etkinlik bölümleri">`, etkin bağlantıda `aria-current="page"`; `sections.length < 2` ise hiçbir şey çizmez; 375 px'te yatay kaydırılır, sayfa taşmaz. İşlev alanı (`href`) istemciye geçirilemeyeceği için sunucu bileşenidir.
  - `/events/[id]` sayfası: başlık bloğunun altında `<EventSectionNav active="overview" … />`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// events/sections.test.ts
it("bölümler sözleşmedeki sırada ve adreslerdedir", () =>
  expect(EVENT_SECTIONS.map((s) => [s.key, s.label, s.href("E1"), s.module])).toEqual([
    ["overview", "Genel", "/events/E1", "events"], ["tables", "Masalar ve Satış", "/events/E1/tables", "ticketing"],
    ["finance", "Finans", "/events/E1/finance", "finance"], ["orders", "Siparişler", "/events/E1/orders", "ticketing"]]));
it("hazır olmayan bölümler gizlidir", () =>
  expect(visibleEventSections(managerActor("entertainment")).map((s) => s.key)).toEqual(["overview", "tables"]));
it("F&B ve Casino yöneticisi yalnızca Genel'i görür", /* it.each → ["overview"] */);
it("ticketing izni olmayan Entertainment kullanıcısı Masalar ve Satış'ı görmez", /* memberActor("entertainment", { events: "v---" }) → ["overview"] */);
// events/sections-ready.test.ts — vi.mock ile FINANCE_READY ve TICKETING_READY true
it("bayraklar açılınca Finans ve Siparişler görünür", /* Entertainment yöneticisi → ["overview","tables","finance","orders"] */);

// seating/queries.test.ts
it("genel bakış masaları etiket sırasıyla ve türetilmiş alanlarla döner", /* A10, A2 (sellable 5, vip, online), A1 (casino, confirmed rezervasyon) →
  etiketler ["A1","A2","A10"]; A2 { sellableSeats: 5, effectiveSellable: 5, category: "vip", allocation: "online", hasActiveReservation: false };
  A1 { effectiveSellable: 8, hasActiveReservation: true } */);
it("iptal rezervasyon masayı rezervasyonlu göstermez");
it("ayar satırı yokken varsayılan kurallar, varsa kayıtlı kurallar döner");
it("aşama ve plan birlikte döner", /* stage "defined"; plan.tables kategori/tahsis taşır */);
it("Entertainment ve Casino yöneticisi okur; F&B yöneticisi ve üyeliksiz kullanıcı okuyamaz", /* ForbiddenError */);
it("etkinlik yoksa not_found");
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/queries.test.ts tests/features/events/sections.test.ts tests/features/events/sections-ready.test.ts` → FAIL; `queries.ts`, `sections.ts`, eylemleri yaz → PASS.
- [ ] **Step 3:** `event-section-nav.tsx`'i yaz ve `/events/[id]` sayfasına bağla (`visibleEventSections(actor)` sayfada hesaplanır).
- [ ] **Step 4:** Tarayıcıda (şerit dev sunucusu, port 3040) doğrula: Entertainment yöneticisi etkinlik ayrıntısında "Genel" ve "Masalar ve Satış" sekmelerini görür, "Finans"/"Siparişler" yoktur; F&B yöneticisinde çubuk hiç çizilmez; koyu ve açık temada etkin/pasif sekme kontrastı yeterli; 375 px'te taşma yok. ("Masalar ve Satış" bağlantısı bu görevde 404 verir; sayfa Task 8'de gelir.)
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(events): etkinlik bölüm çubuğu ve masa genel bakış sorgusu`

---

### Task 8: "Masalar ve Satış" ekranı (Entertainment)

**Files:**
- Create: `src/app/(app)/events/[id]/tables/page.tsx`, `loading.tsx`, `src/features/seating/view-model.ts`, `src/features/seating/components/seating-console.tsx`, `seating-table-list.tsx`, `seating-bulk-bar.tsx`, `sale-settings-form.tsx`, `allocation-badge.tsx`
- Test: `tests/features/seating/view-model.test.ts`

**Interfaces:**
- Consumes: Task 7 `loadSeatingOverview`, `SeatingOverview`, `SeatingTable`, `seatingOverviewAction`, `visibleEventSections`, `<EventSectionNav>`; Task 3 `classifyTablesAction`; Task 4 `setSaleAllocationAction`; Task 2 `saveSaleSettingsAction`, `SaleSettings`; `ALLOCATION_LABELS`, `SALE_CATEGORY_LABELS`, `SALE_CATEGORIES`; `<FloorPlanSwitcher plan colorByTable outlinedIds onSelect onSelectMany height ariaLabel />` (`venue/components/floor-plan-switcher.tsx`, değiştirilmez; `colorByTable` `#RRGGBB` bekler); `useEventStream(eventId)` ve `realtimeKeys.seats(eventId)`; `dateToZonedWallClock` (`src/lib/time-zone.ts`); `check-in-console.tsx`'teki `useQuery` + `useEventStream` kalıbı.
- Produces (`view-model.ts`, saf):
  - `ALLOCATION_COLORS: Record<TableAllocation, string>`, `CATEGORY_COLORS: Record<SaleCategory, string>` (plan dolgusu, `#RRGGBB`)
  - `type SeatingTotals = { byAllocation: Record<TableAllocation, { tables: number; seats: number }>; byCategory: Record<SaleCategory, { tables: number; seats: number }> }` — `seats` = `effectiveSellable` toplamı; `byCategory` yalnızca `online` ve `pending` masaları sayar (satılabilir evren).
  - `seatingTotals(tables: readonly SeatingTable[]): SeatingTotals`
  - `type SaleMove = "online" | "pending" | "closed"`; `saleMoveBlocker(table: Pick<SeatingTable, "allocation" | "isLoca">, move: SaleMove, settings: Pick<SaleSettings, "locaOnline">): string | null` — `casino` masa → `"Casino'ya ayrılmış"`; loca + `online` + `locaOnline` kapalı → `"Localar online satışa kapalı"`; hedef mevcut durumla aynı → `"Zaten bu durumda"`; aksi `null`.
  - `planColors(tables: readonly SeatingTable[], mode: "allocation" | "category"): Record<string, string>`
  - `<SeatingConsole eventId initial={SeatingOverview} canEdit={boolean} />` (istemci).

Sayfa: `loadSeatingOverview(id)`; aktörde `ticketing:view` yoksa `ForbiddenError` (`authorize`); `canEdit = can(actor, "ticketing", "edit")` ve etkinlik `completed`/`cancelled` değil. Üstte `<EventSectionNav active="tables" />`, `h1` "Masalar ve Satış", altında etkinlik adı. `metadata.title = "Masalar ve Satış | EventFlow"`.

Ekran (metinler birebir):
- Özet şeridi: dört tahsis için "`{etiket}`: `{n}` masa · `{s}` sandalye"; kategori kırılımı "Standart / Premium / VIP: `{n}` masa · `{s}` sandalye".
- Plan: `FloorPlanSwitcher`; üstünde "Renk: Tahsis | Kategori" anahtarı ve renk açıklaması (her rengin yanında etiket metni). Plandan tıklama ve "Alan seç" listedeki seçimi değiştirir; seçili masalar `outlinedIds` ile vurgulanır.
- Liste (`components/ui/table`): sütunlar "Masa", "Kapasite", "Satılabilir", "Kategori", "Tahsis"; satır başında onay kutusu (`aria-label="{etiket} masasını seç"`), başlıkta "Tümünü seç". Satır içi düzenleme (`canEdit` iken): kategori seçimi (`aria-label="{etiket} kategorisi"`) ve satılabilir sayı alanı (`aria-label="{etiket} satılabilir sandalye"`, 1..kapasite; boş bırakılırsa `null` = "Tümü"; Enter ya da odak kaybında kaydeder). Loca satırında "Loca" rozeti; rezervasyonlu satırda "Rezervasyonlu" rozeti.
- Toplu çubuk (en az bir seçim varken): "`{n}` masa seçili"; "Kategori" seçimi + "Kategoriyi uygula"; "Satılabilir sandalye" alanı + "Sayıyı uygula"; "Satışa aç", "Satışı kapat", "Beklemeye al". Engelli masalar varsa düğmenin altında "`{k}` masa atlanamaz: `{neden}`" bilgisi gösterilir ve düğme devre dışıdır (karar sunucunundur; istemci yalnızca önden bilgi verir).
- Satış kuralları formu (başlık "Satış kuralları"): anahtarlar "Paylaşımlı masa" (ipucu "Kapalıyken masa yalnızca bütün olarak satılır"), "Tek sandalye bırakan alımı engelle", "Localar online satılsın"; alanlar "Tutma süresi (dk)", "Sipariş başına azami adet", "Satış başlangıcı", "Satış bitişi" (`datetime-local`, değer `dateToZonedWallClock` ile); düğme "Kuralları kaydet". `canEdit` değilse form salt okunurdur.
- Bildirimler (mevcut toast): başarıda "`{n}` masa güncellendi" / "Satış kuralları kaydedildi"; hatada sunucu mesajı; alan hataları alanın altında.
- Canlı: veri `useQuery({ queryKey: [...realtimeKeys.seats(eventId), "overview"], queryFn: seatingOverviewAction, initialData })`; `useEventStream(eventId)` `allocation.changed` / `seats.changed` geldiğinde yeniden çeker. Eylem başarısından sonra aynı anahtar geçersiz kılınır.

- [ ] **Step 1: Başarısız testi yaz**

```ts
const t = (o: Partial<SeatingTable>): SeatingTable => ({ id: "x", label: "X", capacity: 8, sellableSeats: null, effectiveSellable: 8,
  category: "standard", allocation: "pending", isLoca: false, hasActiveReservation: false, ...o });
it("seatingTotals tahsise ve kategoriye göre masa ve sandalye toplar", () => {
  const totals = seatingTotals([t({ allocation: "online", category: "vip", effectiveSellable: 6 }), t({ allocation: "online" }),
    t({ allocation: "casino", category: "vip" }), t({ allocation: "pending", category: "premium" }), t({ allocation: "closed" })]);
  expect(totals.byAllocation).toEqual({ pending: { tables: 1, seats: 8 }, casino: { tables: 1, seats: 8 },
    online: { tables: 2, seats: 14 }, closed: { tables: 1, seats: 8 } });
  expect(totals.byCategory).toEqual({ standard: { tables: 1, seats: 8 }, premium: { tables: 1, seats: 8 }, vip: { tables: 1, seats: 6 } });
});
it.each([
  [{ allocation: "casino" }, "online", true, "Casino'ya ayrılmış"],
  [{ allocation: "pending", isLoca: true }, "online", false, "Localar online satışa kapalı"],
  [{ allocation: "pending", isLoca: true }, "online", true, null],
  [{ allocation: "pending", isLoca: true }, "closed", false, null],
  [{ allocation: "online" }, "online", true, "Zaten bu durumda"],
  [{ allocation: "online" }, "pending", true, null],
] as const)("saleMoveBlocker(%j, %s, locaOnline %s) = %j", (o, move, locaOnline, expected) =>
  expect(saleMoveBlocker(t(o), move, { locaOnline })).toBe(expected));
it("planColors seçilen kipe göre her masaya geçerli bir renk verir", /* her değer /^#[0-9a-f]{6}$/i; allocation kipinde ALLOCATION_COLORS[t.allocation] */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/view-model.test.ts` → FAIL; `view-model.ts` yaz → PASS.
- [ ] **Step 3:** Sayfayı ve bileşenleri yaz. Rozet tonları mevcut `Badge` varyantları ve `CHIP_TONES` kalıbıyla; sınıflar `cn()` ile birleştirilir.
- [ ] **Step 4:** Tarayıcıda doğrula (Entertainment yöneticisi; 4 masalı, biri loca olan etkinlik): tek masa VIP + satılabilir 6 kaydolur ve yenilemede korunur; üç masa seçilip "Premium" uygulanır; "Satışa aç" sonrası rozet "Online satış" olur; loca için "Satışa aç" devre dışı ve neden görünür; ikinci sekmede açık aynı sayfa yenilemeden güncellenir; kurallar formu kaydolur ve tarih alanları Kıbrıs saatiyle geri gelir; yalnızca `ticketing:view` izinli kullanıcıda tüm denetimler salt okunur. Koyu **ve** açık temada rozet, özet şeridi, plan açıklaması ve devre dışı düğme metinlerinin kontrastı yeterli; 375 px'te liste yatay kaydırılır, sayfa taşmaz.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(seating): Masalar ve Satış ekranı`

---

### Task 9: Casino tahsis ekranı, kısa kodun arayüzü ve mevcut E2E'lerin uyarlanması

**Files:**
- Create: `src/app/(app)/reservations/[eventId]/allocation/page.tsx`, `loading.tsx`, `src/features/seating/components/casino-allocation.tsx`, `e2e/support/departments.ts`
- Modify: `src/features/seating/view-model.ts`, `src/app/(app)/reservations/[eventId]/page.tsx`, `src/app/(app)/reservations/[eventId]/new/page.tsx`, `src/app/(app)/reservations/[eventId]/[reservationId]/page.tsx`, `src/features/reservations/components/reservation-list.tsx`, `e2e/support/ui.ts`, `e2e/support/offline.ts`, `e2e/event-flow.spec.ts`, `e2e/import.spec.ts`, `e2e/planning-stages.spec.ts` (ve tam koşuda kırmızı çıkan diğer mevcut spec'ler)
- Test: Modify `tests/features/seating/view-model.test.ts`

**Interfaces:**
- Consumes: Task 7 `loadSeatingOverview`, `casinoOverviewAction`, `SeatingTable`; Task 4 `allocateToCasinoAction`, `releaseFromCasinoAction`; Task 8 `ALLOCATION_COLORS`, `planColors`, `allocation-badge.tsx`; Task 5 `bookingCode` (liste öğesi ve ayrıntı satırı), `AvailableTable.allocation`; `<FloorPlanSwitcher>`; `useEventStream`, `realtimeKeys.seats`; mevcut `ConfirmDialog` (`components/ui/confirm-dialog.tsx`).
- Produces:
  - `casinoMove(table: Pick<SeatingTable, "allocation" | "hasActiveReservation">): "allocate" | "release" | null` (`view-model.ts`) — `pending` → `"allocate"`; `casino` ve rezervasyonsuz → `"release"`; diğerleri `null`.
  - `<CasinoAllocation eventId initial={SeatingOverview} canEdit={boolean} />` (istemci).
  - `e2e/support/ui.ts`: `allocateAllToCasino(page: Page, eventId: string): Promise<void>` — tahsis sayfasına gider, "Beklemedeki tüm masaları seç" → "Casino'ya ayır", "Casino'ya ayrıldı" durum bildirimini bekler.
  - `e2e/support/departments.ts`: `type Dept = { username: string; fullName: string; label: string }`, `createManager(admin: Page, dept: Dept, password: string): Promise<void>`, `openSession(browser: Browser, dept: Dept, password: string): Promise<{ context: BrowserContext; page: Page }>` (`planning-stages.spec.ts`'teki yerel işlevlerden taşınır; spec bunları içe aktarır).

Tahsis sayfası (`/reservations/[eventId]/allocation`): `loadSeatingOverview`; `reservations:view` yoksa `ForbiddenError`; `canEdit = can(actor, "reservations", "edit")` ve etkinlik kapanmamış. Geri bağlantısı "Rezervasyonlar" (`/reservations/[eventId]`), `h1` "Masa tahsisi", açıklama "Rezervasyon yapacağınız masaları ayırın. Ayırdığınız masalar online satışa kapanır; rezerve etmediklerinizi serbest bırakabilirsiniz." `metadata.title = "Masa tahsisi | EventFlow"`.

Ekran (metinler birebir):
- Özet: "Casino: `{n}` masa · `{k}` kişilik", "Beklemede: `{n}` masa", "Online satış: `{n}` masa", "Kapalı: `{n}` masa".
- Plan: `planColors(tables, "allocation")`; `casinoMove(...) === null` olan masalar `disabledIds` (soluk, tıklanamaz); tıklama ve "Alan seç" seçimi değiştirir. Renk açıklaması etiket metinleriyle.
- Liste: "Masa", "Kapasite", "Tahsis", "Durum" ("Rezervasyonlu" / "Boş"); onay kutuları yalnızca işlem yapılabilir satırlarda.
- Düğmeler: "Beklemedeki tüm masaları seç", "Casino'ya ayır" (seçimde `allocate` olanlar varken), "Serbest bırak" (seçimde `release` olanlar varken; onay "Seçili `{n}` masa serbest bırakılsın mı? Entertainment bu masaları satışa açabilir."). Bildirimler: "`{n}` masa Casino'ya ayrıldı", "`{n}` masa serbest bırakıldı"; hatada sunucu mesajı (ör. "Etkin rezervasyonu olan masalar serbest bırakılamaz: A1").
- Canlı: `useQuery({ queryKey: [...realtimeKeys.seats(eventId), "casino"], queryFn: casinoOverviewAction, initialData })` + `useEventStream`.

Diğer arayüz değişiklikleri:
- `/reservations/[eventId]` başlık eylemlerine (`reservations:view` olan herkese) "Masa tahsisi" bağlantısı (`buttonVariants({ variant: "outline" })`).
- `ReservationList` satırı: misafir adının altında "Kod: `{bookingCode}`" (`font-mono`); sayfa `items` eşlemesine `bookingCode` ekler.
- Rezervasyon ayrıntısı: "Rezervasyon kodu" satırı (`font-mono`, seçilebilir metin).
- Yeni rezervasyon sayfası: hiçbir masa `casino` değilse form yerine "Casino'ya ayrılmış masa yok. Önce masa tahsisi yapın." ve "Masa tahsisi" bağlantısı.

Mevcut E2E uyarlaması (beklentiler gevşetilmez, yalnızca eksik adım eklenir):
- `e2e/support/offline.ts` `seedEvent`: `addTablesAndSave`'den sonra `allocateAllToCasino(page, eventId)`.
- `e2e/event-flow.spec.ts`, `e2e/import.spec.ts`: masalar kaydedildikten sonra, ilk rezervasyondan önce `allocateAllToCasino`.
- `e2e/planning-stages.spec.ts`: Casino "Casino tahsisi tamam" demeden önce tahsis sayfasında **yalnızca T1**'i ayırır; Entertainment "Satışı aç"tan önce "Masalar ve Satış" ekranında T2'yi "Satışa aç" yapar. Kilit beklentileri aynı kalır (T1 rezervasyonlu → donuk; T2 online ve biletsiz → taşınır). `createManager`/`sessionFor` `e2e/support/departments.ts`'ten gelir.

- [ ] **Step 1: Başarısız testi yaz**

```ts
it.each([
  [{ allocation: "pending", hasActiveReservation: false }, "allocate"],
  [{ allocation: "casino", hasActiveReservation: false }, "release"],
  [{ allocation: "casino", hasActiveReservation: true }, null],
  [{ allocation: "online", hasActiveReservation: false }, null],
  [{ allocation: "closed", hasActiveReservation: false }, null],
] as const)("casinoMove(%j) = %s", (table, move) => expect(casinoMove(table)).toBe(move));
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/view-model.test.ts` → FAIL; `casinoMove` yaz → PASS.
- [ ] **Step 3:** Tahsis sayfasını, bileşeni ve diğer arayüz değişikliklerini yaz.
- [ ] **Step 4:** Tarayıcıda doğrula (Casino yöneticisi): beklemedeki iki masa ayrılır; ayrılan masa yeni rezervasyon formunun masa listesine girer, ayrılmayan girmez; rezervasyonlu masa seçilemez; boş Casino masası onayla serbest kalır ve Entertainment'ın zili artar; liste ve ayrıntıda kod görünür; Entertainment'ın açık "Masalar ve Satış" sekmesi yenilemeden güncellenir. Koyu **ve** açık temada kontrast; 375 px'te taşma yok.
- [ ] **Step 5:** `e2e/support/departments.ts` ve `allocateAllToCasino`'yu yaz; mevcut spec'leri yukarıdaki gibi uyarla. `npm run test:e2e` (tam koşu, şerit portları) → yeşil. Listede olmayan bir spec kırmızıysa aynı kalıpla (eksik tahsis adımı) düzeltilir; başka nedenle kırmızıysa dur ve bildir.
- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test` → yeşil. İki commit: `feat(seating): Casino masa tahsisi ekranı ve rezervasyon kodu gösterimi`, `test(e2e): mevcut akışlara Casino tahsis adımı`

---

### Task 10: Uçtan uca doğrulama

**Files:**
- Create: `e2e/seating.spec.ts`
- Modify: `e2e/support/db.ts` (`seatSlotCount`, `tableAllocation`)

**Interfaces:**
- Consumes: `createManager`, `openSession`, `Dept` (`e2e/support/departments.ts`); `createEvent`, `addTablesAndSave`, `publishEvent`, `fillReservation` (`e2e/support/ui.ts`); `withDb` (`e2e/support/db.ts`); `test`, `expect`, `EMPTY_STATE` (`e2e/support/fixtures.ts`); Task 8 ve Task 9 ekranlarının erişilebilir adları (yukarıdaki birebir metinler).
- Produces: `seatSlotCount(eventName: string, tableLabel: string): Promise<number>`, `tableAllocation(eventName: string, tableLabel: string): Promise<string>` (`e2e/support/db.ts`).

- [ ] **Step 1:** `e2e/seating.spec.ts` (`test.describe.configure({ mode: "serial" })`; parolalar koşu başına rastgele; etkinlik "E2E Masa Tahsisi"):
  1. Yönetici Entertainment ve Casino yöneticilerini, etkinliği ve dört masayı (A1 8, A2 8, A3 6, A4 4) oluşturur, etkinliği yayımlar.
  2. Entertainment etkinlik ayrıntısında "Etkinlik bölümleri" çubuğunda "Masalar ve Satış"ı görür, "Finans"ı görmez; ekrana geçer. A1'i VIP yapar ve satılabilir sandalyeyi 6'ya indirir; A2 ve A4'ü seçip "Premium" uygular. Yenilemeden sonra değerler korunur.
  3. Casino tahsis ekranında A3'ü ayırır. Entertainment'ın **açık duran** sayfasında A3 satırı yenilemeden "Casino" olur (`expect.poll`, en çok 10 sn).
  4. Entertainment A1 ve A2'yi "Satışa aç" yapar; `seatSlotCount` A1 için 6, A2 için 8, A3 için 0 döner. A3 seçiliyken "Satışa aç" devre dışıdır ve "Casino'ya ayrılmış" nedeni görünür.
  5. Casino yeni rezervasyon formunda masa seçeneklerinde yalnızca A3'ü görür; A3'e rezervasyon yapar. Ayrıntıda "Rezervasyon kodu" `/^R[2-9A-HJ-NP-Z]{6}$/` ile eşleşir; aynı kod listede görünür.
  6. Casino A3'ü serbest bırakmayı dener: tahsis ekranında A3 seçilemez ("Rezervasyonlu"). Rezervasyonu iptal eder; A3'ü serbest bırakır. `tableAllocation(…, "A3")` `pending` olur; Entertainment'ın okunmamış bildirim sayısı 1 artar ve bildirim bağlantısı "Masalar ve Satış" ekranına götürür.
  7. Entertainment satış kurallarında "Tutma süresi (dk)" alanını 15 yapıp "Kuralları kaydet" der; "Satış kuralları kaydedildi" bildirimi çıkar ve yenilemede alan 15 gösterir.
  8. Casino yöneticisi `/events/{id}/tables` adresine doğrudan giderse 403 sayfasını görür; Entertainment yöneticisi `/reservations/{id}/allocation` adresinde aynı sonucu alır.
- [ ] **Step 2:** `npm run test:e2e -- e2e/seating.spec.ts` → yeşil.
- [ ] **Step 3: Tam doğrulama** (şerit `f4`, `faz4/main` ucu): `npm run typecheck && npm run lint && npm test && npm run test:e2e && npm run build` → hepsi yeşil. `npm run db:drop-test && npm test` bir kez daha sıfırdan (migration boş veritabanında tek işlemde uygulanıyor). `git status` temiz; `docs/**`, `ilerleme.html`, `.superpowers/**` hiçbir commit'te yok (`git log --name-only main..HEAD` ile denetle).
- [ ] **Step 4:** Kabul davranışları (sözleşme §1 Faz 4, 1–9) için son tur: her biri için hangi testin yeşil olduğu görev notuna yazılır (bkz. Self-review eşlemesi); eşlemesi olmayan davranış varsa görev kapanmaz.
- [ ] **Step 5:** Commit: `test(e2e): masa sınıflandırma, tahsis ve Casino akışı`

---

## Kapsam dışı

Fiyat girişi ve tavsiye fiyat (Faz 5; bu faz `event_seat_prices`'ı yalnızca yaratır ve okur), sipariş/tutma/bilet ve `ticketCommitments` (Faz 6), satış sitesi (Faz 7), kapıda kodla arama ve "masamı bul" (Faz 8; bu faz kodu üretir ve iç ekranlarda gösterir), arşiv (Faz 9), `is_vip` bayrağının kaldırılması, `STAGE_RULES` değişikliği, para birimi seçimi, rezervasyon listesinde koda göre arama, yerleşim editöründeki kilit metinlerinin güncellenmesi (Sözleşme sorunları 6), süresi dolan tutmaları temizleyen iş.

## Self-review notları

- **Spec kapsamı (sözleşme §1 Faz 4 kabul davranışları → görev/test):** 1 → T1 `satılabilir sandalye kapasiteyi aşamaz`, T3 `kapasiteyi aşan satılabilir reddedilir`; 2 → T1 `etkin rezervasyon yalnızca casino masada`, T5 `casino-allocation.test.ts`, walk-in ve içe aktarma testleri; 3 → T4 `etkin rezervasyonlu masa serbest bırakılamaz` + `rezervasyonsuz masa serbest kalır…`; 4 → T2 `slots.test.ts`, T4 `online yapılan…` / `online'dan çıkarılan…`, T1 `yuva yalnızca online masada`; 5 → T4 `locaOnline kapalıyken…`; 6 → T6 `online masa yokken satış açılamaz`; 7 → T6 `satıştayken Casino'ya ayrılmış rezervasyonsuz masa…`; 8 → T6 `sellable-sync.test.ts`; 9 → T3/T4 olay testleri, T10 adım 3. Teslimat: sınıflandırma ekranı T8, tahsis ekranı T9, kısa kod T5 + T9. T0 listesi (§3.1, §4.6, §5 menü, §6.2) → Task 0; §4.7 → T1 (enum) + T4 (içerik).
- **§4.1 arayüzleri:** `domain/seating.ts`, `lib/short-code.ts` → T1; `settings-service`, `prices`, `slots` → T2; `classification-service` → T3; `allocation-service` → T4; `queries.ts`, `sections.ts`, `event-section-nav.tsx` → T7; mevcut koddaki davranış değişiklikleri → T5 (rezervasyon), T6 (yerleşim, aşama, plan); test yardımcıları → T1 (`setAllocation`, `setFinalPrices`, `setSaleSettings`), T2 (`openOnline`), T9 (`allocateAllToCasino`).
- **Tür tutarlılığı:** `SaleCategory`, `TableAllocation`, `SaleSettings`, `SaleSettingsInput`, `SeatPrice`, `SeatingTable`, `SeatingOverview`, `EventSection`, `seatingActionDefs.*` ve eylem adları (`saveSaleSettingsAction`, `classifyTablesAction`, `allocateToCasinoAction`, `releaseFromCasinoAction`, `setSaleAllocationAction`, `seatingOverviewAction`, `casinoOverviewAction`) tüm görevlerde aynı yazıldı. Sözleşmede olmayan dışa aktarımlar: `removeSeatSlots` (Sözleşme sorunları 4), `DEFAULT_SALE_SETTINGS`, `SeatingOverview` (sözleşmedeki satır içi dönüş türünün adı), `buildReleaseNotification`, `assertCasinoTable`, `visibleEventSections`, görünüm modeli işlevleri, `e2e/support/departments.ts`.
- **Review Focus eşlemesi:** 1 → T1 (üç FK testi), T4 `eşzamanlı rezervasyon ve serbest bırakma…`, T5 `masası serbest bırakılmış iptal rezervasyon…` ve `servis denetimi atlansa da…`; 2 → T2 `yeniden çağırmak…` + `eşzamanlı iki eşitleme…`, T3 `online masada satılabilir değişince…`, T4 yuva testleri, T6 `sellable-sync.test.ts`; 3 → T6 `satılabilir null ise…` + `kapasite satılabilirin altına inince…`; 4 → T3 ve T4 `ForbiddenError` testleri, `casino masanın satış durumu değiştirilemez`, `locaOnline kapalıyken…`; 5 → T1 `masa varsayılanları…` (fabrikasız ekleme), T5 açık tahsisli masalar, T6 açık `pending` masalı kilit testleri, T9 Step 5 tam E2E.
- **Adım taraması:** her görev "başarısız test → kırmızı → imza/uygulama → yeşil → commit" sırasını izler; arayüz görevlerinde (T7–T9) saf görünüm modeli testle, bileşen davranışı tarayıcı adımıyla ve T10 E2E'siyle doğrulanır. İşlev gövdesi yazılmadı; sıra ve mesajlar yalnızca testlerin belirlemediği yerlerde (kilit sırası, hata metinleri) verildi.
- **Orantı:** 11 görev. En büyük iki görev T1 (tek migration zorunluluğu; saf sözlükler aynı görevde çünkü şema onlara dayanır) ve T9 (ekran + mevcut E2E'lerin onarımı; onarım yardımcıya, yardımcı ekrana bağlı). İkisi de iki commit'e bölündü.
