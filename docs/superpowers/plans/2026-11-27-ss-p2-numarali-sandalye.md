# Satış Sitesi P2: Numaralı Sandalye (tutma, satış şekli, gösterim) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Çekirdeğin (`web/`) alıcının seçtiği numaralı sandalyeleri gerçekten tutması, satış şeklinin (`sale_mode`) EventFlow'dan yazılabilmesi ve satış başlayınca kilitlenmesi, sandalye numarasının e-bilet postasında, yönetim sipariş ekranında ve check-in ekranında görünmesi.

**Architecture:** P0 okuma tarafını bitirdi: `seatNos` biçimi şemada doğrulanıyor, `freeSeats`/`seatNo` hesaplanıyor, `wholeOnlyOf`/`seatNoShown` alan kuralları `domain/seating.ts`'te. P2 yalnızca yazma ve gösterim ekler. Tutma, mevcut kilit sırasının (etkinlik `FOR SHARE` → masalar `FOR UPDATE` → süpürme → yuva okuma) içinde kalır; tek fark yuva seçimidir: `seatNos` verildiyse tam o yuvalar, verilmediyse en küçük numaralı boş yuvalar. Son savunma değişmez: `tickets_active_seat_uq`. Satış şekli tek kaynaktır; `shared_tables` yazmada ondan türetilir. Gösterim kuralı çekirdekte tek yerde kalır (`seatNo === null` ise gösterme); biçim tek saf işlevdedir (`seatLabel`). Şema, migration, sözleşme (`contract.ts`), `catalog.ts`, `handlers.ts` değişmez; yeni hata kodu yoktur.

