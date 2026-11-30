# Arşiv, Sanatçı Kaydı ve Raporlar (Faz 9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etkinlik `completed` olduğu anda metriklerinin değişmez bir anlık görüntüsünü (arşiv) aynı işlemde yazmak; sanatçıları bir kayıt tablosunda tutup etkinliğe bağlamak; arşivlenmiş etkinlikleri liste/ayrıntı, dönem raporu ve sanatçı karşılaştırması olarak göstermek ve Excel'e aktarmak. Demo satışlar her yerde gerçek gelirden ayrı raporlanır.

**Architecture:** Arşiv, kaynak tablolardan türetilen bir **kopyadır**: `buildArchiveSnapshot` (tek okuma noktası) Faz 5'in `getFinanceSummary`'si, Faz 6'nın `getSalesTotals`'ı ve mevcut tablolardan (masa, rezervasyon, personel) sayıları toplar; `archiveEvent` bunu `event_archives` satırına upsert eder. `changeEventStatus` hedef `completed` iken, etkinlik satırı `FOR UPDATE` kilidi altındaki **aynı işlemde** `archiveEvent` çağırır: arşiv yazılamazsa durum da değişmez. Bu kilit, `lockEvent` (`FOR SHARE`) alan tüm taahhüt yazıcılarını (rezervasyon, tutma, bilet) dışarıda tuttuğundan anlık görüntü yarım yazılmış taahhüt görmez. Okuma tarafı yalnızca `event_archives`'ı okur (canlı tablolara hiç bakmaz): oranlar (`archive/metrics.ts`) ve para toplamları (`archive/money.ts`, kuruş tamsayısı) saf işlevlerdir; dönem raporu (`reports/`) ve sanatçı karşılaştırması (`artists/comparison.ts`) aynı `toArchiveSummary` + `totalsByCurrency` çiftini kullanır. Excel çıktısı mevcut `exceljs` ile üretilir; yetki ve girdi denetimi özellik işlevlerindedir (`exportArchive`, `exportPeriodReport`), rota dosyaları ince bağdaştırıcıdır. Faz 7 ve Faz 8 ile paralel yürür; yalnızca sözleşme §6.1'in Faz 9'a verdiği dosyalara dokunur.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions, route handlers), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Zod 4, TanStack Query, exceljs 4.4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (bağlayıcı) — §0, §1 "Faz 9", §2.5, §2.6, §3, §4.9, §5, §6, §8 (özellikle 24). Faz 4–6 çıktıları §2.1–2.3 ve §4.1–4.3'te tanımlıdır ve bu faz başlarken `main`'dedir. `docs/merit-yeniden-yapilandirma-raporu.md` §1.1, §4.9, §6.5 ("Demo ile oluşturulan siparişler raporlarda ve gelir toplamlarında ayrı işaretlenir").

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Şerit: `f9` (alt şeritler `f9-a`, `f9-b`), her biri kendi worktree'sinde ve kendi veritabanlarıyla (`eventflow_{dev,test,e2e}_f9[_a|_b]`); geliştirme portu `3090 + k`, `E2E_PORT` / `E2E_PROD_PORT` = `3500 + 2k` / `+1` (k: `f9` = 0, `f9-a` = 1, `f9-b` = 2). Ortak `eventflow_test` veritabanında test **koşulmaz**. Kurulum tarifi: `docs/superpowers/plans/2026-11-26-faz2-3-paralel-yurutme.md` "Yalıtım tarifi".
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa, rota işleyicisi ya da eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Arayüz metinleri, hata mesajları, test adları ve kod yorumları Türkçedir; tanımlayıcılar İngilizcedir.
- **Dosya sahipliği (sözleşme §6.1, Faz 9):** yaratılabilir: `src/features/{archive,artists,reports}/**`, `src/app/(app)/{archive,artists,reports}/**`, tek migration, `tests/helpers/archive.ts`, `tests/features/{archive,artists,reports}/**`, `e2e/archive.spec.ts`. Değiştirilebilir: `src/db/schema/{archive,events}.ts`, `src/features/events/{service,schemas,queries}.ts`, `src/features/events/components/{event-form,event-detail-parts}.tsx`, `src/features/archive/ready.ts`. **Başka hiçbir dosyaya dokunulmaz** (`nav.ts`, `policy.ts`, `sections.ts`, `src/db/schema/index.ts`, `tests/helpers/{factories,actors,db}.ts`, `e2e/support/**`, `tests/db/**`, `tests/features/events/**`, `src/features/{finance,ticketing,seating,check-in,import}/**`, `src/app/(app)/events/**`, `package.json` dahil). Gerekirse görev durur ve entegratöre not bırakır.
- Faz 7 ve Faz 8 aynı anda yürür: `features/check-in/**`, `features/find-table/**`, `satis/**` okunmaz/tüketilmez. Faz 8'den yalnızca **şema** (F8-T1, `temel-w3`'te F9-T1'den önce birleşir) görünür.
- Yetki yalnızca `can/authorize` (`src/features/auth/policy.ts`); modül `archive` (Faz 4 T0'da eklendi; tavan yalnızca Entertainment). Eylemler `defineAction` (`src/lib/action.ts`); iş kuralı hatası `DomainError`. `actor.role ===` karşılaştırması yazılmaz. `actions.ts` dosyaları yalnızca `defineAction(...)` sonucu dışa aktarır (`tests/lint/actions-use-define-action.test.ts`).
- **Para:** veritabanında `numeric(12,2)`, TS'te `string`. Para üzerinde `Number`/`parseFloat` ile **aritmetik yapılmaz**; toplama/çıkarma yalnızca `src/features/archive/money.ts` (kuruş `bigint`) ya da SQL `numeric` ile. Farklı para birimleri **asla** birbirine eklenmez; toplamlar para birimi başınadır. `Number(...)` yalnızca Excel hücresine yazarken (`moneyCell`) kullanılır.
- **Demo:** `demo_*` sütunları ve "DEMO - gerçek ödeme alınmadı" ibaresi her yüzeyde (liste, ayrıntı, rapor, Excel) ayrı gösterilir; gerçek bilet/gelir toplamı demo içermez.
- **Saat dilimi:** gün/dönem sınırları ve tarih gösterimi `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`) ile; `zonedDayStart` / `zonedNextDayStart` kullanılır, sabit ofset ya da `Europe/Istanbul` yazılmaz. Tarih metni için mevcut `formatDate` (`src/lib/utils.ts`).
- **Migration:** bu fazın **tek** migration'ı `drizzle/0022_faz9_arsiv.sql`'dir (sözleşme §0.1: Faz 7 migration üretmediği için numaralar kayar; Faz 8 = `0021_faz8_checkin_bilet`, Faz 9 = `0022_faz9_arsiv`) ve yalnızca Task 1'e aittir. Sonraki görevler `drizzle/` klasörüne dokunmaz. `drizzle/README.md` Kural 1–4 geçerlidir; bu faz `ALTER TYPE … ADD VALUE` içermez.
- **Arayüz:** yeni bileşenlerde sınıf birleştirme yalnızca `cn()` (`src/lib/utils.ts`) ile; şablon dizgisiyle sınıf birleştirilmez. Mevcut `components/ui` ve `components/layout/page-header.tsx` kullanılır; yeni tasarım dili yok. **Renk kontrastı koyu ve açık temada denetlenir:** uygulama bugün `<html class="dark">` ile açılır, açık tema belirteçleri `globals.css` `:root`'tadır; her yeni ekran tarayıcıda hem `dark` sınıfıyla hem sınıf kaldırılarak (`document.documentElement.classList.remove("dark")`) açılır, metin/arka plan çiftleri en az 4,5:1 (büyük metin 3:1) olmalıdır. Bu yüzden yeni arayüz sabit `text-white` / `bg-slate-900` yerine anlamsal belirteçleri (`text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`) kullanır; durum renkleri (demo rozeti, negatif net) iki temada ayrı ayrı okunur olmalıdır (`text-amber-700 dark:text-amber-300` gibi). 375 px genişlikte sayfa yatay taşmaz (geniş tablolar kendi kabında kaydırılır).
- **Git:** `git add -A` / `git add .` **kullanılmaz**; yalnızca görevin dosyaları adlarıyla eklenir. `docs/**`, `ilerleme.html`, `.superpowers/**` hiçbir zaman commit edilmez. Her commit mesajı şu satırla biter: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.
- Faz 4–6 tablolarının Drizzle dışa aktarım adları tablo adının camelCase'idir (mevcut kural; sözleşme `eventArchives` ile doğrular): `eventFinanceItems`, `orders`, `tickets`, `eventSaleSettings`, `eventSeatPrices`; sütun alanları da öyle (`eventTables.allocation`, `.sellableSeats`, `.saleCategory`, `tickets.checkInGate`, `reservations.checkInGate`, `orders.isDemo`). Kodda ad farklı çıkarsa yalnızca içe aktarma/alan adı düzeltilir, davranış değişmez.

## Kararlar

1. Karar: migration `0022_faz9_arsiv` — Faz 7 migration üretmiyor, journal testi boş numara kabul etmiyor (§0.1) — yanlışsa (Faz 7 sonradan migration üretirse): T1'in migration commit'i düşürülüp `0023` olarak yeniden üretilir; kod değişmez.
2. Karar: `artists` tablosu `src/db/schema/archive.ts`'te; `events.ts` ↔ `archive.ts` döngüsel içe aktarımı yalnızca tembel `references(() => …)` geri çağrılarında kullanılır — sözleşme §2.5 dosya listesi ve `index.ts`'e dokunmama kuralı — yanlışsa (drizzle-kit döngüde yüklenemezse): `artists` `events.ts`'e taşınır (o da Faz 9'un dosyası), SQL aynı kalır.
3. Karar: §2.5'te `null` yazmayan anlık görüntü sütunları (`event_name`, `starts_at`, `currency`, `archived_at`) `NOT NULL` — tamamlanan etkinlikte hepsi vardır — yanlışsa: tek sütun gevşetme migration'ı.
4. Karar: sanatçı ad anahtarı kendi işleviyle (`artistNameKey`: kırp, boşlukları teke indir, `toLocaleUpperCase("tr")`); Faz 6'nın `nameKey`'i kullanılmaz — o harf dışını atar ve ASCII'ye indirger ("2Cellos" ile "Cellos", "Işıl" ile "Isil" çakışırdı), §2.5 yalnızca büyük harf + boşluk sadeleştirme der — yanlışsa: iki sanatçı adı yalnızca aksanla ayrışıyorsa ayrı kayıt olur; anahtar işlevi tek dosyada değişir, satırlar yeniden anahtarlanır.
5. Karar: etkinlik formunda sanatçı **kayıt adlarından oluşan bir `datalist`** ile seçilir; istek yalnızca `artistName` taşır, sunucu adı anahtarla kayıtta arar: eşleşirse `artist_id` bağlanır ve `artist_name` kaydın yazımıyla doldurulur, eşleşmezse serbest metin (`artist_id = null`) kalır. Güncellemede metin değişmemişse ve bağ varsa bağ korunur — formu besleyen `events/[id]/page.tsx`, `event-dialogs.tsx`, `event-board.tsx`, `new-event-wizard.tsx` Faz 9'un dosyası değil; forma `artistId` geçirilemez. Şema girdisi değişmediği için hiçbir çağıran kırılmaz — yanlışsa (kimlikle açılır liste istenirse): `schemas.ts`'e `artistId` eklenir ve dört çağıran dosya entegratörce güncellenir.
6. Karar: formun sanatçı önerileri eylemi `events:view` ile korunur ve yalnızca etkin sanatçıların `{ id, name }` çiftini döner; kaydetme mevcut `events:create` / `events:edit` ile — §3.2 "sanatçı listesi `archive:view`" tam kaydı (tür, not, karşılaştırma) kasteder; sanatçı adı zaten etkinlikte görünür — yanlışsa: eylem kapısı `archive:view` yapılır, arşiv izni olmayan kullanıcı öneri görmez ama serbest metin yazabilir.
7. Karar: sanatçı adı değişince bağlı etkinliklerin `artist_name` metni güncellenmez (sözleşme: "görünen ad / anlık görüntü"); arşivde etkinliği olan sanatçı **silinemez** (`conflict`), pasife alınır — FK `set null` karşılaştırma geçmişini sessizce koparırdı — yanlışsa: silme serbest bırakılır (tek denetim satırı).
8. Karar: rezervasyon metrikleri — iptaller hiç sayılmaz; `reservation_count` = `pending + confirmed + checked_in + no_show`; `reservations_no_show` = `no_show` **+ tamamlanma anında hâlâ `pending`/`confirmed` olanlar** (gelmemiş sayılır; rezervasyon satırları değiştirilmez); `guests_expected` / `guests_checked_in` aynı kümelerin `guest_count` toplamı (bilet içermez) — tamamlanan etkinlikte giriş yapmamış rezervasyon fiilen no-show'dur ve §4.9 no-show oranı ister — yanlışsa: kapı kullanılmayan etkinlikte no-show %100 görünür; tek SQL süzgeci değişir, "Arşivi yeniden oluştur" düzeltir.
9. Karar: masa metrikleri — `casino_seat_count` = `casino` masaların **kapasite** toplamı (Faz 5 Casino payı tanımıyla aynı); `online_table_count` / `sellable_seat_count` = tamamlanma anında `online` masalar ve `effectiveSellable` toplamı (`pending`/`closed` sayılmaz) — satışa fiilen açılan stok — yanlışsa: doluluk paydası değişir; tek toplam ifadesi.
10. Karar: `fnb_staff_count` = `is_active` atamalardaki tekil `staff_id` sayısı + `is_active` `event_extra_staff` satır sayısı — pasife alınmış atama gece çalışmamıştır — yanlışsa: `is_active` süzgeci kaldırılır.
11. Karar: oranlar salonun fiziksel durumunu anlatır, **demo biletler dahildir**; para ve bilet adedi sütunları demo'yu ayrı tutar. Doluluk = (`tickets_sold + demo_tickets_sold`) / `sellable_seat_count`; katılım = (`guests_checked_in + tickets_checked_in`) / (`guests_expected + tickets_sold + demo_tickets_sold`); no-show = `reservations_no_show` / `reservation_count`; payda 0 ise `null` ("—"). Yüzde, bir ondalık, tamsayı aritmetiğiyle — `tickets_checked_in`'in demo karşılığı sütunu yok (bkz. Sözleşme sorunları 2), demo bilet de sandalye tutar ve kapıdan girer — yanlışsa: oran işlevi tek dosyada (`archive/metrics.ts`) gerçek-yalnız hâle getirilir; saklanan veri değişmez.
12. Karar: `details.gates` hem `tickets.check_in_gate` (Faz 6 şeması) hem `reservations.check_in_gate` (Faz 8 T1 şeması) sütunlarından üretilir; Faz 8'in servis kodu tüketilmez; kapısı boş girişler `gate: null` grubunda — §2.5 "kapı dağılımı" ister, sütun F9-T1'den önce `temel-w3`'tedir — yanlışsa (Faz 8 şeması gecikir/ad değişirse): rezervasyon kapı sayımı çıkarılır, yalnızca bilet kapıları kalır.
13. Karar: `details` biçimi `ArchiveDetails = { categories, financeItems, gates }` (Task 1'de tür olarak sabit); etiketler (kategori, kalem adı) de kopyalanır — okuma tarafı canlı tabloya bakmasın — yanlışsa: alan eklemek geriye uyumludur (jsonb).
14. Karar: "Arşivi yeniden oluştur" yalnızca `completed` etkinlikte çalışır; arşiv satırı yoksa oluşturur (`revision` 1), varsa `revision + 1`; iptal edilen etkinlik arşivlenmez — §1 kabul 2 ve §8.24 — yanlışsa: iptal edilen etkinlikler raporda hiç görünmez; istenirse durum denetimi genişletilir.
15. Karar: dönem raporu arşivdeki `starts_at`'e göre süzer (arşivlenme tarihine göre değil); `from`/`to` Kıbrıs takvim günleridir, ikisi de dahil; en çok 5 yıl (1830 gün); varsayılan dönem içinde bulunulan Kıbrıs takvim yılının 1 Ocak'ı – bugün — "dönemsel rapor" etkinlik tarihini kasteder — yanlışsa: süzgeç sütunu tek yerde değişir.
16. Karar: Excel'de para hücreleri **sayıdır** (`numFmt "#,##0.00"`), tarih hücreleri Kıbrıs saatiyle biçimlenmiş **metindir**; toplam satırları sunucuda kuruş tamsayısıyla hesaplanıp yazılır (Excel formülü yok) — kullanıcı sütunu toplayabilsin, saat dilimi kayması olmasın; `numeric(12,2)` (≤ 12 basamak) `double`'da tam gösterilir — yanlışsa: hücreler metne çevrilir (`moneyCell` tek işlev).
17. Karar: "Net (gerçekleşen)" = `ticket_revenue + actual_other_income − actual_expense` (demo hariç), saklanmaz, okunurken hesaplanır — §2.5 "oranlar saklanmaz" ilkesiyle aynı — yanlışsa: tanım `toArchiveSummary`'de tek satır.
18. Karar: sanatçı karşılaştırması yalnızca **kayıtlı** sanatçılar içindir (`event_archives.artist_id`); serbest metin sanatçılı etkinlikler arşiv ve dönem raporunda görünür, karşılaştırmada görünmez — karşılaştırma anahtarı kimliktir — yanlışsa: ada göre gruplama eklenir.
19. Karar: şema testleri `tests/features/archive/schema.test.ts`'te (mevcut `tests/db/` düzeninde değil) ve etkinlik–sanatçı testleri `tests/features/artists/` altında — `tests/db/**` ve `tests/features/events/**` Faz 9'un sahipliğinde değil — yanlışsa: dosyalar taşınır.
20. Karar: testlerde "gerçek" sipariş, `createPaidOrder` ile ödenen demo siparişin `is_demo = false` yapılmasıyla üretilir (`markOrderReal`) — tek sağlayıcı demo olduğundan API yoluyla gerçek sipariş üretilemez — yanlışsa (Faz 6 `orders` üzerinde buna engel bir kısıt koyduysa): yardımcı sipariş + bilet satırlarını doğrudan ekler.
21. Karar: tamamlanma, etkinlik satırını kilitlemeyen yazıcıları (kapıda check-in) beklemez; tamamlanmayla yarışan ya da sonradan gelen giriş ve geç girilen gerçekleşen gider arşive "Arşivi yeniden oluştur" ile alınır — bu yazıcılar Faz 8'in dosyalarında, §8.24 de yeniden oluşturmayı bunun için öngörür — yanlışsa: arşivdeki katılım, yeniden oluşturulana dek eksik kalır; kalıcı çözüm tamamlanmış etkinlikte girişi engellemektir (Faz 8'in alanı).

