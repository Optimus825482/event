# Satış Sitesi P1: EventFlow'da Site Yönetimi (`/sales-site`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entertainment'ın satış sitesinde ne yayınlandığını tek yerden yönetmesi ve satışı izlemesi: `/sales-site` liste ekranı (demo bandı, bugünkü/toplam bilet ve ciro gerçek-demo ayrı, etkinlik tablosu), `/sales-site/[eventId]` ayrıntısı ("Site içeriği" + "Siparişler" sekmeleri), kapak/hero/sanatçı görseli yükleme, bu görsellerin EventFlow içinde `events:view` ile önizlenmesi ve satış sitesinin görselleri çekeceği çekirdek ucu `GET /api/sales/v1/images/{kind}/{file}`.

**Architecture:** Her şey `web/src/features/sales-site/` altında yeni bir özellik modülüdür; şema, sözleşme ve menü P0'da bitmiştir, P1 migration üretmez. Okuma tarafı iki sorgu servisidir (`overview.ts` liste + özet, `content-service.ts` ayrıntı); yazma tarafı `defineAction` ile sarılmış iki servis (`saveSiteContent`, `replaceSiteImage`/`removeSiteImage`). Sayfalar ince sunucu bileşenleridir; sekme seçimi `?tab=` sorgu parametresiyle sunucuda yapılır, "Siparişler" sekmesi `ticketing/loaders.ts` + `OrdersLive`'ı içe aktarır. Çekirdek görsel ucu satış API'sinin kimlik denetimini (`checkSalesAuth`) kullanan ayrı bir işleyicidir (`sales-api/images.ts`); hangi yolun verilebileceğine `catalog.ts`'e eklenen tek yeni işlev karar verir. Demo/gerçek ayrımının tek ölçütü `events.is_demo`'dur.