**Tech Stack:** `web/`: Next.js 16, Drizzle ORM, PostgreSQL 17, Zod 4, Vitest (+ Testing Library), Playwright. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` (§5.2 "Satış şekli", §5.3 `seatNos`/`seatNo` kuralları, §6 P2). Bağlayıcı koordinasyon: `docs/superpowers/plans/2026-11-27-ss-p0-temel.md` ("Koordinasyon: P1–P6", Kararlar 1–9). Ortak kurallar: `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` §0; `web/AGENTS.md`.

## Global Constraints

- **Şerit:** `ss-p2`; dal `ss/p2-numarali-sandalye` (`main`'den, P0 birleştikten sonra); worktree `D:/PROJELLER/event-wt/ss-p2`; veritabanları `eventflow_{dev,test,e2e}_ss_p2`; çekirdek dev portu 3202; `E2E_PORT=3604`, `E2E_PROD_PORT=3605`. Kurulum: `npm ci` (yalnızca `web/`), `npm run db:migrate` (`0023` dahil). Ortak küme yalnızca ana depodan başlatılır/durdurulur.
- **Yollar:** `web/…` depo köküne göredir; komutlar `web/` içinde çalışır.
- **Sahiplik:** yalnızca aşağıdaki "Dosya sahipliği" tablosundaki yollar. `web/src/features/sales-api/{contract,catalog,handlers}.ts`, `web/src/db/schema/**`, `web/drizzle/**`, `web/tests/helpers/**`, `web/e2e/support/**` (yalnızca yeni `ss-p2.ts` eklenebilir), `web/src/features/ticketing/stats.ts`, `web/src/features/events/components/event-form.tsx`, `web/src/app/(app)/events/new/**` **değiştirilmez**. Gerekirse dur, "Entegratöre notlar"a yaz.
- **Şema/sözleşme:** migration üretilmez; hata kodu eklenmez (17 kod). Spec'teki sandalye mesajı `SalesError`'ın üçüncü parametresiyle verilir (`http.ts` `error.message`'ı aynen geçirir).
- **Next.js:** bileşen/sayfa/eylem yazmadan önce `web/node_modules/next/dist/docs/` içindeki ilgili kılavuz okunur.
- **Dil ve saat:** arayüz metni, hata mesajı, test adı, yorum Türkçe; tanımlayıcılar İngilizce. Saat dilimi yalnızca `APP_TIME_ZONE`; `Europe/Istanbul` yazılmaz.
- **Test politikası:** görev içinde yalnızca o görevin hedefli testleri. Tam paket ve e2e yalnızca Task 7'de.
- **Git:** `git add -A` / `git add .` yok; dosyalar yollarıyla eklenir. `docs/**`, `ilerleme.html`, `.env*`, `.next*`, `test-results/**`, `playwright-report/**` commit edilmez. Commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- **TDD, DRY, YAGNI:** önce başarısız test; bu planda yazmayan soyutlama eklenmez.
- **Birleştirme:** CI yok; yerel kapı yeşilse `main`'e sorulmadan birleştirilir. P4, P2'den sonra birleşir (P2 beklemez).

## Kararlar (P2)

1. **`shared_tables` türetilmiş alandır.** Yazmada `sharedTables = (saleMode === "seat")`. Formdaki "Paylaşımlı masa" anahtarı kalkar, yerine "Satış şekli" gelir; `saleSettingsSchema` girdisinden `sharedTables` çıkar, `saleMode` zorunlu olur. Okuma tarafı (`wholeOnlyOf`) eski tutarsız satırı zaten çözer.
2. **`seatNos`, bütün satılan her masada `invalid`'dir:** ölçüt `wholeOnlyOf(...) === true` (masa bazlı kip, loca, ve eski `seat` + `shared_tables = false` satırı). Spec yalnızca ilk ikisini sayar; üçüncüsü aynı kuralın sonucudur.
3. **Kilit ölçütü `isLayoutLockedStage`'dir** (`on_sale` ve `sales_closed`); yeniden açma (`sales_closed → on_sale`) kilidi kaldırmaz. Kilitliyken yalnızca `saleMode` **değişikliği** reddedilir; diğer satış kuralları kaydedilir.
4. **Sihirbaz iki adımda yazar:** etkinlik `EventForm` ile yaratılır, ardından seçim `seat` değilse `setSaleModeAction` çağrılır. `event-form.tsx` P2'nin değildir; tek işlemli yaratma bu yüzden yapılmadı (bkz. Entegratöre notlar).
5. **`setSaleMode` yetkisi `ticketing:edit`'tir** (satış kurallarıyla aynı; alan için tek yetki yolu).
6. **Biçim tek yerdedir:** `seatLabel(tableLabel, seatNo)` → `"Masa A1 · Sandalye 3"` / `"Masa A1"`. E-posta, sipariş ekranı ve check-in bunu kullanır.
7. **E-bilet postası bilet satırlarını `getOrderView`'dan alır** (kural ve sıra bilet sayfasıyla tek kaynak: masa etiketi, sonra sandalye numarası).

## Review Focus

1. **Aynı sandalye yarışı:** iki alıcı aynı numarayı isterse biri `seats_unavailable` almalı, kısmi bilet kalmamalı; masa kilidini atlayan yazıcıda `tickets_active_seat_uq` (23505) `SalesError("seats_unavailable")`'a çevrilmeli, 500 olmamalı. (Task 2: eşzamanlılık testleri + benzersiz dizin testi)
2. **Süresi dolmuş tutma seçilen sandalyeyi dolu gösterir:** süpürme yuva okumadan önce ve masa kilidi altında kalmalı; `seatNos` yolu süpürmeyi atlamamalı. (Task 2: `hold-expiry` testi)
3. **Yuva boşlukları ve 1..N varsayımı:** numara → yuva eşlemesi dizin sırasıyla (`free[no - 1]`) yapılırsa boşluklu masada yanlış sandalye tutulur; olmayan numara `seats_unavailable` olmalı. (Task 1: boşluk testi)
4. **Kip tutarlılığı ve kilit:** masa bazlı kipte/locada `seatNos` sessizce kabul edilirse sandalye numarasız bilete numaralı tutma yazılır; `sale_mode = 'table'` + `shared_tables = true` satırı yazılabilirse iki alan ayrışır; satış başladıktan sonra kip değişirse satılmış biletlerin `seatNo` gösterimi değişir. (Task 1: `invalid` testleri; Task 3: türetme ve kilit testleri)
5. **Gösterimde `null` ve eski kayıtlar:** `seatNo === null` iken "Sandalye null/0" basılması; `seatNo` alanı olmayan eski saklı check-in yanıtlarının (idempotent yineleme, çevrimdışı kuyruk) ayrıştırmada patlaması. (Task 5: `seatLabel` ve e-posta testleri; Task 6: şema varsayılanı testi)

## Dosya sahipliği (P2 içi)

| Görev | Dosyalar |
| --- | --- |
| T1 | `web/src/features/ticketing/orders-service.ts`; yeni `web/tests/features/ticketing/hold-seats.test.ts`; `web/tests/features/sales-api/order-routes.test.ts` |
| T2 | `web/src/features/ticketing/orders-service.ts` (yalnızca `catch` bloğu); `web/tests/features/ticketing/{hold-concurrency,hold-expiry}.test.ts` |
| T3 | `web/src/features/seating/{schemas,settings-service,action-defs,actions}.ts`; `web/tests/features/seating/settings.test.ts`; `web/tests/features/ticketing/hold-rules.test.ts` (yalnızca kırılan kurulum) |
| T4 | yeni `web/src/features/seating/components/sale-mode-field.tsx`; `web/src/features/seating/components/{sale-settings-form,seating-console}.tsx`; `web/src/features/events/components/new-event-wizard.tsx`; yeni `web/tests/features/seating/{sale-mode-field,sale-settings-form}.test.tsx`; `web/e2e/seating.spec.ts` |
| T5 | `web/src/domain/seating.ts`; `web/src/features/ticketing/{eticket-mail,queries}.ts`; `web/src/features/ticketing/components/order-detail.tsx`; yeni `web/tests/features/seating/seat-label.test.ts`, `web/tests/features/ticketing/order-detail.test.tsx`; `web/tests/features/ticketing/{eticket-mail,queries}.test.ts`; `web/tests/features/sales-api/purchase-flow.test.ts` |
| T6 | `web/src/features/check-in/{result-schema,ticket-check-in,internal,walk-in-service,order-lookup}.ts`; `web/src/features/check-in/components/{order-view.ts,order-lookup.tsx,check-in-feedback.tsx}`; `web/tests/features/check-in/{order-view,ticket-check-in,door-search,check-in}.test.ts`, `feedback-focus.test.tsx`; `web/e2e/ticket-checkin.spec.ts` |
| T7 | yalnızca kapı ve birleştirme |

---

### Task 1: Tutmada `seatNos` onurlandırma

**Files:**
- Modify: `web/src/features/ticketing/orders-service.ts`
- Create: `web/tests/features/ticketing/hold-seats.test.ts`
- Test: `web/tests/features/sales-api/order-routes.test.ts`

**Interfaces:**
- Consumes (P0): `HoldItem = { tableId: string; quantity: number; seatNos?: number[] }`; `wholeOnlyOf(i: { saleMode: SaleMode; sharedTables: boolean; isLoca: boolean }): boolean`; `getSaleSettings(ex, eventId).saleMode`; `SalesError(salesCode, details?, message?)`; test yardımcıları `saleEvent`, `caughtSales`, `activeTickets`, `setSaleSettings(db, eventId, { saleMode })`, `createPendingHold`, `createPaidOrder`.
- Produces:
  - `export const SEAT_TAKEN_MESSAGE = "Seçtiğiniz sandalyelerden biri az önce alındı";` (`orders-service.ts`)
  - `mergeItems(items: readonly HoldItem[]): HoldItem[]` — imza aynı; `seatNos`'u korur.
  - İç tür: `type TableSlots = { total: number; free: { id: string; seatNo: number }[] }` (`slotsByTable` `seatNo` da seçer; sıra `seat_no` artan).
  - P0'ın `// SÖZLEŞME: seatNos P2'ye kadar yok sayılır …` notu silinir.

- [ ] **Step 0: Önkoşul.** `git log main --oneline -5` P0 birleştirmesini gösteriyor; `orders-service.ts`'te `// SÖZLEŞME: seatNos` notu ve `wholeOnlyOf` çağrısı, `domain/seating.ts`'te `seatNoShown` var. Yoksa **dur** (P0 `main`'de değil).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// web/tests/features/ticketing/hold-seats.test.ts
// Kurulum kalıbı: hold-rules.test.ts (truncateAll, saleEvent, caughtSales, rowCounts).
const hold = (eventId: string, items: HoldItem[]) => createHold(db, { eventId, items, clientKey: randomUUID() });
/** Masanın etkin biletlerinin sandalye numaraları (artan): tickets ⨝ table_seat_slots. */
async function heldSeatNos(tableId: string): Promise<number[]> { /* … */ }
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("numaralı sandalye tutma", () => {
  it("seatNos verilen tutma tam o sandalyeleri alır", async () => {
    // saleEvent() → A1, 8 yuva
    await hold(event.id, [{ tableId: a1.id, quantity: 2, seatNos: [4, 7] }]);
    expect(await heldSeatNos(a1.id)).toEqual([4, 7]);
  });
  it("seatNos yoksa en küçük numaralı boş yuvalar seçilir", async () => {
    await hold(event.id, [{ tableId: a1.id, quantity: 2, seatNos: [1, 3] }]);
    await hold(event.id, [{ tableId: a1.id, quantity: 2 }]);
    expect(await heldSeatNos(a1.id)).toEqual([1, 2, 3, 4]);
  });
  it("alınmış sandalye istenirse seats_unavailable; mesaj ve ayrıntı doğru, hiçbir satır yazılmaz", async () => {
    await hold(event.id, [{ tableId: a1.id, quantity: 2, seatNos: [1, 2] }]);
    const before = await rowCounts();
    const err = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 2, seatNos: [2, 3] }]));
    expect(err.salesCode).toBe("seats_unavailable");
    expect(err.message).toBe("Seçtiğiniz sandalyelerden biri az önce alındı");
    expect(err.details).toEqual({ tableId: a1.id, free: 6 });
    expect(await rowCounts()).toEqual(before);
  });
  it("yuva numaralarında boşluk: olmayan numara seats_unavailable, var olanlar alınır", async () => {
    // saleEvent({ tables: [{ capacity: 4 }], settings: { blockSingleLeftover: false } }); seat_no 2'nin yuvası doğrudan silinir → [1,3,4]
    const err = await caughtSales(hold(event.id, [{ tableId: t.id, quantity: 2, seatNos: [2, 3] }]));
    expect(err.salesCode).toBe("seats_unavailable");
    expect(err.details).toEqual({ tableId: t.id, free: 3 });
    await hold(event.id, [{ tableId: t.id, quantity: 2, seatNos: [3, 4] }]);
    await hold(event.id, [{ tableId: t.id, quantity: 1 }]);
    expect(await heldSeatNos(t.id)).toEqual([1, 3, 4]);
  });
  it.each([
    ["masa bazlı kip", { settings: { saleMode: "table" } }, 8],
    ["loca", { tables: [{ isLoca: true, capacity: 6 }], settings: { locaOnline: true } }, 6],
    ["eski satır: seat + paylaşımsız", { settings: { saleMode: "seat", sharedTables: false } }, 8],
  ] as const)("%s: bütün satılan masada seatNos invalid ve hiçbir satır yazılmaz", async (_n, o, seats) => {
    const err = await caughtSales(hold(event.id, [{ tableId: t.id, quantity: seats, seatNos: range(seats) }]));
    expect(err.salesCode).toBe("invalid");
    expect(await rowCounts()).toEqual({ orders: 0, tickets: 0 });
  });
  it("masa bazlı kipte masa bütün satılır (shared_tables açık olsa da)", async () => {
    // settings: { saleMode: "table", sharedTables: true }
    const err = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 3 }]));
    expect(err.salesCode).toBe("whole_table_required");
    expect(err.details).toEqual({ tableId: a1.id, seats: 8 });
    await hold(event.id, [{ tableId: a1.id, quantity: 8 }]);
    expect(await heldSeatNos(a1.id)).toEqual(range(8));
  });
  it("tek kalan sandalye kuralı seçimle de uygulanır", async () => {
    const err = await caughtSales(hold(event.id, [{ tableId: a1.id, quantity: 7, seatNos: range(7) }]));
    expect(err.salesCode).toBe("leaves_single_seat");
    expect(err.details).toEqual({ tableId: a1.id });
  });
  it("aynı masanın kalemleri birleşir; karışık, yinelenen ya da adetle uyuşmayan seçim invalid", async () => {
    await hold(event.id, [{ tableId: a1.id, quantity: 1, seatNos: [3] }, { tableId: a1.id, quantity: 1, seatNos: [5] }]);
    expect(await heldSeatNos(a1.id)).toEqual([3, 5]);
    for (const items of [
      [{ tableId: a1.id, quantity: 1, seatNos: [6] }, { tableId: a1.id, quantity: 1 }],
      [{ tableId: a1.id, quantity: 1, seatNos: [6] }, { tableId: a1.id, quantity: 1, seatNos: [6] }],
      [{ tableId: a1.id, quantity: 2, seatNos: [6] }],
    ]) expect((await caughtSales(hold(event.id, items))).salesCode).toBe("invalid");
    expect(await heldSeatNos(a1.id)).toEqual([3, 5]);
  });
  it("çok kalemli siparişte bir kalem reddedilirse hiçbir kalem yazılmaz", async () => {
    // tables A, B; blockSingleLeftover: false
    await hold(event.id, [{ tableId: b.id, quantity: 1, seatNos: [1] }]);
    const err = await caughtSales(hold(event.id, [
      { tableId: a.id, quantity: 2, seatNos: [1, 2] }, { tableId: b.id, quantity: 1, seatNos: [1] },
    ]));
    expect(err.details).toEqual({ tableId: b.id, free: 7 });
    expect(await heldSeatNos(a.id)).toEqual([]);
  });
  it("aynı clientKey yinelemesi, sandalyeler artık dolu olsa da aynı siparişi döndürür", async () => {
    const input = { eventId: event.id, items: [{ tableId: a1.id, quantity: 2, seatNos: [3, 4] }], clientKey: randomUUID() };
    const first = await createHold(db, input);
    expect((await createHold(db, input)).orderId).toBe(first.orderId);
    expect(await heldSeatNos(a1.id)).toEqual([3, 4]);
  });
});

