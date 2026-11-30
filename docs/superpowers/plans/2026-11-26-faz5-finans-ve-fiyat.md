# Finans Kalemleri, Tavsiye Fiyat ve Kesin Fiyat (Faz 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Etkinliğe gider/gelir kalemleri (tahmini + gerçekleşen), hedef kâr ve Casino maliyet payı ayarı eklemek; bunlardan kategori başına tavsiye sandalye fiyatı üretmek; Entertainment'ın kesin fiyatı elle girmesini sağlamak ve "Fiyatlandı" aşamasını kesin fiyatı eksik kategori varken engellemek.

**Architecture:** Para aritmetiği ve tavsiye hesabı saf modüllerdedir (`src/features/finance/money.ts`, `recommend.ts`) ve yalnızca `bigint` ile çalışır. Servisler (`items-service`, `plan-service`, `price-service`, `recommendation-service`) yetkiyi `authorize(actor, "finance", fiil)` ile kendileri denetler; toplamlar PostgreSQL `numeric` üzerinde `sum()` ile alınır. Kesin fiyat, katsayı ve kayıtlı öneri Faz 4'ün `event_seat_prices` tablosunun aynı satırına **ayrı sütun kümeleriyle** yazılır (biri diğerini ezmez). `priced` önkoşulu `planning/preconditions.ts`'e tek dal olarak eklenir ve sorgusunu finans modülünden alır. Ekran `/events/[id]/finance` tek sayfadır; menüye değil etkinlik bölüm çubuğuna (`EVENT_SECTIONS.finance`, `FINANCE_READY`) bağlıdır. Faz 6 ile paralel yürür (Dalga 2).

**Tech Stack:** Next.js 16.4.6 (App Router, server actions), React 19, PostgreSQL 17, Drizzle ORM + drizzle-kit, Better Auth, Zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (bağlayıcı) — §0, §1 "Faz 5", §2.1 (`event_seat_prices`, `event_sale_settings`, `event_tables` yeni sütunlar), §2.2, §3.2, §4.1, §4.2, §4.6, §6, §8 madde 8 ve 23. `docs/merit-yeniden-yapilandirma-raporu.md` §1.1 ("Casino masalarının maliyet payı"), §4.9 ilk iki madde.

## Global Constraints

- Tüm yollar `web/` köküne göredir; komutlar `web/` içinde çalıştırılır. Şerit `f5` (alt şeritler `f5-a`, `f5-b`): veritabanları `eventflow_{dev,test,e2e}_f5[_<harf>]`, geliştirme portu `3050 + k`, `E2E_PORT = 3420 + 2k`, `E2E_PROD_PORT = 3421 + 2k` (k: faz entegrasyonu 0, a=1, b=2). Ortak `eventflow_test` veritabanında test **koşulmaz**.
- **Faz 4 `main`'dedir** ve aşağıdaki adlar oradan içe aktarılır (yeniden yazılmaz): `SALE_CATEGORIES`, `SaleCategory`, `SALE_CATEGORY_LABELS` (`src/domain/seating.ts`); `getSaleSettings`, `SaleSettings` (`src/features/seating/settings-service.ts`); `getSeatPrices`, `SeatPrice` (`src/features/seating/prices.ts`); `eventSeatPrices`, `eventSaleSettings` (`src/db/schema/seating.ts`); `eventTables.saleCategory`, `.sellableSeats`, `.allocation`; `setAllocation`, `setFinalPrices`, `setSaleSettings` (`tests/helpers/seating.ts`); `FINANCE_READY` (`src/features/finance/ready.ts`); canlı olay türü `sales.changed`. Bir ad kodda yoksa ya da imzası sözleşmeden farklıysa görev **durur** ve entegratöre bildirir.
- **Dosya sahipliği (sözleşme §6.1):** yaratılabilir: `src/features/finance/**`, `src/app/(app)/events/[id]/finance/**`, `drizzle/0019*` (+ `meta/`), `tests/helpers/finance.ts`, `tests/features/finance/**`, `e2e/finance.spec.ts`. Değiştirilebilir: `src/db/schema/finance.ts`, `src/features/planning/preconditions.ts`, `e2e/planning-stages.spec.ts`. **Başka hiçbir dosyaya dokunulmaz** (`schema/index.ts`, `seating.ts`, `nav.ts`, `sections.ts`, `policy.ts`, `tests/helpers/{factories,actors,db,seating}.ts`, `tests/features/planning/**`, `e2e/support/**`, `package.json` dahil). Gerekirse görev durur.
- `web/AGENTS.md`: Next.js 16 API'leri eğitim verisinden farklıdır; sayfa/eylem kodu yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur.
- Arayüz metni, hata mesajı, test adı ve yorum Türkçe; tanımlayıcılar İngilizce. Saat gösterimi yalnızca `APP_TIME_ZONE` (`Asia/Famagusta`) ile (`formatDate`, `src/lib/utils.ts`); `Europe/Istanbul` yazılmaz.
- **Para kesindir:** veritabanında `numeric(12,2)`, TypeScript'te `string`. Para ve katsayı üzerinde `Number()`, `parseFloat`, `+`, `*`, `toFixed`, `Math.*` **kullanılmaz**; toplama/çarpma/yuvarlama yalnızca `money.ts`'deki `bigint` yardımcılarıyla (kuruş = ×100, katsayı = ×1000) ya da SQL `numeric` ile yapılır. Girdi sınırı: en fazla 9 tam basamak, 2 ondalık (`999999999.99`).
- Yetki yalnızca `can/authorize` (`src/features/auth/policy.ts`); sunucu eylemleri `defineAction` (`actions.ts` yalnızca `defineAction(...)` dışa aktarır, `tests/lint/actions-use-define-action.test.ts`); iş kuralı hatası `DomainError`. `actor.role ===` karşılaştırması yazılmaz.
- Migration: bu fazın **tek** migration'ı `drizzle/0019_faz5_finans.sql`'dir ve yalnızca Task 1'e aittir (`web/drizzle/README.md` Kural 1–4). Enum eklenmez; yeni alanlar `text` + `CHECK`'tir. Sonraki görevler `drizzle/`'a dokunmaz.
- Yeni arayüzde sınıf birleştirme `cn()` (`src/lib/utils.ts`) ile yapılır. Renkler anlamsal belirteçlerle verilir (`text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`, `text-destructive`); sabit `text-white` / `slate-*` yazılmaz. **Her yeni ekran öğesinin renk kontrastı koyu ve açık temada (kök öğede `.dark` sınıfı varken ve yokken) tarayıcıda denetlenir: metin en az 4.5:1, devre dışı olmayan denetim sınırları en az 3:1.**
- Commit: yalnızca görevin dosyaları adlarıyla eklenir (`git add <yol> …`); `git add -A` / `git add .` **yasak**. `docs/**`, `ilerleme.html`, `.superpowers/**` asla commit edilmez. Her commit iletisi şu satırla biter: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- Her görev sonunda (kendi şeridinde): `npm run typecheck`, `npm run lint`, `npm test` yeşil.

## Kararlar

1. Karar: `recommendPrices` çıktısında fiyat `"12500.00"` biçiminde tam liradır; sandalyesi 0 olan kategorinin önerisi `null`; `base` = katsayısı 1 olan sandalyenin **tam sayıya yuvarlanmamış** fiyatı (kuruşa yukarı yuvarlı) — sözleşme `base`'i tanımlamıyor, ekranda "katsayı 1 için birim" satırı olarak gerekli — yanlışsa: yalnızca `recommend.ts` ve bir görünüm satırı değişir.
2. Karar: dağıtılacak tutar (gider + hedef kâr − Casino payı − diğer gelir) negatifse 0'a çekilir; öneriler `"0.00"`, `reason: "ok"`, ekranda "Gelirler gideri ve hedef kârı karşılıyor" notu — sözleşmede yalnızca `ok`/`no_seats` var, `recommended_price` negatif olamaz (`CHECK`) — yanlışsa: üçüncü bir `reason` değeri sözleşme değişikliği ister.
3. Karar: `priced` önkoşulu kabul 4'ün lafzıyla çalışır: `online`/`pending` tahsisli **her** masa (loca dahil, `locaOnline` kapalı olsa da) kategorisini "fiyat gerekli" yapar; tavsiye hesabı ise kabul 1'e göre loca kuralını uygular. Tek sorgu, `includeLoca` seçeneğiyle — iki kabul maddesi farklı yazılmış, sıkı olan önkoşulda güvenli — yanlışsa: yalnızca satılmayacak localardan oluşan kategoriye de fiyat girmek gerekir (bir alan); gevşetmek tek satırdır.
4. Karar: "Tavsiye fiyatı hesapla" hesaplar **ve kaydeder** (`event_seat_prices.recommended_price`, `event_finance_plans.recommended_at`); varsayımlar eylem yanıtında döner, saklanmaz. `no_seats` sonucunda kayıtlı öneri temizlenir — §3.2 "tavsiyeyi kaydet" ve şemadaki iki sütun bunu ister; ayrı "kaydet" düğmesi gereksiz — yanlışsa: hesap ile kayıt ayrılır (bir eylem daha).
5. Karar: kesin fiyat bir kez girildikten sonra silinemez, yalnızca değiştirilir (`saveFinalPrices` girdisi `string`, `null` yok); verilmeyen kategoriler dokunulmadan kalır — sözleşme imzası böyle; "Fiyatlandı" sonrası fiyatın boşalması Faz 6'da `price_missing` üretirdi — yanlışsa: temizleme için ayrı eylem eklenir.
6. Karar: tamamlanmış/iptal edilmiş etkinlikte kesin fiyat, katsayı ve öneri yazılamaz (`conflict`); **kalemler ve plan her durumda düzenlenebilir** — gerçekleşen tutarlar etkinlikten sonra girilir (§8 madde 24) — yanlışsa: iptal edilmiş etkinlikte kalem düzenleme kapatılır (tek denetim).
7. Karar: kategori–yön eşlemesi Zod'da zorlanır (gider: `artist_fee`, `production`, `fnb`, `staff`, `marketing`, `other`; gelir: `sponsorship`, `other`), veritabanı `CHECK`'i ikisini bağımsız doğrular; kalemin yönü oluşturulduktan sonra değişmez — bilet geliri elle girilmez, sanatçı ücreti gelir olamaz — yanlışsa: `schemas.ts`'teki eşleme tablosu genişler.
8. Karar: tutar girişi binlik ayırıcı kabul etmez; ondalık ayırıcı virgül ya da nokta, en fazla 2 ondalık (`12500,50`). Gösterim `12.500,50` — "12.500" girdisinin 12,5 mi 12 500 mü olduğu tahmin edilmez — yanlışsa: kullanıcı ayırıcıyı silmek zorunda kalır; ayrıştırıcı gevşetilir.
9. Karar: `actualExpense` / `actualOtherIncome` yalnızca gerçekleşeni girilmiş kalemlerin toplamıdır (girilmemiş = 0 katkı); `artistFee` kalem yoksa `null` — sözleşme yalnızca `artistFee` kuralını veriyor — yanlışsa: Faz 9 arşivinde "gerçekleşen" eksik girişte düşük görünür; `coalesce(actual, estimated)` tek satır.
10. Karar: kalem sırası ekleme sırasıdır (`sort_order` = etkinlikteki en büyük + 1); sürükle-bırak yok — YAGNI — yanlışsa: sıralama eylemi eklenir, şema hazır.
11. Karar: Casino payı **kapasite** toplamıyla (satılabilir sayıyla değil) hesaplanır ve yalnızca `allocation = 'casino'` masalar sayılır — kabul 2'nin lafzı — yanlışsa: `casinoCapacity` sorgusu değişir.