## Sözleşme sorunları

1. §2.5 `event_archives` anlık görüntü sütunlarında `null`/`not null` yalnızca dördü için yazılı. En yakın okuma uygulandı (Karar 3).
2. §4.3 `getSalesTotals.checkedIn`'in demo biletleri içerip içermediği yazmıyor ("`issued`/`revenue` demo hariç" yalnızca o iki alanı anar) ve §2.5'te `demo_tickets_checked_in` sütunu yok. En yakın okuma: `checkedIn` tüm `issued` biletleri (demo dahil) sayar; `tickets_checked_in` onu aynen kopyalar, oran paydaları demo'yu içerir (Karar 11). Testler yalnızca gerçek biletleri kapıdan geçirir; iki okumada da geçer.
3. §4.2 `tests/helpers/finance.ts` imzasız anılıyor; §2.1–2.3 Drizzle dışa aktarım adlarını vermiyor. Bu plan finans kalemlerini kendi yardımcısıyla (`tests/helpers/archive.ts`, doğrudan ekleme) kurar ve camelCase adlandırmayı varsayar (Global Constraints son madde).
4. §1 Faz 9 kabul 5 ("sanatçı kayıttan seçilir") ile §6.1 sahipliği: formu besleyen sayfa/iletişim kutuları Faz 9'a verilmemiş; kimlikle seçim yapılamıyor. Karar 5 ile çözüldü. Aynı nedenle etkinlik ayrıntısından arşive bağlantı yok (`EVENT_SECTIONS`'ta arşiv öğesi yok, §4.1); arşive yalnızca menüden (`/archive`) ulaşılır.
5. §6.3 "F9, F8'den bir şey tüketmez" der; §2.5 "kapı dağılımı" ise rezervasyon kapısı için Faz 8 şemasına (`reservations.check_in_gate`, §2.4) dayanır. Yalnızca sütun okunur (Karar 12).
6. §2.5 `name_key` tarifi ile §4.3 `nameKey` farklı iki normalleştirmedir; ad benzerliği karışıklığa açık. Faz 9 `artistNameKey` adını kullanır (Karar 4).
7. §6.1 Faz 9'a `events/queries.ts` ve `event-detail-parts.tsx` için değiştirme izni veriyor; bu planda ikisine de gerek olmadı (dokunulmaz).
8. Mevcut `tests/features/events/*.test.ts` Faz 9'un dosyası değil; `createEvent`/`updateEvent` dönüşüne `artistId` eklenmesi ya da `changeEventStatus`'ün arşiv yazması bu testlerden birini kırarsa görev durur ve entegratöre bildirir (test dosyası Faz 9'ca değiştirilmez).

## Review Focus

1. **Arşivin sonradan değişmesi:** okuma tarafının canlı tabloya (masa, personel, sipariş, finans, sanatçı adı) bakması ya da `details`'in kimlik saklayıp etiketi sonradan çözmesi. Tamamlandıktan sonra tüm kaynak satırlar değiştirilir/silinir; arşiv satırı ve ayrıntı görünümü birebir aynı kalır. (Task 4 değişmezlik testi, Task 6 görünüm testi)
2. **Yarım tamamlama:** durum `completed` olup arşiv yazılmaması ya da tersi; çift tıklamada iki arşiv/`revision` 2. Arşiv yazımı hata verirse durum `active` kalır; eşzamanlı iki tamamlamadan biri `conflict` alır ve `revision` 1'dir. (Task 4)
3. **Demo sızıntısı:** demo biletin `tickets_sold` / `ticket_revenue`'ya, dönem toplamına, "Net"e ya da Excel'in gerçek sütununa karışması. (Task 3 anlık görüntü testi, Task 7 toplam testi, Task 8 Excel testi)
4. **Dönem sınırı:** gece yarısına yakın başlayan etkinliğin UTC gününe göre yanlış aya düşmesi; yaz saati geçiş günlerinde (23/25 saatlik gün) sınırın bir saat kayması; bitiş gününün dışarıda kalması. (Task 7 `periodBounds` ve rapor testleri)
5. **Para kesinliği ve para birimi karışması:** `Number` ile toplama (`0.10 + 0.20`), negatif netin yanlış biçimlenmesi, TRY ile EUR'nun tek toplamda birleşmesi. (Task 6 `money.ts` testleri, Task 7 `totalsByCurrency` testi)

---

## Paralel yürütme

Bağımlılık grafiği (ok: "önce biter"):

```
T1 ──┬──> T2 ───────────> T5 ──┐
     └──> T3 ──┬──> T4 ────────┼──> T9 ──> T10
               └──> T6 ──> T7 ─┴──> T8 ──┘
```

| Dalga | Görevler (eşzamanlı) | Şerit | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f9 (`temel-w3` üzerinde) | Faz 4–6 `main`'de; F8-T1 (`0021_faz8_checkin_bilet`) `temel-w3`'e birleşmiş |
| 2 | T2 ‖ T3 | f9-a, f9-b | T1 `temel-w3`'te, `faz9/main` ondan açılmış |
| 3 | T4 ‖ T6 | f9-a, f9-b | Dalga 2 `faz9/main`'de |
| 4 | T5 ‖ T7 | f9-a, f9-b | Dalga 3 birleşmiş (T5, T4'ten sonra: ikisi de `events/service.ts`'e dokunur) |
| 5 | T8 ‖ T9 | f9-a, f9-b | Dalga 4 birleşmiş |
| 6 | T10 | f9 | Dalga 5 birleşmiş |

Görev → sahip olduğu dosyalar (bir dosya bir dalgada yalnızca bir görevde görünür; listelenmeyen dosyaya dokunulmaz):

| Görev | Dalga | Sahip olduğu dosyalar |
| --- | --- | --- |
| T1 | 1 | `src/db/schema/archive.ts`, `src/db/schema/events.ts`, `drizzle/0022_faz9_arsiv.sql`, `drizzle/meta/0022_snapshot.json`, `drizzle/meta/_journal.json`, `tests/helpers/archive.ts` (yeni), `tests/features/archive/schema.test.ts` (yeni) |
| T2 | 2 | `src/features/artists/{name-key,schemas,service,action-defs,actions}.ts` (yeni), `tests/features/artists/{name-key,service,actions}.test.ts` (yeni) |
| T3 | 2 | `src/features/archive/snapshot.ts` (yeni), `tests/features/archive/snapshot.test.ts` (yeni) |
| T4 | 3 | `src/features/events/service.ts`, `src/features/archive/{schemas,service,action-defs,actions}.ts` (yeni), `tests/features/archive/{completion,completion-rollback,rebuild}.test.ts` (yeni) |
| T5 | 4 | `src/features/events/service.ts`, `src/features/events/components/event-form.tsx`, `src/features/artists/resolve.ts` (yeni), `src/features/artists/{action-defs,actions}.ts`, `tests/features/artists/event-link.test.ts` (yeni) |
| T6 | 3 | `src/features/archive/{money,metrics,read}.ts` (yeni), `tests/features/archive/{money,metrics,read}.test.ts` (yeni) |
| T7 | 4 | `src/features/reports/{period,totals,service}.ts` (yeni), `src/features/artists/comparison.ts` (yeni), `tests/features/reports/{period,totals,service}.test.ts` (yeni), `tests/features/artists/comparison.test.ts` (yeni) |
| T8 | 5 | `src/features/archive/{xlsx,export}.ts` (yeni), `src/features/reports/export.ts` (yeni), `src/app/(app)/archive/[eventId]/export/route.ts` (yeni), `src/app/(app)/reports/export/route.ts` (yeni), `tests/features/archive/export.test.ts`, `tests/features/reports/export.test.ts` (yeni) |
| T9 | 5 | `src/features/archive/format.ts` (yeni), `src/features/{archive,artists,reports}/components/**` (yeni), `src/app/(app)/archive/page.tsx`, `src/app/(app)/archive/[eventId]/page.tsx`, `src/app/(app)/artists/page.tsx`, `src/app/(app)/artists/[id]/page.tsx`, `src/app/(app)/reports/page.tsx` (hepsi yeni), `tests/features/archive/format.test.ts` (yeni) |
| T10 | 6 | `src/features/archive/ready.ts`, `e2e/archive.spec.ts` (yeni) |

Migration sahipliği: yalnızca T1. T1, `temel-w3` dalında **F8-T1'den sonra** birleşir; F8-T1 henüz birleşmemişken üretildiyse migration commit'i düşürülüp yeniden üretilir (README Kural 4) ve şerit veritabanları sıfırlanır.

Arayüz sözleşmesi: görevler yalnızca Interfaces bloklarında yazan adlara dayanır. Üretici görev birleşmeden başlayan görev, imzayı `// SÖZLEŞME: TaskN` yorumlu geçici bir tür bildirimiyle karşılar ve birleşmeden önce gerçek içe aktarmayla değiştirir; geçici bildirim commit'te kalmaz.

---

### Task 1: Şema, migration ve test yardımcıları

**Files:**
- Modify: `src/db/schema/archive.ts` (Faz 4 T0 boş `export {}` olarak yarattı), `src/db/schema/events.ts`
- Create (üretilir): `drizzle/0022_faz9_arsiv.sql`, `drizzle/meta/0022_snapshot.json`; Modify: `drizzle/meta/_journal.json`
- Create: `tests/helpers/archive.ts`, `tests/features/archive/schema.test.ts`

**Interfaces:**
- Consumes (mevcut): `pk`, `tstz`, `timestamps`, `currency` (`src/db/schema/columns.ts`); `users` (`./auth`); `events`, `eventTables` (`./events`); `eventStaffAssignments`, `eventExtraStaff` (`./staffing`); `reservations`, `customers`. Test yardımcıları (değiştirilmez): `tests/helpers/factories.ts` (`createEvent`, `createTable`, `createCustomer`, `createReservation`, `createStaff`, `createShift`, `createAssignment`, `pgErrorCode`), `tests/helpers/planning.ts` `setStage(ex, eventId, stage)`, `tests/helpers/db.ts` `truncateAll()`.
- Consumes (Faz 4–6, sözleşme §4.1, §4.3; `main`'de):
  - `type SaleCategory` (`src/domain/seating.ts`; şema dosyasında göreli `import type`).
  - `tests/helpers/seating.ts`: `openOnline(tx: Tx, eventId: string, tableIds: string[]): Promise<void>`, `setFinalPrices(ex, eventId: string, prices: Partial<Record<SaleCategory, string>>): Promise<void>`.
  - `tests/helpers/ticketing.ts`: `createPaidOrder(db: Db, input: { eventId: string; items: { tableId: string; quantity: number }[]; buyer?: … }): Promise<OrderView>`; `OrderView.orderId: string`, `OrderView.tickets: { ticketId: string; tableId: string; … }[]`.
  - `createTable` fabrikası varsayılanı `allocation: "casino"` (Faz 4); `event_tables` yeni alanları `allocation`, `sellableSeats`, `saleCategory`.
- Produces (şema, `src/db/schema/archive.ts`):
  - `export type ArchiveDetails = { categories: { category: SaleCategory; label: string; issued: number; revenue: string }[]; financeItems: { direction: "expense" | "income"; category: string; label: string; estimatedAmount: string; actualAmount: string | null }[]; gates: { gate: number | null; tickets: number; reservations: number }[] }`
  - `artists` (tablo `artists`): `id pk()`, `name text not null`, `nameKey` `name_key text not null` + `unique("artists_name_key_uq")`, `genre text`, `notes text`, `isActive` `is_active boolean not null default true`, `...timestamps()`.
  - `eventArchives` (tablo `event_archives`): `eventId` `event_id uuid primary key → events.id on delete restrict`; `revision integer not null default 1`; `archivedAt` `archived_at timestamptz not null`; `archivedBy` `archived_by uuid → users.id on delete set null`; `eventName` `event_name text not null`; `startsAt` `starts_at timestamptz not null`; `eventType` `event_type text`; `artistId` `artist_id uuid → artists.id on delete set null`; `artistName` `artist_name text`; `artistFee` `artist_fee numeric(12,2)` (boş olabilir); `currency` (`currency()`); `integer not null default 0`: `tableCount`, `totalCapacity`, `casinoTableCount`, `casinoSeatCount`, `onlineTableCount`, `sellableSeatCount`, `ticketsSold`, `demoTicketsSold`, `ticketsCheckedIn`, `reservationCount`, `reservationsCheckedIn`, `reservationsNoShow`, `guestsExpected`, `guestsCheckedIn`, `fnbStaffCount` (SQL adları snake_case karşılıkları); `numeric(12,2) not null default 0`: `ticketRevenue`, `demoTicketRevenue`, `estimatedExpense`, `actualExpense`, `estimatedOtherIncome`, `actualOtherIncome`; `details jsonb not null default '{}'` + `.$type<ArchiveDetails>()`; `index("event_archives_starts_at_idx")`, `index("event_archives_artist_id_idx")`. Başka kısıt/CHECK eklenmez (sözleşmede yok).
  - `events.artistId` (`events.ts`): `artist_id uuid → artists.id on delete set null`, `index("events_artist_id_idx")`. `artistName` sütunu ve yorumu kalır (yorum "görünen ad / anlık görüntü" olarak güncellenir).
- Produces (`tests/helpers/archive.ts`; `Db` = `typeof db`, `Ex` = `Db | Tx`):
  - `addFinanceItem(ex: Ex, eventId: string, item: { direction: "expense" | "income"; category: string; label: string; estimatedAmount: string; actualAmount?: string | null }): Promise<void>` — `event_finance_items`'a doğrudan ekler.
  - `markOrderReal(ex: Ex, orderId: string): Promise<void>` — `orders.is_demo = false` (Karar 20).
  - `checkInTicket(ex: Ex, ticketId: string, gate: number | null): Promise<void>` — `tickets.checked_in_at = now()`, `check_in_gate = gate`.
  - `getArchiveRow(ex: Ex, eventId: string): Promise<typeof eventArchives.$inferSelect | undefined>`
  - `insertArchive(ex: Ex, o: Partial<typeof eventArchives.$inferInsert> & { startsAt: Date }): Promise<typeof eventArchives.$inferSelect>` — `completed` durumda bir etkinlik (fabrika) + verilen değerlerle arşiv satırı ekler (`eventName` varsayılanı etkinliğin adı, `archivedAt` = `new Date()`, `details` varsayılanı `{ categories: [], financeItems: [], gates: [] }`); rapor testleri tam akışı koşmadan satır kurar.
  - `type Scenario = { event: EventRow; artist: ArtistRow; tables: Record<"C1" | "C2" | "O1" | "O2" | "P1", TableRow>; orders: { realO1: OrderView; demoO2: OrderView; realO2: OrderView } }`
  - `seedScenario(db: Db): Promise<Scenario>` — aşağıdaki sabit senaryoyu kurar (etkinlik `active`, henüz tamamlanmamış).

**Sabit senaryo ("Gala")** — Task 3, 4, 6'nın beklenen değerleri buradan gelir:

| Kaynak | İçerik |
| --- | --- |
| Sanatçı | `name: "Sezen Aksu"`, `nameKey: "SEZEN AKSU"` |
| Etkinlik | `name: "Gala"`, `status: "active"`, aşama `on_sale` (`setStage`), `startsAt: 2027-01-10T18:00:00Z`, `eventType: "Konser"`, `artistId` = sanatçı, `artistName: "Sezen Aksu"` |
| Masalar | `C1`, `C2`: `casino`, kapasite 10 · `O1`: kapasite 8, `standard`, `sellableSeats: null` · `O2`: kapasite 8, `vip`, `sellableSeats: 6` · `P1`: `pending`, kapasite 4. `O1`/`O2` `allocation: "pending"` yaratılır, sonra `db.transaction((tx) => openOnline(tx, eventId, [O1, O2]))` |
| Fiyat | `setFinalPrices`: `standard: "100.00"`, `vip: "250.50"` |
| Siparişler (sırayla) | `realO1`: O1 × 3 → `markOrderReal` (300.00) · `demoO2`: O2 × 2, demo kalır (501.00) · `realO2`: O2 × 1 → `markOrderReal` (250.50) |
| Bilet girişi | `realO1`'in ilk iki bileti `checkInTicket(…, 1)`; demo bilet girmez |
| Rezervasyonlar | C1: `checked_in`, `guestCount: 6`, `checkedInAt` dolu, `checkInGate: 2` · C2: `confirmed`, `guestCount: 4` · C2: `cancelled`, `guestCount: 5` |
| Personel | A: iki vardiyada iki atama · B: bir atama · C: bir atama `isActive: false` · ek personel: 2 etkin + 1 `isActive: false` |
| Finans | gider `artist_fee` "Sanatçı ücreti" 1000.00 / 1200.00 · gider `production` "Sahne" 500.10 / 480.00 · gelir `sponsorship` "Sponsor" 300.00 / 250.25 (tahmini / gerçekleşen; hiçbiri boş değil) |

- [ ] **Step 1: Başarısız şema testini yaz** (`tests/features/archive/schema.test.ts`; `beforeEach(truncateAll)`)

```ts
it("sanatçı ad anahtarı tekildir", async () => {
  await db.insert(artists).values({ name: "Sezen Aksu", nameKey: "SEZEN AKSU" });
  const err = await db.insert(artists).values({ name: "sezen aksu", nameKey: "SEZEN AKSU" }).then(() => null, (e: unknown) => e);
  expect(pgErrorCode(err)).toBe("23505");
});
it("arşiv varsayılanları: sayılar 0, paralar '0.00', details {}, revision 1", async () => {
  const event = await f.createEvent(db, { status: "completed" });
  const [row] = await db.insert(eventArchives)
    .values({ eventId: event.id, archivedAt: new Date(), eventName: event.name, startsAt: event.startsAt }).returning();
  expect(row).toMatchObject({ revision: 1, currency: "TRY", ticketsSold: 0, demoTicketsSold: 0, fnbStaffCount: 0,
    ticketRevenue: "0.00", demoTicketRevenue: "0.00", actualExpense: "0.00", artistFee: null, details: {} });
});
it("etkinlik başına tek arşiv satırı", /* aynı eventId ile ikinci insert → pgErrorCode 23505 */);
it("arşivi olan etkinlik silinemez", /* delete events where id → pgErrorCode 23503 */);
it("sanatçı silinince etkinlikte ve arşivde kimlik boşalır, ad kalır", async () => {
  const [artist] = await db.insert(artists).values({ name: "Tarkan", nameKey: "TARKAN" }).returning();
  const event = await f.createEvent(db, { artistId: artist!.id, artistName: "Tarkan" });
  const archived = await insertArchive(db, { startsAt: new Date(), artistId: artist!.id, artistName: "Tarkan" });
  await db.delete(artists).where(eq(artists.id, artist!.id));
  expect((await db.select().from(events).where(eq(events.id, event.id)))[0]).toMatchObject({ artistId: null, artistName: "Tarkan" });
  expect(await getArchiveRow(db, archived.eventId)).toMatchObject({ artistId: null, artistName: "Tarkan" });
});
it("seedScenario sözleşmedeki satırları kurar", async () => {
  const s = await seedScenario(db);
  expect(Object.keys(s.tables).sort()).toEqual(["C1", "C2", "O1", "O2", "P1"]);
  expect(s.orders.realO1.tickets).toHaveLength(3);
  expect((await db.select().from(orders).where(eq(orders.eventId, s.event.id))).map((o) => o.isDemo).sort()).toEqual([false, false, true]);
  expect(await db.select().from(eventArchives)).toHaveLength(0);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/archive/schema.test.ts` → FAIL (tablolar ve yardımcı yok).
- [ ] **Step 3:** Şemayı yaz (`archive.ts`, `events.ts`). `archive.ts` `events`'i, `events.ts` `artists`'i yalnızca `references(() => …)` içinde kullanır (üst düzeyde değil). `npm run db:generate -- --name faz9_arsiv`. Üretilen SQL'i oku: `CREATE TABLE "artists"`, `CREATE TABLE "event_archives"`, `ALTER TABLE "events" ADD COLUMN "artist_id"`, üç yabancı anahtar (`events → artists` ve `event_archives → artists` `ON DELETE set null`, `event_archives → events` `ON DELETE restrict`, `→ users` `set null`), `artists_name_key_uq`, üç indeks bulunmalı; `ALTER TYPE` **bulunmamalı**; Faz 8'in sütunları (`check_in_gate`, `ticket_id`) bu dosyada **geçmemeli** (geçiyorsa F8-T1 temel dalda değildir: dur, entegratöre bildir). Dosya adı `0022_faz9_arsiv.sql` değilse numarayı kendin değiştirme, entegratöre bildir. drizzle-kit döngüsel içe aktarımda takılırsa Karar 2'nin yedeği uygulanır (`artists` `events.ts`'e).
- [ ] **Step 4:** `tests/helpers/archive.ts`'i yaz. Şerit veritabanını sıfırdan kur: `npm run db:drop-test && npm test` → tümü yeşil (`tests/scripts/migrate-runtime.test.ts`, `migration-journal.test.ts` dahil). `npm run typecheck && npm run lint` temiz.
- [ ] **Step 5:** İki commit (dosyalar adlarıyla eklenir): önce kod ve testler — `feat(db): sanatçı kaydı ve etkinlik arşivi şeması`; sonra **yalnızca** `drizzle/0022_faz9_arsiv.sql`, `drizzle/meta/0022_snapshot.json`, `drizzle/meta/_journal.json` — `db: 0022 faz9 arşiv migration'ı`.

---

### Task 2: Sanatçı kaydı servisi ve eylemleri

**Files:**
- Create: `src/features/artists/name-key.ts`, `schemas.ts`, `service.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/artists/name-key.test.ts`, `service.test.ts`, `actions.test.ts`

**Interfaces:**
- Consumes: Task 1 `artists`, `eventArchives`; `Db`, `Tx` (`@/db/client`); `Actor` (`features/auth/session`); `authorize` (`features/auth/policy`); `DomainError`, `defineAction`, `createAction`, `ActionOptions` (`lib/action`); `pgCodeOf`, `pgConstraintOf` (`lib/pg-error`); `escapeLike` (`lib/identifiers`). Testte `managerActor`, `assistantActor`, `memberActor`, `noAccessActor`, `persistActor` (`tests/helpers/actors.ts`).
- Produces:
  - `artistNameKey(name: string): string` (`name-key.ts`, saf) — kırp, ardışık boşlukları tek boşluğa indir, `toLocaleUpperCase("tr")`.
  - `schemas.ts`: `createArtistSchema` = `{ name: z.string().trim().min(1, "Sanatçı adı gerekli").max(200, "Sanatçı adı en fazla 200 karakter olabilir"), genre?: ≤ 100 ("Tür en fazla 100 karakter olabilir"), notes?: ≤ 2000 ("Not en fazla 2000 karakter olabilir") }` (boş metin "yok" sayılır); `updateArtistSchema` = aynısı + `{ id: z.uuid(), isActive: z.boolean().optional() }`; `deleteArtistSchema` = `{ id: z.uuid() }`; türler `CreateArtistInput`, `UpdateArtistInput`, `DeleteArtistInput`.
  - `service.ts`: `type ArtistRow = typeof artists.$inferSelect`;
    `createArtist(db: Db, actor: Actor, input: CreateArtistInput): Promise<ArtistRow>`;
    `updateArtist(db: Db, actor: Actor, input: UpdateArtistInput): Promise<ArtistRow>` (form tam gönderilir: boş `genre`/`notes` temizlenir; `isActive` verilmezse korunur);
    `deleteArtist(db: Db, actor: Actor, input: DeleteArtistInput): Promise<{ id: string }>`;
    `getArtistOrThrow(ex: Db | Tx, id: string): Promise<ArtistRow>`;
    `listArtists(ex: Db | Tx, actor: Actor, filter?: { search?: string; includeInactive?: boolean }): Promise<ArtistRow[]>` — `archive:view` ister; `name_key` sırasıyla; `search` ad içinde arar (anahtar üzerinden, `artistNameKey(search)`).
  - Hata mesajları (birebir): ad çakışması (`23505` + `artists_name_key_uq`) → `conflict` "Bu adla bir sanatçı zaten kayıtlı"; yok → `not_found` "Sanatçı bulunamadı"; arşivde etkinliği olan sanatçıyı silme → `conflict` "Arşivde etkinliği olan sanatçı silinemez; pasife alın".
  - `artistActionDefs` (`action-defs.ts`): `create` (`archive`, `create`), `update` (`archive`, `edit`), `remove` (`archive`, `delete`); dönüş `{ id: string }`. `actions.ts`: `createArtistAction`, `updateArtistAction`, `deleteArtistAction`.

- [ ] **Step 1: Başarısız saf testi yaz** (`name-key.test.ts`)

```ts
it.each([
  ["  sezen   aksu ", "SEZEN AKSU"],
  ["ilhan irem", "İLHAN İREM"],
  ["Işıl", "IŞIL"],
  ["2Cellos", "2CELLOS"],
  ["Mor ve Ötesi", "MOR VE ÖTESİ"],
] as const)("artistNameKey(%j) = %j", (input, key) => expect(artistNameKey(input)).toBe(key));
it("yazım farkı aynı anahtarı verir", () => expect(artistNameKey("SEZEN AKSU")).toBe(artistNameKey("Sezen  Aksu")));
```

- [ ] **Step 2:** `npx vitest run tests/features/artists/name-key.test.ts` → FAIL; `name-key.ts` yaz → PASS.
- [ ] **Step 3: Başarısız servis ve eylem testlerini yaz**

```ts
// service.test.ts
it("sanatçı oluşturur; ad kırpılır, anahtar yazılır", async () => {
  const row = await createArtist(db, actor, createArtistSchema.parse({ name: "  Sezen  Aksu ", genre: "Pop", notes: "" }));
  expect(row).toMatchObject({ name: "Sezen  Aksu", nameKey: "SEZEN AKSU", genre: "Pop", notes: null, isActive: true });
});
it("yalnızca yazımı farklı ikinci kayıt reddedilir", /* "sezen aksu" → DomainError conflict "Bu adla bir sanatçı zaten kayıtlı"; tablo 1 satır */);
it("ad değişince anahtar da değişir; başka sanatçının adına çakışma reddedilir", /* update → nameKey "TARKAN"; çakışan ad → conflict aynı mesaj */);
it("isActive verilmezse korunur, false ile pasife alınır");
it("olmayan sanatçı → not_found 'Sanatçı bulunamadı'");
it("arşivde etkinliği olan sanatçı silinemez", async () => {
  const a = await createArtist(db, actor, { name: "Tarkan" });
  await insertArchive(db, { startsAt: new Date(), artistId: a.id, artistName: "Tarkan" });
  await expectDomain(deleteArtist(db, actor, { id: a.id }), "conflict", "Arşivde etkinliği olan sanatçı silinemez; pasife alın");
  expect(await db.select().from(artists)).toHaveLength(1);
});
it("arşivi olmayan sanatçı silinir; bağlı etkinlikte kimlik boşalır, ad kalır");
it("listArtists: ad sırasıyla, pasifler varsayılan olarak gizli, arama büyük/küçük harf duyarsız", /* "sezen" → [Sezen Aksu];
  includeInactive → pasif de gelir; managerActor("fnb") → ForbiddenError */);

// actions.test.ts — createAction({ getActor: async () => actor }) ile artistActionDefs
it("Entertainment yöneticisi oluşturur, düzenler, siler");
it("Yönetici Asistanı oluşturur ama silemez", /* remove → { ok:false, code:"forbidden" } */);
it("yalnızca görüntüleme izni olan kullanıcı oluşturamaz", /* memberActor("entertainment", { archive: "v---" }) → forbidden; 0 satır */);
it("F&B ve Casino yöneticisi hiçbir sanatçı eylemini yapamaz", /* üçü de forbidden */);
it("boş ad → invalid, fieldErrors.name ['Sanatçı adı gerekli']");
```

- [ ] **Step 4:** Çalıştır → FAIL. `schemas.ts`, `service.ts`, `action-defs.ts`, `actions.ts` yaz → PASS. (`expectDomain` yardımcıları test dosyasında yerel tanımlanır; `tests/features/import/helpers.ts` içe aktarılmaz.)
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(artists): sanatçı kaydı servisi ve eylemleri`

---

### Task 3: Arşiv anlık görüntüsü

**Files:**
- Create: `src/features/archive/snapshot.ts`
- Test: `tests/features/archive/snapshot.test.ts`

**Interfaces:**
- Consumes (Task 1): `eventArchives`, `ArchiveDetails`, `artists`; `seedScenario`, `getArchiveRow`, `addFinanceItem`, `markOrderReal`, `checkInTicket` (`tests/helpers/archive.ts`).
- Consumes (mevcut tablolar): `events`, `eventTables`, `reservations`, `eventStaffAssignments`, `eventExtraStaff`; `getEventOrThrow(db: Db | Tx, id: string): Promise<EventRow>` (`features/events/service.ts`).
- Consumes (Faz 4–6, sözleşme):
  - `effectiveSellable(t: { capacity: number; sellableSeats: number | null }): number`, `SALE_CATEGORIES = ["standard","premium","vip"] as const`, `SALE_CATEGORY_LABELS: Record<SaleCategory, string>` (`Standart`, `Premium`, `VIP`) — `src/domain/seating.ts`.
  - `getFinanceSummary(ex: Db | Tx, eventId: string): Promise<FinanceSummary>` (`src/features/finance/queries.ts`); `FinanceSummary = { currency: string; estimatedExpense: string; actualExpense: string; estimatedOtherIncome: string; actualOtherIncome: string; artistFee: string | null; targetProfit: string; casinoCostMode: "free" | "transfer"; casinoTransferPrice: string; items: { id: string; direction: "expense" | "income"; category: string; label: string; estimatedAmount: string; actualAmount: string | null }[] }`. Yetki denetimi çağırandadır.
  - `getSalesTotals(ex, eventId: string): Promise<{ issued: number; revenue: string; demoIssued: number; demoRevenue: string; checkedIn: number; byCategory: Record<SaleCategory, { issued: number; revenue: string }> }>` (`src/features/ticketing/stats.ts`; `issued`/`revenue` demo hariç).
  - `tickets.checkInGate`, `tickets.checkedInAt`, `tickets.eventId`, `tickets.status` (§2.3); `reservations.checkInGate` (§2.4, Faz 8 T1 şeması).
- Produces (`snapshot.ts`; sözleşme §4.9 imzaları birebir):
  - `buildArchiveSnapshot(tx: Tx, eventId: string): Promise<typeof eventArchives.$inferInsert>` — yalnızca okur. `revision`, `archivedAt`, `archivedBy` **döndürmez** (onlar `archiveEvent`'indir). Etkinlik yoksa `DomainError("not_found", "Etkinlik bulunamadı")`.
  - `archiveEvent(tx: Tx, eventId: string, actorId: string | null): Promise<void>` — `buildArchiveSnapshot` + `INSERT … ON CONFLICT (event_id) DO UPDATE`: çakışmada tüm anlık görüntü sütunları yeni değerle değişir, `revision = event_archives.revision + 1`, `archived_at = now`, `archived_by = actorId`. Durum denetimi **yapmaz** (çağıran yapar).

Alan eşlemesi (Karar 8–13):

| Arşiv alanı | Kaynak |
| --- | --- |
| `eventName`, `startsAt`, `eventType`, `artistId`, `artistName` | `events` satırı |
| `currency`, `estimatedExpense`, `actualExpense`, `estimatedOtherIncome`, `actualOtherIncome`, `artistFee` | `getFinanceSummary` (aynen kopya) |
| `details.financeItems` | `FinanceSummary.items` (`id` hariç, sıra korunur) |
| `ticketsSold`, `ticketRevenue`, `demoTicketsSold`, `demoTicketRevenue`, `ticketsCheckedIn` | `getSalesTotals`: `issued`, `revenue`, `demoIssued`, `demoRevenue`, `checkedIn` |
| `details.categories` | `SALE_CATEGORIES` sırasıyla üç satır; `label` = `SALE_CATEGORY_LABELS`; `issued`/`revenue` = `byCategory` |
| `tableCount`, `totalCapacity` | tüm masalar: adet, kapasite toplamı |
| `casinoTableCount`, `casinoSeatCount` | `allocation = 'casino'`: adet, kapasite toplamı |
| `onlineTableCount`, `sellableSeatCount` | `allocation = 'online'`: adet, `effectiveSellable` toplamı |
| `reservationCount`, `reservationsCheckedIn`, `reservationsNoShow`, `guestsExpected`, `guestsCheckedIn` | `reservations`, Karar 8 |
| `fnbStaffCount` | Karar 10 |
| `details.gates` | giriş yapmış biletler (`checked_in_at IS NOT NULL`) ve `checked_in` rezervasyonlar kapıya göre; sıra kapı numarası artan, `null` en sonda; hiç giriş yoksa `[]` |

- [ ] **Step 1: Başarısız testleri yaz** (`beforeEach(truncateAll)`; her test `db.transaction((tx) => …)` içinde çağırır)

```ts
it("senaryonun anlık görüntüsü kaynaklarla birebir", async () => {
  const s = await seedScenario(db);
  const snap = await db.transaction((tx) => buildArchiveSnapshot(tx, s.event.id));
  expect(snap).toMatchObject({
    eventId: s.event.id, eventName: "Gala", eventType: "Konser", artistId: s.artist.id, artistName: "Sezen Aksu",
    startsAt: new Date("2027-01-10T18:00:00Z"), currency: "TRY",
    tableCount: 5, totalCapacity: 40, casinoTableCount: 2, casinoSeatCount: 20, onlineTableCount: 2, sellableSeatCount: 14,
    ticketsSold: 4, ticketRevenue: "550.50", demoTicketsSold: 2, demoTicketRevenue: "501.00", ticketsCheckedIn: 2,
    reservationCount: 2, reservationsCheckedIn: 1, reservationsNoShow: 1, guestsExpected: 10, guestsCheckedIn: 6,
    fnbStaffCount: 4,
    artistFee: "1200.00", estimatedExpense: "1500.10", actualExpense: "1680.00",
    estimatedOtherIncome: "300.00", actualOtherIncome: "250.25",
  });
  expect(snap.details).toEqual({
    categories: [
      { category: "standard", label: "Standart", issued: 3, revenue: "300.00" },
      { category: "premium", label: "Premium", issued: 0, revenue: "0.00" },
      { category: "vip", label: "VIP", issued: 1, revenue: "250.50" },
    ],
    financeItems: [
      { direction: "expense", category: "artist_fee", label: "Sanatçı ücreti", estimatedAmount: "1000.00", actualAmount: "1200.00" },
      { direction: "expense", category: "production", label: "Sahne", estimatedAmount: "500.10", actualAmount: "480.00" },
      { direction: "income", category: "sponsorship", label: "Sponsor", estimatedAmount: "300.00", actualAmount: "250.25" },
    ],
    gates: [{ gate: 1, tickets: 2, reservations: 0 }, { gate: 2, tickets: 0, reservations: 1 }],
  });
  expect(snap).not.toHaveProperty("revision");
});
it("yalnızca demo satışı olan etkinlikte gerçek bilet ve gelir sıfırdır", async () => {
  const s = await seedScenario(db);
  await db.update(orders).set({ isDemo: true }).where(eq(orders.eventId, s.event.id));
  const snap = await db.transaction((tx) => buildArchiveSnapshot(tx, s.event.id));
  expect(snap).toMatchObject({ ticketsSold: 0, ticketRevenue: "0.00", demoTicketsSold: 6, demoTicketRevenue: "1051.50" });
  expect(snap.details!.categories.map((c) => c.issued)).toEqual([0, 0, 0]);
});
it("masasız, satışsız, personelsiz etkinlik sıfırlarla arşivlenir", /* f.createEvent → tüm sayılar 0, paralar "0.00",
  artistFee null, artistId null, details { categories: üç sıfır satır, financeItems: [], gates: [] } */);
it("kapısı boş giriş 'gate: null' grubunda ve en sonda", /* checkInTicket(…, null) → gates son öğe { gate: null, tickets: 1, reservations: 0 } */);
it("aynı personelin iki ataması bir kişi sayılır; pasif atama ve pasif ek personel sayılmaz", /* yalnızca personel kurulumu → fnbStaffCount 4 */);
it("olmayan etkinlik → not_found 'Etkinlik bulunamadı'");
it("archiveEvent ilk yazımda revision 1, tekrarında 2 ve güncel değerler", async () => {
  const s = await seedScenario(db);
  const actor = await persistActor(db, managerActor("entertainment"));
  await db.transaction((tx) => archiveEvent(tx, s.event.id, actor.id));
  expect(await getArchiveRow(db, s.event.id)).toMatchObject({ revision: 1, archivedBy: actor.id, ticketsSold: 4 });
  await addFinanceItem(db, s.event.id, { direction: "expense", category: "other", label: "Ek", estimatedAmount: "0.00", actualAmount: "19.90" });
  await db.transaction((tx) => archiveEvent(tx, s.event.id, null));
  expect(await getArchiveRow(db, s.event.id)).toMatchObject({ revision: 2, archivedBy: null, actualExpense: "1699.90" });
  expect(await db.select().from(eventArchives)).toHaveLength(1);
});
it("archiveEvent kaynak satırlara yazmaz", /* öncesi/sonrası reservations, orders, tickets, event_tables satırları toEqual */);
```

- [ ] **Step 2:** `npx vitest run tests/features/archive/snapshot.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `snapshot.ts`'i yaz → PASS. Para alanları `getFinanceSummary` / `getSalesTotals` dizgilerinden **aynen** kopyalanır; bu dosyada para aritmetiği yoktur.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(archive): etkinlik metriklerinin anlık görüntüsü`

---

### Task 4: Tamamlanınca arşivleme ve arşivi yeniden oluşturma

**Files:**
- Modify: `src/features/events/service.ts` (yalnızca `changeEventStatus`)
- Create: `src/features/archive/schemas.ts`, `service.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/archive/completion.test.ts`, `completion-rollback.test.ts`, `rebuild.test.ts`

**Interfaces:**
- Consumes: Task 3 `archiveEvent(tx: Tx, eventId: string, actorId: string | null): Promise<void>`; Task 1 `seedScenario`, `getArchiveRow`, `eventArchives`; mevcut `changeEventStatus(db: Db, actor: Actor, input: { id: string; status: EventStatus }): Promise<EventRow>` (etkinlik satırını `FOR UPDATE` kilitler, `canTransitionEvent` ile denetler; `active → completed` tek tamamlanma yoludur), `eventActionDefs.changeStatus` (`events:edit`).
- Produces:
  - `changeEventStatus`: hedef `completed` iken durum güncellemesinden sonra **aynı `tx` içinde** `await archiveEvent(tx, row.id, actor.id)`. İmza ve diğer geçişler değişmez.
  - `rebuildArchiveSchema` (`archive/schemas.ts`): `{ eventId: z.uuid("Geçersiz etkinlik") }`; `type RebuildArchiveInput`.
  - `rebuildArchive(db: Db, actor: Actor, input: RebuildArchiveInput): Promise<{ eventId: string; revision: number }>` (`archive/service.ts`) — tek işlem: etkinlik `FOR UPDATE` (yoksa `not_found` "Etkinlik bulunamadı") → durum `completed` değilse `conflict` "Yalnızca tamamlanmış etkinliğin arşivi oluşturulabilir" → `archiveEvent(tx, id, actor.id)` → yeni `revision`.
  - `archiveActionDefs.rebuild` (`archive`, `edit`) ve `actions.ts`: `rebuildArchiveAction`.

- [ ] **Step 1: Başarısız tamamlanma testlerini yaz** (`completion.test.ts`)

```ts
it("etkinlik tamamlanınca aynı çağrıda arşiv satırı yazılır", async () => {
  const s = await seedScenario(db);
  const actor = await persistActor(db, managerActor("entertainment"));
  const row = await changeEventStatus(db, actor, { id: s.event.id, status: "completed" });
  expect(row.status).toBe("completed");
  expect(await getArchiveRow(db, s.event.id)).toMatchObject({ revision: 1, archivedBy: actor.id, eventName: "Gala", ticketsSold: 4, demoTicketsSold: 2 });
});
it("tamamlanma dışındaki geçişler arşiv yazmaz", /* draft→published→active, active→cancelled → eventArchives 0 satır */);
it("tamamlandıktan sonra kaynak satırlar değişse de arşiv değişmez", async () => {
  const s = await seedScenario(db);
  const actor = await persistActor(db, managerActor("entertainment"));
  await changeEventStatus(db, actor, { id: s.event.id, status: "completed" });
  const before = await getArchiveRow(db, s.event.id);

  await db.update(eventTables).set({ capacity: 99 }).where(eq(eventTables.eventId, s.event.id));
  await db.delete(eventStaffAssignments).where(eq(eventStaffAssignments.eventId, s.event.id));
  await db.delete(eventExtraStaff).where(eq(eventExtraStaff.eventId, s.event.id));
  await db.update(eventFinanceItems).set({ label: "değişti", actualAmount: "1.00" }).where(eq(eventFinanceItems.eventId, s.event.id));
  await db.update(orders).set({ isDemo: true }).where(eq(orders.eventId, s.event.id));
  await db.update(reservations).set({ status: "cancelled" }).where(eq(reservations.eventId, s.event.id));
  await db.update(events).set({ name: "Yeni Ad", artistName: "Başka" }).where(eq(events.id, s.event.id));
  await db.update(artists).set({ name: "Başka Ad", nameKey: "BAŞKA AD" }).where(eq(artists.id, s.artist.id));

  const after = await getArchiveRow(db, s.event.id);
  expect(after).toEqual(before);
  expect(after).toMatchObject({ totalCapacity: 40, fnbStaffCount: 4, ticketsSold: 4, ticketRevenue: "550.50",
    actualExpense: "1680.00", reservationCount: 2, eventName: "Gala", artistName: "Sezen Aksu" });
  expect(after!.details.financeItems[0]!.label).toBe("Sanatçı ücreti");
});
it("eşzamanlı iki tamamlama: biri başarılı, diğeri conflict; revision 1", async () => {
  /* Promise.allSettled([changeEventStatus(…completed), changeEventStatus(…completed)]) →
     1 fulfilled, 1 rejected (DomainError conflict); getArchiveRow revision 1; eventArchives 1 satır */
});
it("eylem: events:edit olmayan kullanıcı tamamlayamaz ve arşiv yazılmaz", /* createAction + eventActionDefs.changeStatus,
  managerActor("casino") → forbidden; durum "active"; 0 arşiv */);
```

- [ ] **Step 2: Başarısız geri alma testini yaz** (`completion-rollback.test.ts`; ayrı dosya, çünkü modül sahtesi dosya kapsamlıdır)

```ts
vi.mock("@/features/archive/snapshot", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/archive/snapshot")>()),
  archiveEvent: vi.fn(async () => { throw new Error("arşiv yazılamadı"); }),
}));

it("arşiv yazımı başarısız olursa durum değişmez", async () => {
  const actor = await persistActor(db, managerActor("entertainment"));
  const event = await f.createEvent(db, { status: "active" });
  await expect(changeEventStatus(db, actor, { id: event.id, status: "completed" })).rejects.toThrow("arşiv yazılamadı");
  expect((await getEventOrThrow(db, event.id)).status).toBe("active");
  expect(await db.select().from(eventArchives)).toHaveLength(0);
});
```

- [ ] **Step 3:** `npx vitest run tests/features/archive/completion.test.ts tests/features/archive/completion-rollback.test.ts` → FAIL. `changeEventStatus`'ü değiştir → PASS. Mevcut `tests/features/events/*.test.ts` **değiştirilmeden** yeşil kalmalı (kırılırsa dur, entegratöre bildir).
- [ ] **Step 4: Başarısız yeniden oluşturma testlerini yaz** (`rebuild.test.ts`)

```ts
it("yeniden oluşturma güncel veriden yazar ve revision artar", async () => {
  const s = await seedScenario(db);
  const actor = await persistActor(db, managerActor("entertainment"));
  await changeEventStatus(db, actor, { id: s.event.id, status: "completed" });
  await db.update(eventFinanceItems).set({ actualAmount: "2000.00" }).where(eq(eventFinanceItems.label, "Sahne"));
  await db.update(orders).set({ isDemo: true }).where(eq(orders.eventId, s.event.id));
  expect(await rebuildArchive(db, actor, { eventId: s.event.id })).toEqual({ eventId: s.event.id, revision: 2 });
  expect(await getArchiveRow(db, s.event.id)).toMatchObject({ revision: 2, actualExpense: "3200.00",
    ticketsSold: 0, ticketRevenue: "0.00", demoTicketsSold: 6, demoTicketRevenue: "1051.50" });
});
it("tamamlanmamış etkinlik → conflict 'Yalnızca tamamlanmış etkinliğin arşivi oluşturulabilir'", /* active ve cancelled; 0 arşiv */);
it("arşiv satırı olmayan tamamlanmış etkinlikte satırı oluşturur (revision 1)", /* f.createEvent({ status:"completed" }) */);
it("olmayan etkinlik → not_found 'Etkinlik bulunamadı'");
it("eylem: Yönetici Asistanı yeniden oluşturur; yalnızca görüntüleme izni olan ve F&B yöneticisi oluşturamaz", /* assistantActor("entertainment") ok;
  memberActor("entertainment", { archive: "v---" }) ve managerActor("fnb") → forbidden; revision değişmez */);
```

- [ ] **Step 5:** Çalıştır → FAIL; `archive/schemas.ts`, `service.ts`, `action-defs.ts`, `actions.ts` yaz → PASS.
- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(archive): tamamlanan etkinlik aynı işlemde arşivlenir; arşiv yeniden oluşturulabilir`

---

### Task 5: Etkinliğe sanatçı kaydı bağlama

**Files:**
- Create: `src/features/artists/resolve.ts`
- Modify: `src/features/events/service.ts` (`createEvent`, `updateEvent`), `src/features/events/components/event-form.tsx`, `src/features/artists/action-defs.ts`, `src/features/artists/actions.ts` (Task 2'nin dosyaları; yalnızca ekleme)
- Test: `tests/features/artists/event-link.test.ts`

**Interfaces:**
- Consumes: Task 1 `artists`, `events.artistId`; Task 2 `artistNameKey(name: string): string`, `createArtist(db, actor, input): Promise<ArtistRow>`, `updateArtist(db, actor, input): Promise<ArtistRow>`, `artistActionDefs` (`create`, `update`, `remove`); mevcut `createEvent(db: Executor, actor: Actor, input: CreateEventInput): Promise<EventRow>`, `updateEvent(db: Db, actor: Actor, input: UpdateEventInput): Promise<EventRow>` (alan verilmezse `artistName` korunur; boş metin `null` ile temizlenir), `createEventSchema`, `updateEventSchema` (**değişmez**: girdi yalnızca `artistName` taşır), `EventForm` (`"use client"`; "Sanatçı" alanı `name="artistName"`, `id={id("artistName")}`; etkinlik türü alanı `datalist` örneğidir), `QueryProvider` (`(app)/layout.tsx`'te tüm sayfaları sarar), `useQuery` + sunucu eylemi kalıbı (`features/check-in/components/walk-in-form.tsx`).
- Produces:
  - `resolveArtist(ex: Db | Tx, artistName: string | null | undefined): Promise<{ artistId: string | null; artistName: string | null }>` (`artists/resolve.ts`) — `null`/boş → ikisi de `null`; `artistNameKey(artistName)` ile **etkin** sanatçı aranır; bulunursa `{ artistId: a.id, artistName: a.name }`, bulunmazsa `{ artistId: null, artistName }`.
  - `listArtistOptions(ex: Db | Tx): Promise<{ id: string; name: string }[]>` (`artists/resolve.ts`) — etkin sanatçılar, ad sırasıyla.
  - `artistActionDefs.options` (`action-defs.ts`'e eklenir; `events`, `view`; girdi `z.object({})`) ve `actions.ts`'e `listArtistOptionsAction` — dönüş `{ id: string; name: string }[]`.
  - `createEvent`: `artistId` / `artistName` = `resolveArtist(db, input.artistName)`.
  - `updateEvent`: `input.artistName === undefined` → ikisi de korunur; `input.artistName === existing.artistName && existing.artistId !== null` → bağ korunur; aksi halde `resolveArtist(tx, input.artistName)`.
  - `EventForm`: "Sanatçı" girişine `list={id("artistList")}` ve seçenekleri `listArtistOptionsAction`'dan gelen `<datalist>`; yardım metni "Kayıtlı sanatçılardan seçin ya da serbest yazın". Öneriler yüklenemezse (yetkisiz/hata) alan serbest metin olarak çalışmaya devam eder; hata gösterilmez. `EventFormValues` ve gönderilen yük **değişmez**.

- [ ] **Step 1: Başarısız testleri yaz** (`event-link.test.ts`; aktör `persistActor(db, managerActor("entertainment"))`)

```ts
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000);