// web/tests/features/sales-api/order-routes.test.ts
// P0'ın "seatNos biçimi kabul edilir ama P2'ye kadar yok sayılır" testi SİLİNİR; yerine:
it("seatNos onurlandırılır: ödenen biletler seçilen sandalyeleri taşır", /* POST items [{ tableId, quantity: 2, seatNos: [5, 6] }] → 201;
  pay → orderResponseSchema.parse(body).tickets.map((t) => t.seatNo) toEqual([5, 6]) */);
it("alınmış sandalye 409 seats_unavailable: mesaj ve ayrıntı", /* önce [5,6] tutulur; ikinci istek seatNos [6, 7] → 409;
  errorBodySchema.parse(body).error toMatchObject({ code: "seats_unavailable",
  message: "Seçtiğiniz sandalyelerden biri az önce alındı", details: { tableId, free: 6 } }) */);
it("masa bazlı kipte seatNos 400 invalid", /* setSaleSettings saleMode "table"; quantity 8, seatNos [1..8] → 400, code "invalid" */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/hold-seats.test.ts tests/features/sales-api/order-routes.test.ts` → FAIL (`SEAT_TAKEN_MESSAGE` yok; `[4, 7]` yerine `[1, 2]`; `invalid` yerine başarı).

- [ ] **Step 3: Uygula** (`orders-service.ts`). Testin belirlemediği sıra ve kurallar:
  - `mergeItems`: aynı masanın kalemlerinde ya hepsinde `seatNos` vardır ya hiçbirinde; karışıksa `invalid`. Birleşimde numara yinelenirse `invalid`. Birleşmiş kalemde `seatNos` varsa `seatNos.length === quantity` olmalı, değilse `invalid` (servis şemasız da çağrılır). Çıkış sırası değişmez (masa kimliği artan = kilit sırası).
  - `slotsByTable`: boş yuvalar `{ id, seatNo }` olarak döner; sorgu sayısı artmaz.
  - `createHoldWithOutcome` kalem döngüsü, denetim sırası: (1) `table_not_sellable` (2) `wholeOnly && item.seatNos` → `invalid` (3) `whole_table_required` (4) yer: `seatNos` varsa her numara `free` içinde **`seatNo` eşitliğiyle** aranır, biri yoksa `new SalesError("seats_unavailable", { tableId, free: free.length }, SEAT_TAKEN_MESSAGE)`; yoksa mevcut `quantity > free.length` denetimi (mesaj varsayılan kalır) (5) `leaves_single_seat` (6) `price_missing`. `slotIds`: `seatNos` varsa istenen yuvalar, yoksa `free.slice(0, quantity)`.
  - Kilit sırası, süpürme (`sweepStaleHolds`) ve yineleme denetimleri **yerinde kalır**; yuva seçimi hâlâ masa kilitleri ve süpürmeden sonradır.
- [ ] **Step 4:** `npx vitest run tests/features/ticketing/hold-seats.test.ts tests/features/ticketing/hold.test.ts tests/features/ticketing/hold-rules.test.ts tests/features/sales-api/order-routes.test.ts` → PASS.
- [ ] **Step 5: Commit**

```bash
git add web/src/features/ticketing/orders-service.ts web/tests/features/ticketing/hold-seats.test.ts web/tests/features/sales-api/order-routes.test.ts
git commit -m "feat(ticketing): tutmada seçilen sandalye numaraları onurlandırılır" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Yarışlar, süresi dolmuş tutma ve benzersiz dizin eşlemesi

**Files:**
- Modify: `web/src/features/ticketing/orders-service.ts` (yalnızca `createHoldWithOutcome`'ın `catch` bloğu ve onu besleyen yerel değişken)
- Test: `web/tests/features/ticketing/hold-concurrency.test.ts`, `web/tests/features/ticketing/hold-expiry.test.ts`

**Interfaces:**
- Consumes: Task 1 (`SEAT_TAKEN_MESSAGE`, `seatNos` yolu); `settle`, `salesCodes`, `warmPool` (dosyada), `expireOrder` (`tests/helpers/ticketing.ts`).
- Produces: `tickets_active_seat_uq` çakışması, çakışan kalem `seatNos` taşıyorsa `SalesError("seats_unavailable", { tableId }, SEAT_TAKEN_MESSAGE)`; taşımıyorsa bugünkü gibi varsayılan mesaj. İmza değişmez.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// web/tests/features/ticketing/hold-concurrency.test.ts (ekle; heldSeatNos yardımcısı bu dosyaya da yazılır)
it("aynı iki sandalyeyi isteyen 10 eşzamanlı tutma: tam 1 başarı, 9 seats_unavailable", async () => {
  const call = () => createHold(db, { eventId: event.id, items: [{ tableId: t.id, quantity: 2, seatNos: [3, 4] }], clientKey: randomUUID() });
  const { ok, failed } = await settle(Array.from({ length: 10 }, () => call));
  expect(ok).toHaveLength(1);
  expect(salesCodes(failed)).toEqual(Array(9).fill("seats_unavailable"));
  expect(failed.every((f) => (f.reason as SalesError).message === "Seçtiğiniz sandalyelerden biri az önce alındı")).toBe(true);
  expect(await heldSeatNos(t.id)).toEqual([3, 4]);
  expect(await db.select().from(orders)).toHaveLength(1);
});
it("kesişen seçimler ([1,2] ile [2,3]) eşzamanlı: tam biri kazanır, kısmi bilet kalmaz", async () => {
  // blockSingleLeftover: false; 20 tur yinelenir (her turda truncate yerine yeni etkinlik)
  expect(ok).toHaveLength(1);
  expect(salesCodes(failed)).toEqual(["seats_unavailable"]);
  expect([[1, 2], [2, 3]]).toContainEqual(await heldSeatNos(t.id));
});
it("ayrık seçimler eşzamanlı: ikisi de başarılı", /* [1,2] ∥ [3,4] → failed [], heldSeatNos [1,2,3,4] */);
it("seçimli ve seçimsiz tutmalar yarışınca yuva iki kez satılmaz", async () => {
  // capacity 4, blockSingleLeftover: false; 1 çağrı seatNos [1,2] + 3 çağrı seçimsiz quantity 2
  expect(ok).toHaveLength(2);
  const held = await activeTickets(t.id);
  expect(held).toHaveLength(4);
  expect(new Set(held.map((x) => x.seatSlotId)).size).toBe(4);
});
it("masa kilidini atlayan yazıcıyla aynı yuva yarışı: benzersiz dizin seats_unavailable'a çevrilir", async () => {
  // 1) Ham işlem B açılır (ayrı havuz bağlantısı; masa kilidi ALMAZ): pending sipariş + seat_no 3 yuvasına 'held' bilet yazar, commit ETMEZ.
  // 2) A = createHold(seatNos [3, 4]) başlatılır: B'nin bileti görünmez → A aynı yuvaya INSERT'te dizinde bekler.
  // 3) A'nın beklediği pg_stat_activity (wait_event_type = 'Lock') yoklamasıyla doğrulanır; sonra B commit edilir.
  const err = await caughtSales(a);
  expect(err.salesCode).toBe("seats_unavailable");
  expect(err.message).toBe("Seçtiğiniz sandalyelerden biri az önce alındı");
  expect(err.details).toEqual({ tableId: t.id });
  expect(await activeTickets(t.id)).toHaveLength(1); // yalnızca B'nin bileti; A'dan satır kalmadı
});

// web/tests/features/ticketing/hold-expiry.test.ts (ekle)
it("süresi dolmuş (süpürülmemiş) tutmanın sandalyeleri seçilebilir; eski sipariş expired olur", async () => {
  const old = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2, seatNos: [3, 4] }] });
  await expireOrder(db, old.orderId);
  const fresh = await createPendingHold(db, { eventId: event.id, items: [{ tableId: a1.id, quantity: 2, seatNos: [3, 4] }] });
  expect(fresh.orderId).not.toBe(old.orderId);
  expect((await getOrderView(db, old.orderId))?.status).toBe("expired");
  // etkin biletler yalnızca yeni siparişin, sandalyeler [3, 4]
});
it("süresi dolmamış tutmanın sandalyesi seçilemez", /* aynı kurulum, expireOrder yok → seats_unavailable, details { tableId, free: 6 } */);
```

- [ ] **Step 2:** `npx vitest run tests/features/ticketing/hold-concurrency.test.ts tests/features/ticketing/hold-expiry.test.ts` → benzersiz dizin testi FAIL (mesaj varsayılan: "Seçilen masada yeterli boş sandalye yok"); diğerleri Task 1 doğruysa PASS olabilir — kırmızı kalan varsa Task 1 uygulaması düzeltilir (kilit/süpürme sırası), test gevşetilmez.
- [ ] **Step 3: Uygula:** `inserting` yerel değişkeni çakışan kalemin `seatNos` taşıyıp taşımadığını da tutar; `catch`'teki `tickets_active_seat_uq` dalı buna göre mesaj seçer. Başka değişiklik yok.
- [ ] **Step 4:** `npx vitest run tests/features/ticketing/hold-concurrency.test.ts tests/features/ticketing/hold-expiry.test.ts tests/features/ticketing/pay-concurrency.test.ts` → PASS (3 kez üst üste koş; kararsızsa neden bulunur, yeniden deneme eklenmez).
- [ ] **Step 5: Commit**

```bash
git add web/src/features/ticketing/orders-service.ts web/tests/features/ticketing/hold-concurrency.test.ts web/tests/features/ticketing/hold-expiry.test.ts
git commit -m "test(ticketing): sandalye seçimi yarışları ve benzersiz dizin eşlemesi" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 3: Satış şekli yazma ve satış sonrası kilit (servis)