## Sözleşme sorunları

1. §2.2 `casino_transfer_price` kısıtının adını vermiyor (`CHECK … >= 0`). Kullanılan ad: `event_finance_plans_transfer_price_non_negative`.
2. §4.2 `price-service.ts` için yalnızca `saveFinalPrices`'ı sayıyor; §3.2 ise katsayı ve "tavsiyeyi kaydet" eylemlerini, §2.1 `coefficient` / `recommended_price` sütunlarını Faz 5'e veriyor. Eklenen (sözleşmede adı olmayan) üreticiler: `saveCoefficients`, `computeRecommendation`, `previewRecommendation`, `sellableSeatsByCategory`, `casinoCapacity`, `categoriesMissingFinalPrice`, `getFinancePlan`, `saveFinancePlan`, `getFinanceItems`, `getFinanceOverview`. Hepsi `src/features/finance/**` içinde; başka faz bunlara dayanmaz.
3. Kabul 1 ile kabul 4 "satılabilir masa"yı farklı tanımlıyor (1: loca kuralı var; 4: yalnızca `online`/`pending`). Karar 3'teki lafzi okuma uygulandı.
4. `recommendPrices` dönüşündeki `base` ve negatif pay durumu tanımsız (Karar 1, 2).
5. §4.1 `EventSectionNav` bileşeninin prop'larını vermiyor. Task 6, Faz 4'ün `src/app/(app)/events/[id]/tables/page.tsx` sayfasındaki kullanımı birebir izler; kullanım yoksa görev durur.
6. `FinanceSummary.items` `note` ve `sortOrder` taşımıyor; düzenleme ekranı için ayrı `getFinanceItems` kullanılır. `FinanceSummary` sözleşmedeki biçimiyle bırakıldı.
7. Sahiplik haritası `tests/features/planning/**` dosyalarını Faz 5'e vermiyor; `priced` önkoşulunun testi `tests/features/finance/priced-precondition.test.ts`'tedir. Mevcut planlama testleri `createTable` varsayılanı `casino` olduğu için yeni önkoşuldan etkilenmemelidir; etkilenirse Task 4 durur.
8. Para aritmetiği için paylaşılan bir yer (`src/lib/`) kimseye verilmemiş; `money.ts` `features/finance/` altındadır. Paralel koşan Faz 6 (`unit_price × adet`) bunu içe aktaramaz; birleşme sonrası tek yardımcıya indirgeme entegratörün işidir.
9. `money()` yardımcısı `not null default 0` üretir; `actual_amount` (boş olabilir) için kullanılamaz, sütun doğrudan `numeric(12,2)` ile tanımlanır (sözleşmeyle çelişki değil, not).

## Review Focus

1. **Kayan nokta ve yuvarlama yönü:** `1.15`, `0.29`, `0.1 + 0.2` gibi değerlerde kuruş kayması; tam bölünen öneride fazladan 1 lira; payda 0'da bölme hatası. (Task 2)
2. **Aynı satırı paylaşan üç yazıcı:** katsayı ya da öneri kaydı kesin fiyatı, kesin fiyat kaydı katsayıyı/öneriyi ezmemeli ("öneri kesin fiyatı değiştirmez"). (Task 4 kesin fiyat ↔ katsayı; Task 5 öneri ↔ kesin fiyat)
3. **Elle hazırlanmış istekle yetkisiz erişim:** F&B/Casino yöneticisi ve `finance` izni olmayan Entertainment kullanıcısı okuma, yazma ve silmede `forbidden` alır; asistan silemez. (Task 3 servis, Task 5 eylem + sayfa verisi)
4. **Yanlış sandalye kümesi:** `casino`/`closed` masaların, `locaOnline` kapalıyken locaların sayılması; `sellable_seats = null`'ın 0 sayılması; Casino payının satılabilir sayıyla hesaplanması. (Task 4, Task 5)
5. **`priced` önkoşulu:** yalnızca Casino masası olan etkinlik engellenmez; eksik kategoriler sabit sırayla adlandırılır; geri alma engellenmez; mevcut planlama testleri değişmeden yeşil kalır. (Task 4)

---

## Paralel yürütme

```
T1 ──> T2 ──┬──> T3 ──┬──> T5 ──> T6 ──> T7
            └──> T4 ──┘
```

| Dalga | Görevler | Şerit | Önkoşul |
| --- | --- | --- | --- |
| 1 | T1 | f5-a | Faz 4 `main`'de; `temel-w2` açık. T1 `temel-w2`'ye **Faz 6 T1'den önce** birleşir |
| 2 | T2 | f5-a | `faz5/main` `temel-w2`'den açılmış |
| 3 | T3 ‖ T4 | f5-a, f5-b | T2 `faz5/main`'de |
| 4 | T5 → T6 → T7 | f5-a | Dalga 3 birleşmiş |

Bir dosya yalnızca bir görevde görünür (aşağıdaki **Files** blokları); Dalga 3'te `schemas.ts` T3'ün, `price-schemas.ts` T4'ündür.

---

### Task 1: Şema, sabitler ve migration `0019`

**Files:**
- Create: `src/features/finance/constants.ts`, `tests/helpers/finance.ts`, `tests/features/finance/schema.test.ts`
- Modify: `src/db/schema/finance.ts` (Faz 4'ün boş `export {}` dosyası; `index.ts`'e zaten ekli, **dokunulmaz**)
- Create (üretilir): `drizzle/0019_faz5_finans.sql`, `drizzle/meta/0019_snapshot.json`; Modify (üretilir): `drizzle/meta/_journal.json`