it("kayıtlı sanatçının adı yazılınca etkinlik kayda bağlanır ve ad kaydın yazımıyla dolar", async () => {
  const artist = await createArtist(db, actor, { name: "Sezen Aksu" });
  const ev = await createEvent(db, actor, createEventSchema.parse({ name: "Konser", startsAt: inDays(5), artistName: "  sezen   aksu " }));
  expect(ev).toMatchObject({ artistId: artist.id, artistName: "Sezen Aksu" });
});
it("kayıtta olmayan ad serbest metin olarak kalır", /* "Yerel Grup" → { artistId: null, artistName: "Yerel Grup" } */);
it("pasif sanatçıya bağlanmaz", /* isActive false → { artistId: null, artistName: yazılan metin } */);
it("boş sanatçı adı bağı ve adı temizler", /* bağlı etkinlik, artistName "" → { artistId: null, artistName: null } */);
it("güncellemede alan verilmezse bağ ve ad korunur");
it("ad değişmeden kaydedilen etkinlik, sanatçı sonradan yeniden adlandırılmış olsa da bağını korur", async () => {
  const artist = await createArtist(db, actor, { name: "Sezen Aksu" });
  const ev = await createEvent(db, actor, createEventSchema.parse({ name: "Konser", startsAt: inDays(5), artistName: "Sezen Aksu" }));
  await updateArtist(db, actor, { id: artist.id, name: "Sezen Aksu & Orkestra" });
  const saved = await updateEvent(db, actor, updateEventSchema.parse({ id: ev.id, name: "Konser 2", startsAt: ev.startsAt, artistName: "Sezen Aksu" }));
  expect(saved).toMatchObject({ artistId: artist.id, artistName: "Sezen Aksu" });
});
it("bağsız serbest metin, sanatçı sonradan kaydedilince aynı metinle kaydedildiğinde bağlanır");
it("ad başka bir kayıtlı sanatçıya değişince bağ o sanatçıya geçer; kayıtsız ada değişince bağ kalkar");
it("öneri eylemi yalnızca etkin sanatçıların kimlik ve adını döner", /* createAction + artistActionDefs.options:
  managerActor("casino") (events:view var) → ok, [{ id, name }] ad sırasıyla, pasif yok, genre/notes alanı yok;
  noAccessActor → forbidden */);