**Files:**
- Modify: `web/src/features/seating/schemas.ts`, `web/src/features/seating/settings-service.ts`, `web/src/features/seating/action-defs.ts`, `web/src/features/seating/actions.ts`
- Test: `web/tests/features/seating/settings.test.ts`; gerekirse `web/tests/features/ticketing/hold-rules.test.ts` (yalnızca derleme/kurulum)

**Interfaces:**
- Consumes: `SALE_MODES`, `SaleMode` (`@/domain/seating`); `SaleSettings.saleMode` (P0); `isLayoutLockedStage(stage: PlanningStage): boolean` (`@/domain/planning-stage`); `events.planningStage`; `setStage(db, eventId, stage)` (`tests/helpers/planning.ts`).
- Produces:
  - `schemas.ts`: `saleSettingsSchema` girdisinden `sharedTables` **çıkar**; `saleMode: z.enum(SALE_MODES, "Geçersiz satış şekli")` eklenir. `export const saleModeInputSchema = z.object({ eventId: z.uuid("Geçersiz etkinlik"), saleMode: z.enum(SALE_MODES, "Geçersiz satış şekli") }); export type SaleModeInput = z.infer<typeof saleModeInputSchema>;`
  - `settings-service.ts`: `export const SALE_MODE_LOCKED_MESSAGE = "Satış başladıktan sonra satış şekli değiştirilemez";`
    `saveSaleSettings(db: Db, actor: Actor, input: SaleSettingsInput): Promise<SaleSettings>` (imza aynı; `saleMode` yazar, `sharedTables = input.saleMode === "seat"`).
    `export async function setSaleMode(db: Db, actor: Actor, input: SaleModeInput): Promise<SaleSettings>` — `authorize(actor, "ticketing", "edit")`; yalnızca `sale_mode` ve `shared_tables`'ı yazar (satır yoksa diğer alanlar varsayılanla doğar); `sales.changed` yayar.
  - `action-defs.ts`: `seatingActionDefs.setSaleMode` (`module: "ticketing"`, `verb: "edit"`, `input: saleModeInputSchema`). `actions.ts`: `export const setSaleModeAction = defineAction(seatingActionDefs.setSaleMode);`