**Interfaces:**
- Consumes: `pk`, `tstz`, `timestamps`, `money` (`src/db/schema/columns.ts`); `events` (`./events`), `users` (`./auth`); test: `createEvent`, `pgErrorCode`, `Executor` (`tests/helpers/factories.ts`), `inRollback` (`tests/db/isolation.ts`).
- Produces (`src/db/schema/finance.ts`; şema dosyası `@/` takma adı kullanmaz, `CHECK` listeleri SQL'de sabit yazılır):
  - `eventFinancePlans` (tablo `event_finance_plans`): `event_id uuid pk → events.id on delete cascade`; `target_profit` (`money`); `casino_cost_mode text not null default 'free'`; `casino_transfer_price` (`money`); `recommended_at timestamptz null`; `updated_by uuid → users.id on delete set null`; `timestamps()`. Kısıtlar: `event_finance_plans_target_non_negative` (`target_profit >= 0`), `event_finance_plans_casino_mode_valid` (`IN ('free','transfer')`), `event_finance_plans_transfer_price_non_negative` (`casino_transfer_price >= 0`).
  - `eventFinanceItems` (tablo `event_finance_items`): `id pk()`; `event_id uuid not null → events.id on delete cascade`; `direction text not null`; `category text not null`; `label text not null`; `estimated_amount` (`money`); `actual_amount numeric(12,2) null`; `note text null`; `sort_order integer not null default 0`; `created_by uuid → users.id on delete set null`; `timestamps()`. Kısıtlar: `event_finance_items_direction_valid` (`IN ('expense','income')`), `event_finance_items_category_valid` (`IN ('artist_fee','production','fnb','staff','marketing','sponsorship','other')`), `event_finance_items_amounts_non_negative` (`estimated_amount >= 0 AND (actual_amount IS NULL OR actual_amount >= 0)`); `index event_finance_items_event_sort_idx (event_id, sort_order)`.
- Produces (`src/features/finance/constants.ts`, saf):
  - `FINANCE_DIRECTIONS = ["expense","income"] as const`, `type FinanceDirection`; `FINANCE_DIRECTION_LABELS = { expense: "Gider", income: "Gelir" }`
  - `FINANCE_CATEGORIES = ["artist_fee","production","fnb","staff","marketing","sponsorship","other"] as const`, `type FinanceCategory`; `FINANCE_CATEGORY_LABELS = { artist_fee: "Sanatçı ücreti", production: "Prodüksiyon", fnb: "F&B maliyeti", staff: "Personel", marketing: "Pazarlama", sponsorship: "Sponsorluk", other: "Diğer" }`
  - `CATEGORIES_BY_DIRECTION: Record<FinanceDirection, readonly FinanceCategory[]>` = `{ expense: ["artist_fee","production","fnb","staff","marketing","other"], income: ["sponsorship","other"] }`
  - `CASINO_COST_MODES = ["free","transfer"] as const`, `type CasinoCostMode`; `CASINO_COST_MODE_LABELS = { free: "Bedelsiz", transfer: "İç transfer fiyatı" }`
- Produces (`tests/helpers/finance.ts`; yürütücü türü `tests/helpers/planning.ts` kalıbıyla yerel `Pick<…>`):
  - `createFinanceItem(ex, eventId: string, o?: Partial<typeof eventFinanceItems.$inferInsert>): Promise<typeof eventFinanceItems.$inferSelect>` — varsayılan `{ direction: "expense", category: "production", label: "Kalem <uniq>", estimatedAmount: "1000.00" }`
  - `setFinancePlan(ex, eventId: string, patch: Partial<{ targetProfit: string; casinoCostMode: CasinoCostMode; casinoTransferPrice: string }>): Promise<void>` (upsert)
  - `listFinanceItems(ex, eventId: string): Promise<(typeof eventFinanceItems.$inferSelect)[]>` (`sort_order`, sonra `created_at`)

- [ ] **Step 1: Başarısız şema testini yaz** (`tests/features/finance/schema.test.ts`; `tests/db/planning-stage.test.ts` düzeni: `inRollback`, ihlaller iç `tx.transaction` kayıt noktasında)

```ts
describe("finans şeması", () => {
  it("plan satırı varsayılanlarla oluşur", /* insert { eventId } → targetProfit "0.00", casinoCostMode "free",
    casinoTransferPrice "0.00", recommendedAt null */);
  it("etkinlik başına tek plan", /* ikinci insert → pgErrorCode 23505 */);
  it.each([
    ["negatif hedef kâr", { targetProfit: "-0.01" }],
    ["geçersiz Casino kipi", { casinoCostMode: "percent" }],
    ["negatif transfer fiyatı", { casinoTransferPrice: "-1.00" }],
  ])("plan reddi: %s → 23514", /* … */);
  it("kalem: sabitlerdeki her yön ve kategori kabul edilir", /* FINANCE_DIRECTIONS × FINANCE_CATEGORIES döngüsü, 14 satır */);
  it.each([
    ["geçersiz yön", { direction: "transfer" }],
    ["geçersiz kategori", { category: "ticket_sales" }],
    ["negatif tahmini", { estimatedAmount: "-0.01" }],
    ["negatif gerçekleşen", { actualAmount: "-0.01" }],
  ])("kalem reddi: %s → 23514", /* … */);
  it("gerçekleşen tutar boş bırakılabilir ve kuruş korunur", /* estimatedAmount "1234567.89" → aynı string; actualAmount null */);
  it("etkinlik silinince plan ve kalemler silinir", /* delete events → iki tabloda 0 satır */);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/schema.test.ts` → FAIL (tablolar yok).
- [ ] **Step 3:** `constants.ts`, `schema/finance.ts`, `tests/helpers/finance.ts` yaz. `npm run db:generate -- --name faz5_finans`. Üretilen SQL'i oku: iki `CREATE TABLE`, altı `CHECK`, bir indeks, üç yabancı anahtar; `ALTER TYPE` **yok**; başka tabloya dokunan ifade **yok** (varsa Faz 4 şeması ile snapshot uyumsuzdur → dur, entegratöre bildir). Dosya adı `0019_faz5_finans.sql` değilse numarayı kendin değiştirme, bildir. `git status` yeni `.sql` ve `meta/` dosyalarını göstermeli (README Kural 3).
- [ ] **Step 4:** `npm run db:drop-test && npm test` → tümü yeşil (`tests/scripts/migration-journal.test.ts`, `migrate-runtime.test.ts` dahil). `npm run typecheck && npm run lint` temiz.
- [ ] **Step 5:** İki commit: önce kod ve testler (`feat(db): finans planı ve kalemleri şeması`), sonra **yalnızca** `drizzle/0019_faz5_finans.sql`, `drizzle/meta/0019_snapshot.json`, `drizzle/meta/_journal.json` (`db: 0019 faz5 finans migration'ı`). Migration commit'i ayrı ve sondadır (README Kural 4).

---

### Task 2: Para aritmetiği ve tavsiye hesabı (saf)

**Files:**
- Create: `src/features/finance/money.ts`, `src/features/finance/recommend.ts`
- Test: `tests/features/finance/money.test.ts`, `tests/features/finance/recommend.test.ts`

**Interfaces:**
- Consumes: `SALE_CATEGORIES`, `type SaleCategory` (`@/domain/seating`); `type CasinoCostMode` (`./constants`).
- Produces (`money.ts`; hepsi saf, içeride yalnızca `bigint`):
  - `MONEY_PATTERN = /^\d{1,9}(\.\d{1,2})?$/` (kanonik tutar: nokta ondalık, işaretsiz)
  - `COEFFICIENT_PATTERN = /^\d{1,3}(\.\d{1,3})?$/`
  - `toMinor(amount: string): bigint` — kuruş. Kabul edilen biçim `^\d+(\.\d{1,2})?$` (basamak sınırı yok: veritabanından gelen 10 tam basamaklı toplamlar da çevrilir); uymayan girdi `RangeError`. `MONEY_PATTERN` yalnızca kullanıcı girdisinin sınırıdır (şemalar ve `parseMoneyInput` onu uygular).
  - `fromMinor(minor: bigint): string` — her zaman 2 ondalık (`"0.05"`, `"12500.50"`); negatifte `RangeError`.
  - `addMoney(...amounts: string[]): string` (boş çağrı `"0.00"`)
  - `multiplyMoney(amount: string, quantity: number): string` — `quantity` negatif ya da tam sayı değilse `RangeError`.
  - `toMilli(coefficient: string): bigint` — binde bir (`"1.5"` → `1500n`).
  - `parseMoneyInput(text: string): string | null` — kırpar; tek `,` ya da `.` ondalık ayırıcıdır; binlik ayırıcı, işaret, üs, boşluk → `null`; sonuç kanonik 2 ondalık (`"12500,5"` → `"12500.50"`). Boş metin `null`.
  - `formatMoney(amount: string): string` — Türkçe gösterim, `"12500.50"` → `"12.500,50"`; gruplama dizge/`bigint` ile (`Intl`/`Number` yok).
- Produces (`recommend.ts`, saf):
  - `recommendPrices(input: { estimatedExpense: string; estimatedOtherIncome: string; targetProfit: string; casinoShare: string; seats: Record<SaleCategory, number>; coefficients: Record<SaleCategory, string> }): { prices: Record<SaleCategory, string | null>; base: string; reason: "ok" | "no_seats" }`
  - `distributableAmount(input: { estimatedExpense: string; estimatedOtherIncome: string; targetProfit: string; casinoShare: string }): string` — `max(0, gider + kâr − pay − gelir)`.
  - `casinoShare(input: { mode: CasinoCostMode; transferPrice: string; casinoCapacity: number }): string` — `free` → `"0.00"`; `transfer` → `multiplyMoney(transferPrice, casinoCapacity)`.

Hesap (birebir): `N = toMinor(distributableAmount(…))`; `D = Σ seats[c] × toMilli(coefficients[c])`. `D = 0` → tüm fiyatlar `null`, `base "0.00"`, `reason "no_seats"`. Aksi hâlde `seats[c] > 0` olan her kategori için lira = `⌈N × toMilli(k_c) / (100 × D)⌉` (tam sayı tavan bölmesi), çıktı `` `${lira}.00` ``; `seats[c] = 0` → `null`. `base = fromMinor(⌈N × 1000 / D⌉)`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// money.test.ts
it.each([["1.15", 115n], ["0.29", 29n], ["0.1", 10n], ["12500", 1250000n], ["9999999999.99", 999999999999n], ["123456789012.00", 12345678901200n]])(
  "toMinor(%s) = %s", (s, n) => expect(toMinor(s)).toBe(n));
it.each(["", "-1", "1,5", "1.234", "1e3", " 5", "abc"])("toMinor(%j) RangeError", (s) => expect(() => toMinor(s)).toThrow(RangeError));
it("fromMinor iki ondalık yazar", () => {
  expect([0n, 5n, 115n, 1250050n].map(fromMinor)).toEqual(["0.00", "0.05", "1.15", "12500.50"]);
  expect(() => fromMinor(-1n)).toThrow(RangeError);
});
it("addMoney kayan nokta kayması üretmez", () => {
  expect(addMoney("0.10", "0.20")).toBe("0.30");
  expect(addMoney(...Array<string>(1000).fill("0.01"))).toBe("10.00");
  expect(addMoney()).toBe("0.00");
});
it("multiplyMoney", () => {
  expect(multiplyMoney("1.15", 100)).toBe("115.00");
  expect(multiplyMoney("750.00", 0)).toBe("0.00");
  expect(() => multiplyMoney("1.00", 1.5)).toThrow(RangeError);
});
it.each([["12500,5", "12500.50"], ["12500.50", "12500.50"], [" 300 ", "300.00"], ["0,07", "0.07"]])(
  "parseMoneyInput(%j) = %s", (t, s) => expect(parseMoneyInput(t)).toBe(s));
it.each(["12.500,50", "1.250.000", "12,345", "-5", "", "1 000", "1234567890"])(
  "parseMoneyInput(%j) = null", (t) => expect(parseMoneyInput(t)).toBeNull());
it.each([["0.00", "0,00"], ["999.90", "999,90"], ["12500.50", "12.500,50"], ["1234567.00", "1.234.567,00"]])(
  "formatMoney(%s) = %s", (s, f) => expect(formatMoney(s)).toBe(f));
it("toMilli", () => expect(["1", "1.5", "0.001", "2.125"].map(toMilli)).toEqual([1000n, 1500n, 1n, 2125n]));

// recommend.test.ts
const base = { estimatedExpense: "100000.00", estimatedOtherIncome: "20000.00", targetProfit: "20000.00", casinoShare: "0.00" };
const ones = { standard: "1.000", premium: "1.000", vip: "1.000" };
it("tek kategori, tam bölünen: fazladan lira eklenmez", () =>
  expect(recommendPrices({ ...base, seats: { standard: 8, premium: 0, vip: 0 }, coefficients: ones })).toEqual({
    prices: { standard: "12500.00", premium: null, vip: null }, base: "12500.00", reason: "ok" }));
it("katsayılı dağıtım yukarı tam sayıya yuvarlanır", () =>
  expect(recommendPrices({ ...base, seats: { standard: 100, premium: 50, vip: 20 },
    coefficients: { standard: "1.000", premium: "1.500", vip: "2.500" } })).toEqual({
    prices: { standard: "445.00", premium: "667.00", vip: "1112.00" }, base: "444.45", reason: "ok" }));
it("Casino payı ve diğer gelir düşülür", () =>
  expect(recommendPrices({ ...base, casinoShare: "30000.00", seats: { standard: 10, premium: 0, vip: 0 }, coefficients: ones })
    .prices.standard).toBe("7000.00"));
it("satılabilir sandalye yoksa öneri üretilmez", () =>
  expect(recommendPrices({ ...base, seats: { standard: 0, premium: 0, vip: 0 }, coefficients: ones })).toEqual({
    prices: { standard: null, premium: null, vip: null }, base: "0.00", reason: "no_seats" }));
it("gelirler gideri aşarsa öneri 0'dır (negatif olmaz)", () =>
  expect(recommendPrices({ ...base, casinoShare: "500000.00", seats: { standard: 10, premium: 0, vip: 0 }, coefficients: ones })).toEqual({
    prices: { standard: "0.00", premium: null, vip: null }, base: "0.00", reason: "ok" }));
it("kuruşlu pay: 0.10 + 0.20, 3 sandalye → birim 0.10, öneri 1 lira", () =>
  expect(recommendPrices({ estimatedExpense: "0.10", targetProfit: "0.20", estimatedOtherIncome: "0.00", casinoShare: "0.00",
    seats: { standard: 3, premium: 0, vip: 0 }, coefficients: ones })).toMatchObject({ prices: { standard: "1.00" }, base: "0.10" }));
it("distributableAmount ve casinoShare", () => {
  expect(distributableAmount(base)).toBe("100000.00");
  expect(distributableAmount({ ...base, casinoShare: "500000.00" })).toBe("0.00");
  expect(casinoShare({ mode: "free", transferPrice: "750.00", casinoCapacity: 40 })).toBe("0.00");
  expect(casinoShare({ mode: "transfer", transferPrice: "750.50", casinoCapacity: 40 })).toBe("30020.00");
});
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/money.test.ts tests/features/finance/recommend.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `money.ts` ve `recommend.ts` yaz → PASS. İki dosyada `Number(`, `parseFloat`, `toFixed`, `Math.` geçmediğini `Grep` ile doğrula.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(finance): kesin para aritmetiği ve tavsiye fiyat hesabı`

---

### Task 3: Kalemler, plan ve finans özeti

**Files:**
- Create: `src/features/finance/schemas.ts`, `items-service.ts`, `plan-service.ts`, `queries.ts`
- Test: `tests/features/finance/items-service.test.ts`, `plan-service.test.ts`, `summary.test.ts`

**Interfaces:**
- Consumes: Task 1 şeması, sabitleri, `tests/helpers/finance.ts`; Task 2 `MONEY_PATTERN`, `toMinor`, `fromMinor`; `authorize` (`@/features/auth/policy`); `Actor` (`@/features/auth/session`); `getEventOrThrow` (`@/features/events/service`, yoksa `not_found` "Etkinlik bulunamadı"); `getSaleSettings(ex: Db | Tx, eventId: string): Promise<SaleSettings>` (`@/features/seating/settings-service`, `currency` için); `DomainError` (`@/lib/action`); `Db`, `Tx` (`@/db/client`).
- Produces (`schemas.ts`):
  - `moneyAmount`: `z.string().trim().regex(MONEY_PATTERN, "Tutar geçersiz")` + kanonik 2 ondalığa dönüştürme (`fromMinor(toMinor(v))`).
  - `createFinanceItemSchema`: `{ eventId: z.uuid("Geçersiz etkinlik"), direction: z.enum(FINANCE_DIRECTIONS, { error: "Geçersiz yön" }), category: z.enum(FINANCE_CATEGORIES, { error: "Geçersiz kategori" }), label` (kırpılır; boş → `"Kalem adı gerekli"`; > 120 → `"Kalem adı en fazla 120 karakter olabilir"`)`, estimatedAmount: moneyAmount, actualAmount: moneyAmount.nullable(), note` (kırpılır; boş → `null`; > 500 → `"Not en fazla 500 karakter olabilir"`) `}`; kategori `CATEGORIES_BY_DIRECTION[direction]` içinde değilse `"Bu kategori seçilen yön için geçerli değil"` (alan: `category`). `type CreateFinanceItemInput`.
  - `updateFinanceItemSchema`: `{ id: z.uuid("Geçersiz kalem"), category, label, estimatedAmount, actualAmount, note }` (yön yok). `type UpdateFinanceItemInput`.
  - `deleteFinanceItemSchema`: `{ id: z.uuid("Geçersiz kalem") }`.
  - `financePlanSchema`: `{ eventId, targetProfit: moneyAmount, casinoCostMode: z.enum(CASINO_COST_MODES, { error: "Geçersiz Casino payı seçeneği" }), casinoTransferPrice: moneyAmount }`. `type FinancePlanInput`.
- Produces (`items-service.ts`):
  - `type FinanceItemRow = typeof eventFinanceItems.$inferSelect`
  - `createFinanceItem(db: Db, actor: Actor, input: CreateFinanceItemInput): Promise<FinanceItemRow>` — `finance:create`; `sortOrder` = etkinlikteki en büyük + 1 (ilk kalem 1); `createdBy = actor.id`.
  - `updateFinanceItem(db: Db, actor: Actor, input: UpdateFinanceItemInput): Promise<FinanceItemRow>` — `finance:edit`; yoksa `not_found` "Kalem bulunamadı"; yeni kategori satırın **kayıtlı** yönüyle uyumsuzsa `invalid` "Bu kategori seçilen yön için geçerli değil".
  - `deleteFinanceItem(db: Db, actor: Actor, input: { id: string }): Promise<{ id: string; eventId: string }>` — `finance:delete`; yoksa `not_found`.
- Produces (`plan-service.ts`):
  - `type FinancePlan = { eventId: string; targetProfit: string; casinoCostMode: CasinoCostMode; casinoTransferPrice: string; recommendedAt: Date | null }`
  - `getFinancePlan(ex: Db | Tx, eventId: string): Promise<FinancePlan>` — satır yoksa `{ "0.00", "free", "0.00", null }`.
  - `saveFinancePlan(db: Db, actor: Actor, input: FinancePlanInput): Promise<FinancePlan>` — `finance:edit`; upsert; `recommended_at`'e dokunmaz; `updatedBy = actor.id`.
- Produces (`queries.ts`):
  - `type FinanceSummary` — sözleşme §4.2'deki biçim birebir: `{ currency: string; estimatedExpense: string; actualExpense: string; estimatedOtherIncome: string; actualOtherIncome: string; artistFee: string | null; targetProfit: string; casinoCostMode: "free" | "transfer"; casinoTransferPrice: string; items: { id: string; direction: "expense" | "income"; category: string; label: string; estimatedAmount: string; actualAmount: string | null }[] }`
  - `getFinanceSummary(ex: Db | Tx, eventId: string): Promise<FinanceSummary>` — yetki denetimi **yok** (çağıranın işi; Faz 9 tüketir). Toplamlar SQL `sum()` (`numeric`) ile, 2 ondalıklı dizge; `actual*` yalnızca boş olmayan `actual_amount`'ların toplamı; `artistFee` = `artist_fee` kategorili **gider** kalemlerinde `coalesce(actual_amount, estimated_amount)` toplamı, kalem yoksa `null`; `items` `sort_order`, sonra `created_at` sırasıyla.
  - `getFinanceItems(ex: Db | Tx, eventId: string): Promise<FinanceItemRow[]>` (aynı sıra; düzenleme ekranı için).

Servisler önce `authorize`, sonra varlık denetimi yapar (yetkisiz aktör "bulunamadı" ile "yetkisiz"i ayırt edemez). Kalem ve plan yazımı etkinlik durumuna bakmaz (Karar 6).

- [ ] **Step 1: Başarısız testleri yaz** (DB; `beforeEach` `truncateAll()`; aktörler `persistActor(db, …)`; `tests/features/planning/stage-service.test.ts`'teki `expectDomain` yardımcısı bu dosyalarda yerel olarak yeniden tanımlanır)

```ts
// items-service.test.ts — ent = persistActor(managerActor("entertainment"))
it("kalem eklenir: tutar kanonik, sıra artar, oluşturan yazılır", /* iki ekleme (estimatedAmount "1500.5" ve "200") →
  estimatedAmount "1500.50" / "200.00", sortOrder 1 / 2, createdBy ent.id, actualAmount null */);
it.each([
  ["gider + sponsorluk", { direction: "expense", category: "sponsorship" }, "Bu kategori seçilen yön için geçerli değil"],
  ["gelir + sanatçı ücreti", { direction: "income", category: "artist_fee" }, "Bu kategori seçilen yön için geçerli değil"],
  ["boş ad", { label: "   " }, "Kalem adı gerekli"],
  ["üç ondalık", { estimatedAmount: "10.005" }, "Tutar geçersiz"],
  ["negatif", { estimatedAmount: "-5" }, "Tutar geçersiz"],
  ["on basamak", { estimatedAmount: "1234567890" }, "Tutar geçersiz"],
])("şema reddi: %s", /* createFinanceItemSchema.safeParse → ilgili mesaj */);
it("gerçekleşen tutar sonradan girilir, tahmini değişmez", /* update actualAmount "1800.00" → estimated aynı, actual "1800.00" */);
it("tamamlanmış etkinlikte de gerçekleşen girilebilir", /* createEvent({ status: "completed" }) → update başarılı */);
it("güncellemede kategori kayıtlı yönle uyumsuzsa invalid", /* gelir kalemi → category "staff" → DomainError invalid */);
it("olmayan kalem → not_found 'Kalem bulunamadı'");
it("yetki: Kullanıcı 'v---' ekleyemez; 'vc--' ekler ama düzenleyemez; Yönetici Asistanı silemez; Yönetici siler", /*
  memberActor("entertainment", { finance: "v---" }) create → ForbiddenError;
  memberActor("entertainment", { finance: "vc--" }) create ok, update → ForbiddenError;
  assistantActor("entertainment") delete → ForbiddenError; managerActor delete → { id, eventId }, satır yok */);
it.each(["fnb", "casino"] as const)("%s yöneticisi kalem ekleyemez", /* ForbiddenError; tabloda 0 satır */);

// plan-service.test.ts
it("plan yokken varsayılanlar döner", /* { targetProfit:"0.00", casinoCostMode:"free", casinoTransferPrice:"0.00", recommendedAt:null } */);
it("plan kaydedilir ve ikinci kayıt aynı satırı günceller", /* 2 çağrı → event_finance_plans 1 satır, son değerler, updatedBy */);
it("plan kaydı recommended_at'i silmez", /* doğrudan SQL ile recommended_at ata → saveFinancePlan → aynı an */);
it("Casino yöneticisi planı kaydedemez → ForbiddenError");

// summary.test.ts
it("özet: yön bazında toplamlar, gerçekleşen yalnızca girilenlerden", /* gider 100000.10 + 0.20 (ikincinin actual'ı 5.00),
  gelir 20000.00 (actual yok) → estimatedExpense "100000.30", actualExpense "5.00",
  estimatedOtherIncome "20000.00", actualOtherIncome "0.00" */);
it("kalemsiz etkinlikte toplamlar '0.00', artistFee null, currency satış ayarından", /* setSaleSettings currency "EUR" → "EUR" */);
it("artistFee: gerçekleşen varsa o, yoksa tahmini; gelir kalemi sayılmaz", /* artist_fee 50000 (actual 55000) + artist_fee 10000 → "65000.00" */);
it("plan alanları özete yansır ve kalemler ekleme sırasıyla gelir");
it("getFinanceItems not ve sırayı taşır");
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/items-service.test.ts tests/features/finance/plan-service.test.ts tests/features/finance/summary.test.ts` → FAIL.
- [ ] **Step 3:** `schemas.ts`, `items-service.ts`, `plan-service.ts`, `queries.ts` yaz → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(finance): gider/gelir kalemleri, finans planı ve özet`

---

### Task 4: Sandalye sayımı, katsayı, kesin fiyat ve `priced` önkoşulu

**Files:**
- Create: `src/features/finance/price-schemas.ts`, `seats.ts`, `price-service.ts`
- Modify: `src/features/planning/preconditions.ts`
- Test: `tests/features/finance/seats.test.ts`, `price-service.test.ts`, `priced-precondition.test.ts`

**Interfaces:**
- Consumes: Task 2 `MONEY_PATTERN`, `COEFFICIENT_PATTERN`, `toMinor`, `fromMinor`, `toMilli`; `SALE_CATEGORIES`, `SaleCategory`, `SALE_CATEGORY_LABELS` (`@/domain/seating`); `eventTables` (`saleCategory`, `sellableSeats`, `allocation`, `capacity`, `isLoca`), `eventSeatPrices` (`@/db/schema`); `getSeatPrices(ex: Db | Tx, eventId: string): Promise<Record<SaleCategory, SeatPrice>>` (`@/features/seating/prices`); `getEventOrThrow`; `authorize`; `publish(tx: Tx | Db, event: RealtimeEventInput)` (`@/features/realtime/publish`); `checkPreconditions`, `PRECONDITION_MESSAGES` (mevcut); `transitionStage` (`@/features/planning/stage-service`); test: `createTable` (`allocation`, `saleCategory`, `sellableSeats`, `isLoca` geçersiz kılmalarıyla), `setFinalPrices` (`tests/helpers/seating.ts`), `setStage` (`tests/helpers/planning.ts`).
- Produces (`price-schemas.ts`):
  - `coefficientsSchema`: `{ eventId: z.uuid("Geçersiz etkinlik"), coefficients: z.strictObject({ standard, premium, vip }) }`; her biri `z.string().trim().regex(COEFFICIENT_PATTERN, "Katsayı geçersiz")`, `toMilli(v) > 0n` değilse `"Katsayı 0'dan büyük olmalı"`. `type CoefficientsInput`.
  - `finalPricesSchema`: `{ eventId, prices: z.strictObject({ standard, premium, vip }) }` hepsi isteğe bağlı; her biri `MONEY_PATTERN` (`"Tutar geçersiz"`), `toMinor(v) > 0n` değilse `"Fiyat 0'dan büyük olmalı"`, kanonik 2 ondalık; hiç anahtar yoksa `"En az bir fiyat girin"` (alan: `prices`). `type FinalPricesInput` (= sözleşmedeki `{ eventId: string; prices: Partial<Record<SaleCategory, string>> }`).
- Produces (`seats.ts`):
  - `sellableSeatsByCategory(ex: Db | Tx, eventId: string, opts: { includeLoca: boolean }): Promise<Record<SaleCategory, number>>` — yalnızca `allocation IN ('online','pending')`; masa başına `coalesce(sellable_seats, capacity)`; `includeLoca: false` iken `is_loca` masalar atlanır; masası olmayan kategori `0`.
  - `casinoCapacity(ex: Db | Tx, eventId: string): Promise<number>` — `allocation = 'casino'` masaların `capacity` toplamı.
- Produces (`price-service.ts`):
  - `saveCoefficients(db: Db, actor: Actor, input: CoefficientsInput): Promise<void>` — `finance:edit`; üç kategori için upsert, **yalnızca** `coefficient` (+ `updated_at`) yazılır.
  - `saveFinalPrices(db: Db, actor: Actor, input: { eventId: string; prices: Partial<Record<SaleCategory, string>> }): Promise<void>` — `finance:edit`; verilen kategoriler için upsert, **yalnızca** `final_price`, `final_set_by = actor.id`, `final_set_at = now()` yazılır; aynı işlemde `publish(tx, { type: "sales.changed", eventId })`.
  - `categoriesMissingFinalPrice(ex: Db | Tx, eventId: string): Promise<SaleCategory[]>` — `sellableSeatsByCategory(…, { includeLoca: true })` > 0 olup `final_price` boş olan kategoriler, `SALE_CATEGORIES` sırasıyla.
  - İkisi de: etkinlik yoksa `not_found`; durum `completed`/`cancelled` ise `conflict` "Tamamlanmış veya iptal edilmiş etkinliğin fiyatı değiştirilemez". Aşama kapısı yok (satıştayken de değişir; kabul 5).
- Produces (`preconditions.ts`): `PRECONDITION_MESSAGES.missingFinalPrice: (labels: readonly string[]) => string` = `` `Kesin fiyatı girilmemiş kategori var: ${labels.join(", ")}` ``; `checkPreconditions` `to === "priced"` dalı: `categoriesMissingFinalPrice` boş değilse `[missingFinalPrice(eksikler.map((c) => SALE_CATEGORY_LABELS[c]))]`. Faz 4'ün `on_sale` dalı ve diğer dallar değişmez.

Upsert kuralı: `INSERT … ON CONFLICT (event_id, category) DO UPDATE SET` yalnızca o yazıcının sütunları. Satır yokken oluşan satırda diğer sütunlar şema varsayılanında kalır (`coefficient 1`, fiyatlar `null`).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// seats.test.ts (inRollback; createTable ile)
it("yalnızca online ve pending masalar sayılır; null satılabilir = kapasite", /* standard: online cap 10 sellable null,
  pending cap 8 sellable 6, casino cap 12, closed cap 12; premium: online cap 4 sellable 3 →
  { standard: 16, premium: 3, vip: 0 } */);
it("includeLoca kapalıyken loca sayılmaz, açıkken sayılır", /* vip loca online cap 6 → false: vip 0; true: vip 6 */);
it("casinoCapacity satılabilir sayıyı değil kapasiteyi toplar", /* casino cap 10 (sellable 4) + casino cap 8 + online cap 6 → 18 */);
it("masasız etkinlikte hepsi 0");

// price-service.test.ts (truncateAll; ent = persistActor(managerActor("entertainment")))
it("kesin fiyat kaydedilir: kanonik tutar, kim ve ne zaman", /* { standard: "1500", vip: "4000.5" } → getSeatPrices
  standard.finalPrice "1500.00", vip "4000.50", premium null; satırda final_set_by ent.id, final_set_at dolu */);
it("verilmeyen kategori dokunulmadan kalır", /* önce premium "2000", sonra yalnızca standard → premium hâlâ "2000.00" */);
it("kesin fiyat kaydı katsayıyı ve kayıtlı öneriyi değiştirmez", /* SQL ile coefficient 1.500, recommended_price 1234.00 →
  saveFinalPrices → coefficient "1.500", recommendedPrice "1234.00" */);
it("katsayı kaydı kesin fiyatı ve öneriyi değiştirmez", /* setFinalPrices standard "1500.00" → saveCoefficients →
  finalPrice "1500.00", coefficient yeni değer */);
it.each([["0", "Fiyat 0'dan büyük olmalı"], ["0.00", "Fiyat 0'dan büyük olmalı"], ["-10", "Tutar geçersiz"], ["12,5", "Tutar geçersiz"]])(
  "fiyat reddi %s", /* finalPricesSchema.safeParse */);
it("boş fiyat kümesi reddedilir → 'En az bir fiyat girin'");
it.each([["0", "Katsayı 0'dan büyük olmalı"], ["1.2345", "Katsayı geçersiz"], ["1000", "Katsayı geçersiz"]])("katsayı reddi %s", /* … */);
it("satıştayken fiyat değişir ve sales.changed yayılır", /* setStage on_sale; vi.mock("@/features/realtime/publish") →
  publish 1 çağrı, { type: "sales.changed", eventId } */);
it("tamamlanmış etkinlikte fiyat ve katsayı yazılamaz → conflict", /* mesaj birebir; satır oluşmaz */);
it("yetki: F&B ve Casino yöneticisi, finance izni olmayan Entertainment kullanıcısı fiyat kaydedemez", /* 3 aktör →
  ForbiddenError; memberActor("entertainment", { finance: "v-e-" }) kaydeder */);

// priced-precondition.test.ts (truncateAll)
it("yalnızca Casino masası olan etkinlikte önkoşul yok", /* createTable varsayılanı → checkPreconditions(db, event, "priced") = [] */);
it("satılabilir masası olan fiyatsız kategoriler sabit sırayla adlandırılır", /* vip pending + standard online, fiyat yok →
  ["Kesin fiyatı girilmemiş kategori var: Standart, VIP"] */);
it("fiyatı girilen kategori listeden düşer; hepsi girilince boş", /* setFinalPrices standard → [..."VIP"]; vip → [] */);
it("closed masa fiyat gerektirmez; locaOnline kapalıyken pending loca gerektirir", /* premium closed → yok;
  vip loca pending → "…: VIP" */);
it("transitionStage: fiyat eksikken 'Fiyatlandı' reddedilir, aşama değişmez", /* setStage casino_allocated; ent advance →
  DomainError conflict mesaj birebir; planningStage hâlâ casino_allocated */);
it("fiyatlar girilince 'Fiyatlandı' geçer");
it("'Fiyatlandı'dan geri alma fiyata bakmaz", /* setStage priced; fiyat yok; revert note "x" → casino_allocated */);
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/seats.test.ts tests/features/finance/price-service.test.ts tests/features/finance/priced-precondition.test.ts` → FAIL.
- [ ] **Step 3:** `price-schemas.ts`, `seats.ts`, `price-service.ts` yaz; `preconditions.ts`'e mesajı ve `priced` dalını ekle → PASS.
- [ ] **Step 4:** `npm test` → **mevcut** `tests/features/planning/**` ve `tests/features/venue/**` değişmeden yeşil. Kırmızıysa testi düzeltme (sahiplik dışı): dur, entegratöre bildir.
- [ ] **Step 5:** `npm run typecheck && npm run lint` → temiz. Commit: `feat(finance): kesin fiyat, katsayı ve fiyatlandı önkoşulu`

---

### Task 5: Tavsiye servisi, eylemler ve sayfa verisi

**Files:**
- Create: `src/features/finance/recommendation-service.ts`, `overview.ts`, `action-defs.ts`, `actions.ts`
- Test: `tests/features/finance/recommendation-service.test.ts`, `overview.test.ts`, `actions.test.ts`

**Interfaces:**
- Consumes:
  - Task 2: `recommendPrices`, `distributableAmount`, `casinoShare`.
  - Task 3: `getFinanceSummary(ex, eventId): Promise<FinanceSummary>`, `getFinanceItems(ex, eventId): Promise<FinanceItemRow[]>`, `getFinancePlan(ex, eventId): Promise<FinancePlan>`, `saveFinancePlan`, `createFinanceItem`, `updateFinanceItem`, `deleteFinanceItem`, şemalar (`createFinanceItemSchema`, `updateFinanceItemSchema`, `deleteFinanceItemSchema`, `financePlanSchema`).
  - Task 4: `sellableSeatsByCategory(ex, eventId, { includeLoca })`, `casinoCapacity(ex, eventId)`, `saveCoefficients`, `saveFinalPrices`, `categoriesMissingFinalPrice`, `coefficientsSchema`, `finalPricesSchema`.
  - Faz 4: `getSaleSettings` (`locaOnline`, `currency`), `getSeatPrices`, `SeatPrice = { finalPrice: string | null; recommendedPrice: string | null; coefficient: string }`.
  - Mevcut: `ActionOptions`, `createAction`, `defineAction`, `DomainError` (`@/lib/action`); `requirePolicyActor` (`@/features/auth/permissions`); `can`, `authorize`; `isUuid` (`@/lib/identifiers`); `notFound` (`next/navigation`); `getEventOrThrow`. Kalıplar: `src/features/planning/action-defs.ts` (`def` yardımcısı), `src/features/staffing/queries.ts` (`loadTeamOrganization`).
- Produces (`recommendation-service.ts`):
  - `type RecommendationView = { reason: "ok" | "no_seats"; prices: Record<SaleCategory, string | null>; base: string; assumptions: { estimatedExpense: string; targetProfit: string; estimatedOtherIncome: string; casinoCostMode: CasinoCostMode; casinoCapacity: number; casinoShare: string; distributable: string; locaOnline: boolean; seats: Record<SaleCategory, number>; coefficients: Record<SaleCategory, string> } }`
  - `previewRecommendation(ex: Db | Tx, eventId: string): Promise<RecommendationView>` — salt okur; sandalyeler `includeLoca: settings.locaOnline` ile.
  - `computeRecommendation(db: Db, actor: Actor, input: { eventId: string }): Promise<RecommendationView>` — `finance:edit`; tek işlemde önizlemeyi hesaplar, üç kategori için `recommended_price`'ı upsert eder (**yalnızca** o sütun; `null` dahil), planı upsert ederek `recommended_at = now()` yazar (`no_seats` ise `recommended_at = null`, üç öneri `null`). `final_price`'a ve `coefficient`'e dokunmaz. `completed`/`cancelled` etkinlikte Task 4'teki `conflict`.
- Produces (`overview.ts`):
  - `type FinanceOverview = { event: { id: string; name: string; status: EventStatus; planningStage: PlanningStage }; currency: string; summary: FinanceSummary; items: { id: string; direction: FinanceDirection; category: FinanceCategory; label: string; estimatedAmount: string; actualAmount: string | null; note: string | null }[]; plan: { targetProfit: string; casinoCostMode: CasinoCostMode; casinoTransferPrice: string; recommendedAt: string | null }; seats: Record<SaleCategory, number>; seatPrices: Record<SaleCategory, SeatPrice>; missingFinalPrice: SaleCategory[]; pricesLocked: boolean; permissions: { create: boolean; edit: boolean; delete: boolean } }` — `seats` tavsiyedeki sayımdır (`locaOnline` kuralıyla); `pricesLocked` = durum `completed`/`cancelled`; `recommendedAt` ISO dizgesi.
  - `getFinanceOverview(ex: Db | Tx, actor: Actor, eventId: string): Promise<FinanceOverview>` — `authorize(actor, "finance", "view")`; etkinlik yoksa `not_found`.
  - `loadFinancePage(id: string): Promise<FinanceOverview>` — `requirePolicyActor()`; `isUuid` değilse ya da `not_found` ise `notFound()`; `ForbiddenError` yukarı çıkar (403).
- Produces (`action-defs.ts`): `financeActionDefs` — `createItem` (`finance`/`create`, `createFinanceItemSchema` → `{ id }`), `updateItem` (`edit` → `{ id }`), `deleteItem` (`delete` → `{ id }`), `savePlan` (`edit`, `financePlanSchema` → `{ eventId }`), `saveCoefficients` (`edit` → `{ eventId }`), `computeRecommendation` (`edit`, `z.object({ eventId: z.uuid("Geçersiz etkinlik") })` → `RecommendationView`), `saveFinalPrices` (`edit` → `{ eventId }`).
- Produces (`actions.ts`, `"use server"`; yalnızca `defineAction` dışa aktarımları): `createFinanceItemAction`, `updateFinanceItemAction`, `deleteFinanceItemAction`, `saveFinancePlanAction`, `saveCoefficientsAction`, `computeRecommendationAction`, `saveFinalPricesAction`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// recommendation-service.test.ts (truncateAll; ent yöneticisi; kurulum yardımcısı: 2 standard online cap 4,
//  1 premium pending cap 4 sellable 2, 1 casino cap 10; gider 100000.00, sponsorluk 20000.00)
it("öneri hesaplanır, kaydedilir ve varsayımlar döner", /* setFinancePlan targetProfit "20000.00";
  SQL ile premium coefficient 2.000 → seats { standard: 8, premium: 2, vip: 0 }; D = 12;
  prices { standard: "8334.00", premium: "16667.00", vip: null }, base "8333.34", reason "ok";
  assumptions.distributable "100000.00", casinoShare "0.00", casinoCapacity 10;
  getSeatPrices recommendedPrice aynı değerler (vip null); plan.recommendedAt dolu */);