**Tech Stack:** Next.js 16 (App Router, sunucu eylemleri), React 19, Drizzle ORM + PostgreSQL 17, Zod 4, sharp (mevcut `saveImage`), TanStack Query (mevcut `OrdersLive`), Vitest + Testing Library (jsdom), Playwright. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` §5.2 (ekranlar), §5.3 (görseller, `isDemo` anlamı), §6 (P1). Bağlayıcı koordinasyon: `docs/superpowers/plans/2026-11-27-ss-p0-temel.md` "Koordinasyon: P1–P6" (dondurulmuş arayüzler, dosya sahipliği, şerit, paket kapısı) ve Task 4'teki "çekirdek görsel ucu sözleşmesi". Ortak kurallar: `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` §0; `web/AGENTS.md`.

## Global Constraints

- **Yollar:** `web/…` depo köküne göredir; komutlar `web/` içinde çalışır. Bu paket `satis/**`'e dokunmaz.
- **Önkoşul:** P0 (T1–T6) `main`'dedir. Dayanılan adlar P0'ın "Dondurulmuş arayüzler" tablosundakilerdir: `eventSiteContent`, `events.isDemo`, `events.coverImage`, `artists.image`, `systemSettings.salesDemoEnabled`, `eventSaleSettings.saleMode`, `IMAGE_KINDS` (+`"artist"`), `IMAGE_PATH_PATTERN`, `SIGHTLINE_SETS`, `SALE_MODE_LABELS`, `SALES_SITE_READY`. Biri kodda yoksa ya da imzası farklıysa görev durur; ad uydurulmaz.
- **Sahiplik:** yalnızca aşağıdaki "Dosya sahipliği" tablosundaki yollar değişir. `web/drizzle/**`, `web/src/db/schema/**`, `web/src/features/auth/nav.ts`, `web/src/features/sales-api/{contract,handlers,http,auth}.ts`, `web/src/features/uploads/images.ts`, `web/src/features/ticketing/**`, `web/src/features/events/**`, `web/tests/helpers/**`, `web/e2e/support/**` (yeni `ss-p1.ts` hariç) **değiştirilmez**. İhtiyaç çıkarsa görev durur, "Entegratöre notlar"a yazılır.
- **Kapsam dışı (yazma):** demo anahtarı ve tohumlama (P5), satış şekli alanının düzenlenmesi (P2; P1 yalnızca gösterir), afiş stüdyosu, `ticketing/stats.ts` değişikliği, "DEMO" rozetinin etkinlik listelerine eklenmesi (P5).
- **Next.js:** `web/AGENTS.md` geçerlidir. Sayfa, rota işleyicisi ve sunucu eylemi yazmadan önce `web/node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur (`params`/`searchParams` biçimi, `FormData` alan sunucu eylemi, rota işleyicisi yanıtı).
- **Yetki:** yalnızca `can/authorize` (`web/src/features/auth/policy.ts`); eylemler `defineAction`; iş kuralı hatası `DomainError`. Modül `events` (okuma `view`, yazma `edit`). Satış rakamları ve "Siparişler" sekmesi ayrıca `ticketing:view` ister (Karar 1).
- **Dil ve saat:** arayüz metni, hata mesajı, test adı, yorum Türkçe; tanımlayıcılar İngilizce. Saat dilimi yalnızca `APP_TIME_ZONE` (`web/src/lib/time-zone.ts`, `Asia/Famagusta`); `Europe/Istanbul` yazılmaz. Gün sınırı ve `datetime-local` çevirisi `zonedDayStart`/`zonedNextDayStart`/`zonedWallClockToDate`/`dateToZonedWallClock` ile yapılır.
- **Para:** `numeric(12,2)`, TS'te `string`; toplamlar SQL'de hesaplanır (`stats.ts`'teki `coalesce(sum(…),0)::numeric(12,2)::text` kalıbı), JS'te kayan nokta toplamı yapılmaz.
- **Test politikası:** her görev yalnızca kendi hedefli testlerini koşar. Tam paket (`typecheck`, `lint`, `test`, `build`, e2e) yalnızca Task 7'de.
- **Şerit:** `ss-p1`; dal `ss/p1-site-yonetimi`; worktree `D:/PROJELLER/event-wt/ss-p1`; veritabanları `eventflow_{dev,test,e2e}_ss_p1`; çekirdek dev portu 3201; `E2E_PORT=3602`, `E2E_PROD_PORT=3603`. Şerit açılınca `npm ci && npm run db:migrate`. Ortak küme yalnızca ana depodan başlatılır/durdurulur.
- **Git:** `git add -A` / `git add .` yok; dosyalar yollarıyla eklenir. `docs/**`, `ilerleme.html`, `.env*`, `.next*`, `uploads/**`, `e2e/.state/**`, `test-results/**`, `playwright-report/**` commit edilmez. Commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- **TDD, DRY, YAGNI:** önce başarısız test. Bu planda yazmayan soyutlama eklenmez.

## Kararlar

1. **Rakamlar ve siparişler `ticketing:view` ister.** F&B ve Casino tavanında `events:view` vardır (`departments.ts`); menü öğesi gruba bağlı olduğundan görmezler ama adresi yazabilirler. Liste sayfası `events:view` ile açılır; özet, "satılan" ve "doluluk" yalnızca `ticketing:view` varsa dolar (yoksa `null` → "—"), "Siparişler" sekmesi hiç çizilmez. Yanlışsa: `canSeeSales` koşulu kaldırılır (tek satır).
2. **Özet para birimine göre satırlanır.** Para birimi etkinlik başına tektir; farklı birimler toplanmaz. Özet `(isDemo, currency)` başına bir satırdır.
3. **"Bugün"** = `orders.paid_at`, `[zonedDayStart(now), zonedNextDayStart(now))` aralığında (Kıbrıs günü). Sayılan: `tickets.status = 'issued'` (`stats.ts` ile aynı).
4. **Doluluk** = `round(100 × satılan / online yuva sayısı)`; online yuva yoksa `null`. Tutulan (ödenmemiş) biletler sayılmaz.
5. **Görsel durumu "tam"** = kapak **ve** hero dolu, **ve** etkinlik sanatçı kaydına bağlıysa sanatçı görseli dolu. Yalnızca `IMAGE_PATH_PATTERN`'e uyan değer "dolu" sayılır (katalog da öyle davranır).
6. **Sanatçı görseli `events:edit` ile yazılır** (spec: yetki modülü `events`); `archive:edit` aranmaz. Görsel sanatçı kaydındadır, o sanatçının tüm etkinliklerinde görünür. `features/artists/**`'a dokunulmaz.
7. **Eski dosya yalnızca başka satır kullanmıyorsa silinir** (`events.cover_image`, `event_site_content.hero_image`, `artists.image` üçünde de aranır); P5 tohumu aynı dosyayı paylaştırırsa canlı görsel silinmesin.
8. **Kapı saati etkinlik başlangıcından sonra olamaz** (`DomainError("invalid")`). Spec'te yok; yanlışsa denetim ve testi silinir.
9. **Tablo kapsamı:** tüm etkinlikler (`starts_at desc, id`), en çok 500 satır (`listEventBoard` sınırıyla aynı).
10. **Görsel ucunda "listelenebilir"** = `planning_stage ∈ {on_sale, sales_closed}` ve `status ∈ {published, active}`. `saleStateOf` yalnızca bu iki koşulda `null` döndüğü için (kodda doğrulandı) P0'daki "`visibleEvents` + `saleStateOf !== null`" tanımıyla aynıdır; sağlayıcı/saat gerekmez.

## Review Focus

1. **Demo ölçütü olarak `orders.is_demo` kullanılması.** Tek sağlayıcı `demo` olduğundan bugün her siparişte `true`'dur; özet ona bakarsa gerçek etkinliğin satışı "demo" sütununa düşer. Ölçüt `events.is_demo`. (Task 5: "gerçek etkinlikte demo sağlayıcıyla ödenen sipariş gerçek satıra yazılır")
2. **"Bugün" sınırının UTC'ye göre alınması.** Kıbrıs 00:00–02:00 arası satışlar düne kayar. (Task 5: 23:30 ve 00:30 Kıbrıs saatli iki sipariş)
3. **Rakamların ve siparişlerin `events:view` ile sızması.** F&B yöneticisi adresi yazıp ciroyu ve alıcı listesini görür. (Task 5: F&B yöneticisinde `summary === null`; Task 6: sekme çizilmez; Task 7 e2e)
4. **Görsel ucundan yayınlanmamış içerik sızması / kimliksiz isteğin diske ve veritabanına dokunması.** Taslak etkinliğin kapağı, `logo/…`, `invitation/…`, hiçbir satıra bağlı olmayan dosya verilmemeli; 401'de sorgu çalışmamalı. (Task 2)
5. **Upsert'in komşu alanı ezmesi ve dosya yaşam döngüsü.** Metin kaydı `hero_image`'ı, görsel yükleme metin alanlarını `null`'a çekmemeli; veritabanı yazımı başarısızsa yeni dosya geri alınmalı; paylaşılan eski dosya silinmemeli. (Task 3, Task 4)

---

## Dosya sahipliği (P1 içi)

| Görev | Dosyalar (hepsi `web/` altında) |
| --- | --- |
| T1 | `src/features/uploads/access.ts`; `tests/features/uploads/access.test.ts` |
| T2 | `src/features/sales-api/catalog.ts` (yalnızca yeni dışa aktarım), yeni `src/features/sales-api/images.ts`, yeni `src/app/api/sales/v1/images/[kind]/[file]/route.ts`; yeni `tests/features/sales-site/sales-image-route.test.ts` |
| T3 | yeni `src/features/sales-site/{schemas,image-status,labels,content-service}.ts`; yeni `tests/features/sales-site/{schemas,image-status,content-service}.test.ts` |
| T4 | yeni `src/features/sales-site/{images-service,action-defs,actions}.ts`; yeni `tests/features/sales-site/{images-service,actions}.test.ts` |
| T5 | yeni `src/features/sales-site/overview.ts`; yeni `tests/features/sales-site/overview.test.ts` |
| T6 | yeni `src/features/sales-site/loaders.ts`, `src/features/sales-site/components/**`, `src/app/(app)/sales-site/{page,loading}.tsx`, `src/app/(app)/sales-site/[eventId]/{page,loading}.tsx`; yeni `tests/features/sales-site/components/*.test.tsx` |
| T7 | `src/features/sales-site/ready.ts`; yeni `e2e/sales-site.spec.ts`, yeni `e2e/support/ss-p1.ts`; **istisna (entegratör onayı, bkz. Entegratöre notlar 1):** `tests/features/auth/nav.test.ts` |

Yürütme sırası: `T1 → T2 → T3 → T4 → T5 → T6 → T7`. T1, T2 ve T5 birbirinden ve T3–T4'ten bağımsızdır; entegratör isterse alt şeritte koşturabilir.

---

### Task 1: `event`/`artist` görselleri `events:view` ile önizlenir

**Files:**
- Modify: `web/src/features/uploads/access.ts`
- Test: `web/tests/features/uploads/access.test.ts`

**Interfaces:**
- Consumes: `can(actor, "events", "view")`; mevcut `checkUploadAccess(actor, segments): UploadAccess`.
- Produces: imza aynı. Yeni kural: kategori `event` ya da `artist` → `events:view` varsa `"allowed"`, yoksa `"forbidden"`. `avatar` ve bilinmeyen kategoriler aynen (yalnızca yönetici, diğerlerine `"not_found"`). Dosya üstündeki açıklama yorumu güncellenir. `app/api/uploads/[...path]/route.ts` değişmez.

- [ ] **Step 1: Başarısız testleri yaz** (`CATEGORIES`'e `"artist"` eklenir; "kullanılmayan kategoriler yalnızca yöneticiye açıktır" testindeki `event` satırı çıkarılır, `avatar` kalır)

```ts
it("event ve artist: events:view olan her rol okur", async () => {
  for (const who of [managerActor("entertainment"), managerActor("fnb"), memberActor("entertainment", { events: "v---" })]) {
    const a = await login(who);
    expect(await fetchAs(a.cookie, "event", `${ids.orphan}.webp`)).toBe(200);
    expect(await fetchAs(a.cookie, "artist", `${ids.orphan}.webp`)).toBe(200);
  }
});
it("event ve artist: events:view olmayan rol 403 alır", async () => {
  const a = await login(memberActor("casino", { check_in: "vc--" }));
  expect(await fetchAs(a.cookie, "event", `${ids.orphan}.webp`)).toBe(403);
  expect(await fetchAs(a.cookie, "artist", `${ids.orphan}.webp`)).toBe(403);
});
it("avatar hâlâ yalnızca yöneticiye açıktır", async () => {
  expect(await fetchAs((await login(managerActor("entertainment"))).cookie, "avatar", `${ids.orphan}.webp`)).toBe(404);
});
```

- [ ] **Step 2:** `npx vitest run tests/features/uploads/access.test.ts` → yeni testler FAIL (404 ≠ 200/403).
- [ ] **Step 3:** `access.ts`'i güncelle.
- [ ] **Step 4:** `npx vitest run tests/features/uploads` → PASS.
- [ ] **Step 5:** Commit: `git add web/src/features/uploads/access.ts web/tests/features/uploads/access.test.ts` → `fix(uploads): event ve artist görselleri events:view ile önizlenir`

---

### Task 2: Çekirdek görsel ucu `GET /api/sales/v1/images/{kind}/{file}`

**Files:**
- Create: `web/src/features/sales-api/images.ts`, `web/src/app/api/sales/v1/images/[kind]/[file]/route.ts`, `web/tests/features/sales-site/sales-image-route.test.ts`
- Modify: `web/src/features/sales-api/catalog.ts` (yalnızca aşağıdaki yeni işlev; mevcut işlevlere ve `visibleEvents`'e dokunulmaz)

**Interfaces:**
- Consumes: `checkSalesAuth(headers, secret)` (`auth.ts`); `salesFailure`, `toSalesResponse` (`http.ts`); `IMAGE_PATH_PATTERN` (`contract.ts`); `resolveUploadPath(root, segments)` (`uploads/serve.ts`); `UPLOAD_ROOT`; `env.SALES_API_SECRET`; `catalog.ts` içindeki `VISIBLE_STAGES`/`VISIBLE_STATUSES` sabitleri; şema `events.coverImage`, `events.artistId`, `eventSiteContent.heroImage`, `artists.image`. `/api/sales` zaten `proxy.ts` `PUBLIC_PREFIXES`'indedir.
- Produces:
  - `catalog.ts`: `export async function isListedImagePath(ex: Db | Tx, imagePath: string): Promise<boolean>` — listelenebilir (Karar 10) en az bir etkinlik için `cover_image = imagePath` **ya da** o etkinliğin `event_site_content.hero_image = imagePath` **ya da** `events.artist_id` ile bağlı sanatçının `image = imagePath` ise `true`. Tek sorgu (`events` + iki `leftJoin`, `limit 1`).
  - `images.ts`: `export type SalesImageDeps = { db: Db; secret: string | undefined; root: string }`; `export function createSalesImageHandler(deps: SalesImageDeps): (request: Request, kind: string, file: string) => Promise<Response>`; `export const salesImageHandler = createSalesImageHandler({ db, secret: env.SALES_API_SECRET, root: UPLOAD_ROOT })`.
  - Sıra (testler zorlar): (1) `checkSalesAuth` → başarısızsa `salesFailure(code)`; (2) `` `${kind}/${file}` `` `IMAGE_PATH_PATTERN`'e uymuyorsa `salesFailure("event_not_found")` (veritabanına gitmeden); (3) `isListedImagePath` yanlışsa 404; (4) dosya okunamazsa 404; (5) `200`, gövde WebP baytları, başlıklar `Content-Type: image/webp`, `Cache-Control: private, max-age=300`, `X-Content-Type-Options: nosniff`, `Content-Length`. Beklenmeyen hata `toSalesResponse`. Hız sınırı yok.
  - Rota: `export const dynamic = "force-dynamic"; export const runtime = "nodejs"; export async function GET(request: Request, ctx: { params: Promise<{ kind: string; file: string }> }): Promise<Response>` → `salesImageHandler(request, kind, file)`.

- [ ] **Step 1: Başarısız testleri yaz** (kurulum: `beforeAll` geçici kök dizine `event/<uuid>.webp` ×4 ve `artist/<uuid>.webp` ×2, `logo/<uuid>.webp` yazar; `beforeEach` `truncateAll`; istekler `../sales-api/fixtures`'taki `req`, `bodyOf`, `TEST_SECRET` ile; etkinlikler `../ticketing/fixtures`'taki `saleEvent` ile)

```ts
const handler = (o: Partial<SalesImageDeps> = {}) => createSalesImageHandler({ db, secret: TEST_SECRET, root: tmpRoot, ...o });
const get = (h: ReturnType<typeof handler>, p: string, auth?: string | null) => {
  const [kind = "", file = ""] = p.split("/");
  return h(req("GET", `/api/sales/v1/images/${p}`, { auth }), kind, file);
};

it("sırsız istek 401, sır tanımsızken 503; veritabanına dokunmaz", async () => {
  const spyDb = new Proxy(db, { get() { throw new Error("veritabanına dokunuldu"); } }) as typeof db;
  expect((await get(handler({ db: spyDb }), COVER, null)).status).toBe(401);
  expect((await get(handler({ db: spyDb }), COVER, "Bearer yanlis")).status).toBe(401);
  expect((await get(handler({ db: spyDb, secret: undefined }), COVER)).status).toBe(503);
});
it("satıştaki etkinliğin kapak, hero ve sanatçı görseli verilir", async () => {
  // saleEvent() + events.cover_image = COVER, artist_id → artists.image = ARTIST, event_site_content.hero_image = HERO
  for (const p of [COVER, HERO, ARTIST]) {
    const res = await get(handler(), p);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
  }
});
it("satışı kapanmış yayımlanmış etkinliğin görseli de verilir", /* saleEvent({ stage: "sales_closed" }) → 200 */);
it.each([
  ["taslak etkinlik", { status: "draft" }],
  ["satışa açılmamış aşama", { stage: "defined" }],
] as const)("%s görseli 404 event_not_found", /* aynı üç yol → 404, error.code "event_not_found" */);
it("hiçbir satıra bağlı olmayan dosya 404", /* diskte var, satır yok */);
it("görünür etkinliğe bağlı olmayan sanatçının görseli 404", /* artists.image = ARTIST2, bağlı etkinlik taslak */);
it("satır var ama dosya diskte yoksa 404", /* cover_image = MISSING */);
it.each([`logo/${ID}.webp`, `invitation/${ID}.webp`, "event/../x.webp", "event/a.webp", `event/${ID.toUpperCase()}.webp`, `event/${ID}.png`])(
  "%s veritabanına gitmeden 404", async (p) => {
    const spyDb = new Proxy(db, { get() { throw new Error("veritabanına dokunuldu"); } }) as typeof db;
    const res = await get(handler({ db: spyDb }), p);
    expect(res.status).toBe(404);
    expect((await bodyOf<{ error: { code: string } }>(res)).error.code).toBe("event_not_found");
  });