- [ ] **Step 1: Başarısız testleri yaz** (`settings.test.ts`; `baseFields`'ten `sharedTables` çıkar, `saleMode: "seat"` girer)

```ts
it("satış şekli kaydedilir; shared_tables ondan türetilir", async () => {
  await saveSaleSettings(db, actor, input(event.id, { saleMode: "table" }));
  expect((await db.select().from(eventSaleSettings))[0]).toMatchObject({ saleMode: "table", sharedTables: false });
  const saved = await saveSaleSettings(db, actor, input(event.id, { saleMode: "seat" }));
  expect(saved).toMatchObject({ saleMode: "seat", sharedTables: true });
});
it("eski tutarsız satır (seat + shared_tables=false) kaydedilince düzelir", /* setSaleSettings(db, id, { saleMode: "seat", sharedTables: false }); save seat → sharedTables true */);
it("şema: satış şekli zorunludur ve yalnızca table ya da seat olabilir", () => {
  expect(fieldErrorsOf({ saleMode: "row" })?.saleMode).toEqual(["Geçersiz satış şekli"]);
  expect(fieldErrorsOf({ saleMode: undefined })?.saleMode).toBeDefined();
});
it.each(["on_sale", "sales_closed"] as const)("%s aşamasında satış şekli değiştirilemez; diğer kurallar kaydedilir", async (stage) => {
  await saveSaleSettings(db, actor, input(event.id, { saleMode: "seat" }));
  await setStage(db, event.id, stage);
  await expect(saveSaleSettings(db, actor, input(event.id, { saleMode: "table" }))).rejects.toMatchObject({
    code: "conflict", message: "Satış başladıktan sonra satış şekli değiştirilemez",
  });
  expect(await getSaleSettings(db, event.id)).toMatchObject({ saleMode: "seat", sharedTables: true, holdMinutes: 15 });
  expect((await saveSaleSettings(db, actor, input(event.id, { saleMode: "seat", holdMinutes: 20 }))).holdMinutes).toBe(20);
});
it("satır yokken satışta: varsayılan kip seat sayılır, table'a geçiş reddedilir", /* on_sale, satırsız → save table → conflict; save seat → ok */);
it("satıştan önce (priced) satış şekli değişir", /* setStage priced; seat → table → seat hepsi ok */);
it("setSaleMode satır yokken yaratır; diğer alanlar varsayılan kalır", async () => {
  expect(await setSaleMode(db, actor, { eventId: event.id, saleMode: "table" })).toEqual({
    eventId: event.id, ...DEFAULT_SALE_SETTINGS, saleMode: "table", sharedTables: false,
  });
});
it("setSaleMode var olan satırda yalnızca kipi değiştirir", /* önce save holdMinutes 20; setSaleMode table → holdMinutes 20, saleMode "table" */);
it("setSaleMode: Casino yöneticisi ForbiddenError; satışta conflict; tamamlanmış etkinlikte conflict; olmayan etkinlik not_found",
  /* kilit mesajı SALE_MODE_LOCKED_MESSAGE; durum mesajı saveSaleSettings ile aynı */);
it("setSaleMode sales.changed yayar; reddedilen çağrı yaymaz", /* watchEvents kalıbı */);
it("eylem: setSaleMode geçersiz kipte invalid döner", /* seatingActionDefs.setSaleMode, { saleMode: "row" } → { ok: false, code: "invalid" } */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/settings.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** Kilit denetimi, etkinlik satırı `FOR UPDATE` kilitlendikten sonra (mevcut `select … for("update")`'e `planningStage` eklenir) ve mevcut `getSaleSettings(tx)` değeriyle karşılaştırılarak yapılır: `isLayoutLockedStage(stage) && input.saleMode !== current.saleMode` → `DomainError("conflict", SALE_MODE_LOCKED_MESSAGE)`. Aşama geçişi (`planning/stage-service.ts`) aynı satırı `FOR UPDATE` kilitlediği için "kip değişikliği ∥ satışa açma" yarışı sıraya girer. İki yazıcı tek iç yardımcıyı paylaşır (durum + kilit denetimi). `npm run typecheck` → `sharedTables` girdisini kullanan yer (`sale-settings-form.tsx`) kırılır: **bu görevde** yalnızca derlemeyi geçirecek en küçük değişiklik yapılır (`...flags`'ten `sharedTables` çıkarılır, `saleMode: settings.saleMode` gönderilir); arayüz Task 4'tür.
- [ ] **Step 4:** `npx vitest run tests/features/seating tests/features/ticketing/hold-rules.test.ts` → PASS; `npm run typecheck` → yeşil.
- [ ] **Step 5: Commit**

```bash
git add web/src/features/seating/schemas.ts web/src/features/seating/settings-service.ts web/src/features/seating/action-defs.ts web/src/features/seating/actions.ts web/src/features/seating/components/sale-settings-form.tsx web/tests/features/seating/settings.test.ts
git commit -m "feat(seating): satış şekli yazılır, shared_tables türetilir, satış başlayınca kilitlenir" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: Satış şekli arayüzü (masalar ekranı + yeni etkinlik sihirbazı)

**Files:**
- Create: `web/src/features/seating/components/sale-mode-field.tsx`, `web/tests/features/seating/sale-mode-field.test.tsx`, `web/tests/features/seating/sale-settings-form.test.tsx`
- Modify: `web/src/features/seating/components/sale-settings-form.tsx`, `web/src/features/seating/components/seating-console.tsx`, `web/src/features/events/components/new-event-wizard.tsx`, `web/e2e/seating.spec.ts`

**Interfaces:**
- Consumes: `SALE_MODES`, `SALE_MODE_LABELS` (`{ table: "Masa bazlı", seat: "Sandalye bazlı" }`), `SaleMode`; `setSaleModeAction`, `saveSaleSettingsAction`; `SeatingOverview.stage`, `SeatingOverview.settings.saleMode`; `isLayoutLockedStage`; `EventForm` (`onSaved(id)`; **değiştirilmez**).
- Produces:
  - ```ts
    // sale-mode-field.tsx ("use client")
    export const SALE_MODE_HINTS: Record<SaleMode, string> = {
      table: "Her masa bütün olarak satılır",
      seat: "Alıcı numaralı sandalyeleri tek tek seçer; localar bütün satılır",
    };
    export function SaleModeField(props: {
      value: SaleMode;
      onChange: (mode: SaleMode) => void;
      disabled?: boolean;
      /** Satış başladıysa: seçenekler kapalıdır ve kilit notu gösterilir. */
      locked?: boolean;
      idPrefix?: string;
    }): React.JSX.Element;
    ```
    Yapı: `<fieldset>` + `<legend>Satış şekli</legend>`, iki `radio` (ad = etiket, açıklama = ipucu, `aria-describedby`), en az 44 px dokunma alanı. `locked` iken not: "Satış başladıktan sonra satış şekli değiştirilemez".
  - `SaleSettingsForm` prop'ları += `saleModeLocked: boolean`. "Paylaşımlı masa" anahtarı kalkar; `SaleModeField` anahtarların üstünde durur. Gönderilen gövde `saleMode` taşır, `sharedTables` taşımaz.
  - `SeatingConsole`: `saleModeLocked={isLayoutLockedStage(data.stage)}`; formun `key` dizisinde `settings.sharedTables` yerine `settings.saleMode`.
  - `NewEventWizard`: 1. adımda `EventForm`'un üstünde `SaleModeField` (varsayılan `"seat"`, `idPrefix="wizard-"`). `onSaved(id)`: seçim `"seat"` değilse `setSaleModeAction({ eventId: id, saleMode })`; başarısızsa `toast.error("Satış şekli kaydedilemedi: <mesaj>. Masalar ve Satış ekranından ayarlayabilirsiniz.")`; her durumda 2. adıma geçilir. Adım sayısı ve mevcut düğme adları değişmez (`web/e2e/support/ui.ts` `createEvent` aynen çalışır). Prop imzası değişmez.

- [ ] **Step 1: Başarısız testleri yaz** (RTL kalıbı: `tests/features/check-in/feedback-focus.test.tsx`)

```tsx
// sale-mode-field.test.tsx
it("iki seçenek etiket ve açıklamasıyla çizilir; değer işaretlidir", () => {
  render(<SaleModeField value="seat" onChange={() => {}} />);
  expect(screen.getByRole("group", { name: "Satış şekli" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Sandalye bazlı" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Masa bazlı" })).not.toBeChecked();
  expect(screen.getByText("Her masa bütün olarak satılır")).toBeInTheDocument();
});
it("seçim onChange'i yeni kiple çağırır", /* click "Masa bazlı" → onChange toHaveBeenCalledWith("table") */);
it("kilitliyken seçenekler kapalıdır ve kilit notu görünür", () => {
  render(<SaleModeField value="seat" onChange={onChange} locked />);
  expect(screen.getByRole("radio", { name: "Masa bazlı" })).toBeDisabled();
  expect(screen.getByText("Satış başladıktan sonra satış şekli değiştirilemez")).toBeInTheDocument();
});
it("kilitsizken kilit notu yoktur", /* queryByText(...) null */);

// sale-settings-form.test.tsx — vi.mock("@/features/seating/actions"), vi.mock("@/components/ui/toast")
it("Paylaşımlı masa anahtarı yoktur; Satış şekli vardır", /* queryByLabelText("Paylaşımlı masa") null */);
it("kayıt gövdesi saleMode taşır, sharedTables taşımaz", async () => {
  // settings.saleMode "seat"; "Masa bazlı" seçilir; "Kuralları kaydet"
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ eventId, saleMode: "table" }));
  expect(save.mock.calls[0]![0]).not.toHaveProperty("sharedTables");
});
it("saleModeLocked iken seçenek kapalıdır ama diğer kurallar kaydedilir", /* radio disabled; submit → save çağrılır, saleMode "seat" */);
it("canEdit yokken satış şekli de kapalıdır");

// web/e2e/seating.spec.ts (ekle; Task 7'de koşar, burada yalnızca yazılır ve hedefli koşulur)
test("sihirbazda Masa bazlı seçilen etkinliğin satış kurallarında Masa bazlı işaretlidir", /* /events/new → "Masa bazlı" → etkinlik oluştur →
  /events/<id>/tables → getByRole("radio", { name: "Masa bazlı" }) toBeChecked() */);
test("satıştaki etkinlikte satış şekli kilitlidir", /* mevcut satışa açma akışından sonra tables ekranı: radio disabled + kilit notu görünür */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/sale-mode-field.test.tsx tests/features/seating/sale-settings-form.test.tsx` → FAIL (modül yok).
- [ ] **Step 3: Uygula** (Interfaces'e göre; `SaleModeField` durumsuzdur). `impeccable`/`frontend-ui-engineering` becerisi varsa kullan; mevcut formun sınıf dili korunur (sihirbazda koyu `slate`, formda `card` belirteçleri — renk `className` ile değil mevcut belirteçlerle).
- [ ] **Step 4:** aynı vitest komutu → PASS; `npm run typecheck && npx eslint src/features/seating src/features/events/components/new-event-wizard.tsx`. Hedefli e2e (şeridin `.env.local` portlarıyla): `npx playwright test e2e/seating.spec.ts` → PASS.
- [ ] **Step 5: Commit**

```bash
git add web/src/features/seating/components/sale-mode-field.tsx web/src/features/seating/components/sale-settings-form.tsx web/src/features/seating/components/seating-console.tsx web/src/features/events/components/new-event-wizard.tsx web/tests/features/seating/sale-mode-field.test.tsx web/tests/features/seating/sale-settings-form.test.tsx web/e2e/seating.spec.ts
git commit -m "feat(seating): satış şekli alanı masalar ekranında ve yeni etkinlik sihirbazında" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: Sandalye numarası gösterimi — e-bilet postası ve yönetim sipariş ekranı

**Files:**
- Modify: `web/src/domain/seating.ts`, `web/src/features/ticketing/eticket-mail.ts`, `web/src/features/ticketing/queries.ts`, `web/src/features/ticketing/components/order-detail.tsx`
- Create: `web/tests/features/seating/seat-label.test.ts`, `web/tests/features/ticketing/order-detail.test.tsx`
- Test: `web/tests/features/ticketing/eticket-mail.test.ts`, `web/tests/features/ticketing/queries.test.ts`, `web/tests/features/sales-api/purchase-flow.test.ts`

**Interfaces:**
- Consumes: `OrderView.tickets[].seatNo: number | null` (P0; kural çekirdekte uygulanmış, sıra: masa etiketi → sandalye no); `seatNoShown(i: { saleMode: SaleMode; isLoca: boolean }): boolean`; `getOrderView(ex, orderId)`; `getSaleSettings`.
- Produces:
  - `domain/seating.ts`: `export function seatLabel(tableLabel: string, seatNo: number | null): string` → `"Masa A1 · Sandalye 3"`; `seatNo === null` → `"Masa A1"`.
  - `queries.ts`: `OrderDetail.tickets[]` += `seatNo: number | null` (`tableSeatSlots` `leftJoin` + `eventTables.isLoca` + `getSaleSettings(...).saleMode`; `seatNoShown` yanlışsa ya da bilet yuvasızsa `null`). Sıra: masa etiketi (`byLabel`), sonra `seatNo` (null'lar mevcut `created_at` sırasında).
  - `OrderDetailView` prop imzası **değişmez** (P1 içe aktarır).
  - E-posta metinleri: masa satırı `Masa A1: 2 kişi · Sandalye 5, 6` (numara yoksa `Masa A1: 2 kişi`, bugünkü gibi); QR altı ve `alt`: `Bilet 1 · Masa A1 · Sandalye 5` / `Bilet 1 QR kodu` yerine `Bilet 1 · Masa A1 · Sandalye 5 QR kodu`; numara yoksa bugünkü `Bilet 1` / `Bilet 1 QR kodu` aynen kalır.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// web/tests/features/seating/seat-label.test.ts
it("sandalye numarası varsa eklenir", () => expect(seatLabel("A1", 3)).toBe("Masa A1 · Sandalye 3"));
it("null ise yalnızca masa", () => expect(seatLabel("L-3A", null)).toBe("Masa L-3A"));

// web/tests/features/ticketing/eticket-mail.test.ts (ekle)
it("sandalye bazlı siparişte e-posta sandalye numaralarını taşır", async () => {
  // A1: seatNos [6, 5] (ters sırayla istenir), B1: seatNos [2]; createPaidOrder
  expect(mail.text).toContain("Masa A1: 2 kişi · Sandalye 5, 6");
  expect(mail.text).toContain("Masa B1: 1 kişi · Sandalye 2");
  expect(mail.html).toContain("Bilet 1 · Masa A1 · Sandalye 5");
  expect(mail.html).toContain("Bilet 2 · Masa A1 · Sandalye 6");
  expect(mail.html).toContain("Bilet 3 · Masa B1 · Sandalye 2");
  expect(mail.attachments.map((a) => a.cid)).toEqual(["ticket-1", "ticket-2", "ticket-3"]);
});
it.each([["masa bazlı kip", { settings: { saleMode: "table" } }, 8], ["loca", { tables: [{ isLoca: true, capacity: 6 }], settings: { locaOnline: true } }, 6]] as const)(
  "%s: e-postada sandalye yazmaz", async (_n, o, seats) => {
    expect(mail.text).not.toContain("Sandalye");
    expect(mail.html).not.toContain("Sandalye");
    expect(mail.text).toContain(`Masa A1: ${seats} kişi`);
  });
it("etiketteki HTML karakterleri sandalye satırında da kaçışlanır", /* masa etiketi "A<1>" → html "Masa A&lt;1&gt; · Sandalye 1" */);

// web/tests/features/ticketing/queries.test.ts (ekle)
it("sipariş ayrıntısı bilet sandalye numarasını taşır ve masa → sandalye sırasındadır", /* A1 seatNos [6, 5] ödenmiş →
  detail.tickets.map((t) => t.seatNo) toEqual([5, 6]) */);
it("masa bazlı kipte, locada ve süresi dolmuş bilette seatNo null", /* üç kurulum; expired: createPendingHold + expireOrder → tickets[0].seatNo null */);

// web/tests/features/ticketing/order-detail.test.tsx (RTL; canResend false)
it("bilet kartı masa ve sandalyeyi gösterir", () => {
  // detail.tickets: [{ tableLabel: "A1", seatNo: 5, status: "issued", … }], qrImages { [ticketId]: "data:image/png;base64,AAAA" }
  expect(screen.getByText("Masa A1 · Sandalye 5")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Masa A1 · Sandalye 5 bilet QR kodu" })).toBeInTheDocument();
});
it("seatNo null iken yalnızca masa yazar", () => {
  expect(screen.getByText("Masa A1")).toBeInTheDocument();
  expect(screen.queryByText(/Sandalye/)).toBeNull();
});

// web/tests/features/sales-api/purchase-flow.test.ts (ekle)
it("sandalye seçerek satın alma: tutma → ödeme → sipariş okuma aynı numaraları taşır",
  /* POST seatNos [2, 7] → pay → GET /orders/<token>: tickets.map(seatNo) toEqual([2, 7]); doluluk freeSeats [1,3,4,5,6,8] */);
```

- [ ] **Step 2:** `npx vitest run tests/features/seating/seat-label.test.ts tests/features/ticketing/eticket-mail.test.ts tests/features/ticketing/queries.test.ts tests/features/ticketing/order-detail.test.tsx tests/features/sales-api/purchase-flow.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** `eticket-mail.ts`: bilet satırları kendi sorgusu yerine `getOrderView(db, orderId).tickets`'ten gelir (`tableLabel`, `qrPayload`, `seatNo`); masa başına sayım ve numara listesi bu diziden kurulur; e-postaya giren her dize `esc`'ten geçer. `order-detail.tsx`: başlık ve QR `alt`'ı `seatLabel(ticket.tableLabel, ticket.seatNo)`. Mevcut e-posta testlerinde bilet sırası beklentisi değişirse (etiket → sandalye) beklenti güncellenir, kural gevşetilmez.
- [ ] **Step 4:** aynı komut + `tests/features/ticketing/loaders.test.ts tests/features/ticketing/view-model.test.ts` → PASS; `npm run typecheck`.
- [ ] **Step 5: Commit**

```bash
git add web/src/domain/seating.ts web/src/features/ticketing/eticket-mail.ts web/src/features/ticketing/queries.ts web/src/features/ticketing/components/order-detail.tsx web/tests/features/seating/seat-label.test.ts web/tests/features/ticketing/order-detail.test.tsx web/tests/features/ticketing/eticket-mail.test.ts web/tests/features/ticketing/queries.test.ts web/tests/features/sales-api/purchase-flow.test.ts
git commit -m "feat(ticketing): e-bilet postası ve sipariş ekranı sandalye numarasını gösterir" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6: Sandalye numarası gösterimi — check-in

**Files:**
- Modify: `web/src/features/check-in/result-schema.ts`, `web/src/features/check-in/ticket-check-in.ts`, `web/src/features/check-in/internal.ts` (satır ~195, rezervasyon yanıtı), `web/src/features/check-in/walk-in-service.ts` (yanıt kuruyorsa), `web/src/features/check-in/order-lookup.ts`, `web/src/features/check-in/components/order-view.ts`, `web/src/features/check-in/components/order-lookup.tsx`, `web/src/features/check-in/components/check-in-feedback.tsx`
- Test: `web/tests/features/check-in/{order-view,ticket-check-in,door-search,check-in}.test.ts`, `web/tests/features/check-in/feedback-focus.test.tsx`, `web/e2e/ticket-checkin.spec.ts`

**Interfaces:**
- Consumes: `TicketLookup.seatNo: number | null` (P0, `listOrderTickets`); `seatNoShown`; `seatLabel` (Task 5); `tableSeatSlots`, `eventSaleSettings`, `eventTables.isLoca`.
- Produces:
  - `checkInSuccessSchema` += `seatNo: z.number().nullable().default(null)` → `CheckInSuccess.seatNo: number | null` (rezervasyon ve kapı kaydı yanıtlarında her zaman `null`).
  - `readTicketCheckIn` yanıtı `seatNo` taşır: `tableSeatSlots` ve `eventSaleSettings` `leftJoin`; satır yoksa kip `seat`; `seatNoShown` yanlışsa `null`. Ek sorgu yok (tek `select`).
  - `DoorOrder.tickets[]` += `seatNo: number | null`; sıra: masa etiketi → `seatNo ?? 0` → `ticketId`.
  - `order-view.ts`: `export function ticketName(index: number, t: { tableLabel: string; seatNo: number | null }): string` → `"Bilet 1 · Masa B1 · Sandalye 5"` / `"Bilet 1 · Masa B1"`.
  - Başarı bandının büyük satırı ve sipariş listesindeki satır metni `seatLabel(...)`'dir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// order-view.test.ts (fixture'lara seatNo eklenir: t1 5, t2 6, t3 null; base.seatNo null)
it("bilet adı sandalye numarasını taşır; null ise taşımaz", () => {
  expect(ticketName(0, { tableLabel: "B1", seatNo: 5 })).toBe("Bilet 1 · Masa B1 · Sandalye 5");
  expect(ticketName(2, { tableLabel: "B2", seatNo: null })).toBe("Bilet 3 · Masa B2");
});
it("seatNo'suz eski saklı yanıt null okunur", () => {
  const { seatNo: _omit, ...legacy } = base;
  expect(checkInSuccessSchema.parse(legacy).seatNo).toBeNull();
});

// ticket-check-in.test.ts (ekle)
it("bilet girişi yanıtı sandalye numarasını taşır", /* A1 seatNos [5] ödenmiş bilet → checkIn → result.seatNo 5; ikinci okutma (already_checked_in) da 5 */);
it("masa bazlı kipte ve locada bilet girişi yanıtında seatNo null");

// check-in.test.ts (mevcut bir rezervasyon girişi testine iddia eklenir)
expect(result.seatNo).toBeNull();

// door-search.test.ts (ekle)
it("kapı siparişi biletleri sandalye numarasıyla, masa → sandalye sırasında döner", /* A1 seatNos [6, 5] →
  order.tickets.map((t) => t.seatNo) toEqual([5, 6]); masa bazlı kipte hepsi null */);

// feedback-focus.test.tsx (ekle)
it("başarı bandı masa ve sandalyeyi gösterir", /* result { …, tableLabel: "B1", seatNo: 5 } → getByText("Masa B1 · Sandalye 5") */);
it("seatNo null iken bant yalnızca masayı gösterir", /* getByText("Masa B1"); queryByText(/Sandalye/) null */);

// web/e2e/ticket-checkin.spec.ts (mevcut "PNR ile toplu ve tek tek giriş" testine iddia; Task 7'de koşar)
// seedDoorEvent sandalye bazlı (varsayılan) etkinlik kurar → listede /Masa .+ · Sandalye \d+/ görünür.
```

- [ ] **Step 2:** `npx vitest run tests/features/check-in/order-view.test.ts tests/features/check-in/ticket-check-in.test.ts tests/features/check-in/door-search.test.ts tests/features/check-in/check-in.test.ts tests/features/check-in/feedback-focus.test.tsx` → FAIL.
- [ ] **Step 3: Uygula** (Interfaces'e göre). `npm run typecheck` `CheckInSuccess` kuran her yeri gösterir (`internal.ts`, varsa `walk-in-service.ts`): `seatNo: null` eklenir. `order-lookup.tsx`: `name = ticketName(index, t)`; görünen etiket `seatLabel(t.tableLabel, t.seatNo)`. Çevrimdışı kuyruk (`offline/transport.ts`) şemayı içe aktardığı için varsayılanla uyumludur; dokunulmaz.
- [ ] **Step 4:** `npx vitest run tests/features/check-in` → PASS; `npm run typecheck`.
- [ ] **Step 5: Commit**

```bash
git add web/src/features/check-in/result-schema.ts web/src/features/check-in/ticket-check-in.ts web/src/features/check-in/internal.ts web/src/features/check-in/order-lookup.ts web/src/features/check-in/components/order-view.ts web/src/features/check-in/components/order-lookup.tsx web/src/features/check-in/components/check-in-feedback.tsx web/tests/features/check-in/order-view.test.ts web/tests/features/check-in/ticket-check-in.test.ts web/tests/features/check-in/door-search.test.ts web/tests/features/check-in/check-in.test.ts web/tests/features/check-in/feedback-focus.test.tsx web/e2e/ticket-checkin.spec.ts
git commit -m "feat(check-in): giriş ekranı sandalye numarasını gösterir" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```
(`walk-in-service.ts` değiştiyse `git add`'e eklenir.)

---

### Task 7: Paket kapısı ve `main`'e birleştirme

- [ ] **Step 1:** `git fetch && git rebase main`. Çatışma çıkarsa sahiplik ihlali vardır: **dur**, entegratöre bildir.
- [ ] **Step 2 (kapı, `web/`):** `npm run db:drop-test && npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e` (şerit portları 3604/3605). Hepsi yeşil olmalı; kırmızı test atlanmaz/gevşetilmez.
- [ ] **Step 3: Self-review (grep):** `orders-service.ts`'te `// SÖZLEŞME: seatNos` notu yok; `Europe/Istanbul` yok; `git diff main --stat` yalnızca "Dosya sahipliği" tablosundaki yolları gösteriyor (`contract.ts`, `catalog.ts`, `handlers.ts`, `web/drizzle/**`, `web/src/db/schema/**`, `web/tests/helpers/**` **yok**); `SALES_ERROR_CODES` hâlâ 17; "Paylaşımlı masa" metni `web/src` içinde kalmadı; `seatLabel`, `SEAT_TAKEN_MESSAGE`, `SALE_MODE_LOCKED_MESSAGE`, `setSaleModeAction`, `ticketName` adları kodda birebir var.
- [ ] **Step 4:** PR aç (`gh pr create`; gövde sonu `🤖 Generated with [Claude Code](https://claude.com/claude-code)`), birleştir (`gh pr merge --merge`). Sahibinden Coolify dağıtım günlüğü istenir (çekirdek ayağa kalktı mı; migration yok).
- [ ] **Step 5:** Entegratöre haber: P2 `main`'de → P4 birleşebilir; P5 için ön koşulun P2 yarısı tamam.

---

## Spec/P0 ile farklar

1. **`shared_tables` girdiden kalktı** (Karar 1). Spec "tutarlılığı servis sağlar" der, yolu belirtmez; P0 Karar 9 yazmayı P2'ye bırakır. Seçilen yol tek yönlü türetmedir; "sandalye bazlı ama masalar bütün" ara durumu artık arayüzden kurulamaz (masa bazlı kip aynı şeydir).
2. **`seatNos` reddi `wholeOnlyOf`'a bağlandı** (Karar 2): spec "table kipinde ve localarda" der; eski `seat` + paylaşımsız satır da aynı sonucu alır.
3. **Sandalye mesajı sözleşmeye değil servise yazıldı:** `SALES_ERROR_MESSAGES.seats_unavailable` ("Seçilen masada yeterli boş sandalye yok") dondurulmuş `contract.ts`'te kalır; spec'in cümlesi yalnızca `seatNos` verilen isteklerde `SalesError` mesajı olarak döner.
4. **Benzersiz dizin yolunda `details.free` yok** (yalnızca `{ tableId }`): işlem geri alındığı için güvenilir boş sayısı yoktur; P0 Task 2 "`details { tableId, free }`" der, bu yalnızca kilit altındaki normal yol için geçerlidir.
5. **Sihirbaz tek işlemli değil** (Karar 4): P0 sahiplik listesi `features/events/{schemas,service,actions,action-defs}`'i P2'ye verir ama yaratma gövdesini kuran `event-form.tsx` ve `events/new/page.tsx` listede değildir. P2 `features/events` altında yalnızca `new-event-wizard.tsx`'e dokunur.
6. **Check-in yanıt şeması genişledi** (`CheckInSuccess.seatNo`, varsayılanlı): P0 dondurulmuş arayüz listesinde yok; `features/check-in/**` P2'nindir, eski saklı yanıtlar varsayılanla okunur.
7. **Kilit `sales_closed`'ı da kapsar** (Karar 3); spec yalnızca "`on_sale` aşamasına geçtikten sonra" der.

## Entegratöre notlar

- **`web/src/features/events/components/event-form.tsx` + `web/src/app/(app)/events/new/page.tsx` (sahibi yok / P5):** tek işlemli yaratma istenirse `EventForm`'a `extra?: Record<string, unknown>` (yaratma gövdesine eklenir) ve `createEventSchema`'ya `saleMode` gerekir; sihirbaza `canSetSaleMode` geçirilirse `ticketing:edit` yetkisi olmayan kullanıcıdan alan gizlenebilir. Bugün yetkisiz kullanıcı "Masa bazlı" seçerse etkinlik `seat` doğar ve uyarı görür.
- **P1:** `OrderDetailView` prop imzası aynı; `OrderDetail.tickets[].seatNo` eklendi (Siparişler sekmesi kendiliğinden gösterir). Liste ekranındaki "satış şekli" sütunu `SALE_MODE_LABELS[settings.saleMode]` okur; `sharedTables`'a bakmasın.
- **P4 / `satis` sahte çekirdeği (dondurulmuş):** gerçek çekirdek `seatNos` reddinde `error.message = "Seçtiğiniz sandalyelerden biri az önce alındı"` döner, seçimsiz istekte varsayılan mesajı. `satis` kullanıcıya çekirdek mesajını aynen gösteriyorsa `fake-core.ts`'in aynı ayrımı yaptığı doğrulanmalı. Bütün satılan masada `seatNos` gönderilmemeli (`invalid`); eski `seat` + paylaşımsız satır da buna dahildir (`wholeOnly` bayrağına bakmak yeterli).
- **P5:** tohumlama `event_sale_settings`'e doğrudan yazıyorsa `sale_mode = 'seat'` ile `shared_tables = true` birlikte yazılmalı (ya da `setSaleMode` çağrılmalı). Demo etkinlik `on_sale` doğduğu için satış şekli sonradan değiştirilemez; kip değişikliği yalnızca "sıfırla" ile olur.
- **P6:** çapraz E2E'de sandalye seçimi → check-in bandında `Masa <etiket> · Sandalye <n>` metni beklenebilir.

## Self-review notları

- **Kapsam:** (a) `seatNos` onurlandırma, `invalid`/`seats_unavailable` ayrımı, en küçük numara yolu, bütün masa kuralı (T1); yarış, süresi dolmuş tutma, benzersiz dizin eşlemesi (T2). (b) satış şekli yazma, `shared_tables` tutarlılığı, kilit (T3); masalar ekranı ve sihirbaz (T4). (c) e-bilet postası ve yönetim sipariş ekranı (T5), check-in (T6). Kapı ve birleştirme (T7). Bilet sayfası (`satis`) P3'tür; `freeSeats` P0'da bitti.
- **Review Focus ↔ test:** 1 → T2 (dört yarış testi + benzersiz dizin); 2 → T2 `hold-expiry`; 3 → T1 boşluk testi; 4 → T1 `invalid` üçlüsü + T3 türetme/kilit; 5 → T5 `seatLabel`/e-posta `not.toContain("Sandalye")` + T6 eski yanıt.
- **Ad tutarlılığı:** `seatNos` (istek), `seatNo` (bilet/yanıt), `saleMode` / `sale_mode`, `SEAT_TAKEN_MESSAGE`, `SALE_MODE_LOCKED_MESSAGE`, `setSaleMode` / `setSaleModeAction` / `saleModeInputSchema`, `SaleModeField`, `seatLabel`, `ticketName` tüm görevlerde aynı yazımla geçer.
- **Kodda doğrulananlar:** `http.ts` `SalesError.message`'ı yanıta aynen geçirir; `SalesError` üçüncü parametresi mesajdır; `slotsByTable` yuvaları `seat_no` sırasıyla okur ve yalnızca kimlik döner; `createHoldWithOutcome` süpürmeyi masa kilitlerinden sonra, yuva okumadan önce yapar; `stage-service.ts` etkinlik satırını `FOR UPDATE` kilitler (kip ∥ satışa açma sıraya girer); `SeatingOverview` zaten `stage` taşır; `setSaleSettings` test yardımcısı `Partial<SaleSettings>` aldığı için P0 sonrası `saleMode` yazar; `web/e2e/support/ui.ts` `createEvent` sihirbazın 1. adımındaki etiketlere bağlıdır (adım eklenmedi); `findOrderAtDoor` testleri `door-search.test.ts`'te; `CheckInSuccess` iki yerde kurulur (`internal.ts`, `ticket-check-in.ts`) ve `offline/transport.ts` şemayı içe aktarır.
- **Bilinen risk:** T2'deki benzersiz dizin testi zamanlamaya duyarlıdır; bekleme `pg_stat_activity` yoklamasıyla doğrulanır, sabit `sleep`'e bırakılmaz.