it("Casino payı 'transfer' iken kapasite × fiyat düşülür", /* casinoCostMode "transfer", casinoTransferPrice "1000.00" →
  casinoShare "10000.00", distributable "90000.00", standard "7500.00" */);
it("öneri kesin fiyatı ve katsayıyı değiştirmez", /* setFinalPrices standard "9000.00" → compute →
  finalPrice "9000.00", coefficient değişmedi, recommendedPrice "8334.00" */);
it("locaOnline kapalıyken loca sandalyeleri paydaya girmez, açılınca girer", /* vip loca online cap 6 →
  seats.vip 0 ve prices.vip null; setSaleSettings { locaOnline: true } → seats.vip 6, prices.vip dolu */);
it("satılabilir sandalye yoksa öneri üretilmez ve kayıtlı öneri temizlenir", /* önce başarılı hesap; sonra tüm masalar
  setAllocation closed → reason "no_seats", prices hepsi null; getSeatPrices recommendedPrice null; recommendedAt null */);
it("previewRecommendation hiçbir şey yazmaz", /* event_seat_prices ve event_finance_plans 0 satır */);
it("tamamlanmış etkinlikte öneri kaydedilmez → conflict");
it("finance:edit olmayan aktör hesaplayamaz", /* memberActor("entertainment", { finance: "v---" }) → ForbiddenError; satır yok */);