```

- [ ] **Step 2:** `npx vitest run tests/features/artists/event-link.test.ts` → FAIL; `resolve.ts`, eylem tanımları ve servis değişikliği → PASS. Mevcut `tests/features/events/artist.test.ts` değiştirilmeden yeşil kalmalı.
- [ ] **Step 3:** Formu güncelle. Tarayıcıda doğrula (şerit dev sunucusu, Entertainment yöneticisi): `/artists` henüz yoksa sanatçı dev veritabanına `createArtist` ile eklenir; yeni etkinlik sihirbazında ve etkinlik ayrıntısındaki düzenleme formunda "Sanatçı" alanı önerileri gösterir, öneri seçilip kaydedilince ayrıntıda "Sanatçı: …" kaydın yazımıyla görünür; serbest metin de kaydolur. Yardım metninin kontrastı koyu ve açık temada denetlenir.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(events): sanatçı kayıttan seçilir, etkinliğe bağlanır`

---

### Task 6: Arşiv okuma, oranlar ve para yardımcıları

**Files:**
- Create: `src/features/archive/money.ts`, `metrics.ts`, `read.ts`
- Test: `tests/features/archive/money.test.ts`, `metrics.test.ts`, `read.test.ts`

**Interfaces:**
- Consumes: Task 1 `eventArchives`, `ArchiveDetails`, `insertArchive`, `seedScenario`, `getArchiveRow`; Task 3 `archiveEvent` (testte senaryoyu arşivlemek için); `authorize`; `escapeLike`; `isUuid` (`lib/identifiers`).
- Produces:
  - `money.ts` (saf): `toCents(amount: string): bigint` (biçim `^-?\d+(\.\d{1,2})?$`; değilse `Error("Geçersiz tutar: <değer>")`), `fromCents(cents: bigint): string` (her zaman iki ondalık, negatifte baştaki `-`), `addMoney(...amounts: string[]): string` (boş → `"0.00"`), `subMoney(a: string, b: string): string`.
  - `metrics.ts` (saf): `type RateCounts = { sellableSeatCount: number; ticketsSold: number; demoTicketsSold: number; ticketsCheckedIn: number; guestsExpected: number; guestsCheckedIn: number; reservationCount: number; reservationsNoShow: number }`; `type ArchiveRates = { occupancy: number | null; attendance: number | null; noShow: number | null }` (yüzde, bir ondalık; payda 0 → `null`); `archiveRates(c: RateCounts): ArchiveRates` — formüller Karar 11; `Math.round(pay * 1000 / payda) / 10`.
  - `read.ts`: `type ArchiveRow = typeof eventArchives.$inferSelect`; `type ArchiveSummary = ArchiveRow & { rates: ArchiveRates; netActual: string; hasDemo: boolean }`; `toArchiveSummary(row: ArchiveRow): ArchiveSummary` (saf; `netActual` = `ticketRevenue + actualOtherIncome − actualExpense`, `hasDemo` = `demoTicketsSold > 0`; `details`'te eksik dizi `[]` ile tamamlanır, çünkü sütunun veritabanı varsayılanı `{}`'dir);
    `listArchives(ex: Db | Tx, actor: Actor, filter?: { search?: string; page?: number }): Promise<{ items: ArchiveSummary[]; total: number; page: number; pageSize: number }>` — `archive:view`; `starts_at` azalan, sonra `event_id`; `pageSize` 20; `search` etkinlik ya da sanatçı adında (`ilike`, `escapeLike`);
    `getArchiveView(ex: Db | Tx, actor: Actor, eventId: string): Promise<ArchiveSummary>` — `archive:view`; geçersiz kimlik ya da satır yok → `not_found` "Arşiv kaydı bulunamadı".
  - Okuma işlevleri **yalnızca** `event_archives`'ı sorgular; `events`, `event_tables`, `orders`, `artists` ile birleştirme yapılmaz.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// money.test.ts