it("rota dosyası işleyiciye bağlıdır", /* route.GET(req, { params }) sırsız → 401 (gerçek env sırrı tanımsızsa 503); ikisinden biri */);
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-site/sales-image-route.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `catalog.ts`'e `isListedImagePath`'i ekle; `images.ts` ve rota dosyasını yaz (rota işleyicisi kılavuzunu oku).
- [ ] **Step 4:** `npx vitest run tests/features/sales-site/sales-image-route.test.ts tests/features/sales-api/read-routes.test.ts` → PASS (ikincisi: mevcut katalog çıktısı değişmedi).
- [ ] **Step 5:** Commit: `git add web/src/features/sales-api/catalog.ts web/src/features/sales-api/images.ts "web/src/app/api/sales/v1/images/[kind]/[file]/route.ts" web/tests/features/sales-site/sales-image-route.test.ts` → `feat(sales-api): sitede görünen etkinliklerin görsellerini veren uç`

---

### Task 3: Site içeriği: şema, görsel durumu, okuma ve kaydetme servisi

**Files:**
- Create: `web/src/features/sales-site/{schemas,image-status,labels,content-service}.ts`, `web/tests/features/sales-site/{schemas,image-status,content-service}.test.ts`

**Interfaces:**
- Consumes: `eventSiteContent`, `events`, `artists`, `eventSaleSettings` (şema); `getEventOrThrow(db, id)` (`features/events/service.ts`, salt okunur içe aktarım); `getSaleSettings(ex, eventId)`; `saleStateOf`; `zonedWallClockToDate`; `SIGHTLINE_SETS`, `IMAGE_PATH_PATTERN`, `type SaleState`, `type SightlineSet` (`sales-api/contract.ts`); `type SaleMode` (`domain/seating.ts`); `authorize`, `Actor`, `DomainError`.
- Produces:
  - `image-status.ts`: `IMAGE_SLOTS = ["cover", "hero", "artist"] as const; type ImageSlot`; `IMAGE_SLOT_LABELS: Record<ImageSlot, string>` (`cover` "Kapak", `hero` "Hero", `artist` "Sanatçı"); `type ImageStatus = { status: "complete" | "missing"; missing: ImageSlot[] }`; `validImagePath(value: string | null): string | null` (desene uymuyorsa `null`); `imageStatusOf(i: { coverImage: string | null; heroImage: string | null; artistId: string | null; artistImage: string | null }): ImageStatus` (Karar 5; `missing` `IMAGE_SLOTS` sırasında).
  - `labels.ts`: `siteStateLabel(state: SaleState | null): string` — `open` "Satışta", `not_started` "Satış başlamadı", `ended` "Satış sona erdi", `closed` "Satış kapalı", `null` "Sitede değil"; `SIGHTLINE_SET_LABELS: Record<SightlineSet, string>` (`diamond` "Merit Royal Diamond").
  - `schemas.ts`: `saveSiteContentSchema` → `type SaveSiteContentInput = { eventId: string; summary: string | null; doorsOpenAt: Date | null; ageLimit: string | null; dressCode: string | null; sightlineSet: SightlineSet | null }`. Girdi: metinler kırpılır, boş → `null`; sınırlar `summary` ≤ 2000 ("Tanıtım metni en fazla 2000 karakter olabilir"), `ageLimit` ≤ 40, `dressCode` ≤ 80; `doorsOpenAt` `Date` | `datetime-local` metni (Kıbrıs duvar saati) | boş, geçersizse "Geçersiz tarih"; `sightlineSet` `""`/`null` → `null`, aksi hâlde `z.enum(SIGHTLINE_SETS)`. Ayrıca `siteImageSchema` → `type SiteImageInput = { eventId: string; slot: ImageSlot }` (Task 4 kullanır).
  - `content-service.ts`:
    - `type SiteContentView = { eventId: string; eventName: string; startsAt: string; isDemo: boolean; siteState: SaleState | null; saleMode: SaleMode; coverImage: string | null; heroImage: string | null; artist: { id: string; name: string; image: string | null } | null; summary: string | null; doorsOpenAt: string | null; ageLimit: string | null; dressCode: string | null; sightlineSet: SightlineSet | null; images: ImageStatus }` (görsel alanları `validImagePath`'ten geçer; `doorsOpenAt` ISO; `sightline_set` `SIGHTLINE_SETS` dışındaysa `null`).
    - `getSiteContentView(ex: Db | Tx, actor: Actor, eventId: string, ctx: { now: Date; providerActive: boolean }): Promise<SiteContentView>` — `authorize(actor, "events", "view")`; etkinlik yoksa `DomainError("not_found", "Etkinlik bulunamadı")`.
    - `saveSiteContent(db: Db, actor: Actor, input: SaveSiteContentInput): Promise<{ eventId: string }>` — `authorize(actor, "events", "edit")`; `insert … onConflictDoUpdate({ target: eventSiteContent.eventId, set: { summary, doorsOpenAt, ageLimit, dressCode, sightlineSet, updatedAt } })`; `hero_image` `set` listesinde **yoktur**. Karar 8 denetimi: mesaj "Kapı saati etkinlik başlangıcından sonra olamaz".

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// image-status.test.ts
const P = "event/00000000-0000-4000-8000-000000000001.webp", A = "artist/00000000-0000-4000-8000-000000000002.webp", ART = "00000000-0000-4000-8000-0000000000aa";
it.each([
  [{ coverImage: P, heroImage: P, artistId: null, artistImage: null }, "complete", []],
  [{ coverImage: P, heroImage: P, artistId: ART, artistImage: A }, "complete", []],
  [{ coverImage: P, heroImage: P, artistId: ART, artistImage: null }, "missing", ["artist"]],
  [{ coverImage: null, heroImage: null, artistId: null, artistImage: null }, "missing", ["cover", "hero"]],
  [{ coverImage: "eski/yol.jpg", heroImage: P, artistId: null, artistImage: null }, "missing", ["cover"]],
] as const)("imageStatusOf(%o) = %s %o", (i, status, missing) => expect(imageStatusOf(i)).toEqual({ status, missing }));

// schemas.test.ts
const ID = "00000000-0000-4000-8000-000000000001";
it("kapı saati Kıbrıs duvar saati olarak okunur", () =>
  expect(saveSiteContentSchema.parse({ eventId: ID, doorsOpenAt: "2026-12-31T19:30" }).doorsOpenAt?.toISOString()).toBe("2026-12-31T17:30:00.000Z"));
it("boş alanlar null olur, metin kırpılır", () =>
  expect(saveSiteContentSchema.parse({ eventId: ID, summary: "  Gala  ", ageLimit: "", dressCode: " ", doorsOpenAt: "", sightlineSet: "" }))
    .toEqual({ eventId: ID, summary: "Gala", doorsOpenAt: null, ageLimit: null, dressCode: null, sightlineSet: null }));
it("bilinmeyen sahne görüşü seti ve 2001 karakterlik tanıtım reddedilir", () => {
  expect(saveSiteContentSchema.safeParse({ eventId: ID, sightlineSet: "x" }).success).toBe(false);
  expect(saveSiteContentSchema.safeParse({ eventId: ID, summary: "a".repeat(2001) }).success).toBe(false);
  expect(saveSiteContentSchema.safeParse({ eventId: ID, sightlineSet: "diamond" }).success).toBe(true);
});
it("slot yalnızca cover, hero, artist olabilir", () => expect(siteImageSchema.safeParse({ eventId: ID, slot: "logo" }).success).toBe(false));

// content-service.test.ts (beforeEach truncateAll; ctx = { now: new Date(), providerActive: true })
it("satır yokken tüm içerik alanları null, görsel durumu eksik, sitede değil", /* createEvent taslak →
  summary/doorsOpenAt/ageLimit/dressCode/sightlineSet/coverImage/heroImage null, artist null, siteState null,
  saleMode "seat", images { status: "missing", missing: ["cover", "hero"] } */);
it("kaydedilen içerik okunur; ikinci kayıt günceller, satır tek kalır", /* summary "Gala", doorsOpenAt startsAt−90dk, ageLimit "18+",
  dressCode "Şık", sightlineSet "diamond" → görünüm aynı (doorsOpenAt ISO); ikinci kayıt summary "Yeni" → select count 1 */);
it("metin kaydı hero görselini silmez", /* event_site_content.hero_image = HERO yazılı; saveSiteContent(...) → hero_image hâlâ HERO */);
it("kapı saati etkinlik başlangıcından sonra olamaz", /* doorsOpenAt = startsAt + 1 dk → DomainError code "invalid" */);
it("sanatçıya bağlı etkinlikte sanatçı adı ve görseli gelir", /* artists satırı + events.artist_id → artist { id, name, image } */);
it("satıştaki etkinlikte site durumu open, satış şekli ayardan gelir", /* saleEvent({ settings: { saleMode: "table" } }) → siteState "open", saleMode "table" */);
it("F&B yöneticisi okur ama kaydedemez; Casino üyesi (events yok) okuyamaz", /* managerActor("fnb"): get ok, save ForbiddenError;
  memberActor("casino", { check_in: "vc--" }): get ForbiddenError */);
it("olmayan etkinlik not_found", /* rastgele uuid → DomainError "not_found" (okuma ve kaydetme) */);
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-site/schemas.test.ts tests/features/sales-site/image-status.test.ts tests/features/sales-site/content-service.test.ts` → FAIL.
- [ ] **Step 3:** Dört dosyayı Interfaces'e göre yaz.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5:** Commit: `git add web/src/features/sales-site/schemas.ts web/src/features/sales-site/image-status.ts web/src/features/sales-site/labels.ts web/src/features/sales-site/content-service.ts web/tests/features/sales-site/schemas.test.ts web/tests/features/sales-site/image-status.test.ts web/tests/features/sales-site/content-service.test.ts` → `feat(sales-site): site içeriği okuma ve kaydetme servisi`

---

### Task 4: Görsel yükleme/kaldırma servisi ve sunucu eylemleri

**Files:**
- Create: `web/src/features/sales-site/{images-service,action-defs,actions}.ts`, `web/tests/features/sales-site/{images-service,actions}.test.ts`

**Interfaces:**
- Consumes: Task 3 (`SiteImageInput`, `ImageSlot`, `saveSiteContentSchema`, `saveSiteContent`); `saveImage(file, kind, root)`, `deleteImage(path, root)`, `ImageRejectedError` (`uploads/images.ts`); `UPLOAD_ROOT`; `getEventOrThrow`; `defineAction`, `createAction`, `ActionOptions` (`lib/action.ts`); kalıp: `features/settings/logo.ts` (kaydet → yaz → hata olursa geri al → eskiyi sil) ve `features/invitations/action-defs.ts` (`FormData` şeması).
- Produces:
  - `images-service.ts`:
    - `replaceSiteImage(db: Db, actor: Actor, input: SiteImageInput, file: File, root: string = UPLOAD_ROOT): Promise<{ slot: ImageSlot; path: string }>`
    - `removeSiteImage(db: Db, actor: Actor, input: SiteImageInput, root: string = UPLOAD_ROOT): Promise<{ slot: ImageSlot }>`
    - İkisi de `authorize(actor, "events", "edit")`. Hedef sütun: `cover` → `events.cover_image` (`saveImage` türü `"event"`), `hero` → `event_site_content.hero_image` (`"event"`; satır yoksa `insert`, varsa yalnızca `hero_image` + `updatedAt` güncellenir), `artist` → bağlı sanatçının `artists.image` (`"artist"`). `artist` yuvasında `events.artist_id` boşsa dosya kaydedilmeden `DomainError("conflict", "Etkinlik bir sanatçı kaydına bağlı değil")`. `ImageRejectedError` → `DomainError("invalid", <aynı mesaj>)`. Veritabanı yazımı fırlatırsa yeni dosya `deleteImage` ile geri alınır. Eski yol, yazımdan sonra üç sütunda da başka satırca kullanılmıyorsa ve `IMAGE_PATH_PATTERN`'e uyuyorsa silinir (Karar 7; silme hatası yutulur).
  - `action-defs.ts`: `salesSiteActionDefs = { saveContent, uploadImage, removeImage }`; üçü de `module: "events"`, `verb: "edit"`. `uploadImage.input`: `z.instanceof(FormData, { message: "Form verisi gerekli" })` → `{ eventId, slot, file }` → `z.object({ eventId: z.uuid(), slot: z.enum(IMAGE_SLOTS), file: z.instanceof(File, { message: "Bir görüntü dosyası seçin" }) })`. Dönüşler: `saveContent` → `{ eventId }`, `uploadImage` → `{ slot, path }`, `removeImage` → `{ slot }`.
  - `actions.ts` (`"use server"`): `saveSiteContentAction`, `uploadSiteImageAction`, `removeSiteImageAction` (= `defineAction(salesSiteActionDefs.…)`).

- [ ] **Step 1: Başarısız testleri yaz** (geçici kök `mkdtemp`; dosyalar `sharp` ile üretilen PNG; yardımcı `exists(p) = existsSync(path.join(tmpRoot, p))`)

```ts
// images-service.test.ts
it("kapak yüklenir: event/<uuid>.webp yazılır, sütun dolar", /* path toMatch(/^event\/[0-9a-f-]{36}\.webp$/); events.cover_image === path; exists(path) */);
it("kapak değişince eski dosya silinir", /* ikinci yükleme → exists(ilk) false, exists(ikinci) true */);
it("hero yükleme satır yokken satırı yaratır, varken metin alanlarını korur", /* önce saveSiteContent(summary "Gala") → replace hero →
  summary hâlâ "Gala", hero_image = path; satırsız etkinlikte de hero_image = path */);
it("sanatçı görseli artist/ altına yazılır ve sanatçı kaydına işlenir", /* events.artist_id bağlı → artists.image toMatch(/^artist\//) */);
it("sanatçıya bağlı olmayan etkinlikte sanatçı görseli reddedilir ve dosya yazılmaz", /* DomainError "conflict"; readdir(tmpRoot/artist) boş ya da yok */);
it("görüntü olmayan dosya invalid ile reddedilir", /* new File(["metin"], "a.png") → DomainError code "invalid", mesaj "Yalnızca JPG, PNG veya WebP görüntüleri yüklenebilir" */);
it("başka satırın da kullandığı eski dosya silinmez", /* iki etkinliğin cover_image'ı aynı SHARED; birinde yenisi yüklenir → exists(SHARED) true */);
it("veritabanı yazımı başarısız olursa yeni dosya geri alınır", /* db sarmalayıcısı update'te fırlatır → readdir(tmpRoot/event) yeni dosya içermez */);
it("kaldırma sütunu boşaltır ve dosyayı siler; boş yuvada sessizce geçer", /* remove cover → cover_image null, exists false; ikinci remove hata vermez */);
it("events:edit olmayan aktör yükleyemez ve kaldıramaz", /* managerActor("fnb") → ForbiddenError; dosya yazılmaz */);

// actions.test.ts (kalıp: tests/features/artists/actions.test.ts; run(key, actor))
it("Entertainment yöneticisi içeriği kaydeder", /* run("saveContent", ent)({ eventId, summary: "Gala", doorsOpenAt: "", ageLimit: "18+", dressCode: "", sightlineSet: "diamond" }) → ok, data { eventId } */);
it("F&B ve Casino yöneticisi üç eylemi de yapamaz", /* her biri → { ok: false, code: "forbidden" }; event_site_content boş */);
it("oturumsuz çağrı unauthenticated", /* run("saveContent", null) */);
it("dosyasız ya da geçersiz slot'lu form invalid", /* FormData eventId + slot "logo" + file → code "invalid"; file yok → fieldErrors.file */);
it("geçersiz kapı saati alan hatası döner", /* doorsOpenAt "abc" → code "invalid", fieldErrors.doorsOpenAt */);
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-site/images-service.test.ts tests/features/sales-site/actions.test.ts` → FAIL.
- [ ] **Step 3:** Üç dosyayı yaz (`FormData` alan sunucu eylemi için Next kılavuzunu oku; gövde boyutu sınırı `MAX_IMAGE_BYTES` 5 MB, mevcut logo yükleme aynı yoldan geçiyor).
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5:** Commit: `git add web/src/features/sales-site/images-service.ts web/src/features/sales-site/action-defs.ts web/src/features/sales-site/actions.ts web/tests/features/sales-site/images-service.test.ts web/tests/features/sales-site/actions.test.ts` → `feat(sales-site): kapak, hero ve sanatçı görseli yükleme eylemleri`

---

### Task 5: Liste sorgusu: demo bandı, özet ve etkinlik tablosu

**Files:**
- Create: `web/src/features/sales-site/overview.ts`, `web/tests/features/sales-site/overview.test.ts`

**Interfaces:**
- Consumes: Task 3 (`imageStatusOf`, `ImageStatus`); şema `events`, `eventSaleSettings`, `eventSiteContent`, `artists`, `eventTables`, `tableSeatSlots`, `tickets`, `orders`, `systemSettings`; `saleStateOf`; `zonedDayStart`, `zonedNextDayStart`; `can`, `authorize`. `ticketing/stats.ts` **içe aktarılmaz** (o `orders.is_demo`'ya bakar).
- Produces:
  - `type SalesSiteRow = { eventId: string; name: string; startsAt: string; isDemo: boolean; siteState: SaleState | null; saleMode: SaleMode; sold: number | null; occupancyPercent: number | null; images: ImageStatus }`
  - `type SalesSummaryRow = { isDemo: boolean; currency: string; todayTickets: number; todayRevenue: string; totalTickets: number; totalRevenue: string }`
  - `type SalesSiteOverview = { demoEnabled: boolean; canSeeSales: boolean; summary: SalesSummaryRow[] | null; rows: SalesSiteRow[] }`
  - `getSalesSiteOverview(ex: Db | Tx, actor: Actor, ctx: { now: Date; providerActive: boolean }): Promise<SalesSiteOverview>` — `authorize(actor, "events", "view")`; `canSeeSales = can(actor, "ticketing", "view")`.
  - Kurallar: `demoEnabled` = `system_settings.sales_demo_enabled` (satır yoksa `false`; `getSettings` çağrılmaz, o `settings:view` ister). `rows`: Karar 9; `saleMode` ayar satırı yoksa `"seat"`; `sold` = etkinliğin `issued` bilet sayısı; `occupancyPercent` Karar 4; `canSeeSales` yanlışsa `sold`/`occupancyPercent` `null` ve `summary` `null`. `summary`: `tickets ⋈ orders ⋈ events`, `tickets.status = 'issued'`, `group by events.is_demo, orders.currency`; "bugün" Karar 3 (`filter (where paid_at >= $start and paid_at < $end)`); sıra: gerçek önce, sonra `currency` artan. Satış yoksa `[]`.
  - Sorgu sayısı etkinlik sayısından bağımsızdır (etkinlik başına sorgu atılmaz; yuva ve bilet sayıları `group by event_id`).

- [ ] **Step 1: Başarısız testleri yaz** (`saleEvent`, `createPaidOrder`, `createPendingHold`, `PRICES.standard = "1500.00"`; `setPaidAt(orderId, iso)` test içi ham SQL yardımcısı; `ent = managerActor("entertainment")`)

```ts
const NOW = new Date("2026-12-01T22:45:00.000Z"); // Kıbrıs: 2 Aralık 00:45
const ctx = { now: NOW, providerActive: true };

it("gerçek etkinlikte demo sağlayıcıyla ödenen sipariş gerçek satıra yazılır", async () => {
  const { event, tables } = await saleEvent();
  await createPaidOrder(db, { eventId: event.id, items: [{ tableId: tables[0]!.id, quantity: 2 }] }); // orders.is_demo = true
  const { summary } = await getSalesSiteOverview(db, ent, { now: new Date(), providerActive: true });
  expect(summary).toEqual([{ isDemo: false, currency: "TRY", todayTickets: 2, todayRevenue: "3000.00", totalTickets: 2, totalRevenue: "3000.00" }]);
});
it("demo etkinliğin satışı ayrı satırdadır", /* ikinci etkinlik is_demo = true, 3 bilet →
  [{ isDemo: false, …2, "3000.00" }, { isDemo: true, currency: "TRY", …3, "4500.00" }] */);
it("bugün Kıbrıs gününe göre sayılır", async () => {
  // A: paid_at 2026-12-01T21:30Z (Kıbrıs 23:30, dün) 2 bilet; B: paid_at 2026-12-01T22:30Z (Kıbrıs 00:30, bugün) 1 bilet
  expect((await getSalesSiteOverview(db, ent, ctx)).summary).toEqual([
    { isDemo: false, currency: "TRY", todayTickets: 1, todayRevenue: "1500.00", totalTickets: 3, totalRevenue: "4500.00" },
  ]);
});
it("farklı para birimleri toplanmaz", /* ikinci etkinlik settings.currency "EUR" → iki satır: EUR, TRY (artan) */);
it("ödenmemiş tutma ve süresi dolmuş bilet sayılmaz", /* createPendingHold ×2 → summary [], row.sold 0, occupancyPercent 0 */);
it("satır: site durumu, satılan, doluluk, satış şekli, görsel durumu", /* 8'lik A1'de 5 ödenmiş →
  { siteState: "open", sold: 5, occupancyPercent: 63, saleMode: "seat", isDemo: false, images: { status: "missing", missing: ["cover", "hero"] } } */);
it("taslak etkinlik 'sitede değil' ve doluluğu yok", /* createEvent taslak, online masa yok → siteState null, sold 0, occupancyPercent null */);
it("kapak ve hero yüklüyse görsel durumu tam; sanatçıya bağlıysa sanatçı görseli de gerekir");
it("demo anahtarı: satır yokken ve kapalıyken false, açıkken true", /* insert systemSettings { salesDemoEnabled: true } */);
it("etkinlikler tarihe göre yeniden eskiye sıralanır");
it("F&B yöneticisi listeyi görür ama rakamları göremez", async () => {
  const o = await getSalesSiteOverview(db, managerActor("fnb"), ctx);
  expect(o.canSeeSales).toBe(false);
  expect(o.summary).toBeNull();
  expect(o.rows.every((r) => r.sold === null && r.occupancyPercent === null)).toBe(true);
});
it("events:view olmayan aktör reddedilir", /* memberActor("casino", { check_in: "vc--" }) → ForbiddenError */);
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-site/overview.test.ts` → FAIL.
- [ ] **Step 3:** `overview.ts`'i yaz.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5:** Commit: `git add web/src/features/sales-site/overview.ts web/tests/features/sales-site/overview.test.ts` → `feat(sales-site): liste sorgusu, gerçek/demo ayrı satış özeti`

---

### Task 6: Sayfalar ve bileşenler (`/sales-site`, `/sales-site/[eventId]`)

**Files:**
- Create: `web/src/features/sales-site/loaders.ts`; `web/src/features/sales-site/components/{sales-site-list,site-tabs,site-content-form,site-image-field,site-preview}.tsx`; `web/src/app/(app)/sales-site/{page,loading}.tsx`; `web/src/app/(app)/sales-site/[eventId]/{page,loading}.tsx`; `web/tests/features/sales-site/components/{sales-site-list,site-content-form,site-tabs}.test.tsx`

**Interfaces:**
- Consumes: Task 3–5 servis ve türleri; Task 4 eylemleri; `requirePolicyActor` (`features/auth/permissions.ts`); `can`; `activeProvider()` (`ticketing/payment/registry.ts`); `loadOrdersOverview(eventId)` (`ticketing/loaders.ts`) ve `OrdersLive` (`ticketing/components/orders-table.tsx`) — **içe aktarılır, değiştirilmez**; `PageContainer`, `PageHeader`, `components/ui/{table,badge,button,input,textarea,select,label}`; `formatDate` (`lib/utils.ts`); `dateToZonedWallClock`; `formatMoney` (`ticketing/view-model.ts`, salt okunur); `SALE_MODE_LABELS`; `isUuid`. Kalıp sayfa: `app/(app)/events/[id]/orders/page.tsx`; kalıp yükleme bileşeni: `features/settings/components/logo-form.tsx`; kalıp bileşen testi: `tests/components/events/event-form.test.tsx`.
- Produces:
  - `loaders.ts`:
    - `loadSalesSiteOverview(): Promise<SalesSiteOverview>` — `requirePolicyActor` + `getSalesSiteOverview(db, actor, { now: new Date(), providerActive: activeProvider() !== null })`.
    - `loadSiteContent(eventId: string): Promise<{ view: SiteContentView; canEdit: boolean; canSeeOrders: boolean }>` — geçersiz kimlik ve `not_found` → `notFound()`; `canEdit = can(actor, "events", "edit")`; `canSeeOrders = can(actor, "ticketing", "view")`.
    - `SITE_TABS = ["icerik", "siparisler"] as const; type SiteTab`; `parseSiteTab(raw: string | string[] | undefined, canSeeOrders: boolean): SiteTab` — yalnızca `"siparisler"` **ve** `canSeeOrders` ise `"siparisler"`, diğer her girdi `"icerik"`.
  - Bileşenler (sunum; `site-content-form` ve `site-image-field` `"use client"`):
    - `SalesSiteList(props: { overview: SalesSiteOverview }): JSX.Element` — `demoEnabled` ise `role="status"` bant, metin birebir "DEMO AKTİF"; özet kartları: "Bugün" ve "Toplam", her `SalesSummaryRow` için bilet sayısı + `formatMoney(revenue, currency)`, gerçek ve demo ayrı başlık altında ("Gerçek satış", "Demo satış"); `summary === null` ise kart bölümü çizilmez; `summary` boşsa "Henüz satış yok". Tablo sütunları: Etkinlik (ad → `/sales-site/<id>` bağlantısı, `isDemo` ise "DEMO" rozeti), Tarih (`formatDate`), Sitedeki durum (`siteStateLabel`), Doluluk (`%63` ya da "—"), Satılan, Satış şekli (`SALE_MODE_LABELS`), Görseller ("Tam" ya da "Eksik: Kapak, Hero"). Boş liste: "Henüz etkinlik yok".
    - `SiteTabs(props: { eventId: string; active: SiteTab; canSeeOrders: boolean }): JSX.Element` — iki bağlantı ("Site içeriği" → `/sales-site/<id>`, "Siparişler" → `/sales-site/<id>?tab=siparisler`), etkin olanda `aria-current="page"`; `canSeeOrders` yanlışsa ikinci bağlantı yok.
    - `SiteContentForm(props: { view: SiteContentView; canEdit: boolean }): JSX.Element` — alanlar: "Tanıtım metni" (textarea), "Kapı saati" (`datetime-local`, ilk değer `dateToZonedWallClock`), "Yaş sınırı", "Kıyafet", "Sahne görüşü" (seçenekler: "Fotoğraf yok" = `""`, "Merit Royal Diamond" = `"diamond"`); salt okunur satır "Satış şekli: <etiket>" (düzenleme P2'dedir). "Kaydet" → `saveSiteContentAction`; başarıda bildirim "Site içeriği kaydedildi" + `router.refresh()`; `fieldErrors` ilgili alanın altında, `message` bildirimde. `canEdit` yanlışsa alanlar `disabled`, "Kaydet" yok.
    - `SiteImageField(props: { eventId: string; slot: ImageSlot; path: string | null; canEdit: boolean }): JSX.Element` — başlık `IMAGE_SLOT_LABELS[slot]` + " görseli"; `path` varsa `<img src={"/api/uploads/" + path} alt="<başlık>">`, yoksa "Görsel yok"; dosya girdisi (`accept="image/jpeg,image/png,image/webp"`, erişilebilir ad "<başlık> yükle") → `uploadSiteImageAction(FormData{eventId, slot, file})`; "Kaldır" → `removeSiteImageAction`; ikisi de sonunda `router.refresh()`; hata mesajı alan altında `role="alert"`.
    - `SitePreview(props: { view: SiteContentView }): JSX.Element` — başlık "Sitede görünüm (önizleme)"; kapak (yoksa altın çizgili metin kutusu yerine düz "Kapak görseli yok" metni), ad, tarih, tanıtımın ilk 160 karakteri, yaş sınırı/kıyafet rozetleri. Yalnızca gösterim.
  - Sayfalar:
    - `/sales-site`: `metadata.title = "Satış Sitesi | EventFlow"`; `PageHeader` başlık "Satış Sitesi", açıklama "Sitede yayınlanan etkinlikler, içerikleri ve satış durumu."; gövde `<SalesSiteList overview={…} />`.
    - `/sales-site/[eventId]`: imza `({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> })`; geri bağlantısı "Satış Sitesi" → `/sales-site`; `PageHeader` başlık etkinlik adı, açıklama `siteStateLabel(view.siteState)`; `SiteTabs`; sekme `icerik`: `SitePreview` + üç `SiteImageField` (`artist` yuvası yalnızca `view.artist !== null` iken; değilken yerinde "Bu etkinlik bir sanatçı kaydına bağlı değil; sitede hero görseli kullanılır." notu) + `SiteContentForm`; sekme `siparisler`: `<OrdersLive initial={await loadOrdersOverview(eventId)} />`. Sipariş yükleyicisi yalnızca bu sekmede çağrılır.

- [ ] **Step 1: Başarısız testleri yaz** (`// @vitest-environment jsdom`; eylemler `vi.mock("@/features/sales-site/actions", …)`, `next/navigation` ve bildirim kalıptaki gibi sahtelenir)

```tsx
// sales-site-list.test.tsx
it("demo anahtarı açıkken DEMO AKTİF bandı görünür, kapalıyken görünmez", /* getByRole("status") toHaveTextContent("DEMO AKTİF"); kapalıda queryByText null */);
it("özet gerçek ve demo satışı ayrı başlık altında, para birimiyle gösterir", /* summary [gerçek TRY 2/"3000.00" bugün 1/"1500.00", demo TRY 3/"4500.00"] →
  "Gerçek satış" bölümünde "3.000,00 ₺" ve "2"; "Demo satış" bölümünde "4.500,00 ₺" (biçim formatMoney çıktısıyla karşılaştırılır) */);
it("rakam yetkisi yokken özet çizilmez, satılan ve doluluk '—' olur", /* summary null, sold null */);
it("satır: durum etiketi, yüzde, satış şekli ve eksik görseller", /* "Satışta", "%63", "Sandalye bazlı", "Eksik: Kapak, Hero";
  siteState null → "Sitede değil"; images complete → "Tam"; isDemo → "DEMO"; ad bağlantısı href "/sales-site/<id>" */);

// site-content-form.test.tsx
it("alanlar görünümden dolar; kapı saati Kıbrıs duvar saatidir", /* doorsOpenAt "2026-12-31T17:30:00.000Z" → input value "2026-12-31T19:30" */);
it("Kaydet eylemi form değerleriyle çağırır", /* saveSiteContentAction toHaveBeenCalledWith({ eventId, summary: "Yeni metin", doorsOpenAt: "2026-12-31T19:30", ageLimit: "18+", dressCode: "Şık", sightlineSet: "diamond" }) */);
it("alan hatası ilgili alanın altında görünür", /* action → { ok: false, code: "invalid", message: "Girdi geçersiz", fieldErrors: { doorsOpenAt: ["Geçersiz tarih"] } } */);
it("düzenleme yetkisi yokken alanlar kilitli ve Kaydet yok");

// site-tabs.test.tsx
it("sipariş yetkisi yokken Siparişler bağlantısı çizilmez", /* queryByRole("link", { name: "Siparişler" }) null */);
it.each([["siparisler", true, "siparisler"], ["siparisler", false, "icerik"], [undefined, true, "icerik"], ["x", true, "icerik"], [["siparisler", "icerik"], true, "icerik"]] as const)(
  "parseSiteTab(%o, %s) = %s", (raw, can, out) => expect(parseSiteTab(raw, can)).toBe(out));
```

- [ ] **Step 2:** `npx vitest run tests/features/sales-site/components` → FAIL.
- [ ] **Step 3:** `loaders.ts`, bileşenler ve sayfaları yaz (önce Next kılavuzundan sayfa `params`/`searchParams` ve `loading.tsx` bölümlerini oku; `loading.tsx` mevcut `events/[id]/loading.tsx` iskelet kalıbını izler).
- [ ] **Step 4:** `npx vitest run tests/features/sales-site && npm run typecheck && npx eslint src/features/sales-site "src/app/(app)/sales-site" tests/features/sales-site` → PASS.
- [ ] **Step 5:** Elle duman denetimi (şerit dev sunucusu, port 3201): `/sales-site` ve bir etkinliğin `/sales-site/<id>` sayfası açılır, konsolda hata yok. (Menüde öğe henüz görünmez; adres elle yazılır.)
- [ ] **Step 6:** Commit: `git add web/src/features/sales-site/loaders.ts web/src/features/sales-site/components "web/src/app/(app)/sales-site" web/tests/features/sales-site/components` → `feat(sales-site): Satış Sitesi liste ve ayrıntı ekranları`

---

### Task 7: E2E, `SALES_SITE_READY = true`, paket kapısı ve `main`'e birleştirme

**Files:**
- Create: `web/e2e/sales-site.spec.ts`, `web/e2e/support/ss-p1.ts`
- Modify: `web/src/features/sales-site/ready.ts`; `web/tests/features/auth/nav.test.ts` (yalnızca P0'ın "bayrak kapalıyken kimseye görünmez" testi; bkz. Entegratöre notlar 1)

**Interfaces:**
- Consumes: `e2e/support/{fixtures,ui,faz6,departments}.ts` (`test`, `expect`, `createEvent`, `addTablesAndSave`, `publishEvent`, `seedPaidDemoOrder`, `createManager(admin, dept, password)`, `openSession(…)`) — salt okunur. F&B yöneticisi `departments.ts` yardımcılarıyla yaratılır ve oturum açar (kalıp: `e2e/permissions.spec.ts`).
- Produces: `ready.ts` → `export const SALES_SITE_READY = true;`. `ss-p1.ts`: `pngFile(name: string): { name: string; mimeType: "image/png"; buffer: Buffer }` (Playwright `setInputFiles` için 8×8 PNG, `sharp` ile) ve `textFile(name: string): { name: string; mimeType: "text/plain"; buffer: Buffer }`.

- [ ] **Step 1: Başarısız e2e'yi yaz** (`test.describe.configure({ mode: "serial" })`; etkinlik adı "E2E Satış Sitesi")

```ts
test("menü: Entertainment grubunda Satış Sitesi bağlantısı liste sayfasını açar", /* getByRole("link", { name: "Satış Sitesi" }) → /sales-site, h1 "Satış Sitesi" */);
test("liste: yeni etkinlik 'Sitede değil' ve görselleri eksik", /* createEvent → satırda "Sitede değil", "Eksik: Kapak, Hero"; "DEMO AKTİF" yok */);
test("içerik kaydedilir ve yenilemede korunur", /* ad bağlantısı → /sales-site/<id>; Tanıtım "Yılbaşı gecesine özel gala.", Kapı saati "2030-06-15T18:30",
  Yaş sınırı "18+", Kıyafet "Şık", Sahne görüşü "Merit Royal Diamond" → Kaydet → "Site içeriği kaydedildi"; reload → değerler aynı (kapı saati "2030-06-15T18:30") */);
test("kapak ve hero yüklenince önizleme görünür, liste 'Tam' der", /* setInputFiles("Kapak görseli yükle", pngFile) → img[alt="Kapak görseli"] naturalWidth > 0;
  aynı sayfadan page.request.get(img.src) 200 image/webp; hero için aynısı; /sales-site satırında "Tam" */);
test("görüntü olmayan dosya reddedilir", /* metin dosyası → role=alert "Yalnızca JPG, PNG veya WebP görüntüleri yüklenebilir" */);
test("Siparişler sekmesi mevcut sipariş ekranını gösterir", /* addTablesAndSave A1/8 + publishEvent + seedPaidDemoOrder(5 bilet, PNR "E2ESS234") →
  ?tab=siparisler: bağlantı "E2ES-S234", "5/8"; /sales-site satırında Satılan 5 */);
test("F&B yöneticisi adresi yazınca rakamları ve Siparişler sekmesini göremez", /* F&B oturumu → /sales-site: özet başlıkları yok, satırda "—";
  /sales-site/<id>?tab=siparisler: "Siparişler" bağlantısı yok, "Tanıtım metni" alanı disabled */);
```

- [ ] **Step 2:** `npx playwright test e2e/sales-site.spec.ts` (şerit `.env.local`: `E2E_PORT=3602`, `E2E_PROD_PORT=3603`) → yalnızca "menü" testi FAIL (bayrak kapalı); diğerleri PASS olmalı. Başka test düşüyorsa sahibi görevdeki (T2–T6) hata düzeltilir, e2e gevşetilmez.
- [ ] **Step 3:** `ready.ts`'te bayrağı `true` yap. `tests/features/auth/nav.test.ts`'te P0'ın eklediği "Satış Sitesi öğesi bayrak kapalıyken admin dahil kimseye görünmez" testini şu testle değiştir (başka satıra dokunma):

```ts
it("Satış Sitesi öğesi hazırdır; admin ve Entertainment yöneticisi görür, F&B görmez", () => {
  expect(NAV_ITEMS.find((i) => i.href === "/sales-site")).toMatchObject({ label: "Satış Sitesi", module: "events", group: "entertainment", icon: "ticket", ready: true });
  expect(hrefs(adminActor())).toContain("/sales-site");
  expect(hrefs(managerActor("entertainment"))).toContain("/sales-site");
  expect(hrefs(managerActor("fnb"))).not.toContain("/sales-site");
});
```

- [ ] **Step 4:** `npx vitest run tests/features/auth tests/components/active-module.test.ts && npx playwright test e2e/sales-site.spec.ts` → PASS.
- [ ] **Step 5:** Commit: `git add web/src/features/sales-site/ready.ts web/tests/features/auth/nav.test.ts web/e2e/sales-site.spec.ts web/e2e/support/ss-p1.ts` → `feat(sales-site): Satış Sitesi menüde yayında, uçtan uca senaryo`
- [ ] **Step 6: Paket kapısı** (`web/`): `git rebase main` → `npm run db:drop-test && npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`. Rebase'de çatışma çıkarsa sahiplik ihlali vardır: dur, entegratöre bildir.
- [ ] **Step 7: Self-review:** `git diff main --stat` yalnızca "Dosya sahipliği" tablosundaki yolları gösterir; `grep -rn "Europe/Istanbul" web/src/features/sales-site "web/src/app/(app)/sales-site"` boş; `grep -rn "orders.isDemo\|is_demo" web/src/features/sales-site` yalnızca `events.isDemo` eşleşmesi verir; `web/drizzle/**` değişmemiş.
- [ ] **Step 8:** PR aç (`gh pr create`, gövde sonu `🤖 Generated with [Claude Code](https://claude.com/claude-code)`), birleştir (`gh pr merge --merge`; sorulmaz, yerel kapı yeşil). Sahibinden Coolify dağıtım günlüğü istenir (servis ayağa kalktı mı; migration beklenmez).

---

## Entegratöre notlar

1. **`web/tests/features/auth/nav.test.ts` P0'da dondurulmuş alandadır ama bayrağı açmak onu kırar.** P0-T3'ün "bayrak kapalıyken … görünmez" testi `ready.ts`'i sahtelemeden gerçek değeri okur; `SALES_SITE_READY = true` olduğu anda düşer (ayrıca `hrefs(adminActor())` beklentileri `ready !== false` süzgecinden geçtiği için kendiliğinden uyum sağlar). Bu plan Task 7'de o tek testi değiştirir. Tercih edilen kalıcı çözüm: P0-T3 testi bayraktan bağımsız yazsın (`nav-ready.test.ts`'teki gibi `vi.mock`); o durumda Task 7 Step 3'ün ikinci yarısı atlanır.
2. **P5:** `catalog.ts`'e demo süzgeci eklenirken `isListedImagePath` de aynı kümeyi kullanmalı mı kararı P5'indir. P1 sürümü yalnızca aşama + durum koşuluna bakar; gizli kümedeki etkinliğin görseli (demo kapalıyken demo konser kapağı) bu uçtan verilmeye devam eder. Spec §5.3 "yalnızca sitede listelenebilen etkinliklerin görselleri" der; bilet sayfası görsel göstermiyorsa P5 süzgeci buraya da uygulamalıdır.
3. **P5:** tohumlama aynı dosyayı birden çok satıra yazarsa P1 eski dosyayı silmez (Karar 7); "Demo verilerini sil" de aynı paylaşım denetimini yapmalıdır.
4. **P5:** `OrdersLive` (içe aktarılan mevcut bileşen) toplamlarını `ticketing/stats.ts`'ten, yani `orders.is_demo`'dan alır; "Siparişler" sekmesindeki kartlar bu yüzden bugün her satışı demo gösterir. Liste ekranındaki özet `events.is_demo` kullanır. İkisi P5'in `stats.ts` değişikliğiyle hizalanır.
5. **P2:** "Siparişler" sekmesindeki PNR bağlantısı mevcut `/events/<id>/orders/<orderId>` ayrıntısına gider (bileşen değiştirilmedi). P2 `OrdersLive`/`OrdersTable` prop imzasını değiştirirse varsayılan değerli eklemelidir (P0 çakışma tablosu); aksi hâlde `/sales-site/[eventId]/page.tsx` derlenmez.
6. **`saleMode` gösterimi:** P1 yalnızca `eventSaleSettings.saleMode`'u okur; P2 yazmaya başlayınca ek iş gerekmez.

## Spec/P0 ile farklar

1. **Rakam yetkisi:** spec "yetki modülü `events`" der; ciro ve alıcı listesi için ayrıca `ticketing:view` arandı (Karar 1), çünkü `events:view` F&B ve Casino tavanında da vardır ve mevcut sipariş ekranı zaten `ticketing:view` ister.
2. **Özet para birimine göre satırlı** (Karar 2); spec tek "ciro" der.
3. **Sanatçı görseli `events:edit` ile** sanatçı kaydına yazılır; `features/artists/**` (P1'e verilmiş olsa da) değiştirilmedi, sanatçı ekranına görsel alanı eklenmedi (spec istemiyor).
4. **Kapı saati denetimi** (Karar 8) spec'te yoktur.
5. **Görsel ucu testleri** `web/tests/features/sales-site/` altındadır; P0 P1'e `tests/features/sales-api/**` vermemiştir (yalnızca `fixtures.ts` salt okunur içe aktarılır).
6. **`uploads/{serve,root}.ts` ve `app/api/uploads/**`** P1'e verilmişti; değişiklik gerekmedi (yalnızca `access.ts`). Çekirdek görsel ucu `serveUpload`'ı kullanmaz, çünkü P0 farklı önbellek başlığı (`private, max-age=300`) ve JSON 404 gövdesi ister.
7. **Önizleme** sitenin gerçek bileşenleriyle değil, EventFlow içi basit bir kartla yapılır (`satis` kodu `web`'e aktarılamaz).

## Self-review notları

- **Kapsam eşlemesi:** liste ekranı + demo bandı + gerçek/demo özet + tablo sütunları (T5 sorgu, T6 ekran); ayrıntı "Site içeriği" alanları (T3), kapak/hero/sanatçı yükleme (T4), önizleme ve sekmeler (T6); "Siparişler" sekmesi içe aktarımla (T6); `uploads/access.ts` (T1); çekirdek görsel ucu (T2); bayrak + kapı + birleştirme (T7). Demo anahtarı/tohum ve satış şekli düzenleme bilerek yok.
- **Review Focus bağları:** 1 → T5 ilk test; 2 → T5 "bugün Kıbrıs gününe göre"; 3 → T5 F&B testi, T6 `site-tabs`/`parseSiteTab`, T7 e2e son test; 4 → T2 (401'de `Proxy` veritabanı, taslak/aşama/logo/yetim dosya); 5 → T3 "metin kaydı hero görselini silmez", T4 hero/geri alma/paylaşılan dosya testleri.
- **Ad tutarlılığı:** `ImageSlot` (`cover|hero|artist`) T3'te tanımlanır, T4 ve T6 aynı adı kullanır; `SiteContentView.images` ve `SalesSiteRow.images` aynı `ImageStatus` türüdür; `ctx: { now, providerActive }` iki okuma servisinde aynıdır; eylem adları `saveSiteContentAction`/`uploadSiteImageAction`/`removeSiteImageAction` T4 ve T6'da birebir.
- **Kodda doğrulananlar:** `checkUploadAccess` `event`'i yöneticiye kısıtlıyor ve `access.test.ts` bunu bekliyor; `/api/sales` `proxy.ts`'te herkese açık önekte; `saleStateOf` yalnızca aşama/durumda `null` dönüyor; `getOrdersOverview`/`loadOrdersOverview` `ticketing:view` istiyor; F&B/Casino tavanında `events:view` var, `ticketing` yok; `getSettings` `settings` yetkisi istediği için demo bayrağı tablodan doğrudan okunmalı; `zonedWallClockToDate`/`dateToZonedWallClock` `lib/time-zone.ts`'te mevcut; `saleEvent` fikstürü `settings`, `stage`, `status` kabul ediyor; `nav.test.ts` hazır bayrağını gerçek değerden okuyor.
- **Doğrulanmayanlar (P0 çıktısına dayanır):** `eventSiteContent` sütun adları, `setSaleSettings(…, { saleMode })`, `IMAGE_KINDS`'ta `"artist"`. P0 `main`'e girdiğinde Task 2/3'ün ilk adımında derleme bunları sınar; uyuşmazlıkta dur.
- **Oran:** yedi görev; adımlar imza ve test beklentisi taşır, gövde taşımaz.