// overview.test.ts
it("genel bakış: özet, kalemler (not dahil), plan, sandalyeler, eksik fiyatlar ve izinler", /* yönetici →
  permissions { create:true, edit:true, delete:true }; missingFinalPrice ["standard","premium"]; pricesLocked false */);
it("Yönetici Asistanı silemez; 'v---' kullanıcı yalnızca görür", /* permissions birebir */);
it.each([
  ["F&B yöneticisi", () => managerActor("fnb")],
  ["Casino yöneticisi", () => managerActor("casino")],
  ["finance izni olmayan Entertainment kullanıcısı", () => memberActor("entertainment", { events: "vce-", ticketing: "vce-" })],
  ["üyeliksiz kullanıcı", () => noAccessActor()],
])("%s ekranı göremez → ForbiddenError", /* getFinanceOverview */);
it("olmayan etkinlik → not_found");
it("iptal edilmiş etkinlikte pricesLocked true");

// actions.test.ts — tests/features/planning/stage-service.test.ts'teki createAction({ getActor }) kalıbı
it("eylem kapıları sözleşmedeki fiillerdir", () =>
  expect(Object.fromEntries(Object.entries(financeActionDefs).map(([k, d]) => [k, `${d.module}:${d.verb}`]))).toEqual({
    createItem: "finance:create", updateItem: "finance:edit", deleteItem: "finance:delete", savePlan: "finance:edit",
    saveCoefficients: "finance:edit", computeRecommendation: "finance:edit", saveFinalPrices: "finance:edit" }));