it("kuruş kesinliğinde toplar", () => {
  expect(addMoney("0.10", "0.20")).toBe("0.30");
  expect(addMoney("9999999999.99", "0.01")).toBe("10000000000.00");
  expect(addMoney()).toBe("0.00");
  expect(addMoney("5", "1.5")).toBe("6.50");
});
it("çıkarma negatif sonucu işaretiyle verir", () => {
  expect(subMoney("550.50", "1680.00")).toBe("-1129.50");
  expect(subMoney("0.05", "0.10")).toBe("-0.05");
  expect(subMoney("1.00", "1.00")).toBe("0.00");
});
it("toCents / fromCents gidiş dönüşü", () => {
  expect(toCents("-879.25")).toBe(-87925n);
  expect(fromCents(-5n)).toBe("-0.05");
  expect(fromCents(100n)).toBe("1.00");
});
it.each(["", "abc", "1,50", "1.234", "1e3", " 1.00"])("geçersiz tutar %j hata verir", (v) => expect(() => toCents(v)).toThrow("Geçersiz tutar"));

// metrics.test.ts
const base = { sellableSeatCount: 14, ticketsSold: 4, demoTicketsSold: 2, ticketsCheckedIn: 2, guestsExpected: 10, guestsCheckedIn: 6, reservationCount: 2, reservationsNoShow: 1 };
it("senaryonun oranları", () => expect(archiveRates(base)).toEqual({ occupancy: 42.9, attendance: 50, noShow: 50 }));
it("payda sıfırsa oran null", () =>
  expect(archiveRates({ ...base, sellableSeatCount: 0, guestsExpected: 0, ticketsSold: 0, demoTicketsSold: 0, reservationCount: 0 }))
    .toEqual({ occupancy: null, attendance: null, noShow: null }));