it("Casino yöneticisinin elle hazırladığı fiyat isteği forbidden döner, satır yazılmaz", /* createAction ile saveFinalPrices →
  { ok:false, code:"forbidden" }; event_seat_prices 0 satır */);
it("geçersiz tutar alan hatası olarak döner", /* createItem estimatedAmount "abc" → code "invalid",
  fieldErrors.estimatedAmount ["Tutar geçersiz"] */);
it("kesin fiyat eylemi başarıda { eventId } döner");
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/recommendation-service.test.ts tests/features/finance/overview.test.ts tests/features/finance/actions.test.ts` → FAIL.
- [ ] **Step 3:** `recommendation-service.ts`, `overview.ts`, `action-defs.ts`, `actions.ts` yaz → PASS (`tests/lint/actions-use-define-action.test.ts` dahil).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(finance): tavsiye fiyat servisi, eylemler ve sayfa verisi`

---

### Task 6: Finans ekranı

**Files:**
- Create: `src/features/finance/view-model.ts`, `src/features/finance/components/finance-view.tsx`, `items-section.tsx`, `item-dialog.tsx`, `plan-form.tsx`, `pricing-section.tsx`, `src/app/(app)/events/[id]/finance/page.tsx`, `loading.tsx`
- Test: `tests/features/finance/view-model.test.ts`