it("bir ondalığa yuvarlar", () => expect(archiveRates({ ...base, sellableSeatCount: 3, ticketsSold: 1, demoTicketsSold: 0 }).occupancy).toBe(33.3));
```

- [ ] **Step 2:** `npx vitest run tests/features/archive/money.test.ts tests/features/archive/metrics.test.ts` → FAIL; `money.ts`, `metrics.ts` yaz → PASS.
- [ ] **Step 3: Başarısız okuma testlerini yaz** (`read.test.ts`)

```ts
it("toArchiveSummary: net demo içermez ve negatif olabilir", async () => {
  const row = await insertArchive(db, { startsAt: new Date("2027-01-10T18:00:00Z"), ticketRevenue: "550.50", demoTicketRevenue: "501.00",
    actualOtherIncome: "250.25", actualExpense: "1680.00", demoTicketsSold: 2 });
  expect(toArchiveSummary(row)).toMatchObject({ netActual: "-879.25", hasDemo: true });
});
it("toArchiveSummary: veritabanı varsayılanı '{}' olan details boş dizilerle tamamlanır", async () => {
  const row = await insertArchive(db, { startsAt: new Date(), details: {} as ArchiveDetails });
  expect(toArchiveSummary(row).details).toEqual({ categories: [], financeItems: [], gates: [] });
});
it("getArchiveView kaynak tablolar silinse/değişse de aynı görünümü döner", async () => {
  const s = await seedScenario(db);
  await db.transaction((tx) => archiveEvent(tx, s.event.id, null));
  const before = await getArchiveView(db, actor, s.event.id);
  await db.update(eventTables).set({ label: sql`'X-' || ${eventTables.label}`, capacity: 99 }).where(eq(eventTables.eventId, s.event.id));
  await db.delete(eventFinanceItems).where(eq(eventFinanceItems.eventId, s.event.id));
  await db.update(events).set({ name: "Yeni Ad" }).where(eq(events.id, s.event.id));
  expect(await getArchiveView(db, actor, s.event.id)).toEqual(before);
  expect(before).toMatchObject({ eventName: "Gala", netActual: "-879.25", rates: { occupancy: 42.9, attendance: 50, noShow: 50 } });
  expect(before.details.financeItems).toHaveLength(3);
});
it("listArchives: en yeni etkinlik önce, sayfalı, etkinlik ve sanatçı adında arar", /* 3 insertArchive (starts_at farklı;
  biri artistName "Tarkan") → items sırası starts_at azalan; search "tark" → 1; search "%" → 0 (kaçışlı); total/page/pageSize 3/1/20 */);
it("arşiv izni olmayanlar göremez", /* managerActor("fnb"), managerActor("casino"), noAccessActor → ForbiddenError (list ve view) */);
it("yalnızca görüntüleme izni olan Entertainment kullanıcısı görür", /* memberActor("entertainment", { archive: "v---" }) → ok */);
it("olmayan ya da geçersiz kimlik → not_found 'Arşiv kaydı bulunamadı'", /* randomUUID() ve "abc" */);
```

- [ ] **Step 4:** Çalıştır → FAIL; `read.ts` yaz → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(archive): arşiv okuma, oranlar ve kuruş kesinliğinde para yardımcıları`

---

### Task 7: Dönem raporu ve sanatçı karşılaştırması

**Files:**
- Create: `src/features/reports/period.ts`, `totals.ts`, `service.ts`, `src/features/artists/comparison.ts`
- Test: `tests/features/reports/period.test.ts`, `totals.test.ts`, `service.test.ts`, `tests/features/artists/comparison.test.ts`

**Interfaces:**
- Consumes: Task 6 `ArchiveSummary`, `ArchiveRow`, `toArchiveSummary(row: ArchiveRow): ArchiveSummary`, `archiveRates(c: RateCounts): ArchiveRates`, `RateCounts`, `ArchiveRates`, `addMoney(...amounts: string[]): string`; Task 2 `ArtistRow`, `getArtistOrThrow(ex, id): Promise<ArtistRow>`; Task 1 `eventArchives`, `artists`, `insertArchive`; mevcut `zonedDayStart(instant: Date, timeZone?: string): Date`, `zonedNextDayStart(instant: Date, timeZone?: string): Date`, `dateToZonedWallClock(instant: Date): string` (`src/lib/time-zone.ts`).
- Produces:
  - `period.ts` (saf): `periodSchema` = `{ from: "YYYY-AA-GG", to: "YYYY-AA-GG" }` — biçim hatası "Geçerli bir tarih girin"; `to < from` → alan `to`, "Bitiş, başlangıçtan önce olamaz"; aralık > 1830 gün → alan `to`, "Dönem en fazla 5 yıl olabilir". `type PeriodInput = { from: string; to: string }`.
    `periodBounds(p: PeriodInput): { start: Date; endExclusive: Date }` — `start = zonedDayStart(new Date(`${from}T12:00:00Z`))`, `endExclusive = zonedNextDayStart(new Date(`${to}T12:00:00Z`))` (öğlen UTC, Kıbrıs'ta her zaman aynı takvim günüdür).
    `defaultPeriod(now: Date): PeriodInput` — Kıbrıs takvim yılının 1 Ocak'ı – Kıbrıs'ta bugün.
  - `totals.ts` (saf): `type CurrencyTotals = RateCounts & { currency: string; eventCount: number; ticketRevenue: string; demoTicketRevenue: string; artistFee: string; estimatedExpense: string; actualExpense: string; estimatedOtherIncome: string; actualOtherIncome: string; netActual: string; rates: ArchiveRates }`; `totalsByCurrency(rows: readonly ArchiveSummary[]): CurrencyTotals[]` — para birimi başına bir satır, para birimi koduna göre sıralı; sayılar toplanır, paralar `addMoney` ile (boş `artistFee` 0 sayılır), `rates` toplanmış sayılardan `archiveRates` ile (oranların ortalaması **değil**).
  - `service.ts`: `type PeriodReport = { from: string; to: string; rows: ArchiveSummary[]; totals: CurrencyTotals[] }`; `getPeriodReport(ex: Db | Tx, actor: Actor, input: PeriodInput): Promise<PeriodReport>` — `archive:view`; `event_archives.starts_at >= start AND < endExclusive`; sıra `starts_at` artan, sonra `event_id`. Yalnızca arşivlenmiş etkinlikler (kaynak tablo `event_archives`).
  - `artists/comparison.ts`: `type ArtistComparisonRow = { artist: ArtistRow; eventCount: number; lastEventAt: Date | null; totals: CurrencyTotals[] }`; `listArtistComparison(ex: Db | Tx, actor: Actor, filter?: { search?: string; includeInactive?: boolean }): Promise<ArtistComparisonRow[]>` — `archive:view`; tüm kayıtlı sanatçılar (arşivi olmayan `eventCount: 0`, `totals: []`), ad sırasıyla; `getArtistHistory(ex: Db | Tx, actor: Actor, artistId: string): Promise<{ artist: ArtistRow; events: ArchiveSummary[]; totals: CurrencyTotals[] }>` — `archive:view`; etkinlikler `starts_at` azalan; sanatçı yoksa `not_found` "Sanatçı bulunamadı".

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// period.test.ts — firstIssue(input) = periodSchema.safeParse(input) ilk hatasının { path, message } çifti (yerel yardımcı)
it("kış: gün sınırı UTC+2", () =>
  expect(periodBounds({ from: "2027-01-01", to: "2027-01-31" })).toEqual({
    start: new Date("2026-12-31T22:00:00Z"), endExclusive: new Date("2027-01-31T22:00:00Z") }));
it("yaz: gün sınırı UTC+3", () =>
  expect(periodBounds({ from: "2027-07-01", to: "2027-07-01" })).toEqual({
    start: new Date("2027-06-30T21:00:00Z"), endExclusive: new Date("2027-07-01T21:00:00Z") }));
it("yaz saatine geçiş günü 23 saattir (28 Mart 2027)", () =>
  expect(periodBounds({ from: "2027-03-28", to: "2027-03-28" })).toEqual({
    start: new Date("2027-03-27T22:00:00Z"), endExclusive: new Date("2027-03-28T21:00:00Z") }));
it("kış saatine dönüş günü 25 saattir (31 Ekim 2027)", () =>
  expect(periodBounds({ from: "2027-10-31", to: "2027-10-31" })).toEqual({
    start: new Date("2027-10-30T21:00:00Z"), endExclusive: new Date("2027-10-31T22:00:00Z") }));
it("varsayılan dönem Kıbrıs takvim yılıdır", () => {
  // 31 Aralık 2026 22:30 UTC, Kıbrıs'ta 1 Ocak 2027 00:30'dur.
  expect(defaultPeriod(new Date("2026-12-31T22:30:00Z"))).toEqual({ from: "2027-01-01", to: "2027-01-01" });
  expect(defaultPeriod(new Date("2027-06-15T10:00:00Z"))).toEqual({ from: "2027-01-01", to: "2027-06-15" });
});
it("şema: biçim, sıra ve azami aralık", () => {
  expect(periodSchema.safeParse({ from: "2027-02-30", to: "2027-03-01" }).success).toBe(false);
  expect(periodSchema.safeParse({ from: "01.01.2027", to: "2027-03-01" }).success).toBe(false);
  expect(firstIssue({ from: "2027-03-02", to: "2027-03-01" })).toEqual({ path: ["to"], message: "Bitiş, başlangıçtan önce olamaz" });
  expect(firstIssue({ from: "2020-01-01", to: "2027-01-01" })).toEqual({ path: ["to"], message: "Dönem en fazla 5 yıl olabilir" });
  expect(periodSchema.safeParse({ from: "2027-01-01", to: "2027-01-01" }).success).toBe(true);
});

// totals.test.ts — summary(o) = toArchiveSummary({ ...boş arşiv satırı, ...o })
it("para birimleri ayrı toplanır, asla birleştirilmez", () => {
  const totals = totalsByCurrency([
    summary({ currency: "TRY", ticketRevenue: "0.10", demoTicketRevenue: "5.00", actualExpense: "1.00", artistFee: "100.00" }),
    summary({ currency: "TRY", ticketRevenue: "0.20", demoTicketRevenue: "7.00", actualExpense: "0.05", artistFee: null }),
    summary({ currency: "EUR", ticketRevenue: "9.99" }),
  ]);
  expect(totals.map((t) => t.currency)).toEqual(["EUR", "TRY"]);
  expect(totals[1]).toMatchObject({ eventCount: 2, ticketRevenue: "0.30", demoTicketRevenue: "12.00", actualExpense: "1.05",
    artistFee: "100.00", netActual: "-0.75" });
  expect(totals[0]).toMatchObject({ eventCount: 1, ticketRevenue: "9.99", demoTicketRevenue: "0.00", netActual: "9.99" });
});
it("toplam oranı toplanmış sayılardan hesaplanır (oranların ortalaması değil)", () => {
  const [t] = totalsByCurrency([
    summary({ sellableSeatCount: 10, ticketsSold: 10 }),   // %100
    summary({ sellableSeatCount: 90, ticketsSold: 0 }),    // %0
  ]);
  expect(t!.rates.occupancy).toBe(10);
  expect(t).toMatchObject({ sellableSeatCount: 100, ticketsSold: 10, demoTicketsSold: 0 });
});
it("boş liste → []", () => expect(totalsByCurrency([])).toEqual([]));
```

- [ ] **Step 2:** `npx vitest run tests/features/reports/period.test.ts tests/features/reports/totals.test.ts` → FAIL; `period.ts`, `totals.ts` yaz → PASS.
- [ ] **Step 3: Başarısız servis testlerini yaz**

```ts
// service.test.ts
it("gece yarısına yakın etkinlik Kıbrıs gününe göre aya düşer", async () => {
  await insertArchive(db, { eventName: "Ocak son", startsAt: new Date("2027-01-31T21:59:59Z") });   // 31 Oca 23:59:59
  await insertArchive(db, { eventName: "Şubat ilk", startsAt: new Date("2027-01-31T22:00:00Z") });  // 1 Şub 00:00
  await insertArchive(db, { eventName: "Temmuz ilk", startsAt: new Date("2027-06-30T21:30:00Z") }); // 1 Tem 00:30
  const names = async (from: string, to: string) => (await getPeriodReport(db, actor, { from, to })).rows.map((r) => r.eventName);
  expect(await names("2027-01-01", "2027-01-31")).toEqual(["Ocak son"]);
  expect(await names("2027-02-01", "2027-02-28")).toEqual(["Şubat ilk"]);
  expect(await names("2027-06-01", "2027-06-30")).toEqual([]);
  expect(await names("2027-07-01", "2027-07-01")).toEqual(["Temmuz ilk"]);
});
it("bitiş günü dahildir", /* startsAt 2027-03-28T20:59:59Z (28 Mar 23:59:59) → from=to="2027-03-28" içinde; 21:00:00Z dışında */);
it("yalnızca arşivlenmiş etkinlikler listelenir", /* aynı dönemde arşivsiz active ve completed etkinlik (f.createEvent) → rows'ta yok */);
it("toplamlar demo'yu ayrı tutar", async () => {
  await insertArchive(db, { startsAt: new Date("2027-05-10T18:00:00Z"), ticketsSold: 4, ticketRevenue: "550.50", demoTicketsSold: 2, demoTicketRevenue: "501.00" });
  await insertArchive(db, { startsAt: new Date("2027-05-11T18:00:00Z"), ticketsSold: 0, ticketRevenue: "0.00", demoTicketsSold: 6, demoTicketRevenue: "1051.50" });
  const report = await getPeriodReport(db, actor, { from: "2027-05-01", to: "2027-05-31" });
  expect(report.totals).toHaveLength(1);
  expect(report.totals[0]).toMatchObject({ currency: "TRY", eventCount: 2, ticketsSold: 4, ticketRevenue: "550.50",
    demoTicketsSold: 8, demoTicketRevenue: "1552.50", netActual: "550.50" });
});
it("satırlar etkinlik tarihine göre artan", /* üç satır → starts_at sırası */);
it("arşiv izni olmayan rapor alamaz", /* managerActor("fnb") → ForbiddenError */);

// comparison.test.ts
it("listArtistComparison: her kayıtlı sanatçı bir satır; arşivsiz sanatçı sıfırlarla", /* Sezen (2 arşiv: TRY), Tarkan (0) →
  [{ artist.name "Sezen Aksu", eventCount 2, lastEventAt = en yeni starts_at, totals[0].eventCount 2 },
   { artist.name "Tarkan", eventCount 0, lastEventAt null, totals [] }] */);
it("serbest metin sanatçılı arşiv hiçbir sanatçıya yazılmaz", /* artistId null, artistName "Sezen Aksu" → Sezen eventCount değişmez */);
it("getArtistHistory: etkinlikler en yeni önce, toplamlar para birimi başına", /* 2 TRY + 1 EUR → events 3, totals ["EUR","TRY"] */);
it("getArtistHistory: olmayan sanatçı → not_found 'Sanatçı bulunamadı'; izinsiz → ForbiddenError");
```

- [ ] **Step 4:** Çalıştır → FAIL; `reports/service.ts`, `artists/comparison.ts` yaz → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(reports): dönem raporu ve sanatçı karşılaştırması`

---

### Task 8: Excel dışa aktarım

**Files:**
- Create: `src/features/archive/xlsx.ts`, `src/features/archive/export.ts`, `src/features/reports/export.ts`, `src/app/(app)/archive/[eventId]/export/route.ts`, `src/app/(app)/reports/export/route.ts`
- Test: `tests/features/archive/export.test.ts`, `tests/features/reports/export.test.ts`

**Interfaces:**
- Consumes: Task 6 `getArchiveView(ex, actor, eventId): Promise<ArchiveSummary>`, `ArchiveSummary`; Task 7 `getPeriodReport(ex, actor, input: PeriodInput): Promise<PeriodReport>`, `periodSchema`, `PeriodReport`, `CurrencyTotals`; mevcut `exceljs` (kullanım örneği `src/features/import/templates.ts`: `new ExcelJS.Workbook()`, `addWorksheet`, kalın başlık, `views: [{ state: "frozen", ySplit: 1 }]`, `new Uint8Array(await workbook.xlsx.writeBuffer())` — o dosya **değiştirilmez**, yardımcısı dışa açık değildir); rota kalıbı `src/app/(app)/import/template/[kind]/route.ts` (`getActor()` `features/auth/session`, `Content-Type`, `Content-Disposition`, `Cache-Control: private, no-store`); `formatDate(date, "datetime")` (`src/lib/utils.ts`, Kıbrıs saati); `ForbiddenError` (`features/auth/errors`), `DomainError`.
- Produces:
  - `archive/xlsx.ts`: `XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"`; `type XlsxCell = string | number | null`; `type SheetSpec = { name: string; headers: string[]; rows: XlsxCell[][]; moneyColumns?: number[] }` (`moneyColumns`: 1 tabanlı sütun numaraları, `numFmt "#,##0.00"`); `buildWorkbook(sheets: SheetSpec[]): Promise<Uint8Array>` (kalın başlık, ilk satır dondurulmuş, sütun genişliği 20); `moneyCell(amount: string | null): number | null`.
  - `type ExportResult = { ok: true; bytes: Uint8Array; filename: string } | { ok: false; status: 400 | 401 | 403 | 404; message: string }` (`archive/export.ts`).
  - `archiveSheets(view: ArchiveSummary): SheetSpec[]` ve `exportArchive(db: Db, actor: Actor | null, eventId: string): Promise<ExportResult>` (`archive/export.ts`) — dosya adı `` `arsiv-${YYYY-AA-GG}.xlsx` `` (etkinliğin Kıbrıs günü).
  - `periodSheets(report: PeriodReport): SheetSpec[]` ve `exportPeriodReport(db: Db, actor: Actor | null, params: { from?: string | null; to?: string | null }): Promise<ExportResult>` (`reports/export.ts`) — dosya adı `` `donem-raporu-${from}_${to}.xlsx` ``.
  - Hata eşlemesi (iki işlevde aynı): aktör yok → `401` "Oturum gerekli"; `ForbiddenError` → `403` "Bu işlem için yetkiniz yok"; `not_found` → `404` (servis mesajı); geçersiz dönem → `400` (ilk şema mesajı).
  - Rota dosyaları: `GET` → `getActor()` → ilgili `export*` işlevi → başarıda `Response(bytes)` (`Content-Type: XLSX_CONTENT_TYPE`, `Content-Disposition: attachment; filename="…"`, `Cache-Control: private, no-store`), hatada `Response.json({ message }, { status })`. Rota dosyasında başka mantık bulunmaz.

Sayfalar ve başlıklar (birebir):
- `archiveSheets`: **"Özet"** `["Alan", "Değer"]` — satırlar sırayla: Etkinlik, Tarih, Etkinlik türü, Sanatçı, Para birimi, Sürüm, Arşivlenme, Masa sayısı, Toplam kapasite, Casino masa, Casino sandalye, Online masa, Satılabilir sandalye, Satılan bilet, Bilet geliri, Demo bilet (gerçek ödeme alınmadı), Demo bilet geliri (gerçek ödeme alınmadı), Giriş yapan bilet, Rezervasyon, Giriş yapan rezervasyon, No-show rezervasyon, Beklenen misafir, Giriş yapan misafir, F&B personel, Sanatçı ücreti, Tahmini gider, Gerçekleşen gider, Tahmini diğer gelir, Gerçekleşen diğer gelir, Net (gerçekleşen), Doluluk %, Katılım %, No-show %. **"Kategoriler"** `["Kategori", "Satılan bilet", "Gelir"]`. **"Finans kalemleri"** `["Yön", "Kategori", "Kalem", "Tahmini", "Gerçekleşen"]` (`Yön`: "Gider" / "Gelir"). **"Kapılar"** `["Kapı", "Bilet", "Rezervasyon"]` (`gate: null` → "Belirtilmemiş").
- `periodSheets`: **"Dönem raporu"** `["Etkinlik", "Tarih", "Sanatçı", "Tür", "Para birimi", "Satılabilir sandalye", "Satılan bilet", "Demo bilet", "Bilet geliri", "Demo bilet geliri", "Sanatçı ücreti", "Tahmini gider", "Gerçekleşen gider", "Tahmini diğer gelir", "Gerçekleşen diğer gelir", "Net (gerçekleşen)", "Casino masa", "Rezervasyon", "No-show", "Beklenen misafir", "Giriş yapan misafir", "Giriş yapan bilet", "F&B personel", "Doluluk %", "Katılım %", "No-show %"]` — etkinlik başına bir satır (rapor sırası). **"Toplamlar"** `["Para birimi", "Etkinlik sayısı", "Satılan bilet", "Demo bilet", "Bilet geliri", "Demo bilet geliri", "Sanatçı ücreti", "Gerçekleşen gider", "Gerçekleşen diğer gelir", "Net (gerçekleşen)", "Doluluk %", "Katılım %", "No-show %"]` — para birimi başına bir satır.
- Para hücreleri `moneyCell` ile sayı, tarih hücreleri `formatDate(…, "datetime")` metni, oran `null` ise hücre boş. Metin hücreleri düz dizgidir (formül nesnesi yazılmaz).

- [ ] **Step 1: Başarısız testleri yaz** (dosyayı `ExcelJS.Workbook().xlsx.load` ile geri okuyan yerel `readSheet(bytes, name): XlsxCell[][]` yardımcısı test dosyasında)

```ts
// tests/features/reports/export.test.ts
it("dönem raporu: başlıklar, etkinlik satırı ve demo sütunları ayrı", async () => {
  await insertArchive(db, { eventName: "Gala", startsAt: new Date("2027-01-10T18:00:00Z"), artistName: "Sezen Aksu", eventType: "Konser",
    sellableSeatCount: 14, ticketsSold: 4, ticketRevenue: "550.50", demoTicketsSold: 2, demoTicketRevenue: "501.00",
    actualExpense: "1680.00", actualOtherIncome: "250.25", artistFee: "1200.00" });
  const res = await exportPeriodReport(db, actor, { from: "2027-01-01", to: "2027-01-31" });
  if (!res.ok) throw new Error(res.message);
  expect(res.filename).toBe("donem-raporu-2027-01-01_2027-01-31.xlsx");
  const rows = await readSheet(res.bytes, "Dönem raporu");
  expect(rows[0]).toEqual(PERIOD_HEADERS);                       // yukarıdaki 26 başlık, birebir
  expect(rows[1]!.slice(0, 5)).toEqual(["Gala", "10.01.2027 20:00", "Sezen Aksu", "Konser", "TRY"]);
  expect(rows[1]!.slice(6, 10)).toEqual([4, 2, 550.5, 501]);     // satılan, demo, gelir, demo gelir
  expect(rows[1]![15]).toBe(-879.25);                            // net demo içermez
  const totals = await readSheet(res.bytes, "Toplamlar");
  expect(totals[1]!.slice(0, 6)).toEqual(["TRY", 1, 4, 2, 550.5, 501]);
});
it("iki para birimi iki toplam satırı verir", /* TRY + EUR arşiv → "Toplamlar" 2 veri satırı, sıra ["EUR","TRY"] */);
it("'=' ile başlayan etkinlik adı formül değil metin hücresidir", /* eventName "=1+1" → hücre değeri "=1+1" (string), formula alanı yok */);
it("dönem boşsa yalnızca başlık satırı", /* rows.length 1; ok true */);
it.each([
  [{ from: "2027-01-31", to: "2027-01-01" }, 400, "Bitiş, başlangıçtan önce olamaz"],
  [{ from: null, to: null }, 400, "Geçerli bir tarih girin"],
])("geçersiz dönem %j → %i", /* ok false, status, message */);
it("oturumsuz → 401 'Oturum gerekli'; F&B ve Casino yöneticisi → 403 'Bu işlem için yetkiniz yok'");

// tests/features/archive/export.test.ts
it("arşiv dosyası dört sayfa içerir; özet değerleri arşivle aynı", async () => {
  const s = await seedScenario(db);
  await db.transaction((tx) => archiveEvent(tx, s.event.id, null));
  const res = await exportArchive(db, actor, s.event.id);
  if (!res.ok) throw new Error(res.message);
  expect(res.filename).toBe("arsiv-2027-01-10.xlsx");
  const summary = Object.fromEntries((await readSheet(res.bytes, "Özet")).slice(1));
  expect(summary).toMatchObject({ "Etkinlik": "Gala", "Sanatçı": "Sezen Aksu", "Satılan bilet": 4, "Bilet geliri": 550.5,
    "Demo bilet (gerçek ödeme alınmadı)": 2, "Demo bilet geliri (gerçek ödeme alınmadı)": 501, "Net (gerçekleşen)": -879.25,
    "F&B personel": 4, "Doluluk %": 42.9, "Katılım %": 50, "No-show %": 50 });
  expect(await readSheet(res.bytes, "Kategoriler")).toEqual([["Kategori", "Satılan bilet", "Gelir"], ["Standart", 3, 300], ["Premium", 0, 0], ["VIP", 1, 250.5]]);
  expect((await readSheet(res.bytes, "Finans kalemleri"))[1]).toEqual(["Gider", "artist_fee", "Sanatçı ücreti", 1000, 1200]);
  expect(await readSheet(res.bytes, "Kapılar")).toEqual([["Kapı", "Bilet", "Rezervasyon"], [1, 2, 0], [2, 0, 1]]);
});
it("para hücreleri iki ondalık sayı biçimindedir", /* "Dönem raporu" I2 hücresi numFmt "#,##0.00", typeof value "number" */);
it("arşivi olmayan etkinlik → 404 'Arşiv kaydı bulunamadı'; oturumsuz → 401; izinsiz → 403");
```

- [ ] **Step 2:** `npx vitest run tests/features/archive/export.test.ts tests/features/reports/export.test.ts` → FAIL; `xlsx.ts`, iki `export.ts` yaz → PASS.
- [ ] **Step 3:** İki rota dosyasını yaz (önce `node_modules/next/dist/docs/` altında rota işleyicisi kılavuzunu oku; `params` bir `Promise`'tir, mevcut şablon rotasındaki gibi `await` edilir; `from`/`to` `new URL(request.url).searchParams`'tan okunur).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(reports): arşiv ve dönem raporu Excel dışa aktarımı`

---

### Task 9: Arşiv, sanatçı ve rapor sayfaları

**Files:**
- Create: `src/features/archive/format.ts`; `src/features/archive/components/{archive-table,archive-detail,rebuild-button,demo-badge}.tsx`; `src/features/artists/components/{artist-form,artist-table,artist-delete-button}.tsx`; `src/features/reports/components/{period-form,period-table}.tsx`; `src/app/(app)/archive/page.tsx`, `src/app/(app)/archive/[eventId]/page.tsx`, `src/app/(app)/artists/page.tsx`, `src/app/(app)/artists/[id]/page.tsx`, `src/app/(app)/reports/page.tsx`
- Test: `tests/features/archive/format.test.ts`

**Interfaces:**
- Consumes: Task 6 `listArchives`, `getArchiveView`, `ArchiveSummary`, `ArchiveRates`; Task 7 `getPeriodReport`, `periodSchema`, `defaultPeriod(now: Date): PeriodInput`, `PeriodReport`, `CurrencyTotals`, `listArtistComparison`, `getArtistHistory`, `ArtistComparisonRow`; Task 2 `createArtistAction`, `updateArtistAction`, `deleteArtistAction` (dönüş `ActionResult<{ id: string }>`), `listArtists`; Task 4 `rebuildArchiveAction` (girdi `{ eventId }`, dönüş `ActionResult<{ eventId: string; revision: number }>`); Task 8 indirme adresleri `/archive/<eventId>/export`, `/reports/export?from=…&to=…`. Mevcut: `requirePolicyActor()` (`features/auth/permissions`), `can` (`features/auth/policy`), `db`, `PageHeader`, `components/ui/{button,table,badge,confirm-dialog,input,label}`, `useToast` (`components/ui/toast`), `cn`, `formatDate` (`lib/utils`), `DomainError`, `notFound` (`next/navigation`). Sayfa kalıbı: `src/app/(app)/customers/page.tsx` (sunucu bileşeni, `searchParams` `Promise`). Yetkisiz kullanıcıda servislerin fırlattığı `ForbiddenError` mevcut `(app)/forbidden.tsx`'i gösterir; sayfa ayrıca denetlemez.
- Produces:
  - `format.ts` (saf): `formatMoney(amount: string, currency: string): string` — dizgiden biçimler (sayıya çevirmeden): binlik `.`, ondalık `,`, sonda para birimi kodu; `formatRate(rate: number | null): string` — `"%42,9"`, tam sayıda ondalıksız (`"%50"`), `null` → `"—"`; `DEMO_NOTICE = "DEMO - gerçek ödeme alınmadı"`.
  - Sayfalar (`metadata.title` "… | EventFlow"):
    - `/archive` "Arşiv": arama (etkinlik/sanatçı), sayfalama, tablo: Etkinlik (ayrıntıya bağlantı), Tarih, Sanatçı, Satılan bilet, Bilet geliri, Net (gerçekleşen), Doluluk, Katılım, No-show. Demo'su olan satırda `DemoBadge` ("DEMO +2 bilet"). Boş durum: "Henüz arşivlenmiş etkinlik yok. Etkinlik tamamlandığında burada görünür."
    - `/archive/[eventId]`: başlık etkinlik adı; "Sürüm 2 · 12.01.2027 14:05" (`revision`, `archivedAt`); bölümler: Katılım ve oranlar, Masalar, Bilet satışı (gerçek), **ayrı kutuda** "Demo satış" (`DEMO_NOTICE` ile; `hasDemo` değilse gösterilmez), Rezervasyonlar, Finans (kalem tablosu + Net), Kategoriler, Kapılar. Eylemler: "Excel'e aktar" (bağlantı), `archive:edit` varsa "Arşivi yeniden oluştur" (`ConfirmDialog`: başlık "Arşiv yeniden oluşturulsun mu?", açıklama "Arşiv güncel kayıtlardan yeniden yazılır; önceki değerler geri getirilemez.", başarıda toast "Arşiv yeniden oluşturuldu (sürüm N)" ve `router.refresh()`).
    - `/artists` "Sanatçılar": karşılaştırma tablosu (Sanatçı, Tür, Etkinlik sayısı, Son etkinlik, Satılan bilet, Bilet geliri, Katılım; birden çok para biriminde her biri ayrı satırda), arama, "Pasifleri göster"; `archive:create` varsa "Yeni sanatçı" formu (Ad, Tür, Not).
    - `/artists/[id]`: sanatçı adı; `archive:edit` varsa düzenleme formu (Ad, Tür, Not, "Etkin"); `archive:delete` varsa "Sil" (onaylı; sunucu mesajı toast); geçmiş etkinlik tablosu (her satır arşiv ayrıntısına bağlanır) ve para birimi başına toplam satırı. Sanatçı yoksa `notFound()`.
    - `/reports` "Raporlar": `GET` formu (Başlangıç, Bitiş `type="date"`, "Raporu getir"); parametre yoksa `defaultPeriod(new Date())`; geçersiz dönemde şema mesajı `role="alert"` ile ve tablo gösterilmez; tablo sütunları Task 8 "Dönem raporu" ile aynı sırada (dar ekranda yatay kaydırma kabı), altında para birimi başına toplamlar; "Excel'e aktar" bağlantısı aynı `from`/`to` ile. Boş dönem: "Bu dönemde arşivlenmiş etkinlik yok."
  - Negatif "Net" görsel olarak ayrışır (renk + baştaki eksi işareti; yalnızca renge dayanmaz).

- [ ] **Step 1: Başarısız saf testi yaz** (`format.test.ts`)

```ts
it.each([
  ["0.00", "TRY", "0,00 TRY"],
  ["550.50", "TRY", "550,50 TRY"],
  ["1234567.8", "TRY", "1.234.567,80 TRY"],
  ["-879.25", "EUR", "-879,25 EUR"],
  ["9999999999.99", "TRY", "9.999.999.999,99 TRY"],
  ["1000", "TRY", "1.000,00 TRY"],
] as const)("formatMoney(%j, %j) = %j", (amount, currency, text) => expect(formatMoney(amount, currency)).toBe(text));
it.each([[42.9, "%42,9"], [50, "%50"], [0, "%0"], [null, "—"]] as const)("formatRate(%j) = %j", (rate, text) => expect(formatRate(rate)).toBe(text));
it("demo ibaresi sözleşmedeki metindir", () => expect(DEMO_NOTICE).toBe("DEMO - gerçek ödeme alınmadı"));
```

- [ ] **Step 2:** `npx vitest run tests/features/archive/format.test.ts` → FAIL; `format.ts` yaz → PASS.
- [ ] **Step 3:** Bileşenleri ve sayfaları yaz (önce `node_modules/next/dist/docs/` altında sayfa/`searchParams` kılavuzu). Etkileşimli parçalar (formlar, yeniden oluştur, sil) istemci bileşenidir; tablolar sunucu bileşeni kalır. Sınıflar `cn()` ile, renkler anlamsal belirteçlerle (Global Constraints).
- [ ] **Step 4:** Tarayıcıda doğrula (şerit dev sunucusu, port 3090 + k; menü öğeleri `ARCHIVE_READY` kapalı olduğundan adresler elle açılır). Veri: Entertainment yöneticisi ile bir sanatçı, bir etkinlik (yayınla → başlat → tamamla). Denetim listesi: (a) beş sayfa hatasız açılıyor, konsolda hata yok; (b) `/archive` satırı ayrıntıya gidiyor, "Arşivi yeniden oluştur" sürümü 2 yapıyor; (c) `/reports` varsayılan dönemle açılıyor, ters dönemde uyarı çıkıyor; (d) F&B yöneticisiyle beş adres de "Bu sayfaya erişim yetkiniz yok" veriyor; (e) **koyu ve açık temada** (`dark` sınıfı kaldırılarak) başlık, tablo metni, soluk metin, demo rozeti ve negatif net için kontrast ≥ 4,5:1 (tarayıcı geliştirici araçlarının kontrast göstergesiyle); (f) 375 px genişlikte hiçbir sayfa yatay taşmıyor.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(archive): arşiv, sanatçı ve rapor sayfaları`

---

### Task 10: Menüyü açma ve uçtan uca doğrulama

**Files:**
- Modify: `src/features/archive/ready.ts` (`ARCHIVE_READY = true`)
- Create: `e2e/archive.spec.ts`

**Interfaces:**
- Consumes: Faz 4 T0 `ARCHIVE_READY` bayrağı (menüde "Arşiv" `/archive`, "Sanatçılar" `/artists`, "Raporlar" `/reports`; grup Entertainment); `e2e/support/fixtures.ts` (`test`, `expect`; varsayılan oturum admin), `e2e/support/ui.ts` (`createEvent(page, name, startsAt = "2030-06-15T20:00"): Promise<string>`, `addTablesAndSave(page, eventId, tables: { label: string; capacity: number }[])`, `publishEvent(page, eventId)`, `fillReservation(page, { table, guests, name, phone? })`, Faz 4: `allocateAllToCasino(page, eventId)`), `e2e/support/db.ts` `withDb`; durum düğmeleri "Başlat", "Tamamla" ve onay iletişim kutusu (`role="alertdialog"`, düğme "Tamamla"); indirme kalıbı `e2e/import.spec.ts` (`page.waitForEvent("download")`). `e2e/support/**` **değiştirilmez**; yardımcılar spec dosyasında yerel tanımlanır.
- Produces: `e2e/archive.spec.ts` (seri kip).

- [ ] **Step 1:** `ARCHIVE_READY`'yi `true` yap. `npx vitest run tests/features/auth` → yeşil (menü testleri bayrağa göre yazıldıysa beklenti değişmiş olabilir: test Faz 4'ün dosyasıysa değiştirme, entegratöre bildir).
- [ ] **Step 2:** `e2e/archive.spec.ts`'i yaz. Senaryo (tek etkinlik, sırayla):
  1. Ana menüde Entertainment altında "Arşiv", "Sanatçılar", "Raporlar" görünür.
  2. `/artists`: "Yeni sanatçı" ile "E2E Sanatçı" eklenir; tabloda "Etkinlik sayısı" 0.
  3. `createEvent(page, "E2E Arşiv Gecesi")`; etkinlik ayrıntısındaki düzenleme formunda "Sanatçı" alanına `e2e sanatçı` yazılıp kaydedilir → sayfada "Sanatçı: E2E Sanatçı" (kaydın yazımı).
  4. `addTablesAndSave` (T1, T2: 4 kişilik), `allocateAllToCasino`, `publishEvent`, `/reservations/<id>/new` üzerinden T1'e 3 kişilik rezervasyon.
  5. Tamamlanmadan önce `/archive` listesinde etkinlik **yok**.
  6. Etkinlik ayrıntısı: "Başlat" → "Tamamla" → onay; "Tamamlandı" görünür.
  7. `/archive`: "E2E Arşiv Gecesi" satırı var; satıra tıklanınca ayrıntıda "Sürüm 1", Sanatçı "E2E Sanatçı", Masa sayısı 2, Toplam kapasite 8, Casino masa 2, Rezervasyon 1, No-show %100, Satılan bilet 0; "Demo satış" kutusu yok.
  8. Değişmezlik: `withDb` ile `update event_tables set capacity = 12 where event_id = $1`; ayrıntı yenilenir → Toplam kapasite hâlâ 8. "Arşivi yeniden oluştur" → onay → "Sürüm 2", Toplam kapasite 24.
  9. `/reports?from=2030-06-01&to=2030-06-30`: tabloda etkinlik satırı; `from=2030-07-01&to=2030-07-31` → "Bu dönemde arşivlenmiş etkinlik yok."
  10. Haziran döneminde "Excel'e aktar": indirme adı `donem-raporu-2030-06-01_2030-06-30.xlsx`; dosya `exceljs` ile okunur: "Dönem raporu" sayfasının 2. satırı `["E2E Arşiv Gecesi", "15.06.2030 20:00", "E2E Sanatçı", "Gala", "TRY"]` ile başlar, "Satılan bilet" 0, "Rezervasyon" 1.
  11. Arşiv ayrıntısından "Excel'e aktar": indirme adı `arsiv-2030-06-15.xlsx`, sayfa adları `["Özet", "Kategoriler", "Finans kalemleri", "Kapılar"]`.
  12. `/artists`: "E2E Sanatçı" satırında "Etkinlik sayısı" 1; satırdan sanatçı sayfasına gidilir, geçmişte etkinlik görünür; "Sil" → "Arşivde etkinliği olan sanatçı silinemez; pasife alın" uyarısı.
  13. `pageErrors` (fixture) boş.