**Interfaces:**
- Consumes: Task 5 `loadFinancePage`, `FinanceOverview`, `RecommendationView` ve yedi eylem (her biri `(raw: unknown) => Promise<ActionResult<T>>`); Task 2 `parseMoneyInput`, `formatMoney`; Task 1 etiket sabitleri; `SALE_CATEGORIES`, `SALE_CATEGORY_LABELS`; `formatDate(date, "datetime")` (`@/lib/utils`, varsayılan `APP_TIME_ZONE`); `cn`; `useToast` (`@/components/ui/toast`); `components/ui` (`button`, `input`, `label`, `select`, `dialog`, `confirm-dialog`, `table`, `card`, `textarea`); `PageHeader`; `EventSectionNav` (Faz 4; kullanım `src/app/(app)/events/[id]/tables/page.tsx`'ten birebir alınır); `loadPlanningPanel` + `<PlanningStagePanel state compact />` (mevcut; `team-organization/page.tsx` kalıbı).
- Produces (`view-model.ts`, saf):
  - `type SummaryCard = { key: "estimatedExpense" | "actualExpense" | "estimatedOtherIncome" | "actualOtherIncome"; label: string; value: string }`; `summaryCards(o: Pick<FinanceOverview, "summary" | "currency">): SummaryCard[]` — etiketler sırayla `"Tahmini gider"`, `"Gerçekleşen gider"`, `"Tahmini diğer gelir"`, `"Gerçekleşen diğer gelir"`; değer `` `${formatMoney(x)} ${currency}` ``.
  - `type PriceRow = { category: SaleCategory; label: string; seats: number; coefficient: string; recommended: string | null; finalPrice: string; required: boolean }`; `priceRows(o: Pick<FinanceOverview, "seats" | "seatPrices" | "missingFinalPrice">): PriceRow[]` — 3 satır, `SALE_CATEGORIES` sırası; `recommended` biçimlenmiş (`"8.334,00"`) ya da `null`; `finalPrice` giriş alanı değeri (`"9000,00"` ya da `""`); `required` = kategori `missingFinalPrice` içinde.
  - `type ItemForm = { direction: FinanceDirection; category: FinanceCategory; label: string; estimated: string; actual: string; note: string }`
  - `itemFormToInput(form: ItemForm): { ok: true; value: { direction: FinanceDirection; category: FinanceCategory; label: string; estimatedAmount: string; actualAmount: string | null; note: string } } | { ok: false; errors: Partial<Record<"estimated" | "actual", string>> }` — boş `actual` → `null`; ayrıştırılamayan tutar → `"Tutarı binlik ayırıcı olmadan yazın (örn. 12500,50)"`.
  - `finalPricesFromForm(values: Record<SaleCategory, string>): { ok: true; prices: Partial<Record<SaleCategory, string>> } | { ok: false; errors: Partial<Record<SaleCategory, string>> }` — boş alan atlanır; hepsi boşsa `ok: true, prices: {}` (bileşen düğmeyi devre dışı tutar).
  - `recommendationNote(view: RecommendationView): string | null` — `no_seats` → `"Satılabilir sandalye yok"`; `ok` ve `distributable === "0.00"` → `"Gelirler gideri ve hedef kârı karşılıyor; önerilen fiyat 0"`; aksi `null`.

Ekran (`/events/[id]/finance`, başlık "Finans", sekme başlığı `Finans | EventFlow`): geri bağlantısı + `PageHeader` + `EventSectionNav` + (varsa) `compact` aşama paneli; ardından dört bölüm:
1. **Özet** — dört kart (`summaryCards`).
2. **Kalemler** (`region`, ad "Gider ve gelir kalemleri") — tablo sütunları: Yön, Kategori, Kalem, Tahmini, Gerçekleşen, Not, işlemler. `permissions.create` varsa "Kalem ekle"; `edit` varsa satırda "Düzenle"; `delete` varsa "Sil" (onay: `` `"${label}" kalemi silinsin mi?` ``). İletişim kutusu alanları: `Yön` (yalnızca eklemede), `Kategori` (yöne göre süzülür), `Kalem adı`, `Tahmini tutar`, `Gerçekleşen tutar`, `Not`; düğme "Kaydet". Başarı toast'ları: "Kalem eklendi", "Kalem güncellendi", "Kalem silindi". Boş durum: "Henüz kalem yok."
3. **Hedef ve Casino payı** (`region`, ad "Hedef kâr ve Casino payı") — `Hedef kâr`, `Casino maliyet payı` (seçim: Bedelsiz / İç transfer fiyatı), `Sandalye başı transfer fiyatı` (yalnızca `transfer` seçiliyken); düğme "Planı kaydet", toast "Plan kaydedildi".
4. **Fiyatlandırma** (`region`, ad "Fiyatlandırma") — satır başına: kategori, "Satılabilir sandalye", `Katsayı` girişi, "Tavsiye", `Kesin fiyat` girişi (erişilebilir ad `` `${label} kesin fiyat` ``, katsayı için `` `${label} katsayı` ``); `required` satırda "Kesin fiyat gerekli" işareti. Düğmeler: "Katsayıları kaydet" (toast "Katsayılar kaydedildi"), "Tavsiye fiyatı hesapla", "Fiyatları kaydet" (toast "Fiyatlar kaydedildi"). Hesaptan sonra varsayımlar listesi (eylem yanıtından, istemci durumunda): tahmini gider, hedef kâr, Casino payı (kip ve kapasiteyle), tahmini diğer gelir, dağıtılacak tutar, katsayı 1 için birim (`base`), loca dahil mi; `recommendationNote` doluysa uyarı olarak. `plan.recommendedAt` doluysa "Son hesaplama: 26.11.2026 14:05" (`formatDate(…, "datetime")`). Sabit not: "Tavsiye yalnızca öneridir; kesin fiyatı siz girersiniz." Para birimi alan yanında metin olarak (`currency`).

`permissions.edit` yoksa tüm girişler salt okunur, kaydet/hesapla düğmeleri çizilmez. `pricesLocked` ise fiyatlandırma girişleri devre dışı ve not: "Tamamlanmış veya iptal edilmiş etkinliğin fiyatı değiştirilemez." Her eylem başarısında `router.refresh()`; `ok: false` ise `message` toast'ı, `fieldErrors` ilgili alan altında.

- [ ] **Step 1: Başarısız testi yaz** (`tests/features/finance/view-model.test.ts`)

```ts
it("summaryCards dört kartı para birimiyle biçimler", /* estimatedExpense "100000.30", currency "TRY" →
  [0] { key:"estimatedExpense", label:"Tahmini gider", value:"100.000,30 TRY" }; etiket sırası birebir */);
it("priceRows: sıra, biçim ve zorunluluk", () =>
  expect(priceRows({ seats: { standard: 8, premium: 2, vip: 0 }, missingFinalPrice: ["premium"],
    seatPrices: { standard: { finalPrice: "9000.00", recommendedPrice: "8334.00", coefficient: "1.000" },
      premium: { finalPrice: null, recommendedPrice: "16667.00", coefficient: "2.000" },
      vip: { finalPrice: null, recommendedPrice: null, coefficient: "1.000" } } })).toEqual([
    { category: "standard", label: "Standart", seats: 8, coefficient: "1.000", recommended: "8.334,00", finalPrice: "9000,00", required: false },
    { category: "premium", label: "Premium", seats: 2, coefficient: "2.000", recommended: "16.667,00", finalPrice: "", required: true },
    { category: "vip", label: "VIP", seats: 0, coefficient: "1.000", recommended: null, finalPrice: "", required: false }]));
it("itemFormToInput: virgüllü tutar kanonikleşir, boş gerçekleşen null olur", /* estimated "12500,5", actual "" →
  ok, estimatedAmount "12500.50", actualAmount null */);
it("itemFormToInput: binlik ayırıcılı tutar alan hatasıdır", /* estimated "12.500,50" →
  { ok:false, errors:{ estimated:"Tutarı binlik ayırıcı olmadan yazın (örn. 12500,50)" } } */);
it("finalPricesFromForm: boş alanlar atlanır, hatalı alan adlandırılır", /* { standard:"9000", premium:"", vip:"x" } →
  ok:false, errors yalnızca vip; { standard:"9000", premium:"", vip:"" } → ok, prices { standard:"9000.00" } */);
it("recommendationNote üç durumu ayırır");
```

- [ ] **Step 2:** `npx vitest run tests/features/finance/view-model.test.ts` → FAIL; `view-model.ts` yaz → PASS.
- [ ] **Step 3:** `node_modules/next/dist/docs/` altında sayfa/`params` ve sunucu eylemi kılavuzlarını oku. Bileşenleri ve sayfayı yaz (`params: Promise<{ id: string }>`; `loadFinancePage` ve `loadPlanningPanel` `Promise.all` ile). Yeni tasarım dili yok; mevcut `components/ui` kullanılır.
- [ ] **Step 4:** Tarayıcıda doğrula (şerit geliştirme sunucusu; bölüm çubuğu `FINANCE_READY` henüz `false` olduğundan adres elle yazılır): kalem ekle/düzenle/sil, plan kaydet, katsayı kaydet, hesapla, fiyat kaydet. 375 px genişlikte sayfa yatay taşmaz (tablolar kendi kabında kayar). **Koyu ve açık temada** özet kartları, tablo, giriş alanları, "Kesin fiyat gerekli" işareti, uyarı notu ve devre dışı düğmelerin kontrastını ölç (metin ≥ 4.5:1, denetim sınırı ≥ 3:1); tutmayan sınıfı anlamsal belirteçle değiştir.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(finance): finans ekranı`

---

### Task 7: Bayrak, uçtan uca doğrulama ve tam denetim

**Files:**
- Modify: `src/features/finance/ready.ts` (`FINANCE_READY = true`), `e2e/planning-stages.spec.ts`
- Create: `e2e/finance.spec.ts`

**Interfaces:**
- Consumes: `createEvent(page, name): Promise<string>`, `addTablesAndSave(page, eventId, tables)` (`e2e/support/ui.ts`; değiştirilmez); `test`, `expect` (`e2e/support/fixtures.ts`, yönetici oturumu varsayılan); `withDb` (`e2e/support/db.ts`); Task 6 ekranındaki erişilebilir adlar ve toast metinleri (yukarıda birebir).
- Produces: bölüm çubuğunda "Finans" görünür; iki E2E dosyası yeşil.

- [ ] **Step 1: Başarısız E2E'yi yaz** (`e2e/finance.spec.ts`; `mode: "serial"`, yönetici oturumu; şerit ortamı `E2E_DB_NAME=eventflow_e2e_f5`, `E2E_PORT=3420`, `E2E_PROD_PORT=3421`)

```ts
test("bölüm çubuğundan Finans açılır", /* createEvent "E2E Finans"; addTablesAndSave [{ T1, 4 }, { T2, 4 }] (şema varsayılanı:
  pending, standart → 8 satılabilir sandalye); /events/{id} → link "Finans" → URL /events/{id}/finance, h1 "Finans" */);
test("kalemler ve özet", /* "Kalem ekle": Gider / Sanatçı ücreti / "Sahne sanatçısı" / tahmini "100000" → toast "Kalem eklendi";
  "Kalem ekle": Gelir / Sponsorluk / "Ana sponsor" / "20000" → özet kartları "Tahmini gider" 100.000,00 TRY,
  "Tahmini diğer gelir" 20.000,00 TRY; kalemi düzenle: gerçekleşen "105000,50" → "Gerçekleşen gider" 105.000,50 TRY */);
test("tavsiye hesaplanır ama kesin fiyatı doldurmaz", /* Hedef kâr "20000" → "Planı kaydet";
  "Tavsiye fiyatı hesapla" → Fiyatlandırma bölgesinde Standart satırında "12.500,00"; "Dağıtılacak tutar" 100.000,00;
  "Standart kesin fiyat" alanı hâlâ boş; "Kesin fiyat gerekli" görünür */);
test("kesin fiyat kaydedilir ve yenilemede kalır", /* "Standart kesin fiyat" "13000" → "Fiyatları kaydet" →
  toast "Fiyatlar kaydedildi"; reload → alan "13000,00", "Kesin fiyat gerekli" yok;
  withDb: select final_price, recommended_price from event_seat_prices where event_id = $1 and category = 'standard'
  → "13000.00", "12500.00" */);
test("geçersiz tutar kaydedilmez", /* "Standart kesin fiyat" "13.000,00" → alan hatası "Tutarı binlik ayırıcı olmadan yazın…";
  veritabanında fiyat hâlâ 13000.00 */);
```

- [ ] **Step 2:** `npm run test:e2e -- e2e/finance.spec.ts` → ilk test FAIL ("Finans" bağlantısı yok). `ready.ts`'i `true` yap → dosyanın tümü PASS.
- [ ] **Step 3:** `e2e/planning-stages.spec.ts`'i güncelle (dosyanın Faz 4 sonrası hâlini oku; yalnızca "Fiyatlandı" adımı değişir): "Casino tahsisi tamam"dan sonra Entertainment oturumunda önce aşama panelinde engel metnini doğrula (`"Kesin fiyatı girilmemiş kategori var: Standart"`; o senaryoda satılabilir masası kalan kategoriler hangisiyse — bölgedeki metinden oku, sabitleme), `/events/{id}/finance`'e git, "Kesin fiyat gerekli" işaretli her kategoriye fiyat gir, "Fiyatları kaydet", sonra "Fiyatlandı olarak işaretle". Senaryoda satılabilir masa kalmıyorsa (hepsi Casino) engel doğrulaması atlanır ve adım değişmeden geçer; bunu yorumla belirt.
- [ ] **Step 4: Tam doğrulama** (hepsi şerit ortamında, sırayla; çıktılar görev raporuna eklenir):
  - `npm run typecheck` → hata yok
  - `npm run lint` → hata yok
  - `npm run db:drop-test && npm test` → tümü yeşil (sıfırdan kurulan veritabanında `0019` dahil)
  - `npm run build` → başarılı
  - `npm run test:e2e -- e2e/finance.spec.ts e2e/planning-stages.spec.ts e2e/permissions.spec.ts` → yeşil
- [ ] **Step 5:** Sahiplik denetimi: `git diff --name-only temel-w2...HEAD` çıktısındaki her yol Global Constraints'teki listede olmalı; `src/features/finance/` altında `Grep` ile `parseFloat|Number\(|toFixed|Math\.` araması yalnızca sandalye **sayıları** için eşleşmeli (para/katsayı için eşleşme varsa düzelt).
- [ ] **Step 6:** Commit: `feat(finance): finans bölümünü aç ve uçtan uca doğrula`

---

## Kapsam dışı

Muhasebe entegrasyonu, döviz çevrimi, bilet gelirinin elle girilmesi (Faz 6/9 siparişlerden hesaplar), masa başına fiyat, kupon/indirim, kalemleri sürükleyerek sıralama, kesin fiyatı silme, finans için canlı (SSE) ekran yenilemesi (yalnızca `sales.changed` yayılır; ekran `router.refresh()` kullanır), Excel dışa aktarım ve arşiv metrikleri (Faz 9), `price_missing` denetimi (Faz 6), menü/bölüm çubuğu tanımı (Faz 4 T0).

## Self-review notları

- Spec kapsamı: kalemler (tahmini + gerçekleşen) → T1, T3, T6; hedef kâr ve Casino payı ayarı → T1, T3; katsayılar → T4; tavsiye (saf) → T2, servis → T5; kesin fiyat → T4; `priced` önkoşulu → T4; ekran → T6; bayrak → T7. Kabul 1 → T2 + T4 (`seats`) + T5; kabul 2 → T2 (`casinoShare`) + T4 (`casinoCapacity`) + T5; kabul 3 → T4 (fiyat > 0) + T5 (öneri kesin fiyatı ezmez) + T7; kabul 4 → T4 + T7 Step 3; kabul 5 → T4 (satıştayken yazılır, `sales.changed`; bilet anlık görüntüsü Faz 6'nındır); kabul 6 → T3, T4, T5.
- Adım taraması: her görev kırmızı test → çalıştır → uygula → yeşil → commit sırasını izler; işlev gövdesi yazılmadı, yalnızca imza, kural ve beklenen değerler.
- Tür tutarlılığı: `FinanceSummary`, `FinancePlan`, `FinanceItemRow`, `RecommendationView`, `FinanceOverview`, `SeatPrice`, `SaleCategory`, `CasinoCostMode` adları ve `sellableSeatsByCategory(ex, eventId, { includeLoca })`, `saveFinalPrices(db, actor, { eventId, prices })` imzaları tüm görevlerde aynı. Örnek sayılar çapraz denetlendi: 100000/12 → 8333,33… → birim `8333.34`, Standart `8334.00`, Premium (×2) `16667.00`; 100000/225 → `444.45`, `445`, `667`, `1112`.
- Review Focus 1 → T2 `money.test.ts` + `recommend.test.ts`; 2 → T4 iki "değiştirmez" testi + T5 "öneri kesin fiyatı ve katsayıyı değiştirmez"; 3 → T3 yetki testleri, T5 `overview.test.ts` + `actions.test.ts`; 4 → T4 `seats.test.ts`, T5 loca ve transfer testleri; 5 → T4 `priced-precondition.test.ts` + Step 4.
- Orantı: 7 görev; tek migration (T1); paylaşılan dosyalardan yalnızca `preconditions.ts` (T4) ve `e2e/planning-stages.spec.ts` (T7) değişir.