- [ ] **Step 3:** `npm run test:e2e -- e2e/archive.spec.ts` → yeşil (şerit `E2E_PORT` 3500 / veritabanı `eventflow_e2e_f9`).
- [ ] **Step 4: Tam doğrulama.** `npm run db:drop-test && npm test` (tüm paket, sıfırdan kurulan veritabanıyla) → yeşil; `npm run typecheck` → hata yok; `npm run lint` → hata yok; `npm run build` → başarılı; `npm run test:e2e` (tüm E2E; menüye üç öğe eklendiği için `shell.spec.ts` / `permissions.spec.ts` dahil) → yeşil. Faz 9'un dosyası olmayan bir spec kırılırsa değiştirme, entegratöre bildir. `git status` yalnızca bu görevin dosyalarını göstermeli; `docs/**`, `ilerleme.html`, `.superpowers/**` eklenmez.
- [ ] **Step 5:** Commit (`src/features/archive/ready.ts`, `e2e/archive.spec.ts` adlarıyla): `feat(archive): arşiv, sanatçılar ve raporlar menüde; uçtan uca doğrulama`

---

## Kapsam dışı

Grafik panoları, PDF, canlı (arşivlenmemiş) etkinlik analitiği, sanatçı sözleşme/ödeme takibi (sözleşme §1 Faz 9); iptal edilen etkinliklerin arşivi; kur çevrimi ve para birimleri arası toplam; arşiv sürüm geçmişinin saklanması (yalnızca `revision` sayacı ve son yazan); etkinlik ayrıntısından arşive bağlantı ve formda kimlikle sanatçı seçimi (sahiplik dışı dosyalar; Sözleşme sorunları 4); sanatçı adı değişikliğinin etkinliklere yayılması; kapı tanımları (Faz 8); gerçekleşen gider girişi (Faz 5 ekranı).

## Self-review notları

- Spec kapsamı: §1 Faz 9 kabul 1 → Task 3 + Task 4 (aynı işlem, değişmezlik) + Task 6 (okuma canlı tabloya bakmaz); kabul 2 → Task 4 `rebuildArchive`; kabul 3 → Task 3 (demo sütunları), Task 7 (toplamlar), Task 8 (Excel), Task 9 (ayrı kutu); kabul 4 → Task 7 (`periodBounds`, `getPeriodReport`) + Task 8; kabul 5 → Task 5. §2.5 → Task 1; §3.2 Faz 9 satırları → Task 2 (create/edit/delete), Task 4 (yeniden oluştur `archive:edit`), Task 6–8 (`archive:view`), Task 5 (etkinlik formu mevcut izinlerle); §4.9 imzaları → Task 3–4 birebir; §5 rotaları (7 yol) → Task 8 (2 dışa aktarım), Task 9 (5 sayfa); menü bayrağı → Task 10. Rapor §4.9 metrikleri (sanatçı, ücret, Casino masa, bilet ve gelir, F&B personel, katılım, no-show) → Task 3 eşleme tablosu; §6.5 demo ayrımı → Review Focus 3.
- Tür tutarlılığı: `ArchiveDetails` (T1) → T3, T6, T8; `ArchiveRow` / `ArchiveSummary` / `ArchiveRates` / `RateCounts` (T6) → T7, T8, T9; `CurrencyTotals`, `PeriodInput`, `PeriodReport` (T7) → T8, T9; `ExportResult`, `SheetSpec` (T8); `archiveEvent` / `buildArchiveSnapshot` imzaları T3, T4, T6 ve T8 testlerinde aynı; `seedScenario` beklenen değerleri (4 / 550.50 / 2 / 501.00 / −879.25 / 42,9 / 50 / 50 / 4 personel) T3, T4, T6, T8'de aynı.
- Senaryo aritmetiği: gerçek 3×100.00 + 1×250.50 = 550.50; demo 2×250.50 = 501.00; hepsi demo 550.50 + 501.00 = 1051.50; gider 1200.00 + 480.00 = 1680.00 (yeniden oluşturmada 1200.00 + 2000.00 = 3200.00; ek kalemle 1680.00 + 19.90 = 1699.90); net 550.50 + 250.25 − 1680.00 = −879.25; doluluk 6/14 = %42,9; katılım (6 + 2)/(10 + 4 + 2) = %50; no-show 1/2 = %50. Tek kalan sandalye kuralı senaryoda tetiklenmez (O1: 8 → 5 boş; O2: 6 → 4 → 3 boş).
- Yaz saati tarihleri: 2027'de Mart'ın son pazarı 28, Ekim'in son pazarı 31; Kıbrıs kışın UTC+2, yazın UTC+3.
- Review Focus 1 → T4 "kaynak satırlar değişse de" + T6 "aynı görünümü döner"; 2 → T4 geri alma ve eşzamanlılık testleri; 3 → T3 "yalnızca demo", T7 "toplamlar demo'yu ayrı tutar", T8 demo sütunu ve net; 4 → T7 `period.test.ts` (dört sınır) ve "gece yarısına yakın etkinlik"; 5 → T6 `money.test.ts`, T7 "para birimleri ayrı toplanır", T9 `formatMoney`.
- Sahiplik denetimi: her görevin Files listesi sözleşme §6.1 Faz 9 satırının içinde; `events/service.ts` iki görevde (T4, T5) ama farklı dalgalarda; `tests/db/**`, `tests/features/events/**`, `e2e/support/**`, `nav.ts`, `index.ts` hiçbir görevde yok.
- Yer tutucu taraması: "TBD/TODO/uygun şekilde" yok; her hata mesajı, başlık ve dosya adı birebir yazıldı. `/* … */` ile özetlenen testlerin her biri beklenen değeri/hatayı içerir.
