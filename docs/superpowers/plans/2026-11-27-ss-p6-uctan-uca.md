# Satış Sitesi P6 Uçtan Uca (gerçek çekirdek + gerçek site) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** P0–P5'in birlikte çalıştığını gerçek çekirdek (`web/`) ve gerçek satış sitesiyle (`satis/`) kanıtlamak: Entertainment'ın girdiği içerik ve görsel sitede görünür; numaralı sandalye seçimi biletten çekirdek sipariş ekranına kadar aynı numaraları taşır; masa bazlı satış, demo anahtarı, satış şekli kilidi ve 2B yolu uçtan uca çalışır.

**Architecture:** Yalnızca test ve belge yazılır; uygulama koduna dokunulmaz. Mevcut çapraz düzenek genişler: `start-core.mjs` çekirdeği tohumlayıp `next dev` ile açar, Playwright ikinci sunucu olarak `satis`'i açar. Tohum (`seed-core.ts`) dört gerçek etkinlik (her senaryoya ayrı etkinlik/masa) ve iki giriş hesabı yazar; durum `.state.json`'dan okunur. Testler iki kökenle çalışır: alıcı sayfaları `satis` kökeninde, yönetim sayfaları çekirdek kökeninde ayrı tarayıcı bağlamında. Arayüz iddiaları rol/erişilebilir ad ile yapılır; her senaryonun **kesin** iddiası ayrıca satış API'sinden (`CROSS_SECRET` ile) okunan yanıttır, böylece P3/P4 metin değişikliği testi yanlış yere kırmaz. Demo anahtarı küresel durum olduğu için kendi Playwright projesinde, en sonda koşar.

**Tech Stack:** Playwright (`satis/` içindeki sürüm), TypeScript, çekirdeğin `tsx`'i + test yardımcıları (tohum için). Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` (§2 başarısızlık sayılacaklar, §5.2–§5.6, §6 "P6"). Bağlayıcı koordinasyon: `docs/superpowers/plans/2026-11-27-ss-p0-temel.md` ("Dondurulmuş arayüzler", "Paket başına dosya sahipliği", "Şerit tablosu").

## Global Constraints

- **Sahiplik:** P6 yalnızca `satis/e2e-cross/**`, `satis/playwright.cross.config.ts` ve `<kök>/DEPLOYMENT.md` dosyalarını değiştirir. `web/**` ve `satis/src/**` altında hiçbir dosyaya dokunulmaz (`web/tests/helpers/**` yalnızca içe aktarılır). Uygulama hatası bulunursa test gevşetilmez: görev durur, aşağıdaki "Hata notu" kalıbıyla sahibine not bırakılır.
- **Önkoşul:** P0–P5 `main`'dedir. Dal `main`'den açılır.
- **Şerit:** `ss-p6`, dal `ss/p6-uctan-uca`, worktree `D:/PROJELLER/event-wt/ss-p6`. Her koşu şu ortamla yapılır (`satis/` içinde, Git Bash): `E2E_PORT=3612 SATIS_E2E_PORT=3726 E2E_DB_NAME=eventflow_e2e_ss_p6 npm run test:cross -- <dosya>`. Aşağıda kısaca `CROSS <dosya>` diye yazılır. Ortak PostgreSQL kümesi (54329) yalnızca ana depodan başlatılır. `web/` ve `satis/` içinde `npm ci` gerekir.
- **Seçiciler:** P1–P5 arayüzleri bu plan yazılırken görülmedi. Planda geçen arayüz metinleri yalnızca spec'te ya da bugünkü kodda birebir yazanlardır; `// OKU:` notu olan her satırda uygulayıcı önce adı geçen bileşeni okur ve rol/erişilebilir ad seçicisini oradan alır. CSS sınıfı ve `data-testid` uydurulmaz; erişilebilir adı olmayan bir denetim bulunursa bu bir erişilebilirlik hatasıdır, sahibine not bırakılır.
- **Dil ve saat:** test adı ve yorum Türkçe. Saat dilimi `Asia/Famagusta` (config'te hazır); `Europe/Istanbul` yazılmaz. Biçimlenmiş tarih/saat metni iddia edilmez (gece yarısı kayması); yalnızca tohumun yazdığı sabit metinler iddia edilir.
- **Sır ve parola:** `CROSS_SECRET`, `CROSS_AUTH_SECRET`, `CROSS_USER_PASSWORD` koşu başına rastgele üretilir, yalnızca süreç ortamında yaşar; dosyaya, günlüğe, `.state.json`'a yazılmaz.
- **Test politikası:** her görev yalnızca kendi spec dosyasını koşar. Tam `test:cross` yalnızca son görevde.
- **Git:** `git add -A` / `git add .` yok. `docs/**`, `satis/e2e-cross/.state.json`, `test-results-cross/**`, `.next*` commit edilmez. Commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

**Hata notu kalıbı** (PR açıklamasına ve entegratöre): `P6 → P<N>: <senaryo> · beklenen (spec §…) · görülen · yeniden üretme: CROSS <dosya> -g "<test adı>" · iz: test-results-cross/…`. Ayrım kuralı: API iddiası (çekirdek yanıtı) kırmızıysa uygulama hatasıdır → `web` sahibi (görsel/site içeriği P1, sandalye/kilit P2, demo P5). API yeşil, arayüz iddiası kırmızıysa önce seçici bileşenle karşılaştırılır; bileşen spec'e uyuyorsa test hatasıdır (P6 düzeltir), uymuyorsa `satis` sahibi (sayfa P3, plan/seçim P4).

## Kararlar

1. **Her senaryo kendi etkinliğinde ya da masasında çalışır;** hiçbir test başka testin bıraktığı duruma dayanmaz. Yanlışsa: testler sırayla birbirini kırar.
2. **Alıcı testleri sandalyeyi sağ paneldeki numaralı düğmelerle seçer** (spec §5.6: klavye/ekran okuyucu yolu, 2B'de tek yol). 3B tuvaline tıklanmaz. 3B'nin açıldığı yalnızca WebGL varsa ve yalnızca bir yumuşak iddiayla denetlenir.
3. **Hız sınırı (`sales_hold` 6 / 10 dk / IP) için her spec ayrı `x-real-ip` kullanır** (`satis` `TRUSTED_IP_HEADER=x-real-ip` ile koşuyor). Uygulayıcı önce `satis`'in istemci IP okuyan modülünü okur; başlık sunucu eylemlerinde de geçmiyorsa durur.
4. **Demo anahtarı sitede en çok ~30 sn gecikir** (`satis/src/features/plan/read.ts` `EVENTS_TTL_MS = 30_000`, dondurulmuş). Demo testi sayfayı 45 sn'ye kadar yoklar; sabit bekleme yok.
5. **"Değişmeden önce alınmış sipariş" API ile alınır** (tutma + demo ödeme doğrudan çekirdeğe), arayüzle değil: demo testinin süresi ve IP kotası korunur.
6. **Tekrar açınca demo verisinin geri gelmesi ve "sıfırla/sil" düğmeleri kapsam dışıdır** (P5'in kendi testleri); P6 yalnızca görev tanımındaki altı senaryoyu sınar.

## Review Focus

1. **Saat ve tutma süresi:** hiçbir test tutmanın dolmasını beklemez, `Date.now()` ile metin kurmaz; geri sayım yalnızca `/Kalan süre 0\d:\d{2}/` ile iddia edilir. Tohum tarihleri `now + 30 gün`.
2. **Yoklama zamanlaması:** canlı güncelleme iddiaları `toBeVisible({ timeout: 12_000 })` ile; `seats_unavailable` testinde ikinci alıcının yoklaması `page.route` ile kesilir (yoksa seçim kendiliğinden düşer ve mesaj hiç görünmez). `waitForTimeout` yok.
3. **WebGL'siz tarayıcı:** satın alma iddiaları 3B'ye bağlı değildir; 3B'ye özgü tek iddia WebGL yoklamasına koşulludur. 2B testi `reducedMotion: "reduce"` ile zorlanır ve `canvas` olmadığını iddia eder.
4. **Tohum yalıtımı:** veritabanı adı deseni (`^eventflow_e2e…`) korunuyor mu; her spec yalnızca kendine ayrılan masaları kullanıyor mu (aşağıdaki tablo); demo projesi anahtarı `afterAll`'da kapatıyor mu.
5. **Sızıntı:** tarayıcı çekirdeğe hiç gitmiyor (`coreRequests` boş), parola/sır `.state.json`'da ve iz dosyası adlarında yok, görsel rotası yalnızca desenli yolu sunuyor.

## Dosya sahipliği ve masa ayrımı

| Görev | Dosyalar |
| --- | --- |
| T1 | `satis/e2e-cross/seed-core.ts`, `satis/e2e-cross/support/{state,core,buyer}.ts`, `satis/playwright.cross.config.ts`, `satis/e2e-cross/satis-akisi.spec.ts` (onarım) |
| T2 | `satis/e2e-cross/yonetim.spec.ts` |
| T3 | `satis/e2e-cross/{sandalye,masa-bazli,iki-boyut}.spec.ts` |
| T4 | `satis/e2e-cross/demo.spec.ts` |
| T5 | `<kök>/DEPLOYMENT.md`; kapı ve birleştirme |

| Etkinlik (durum anahtarı) | Ad | Kip | Kullanan spec → masalar | `x-real-ip` |
| --- | --- | --- | --- | --- |
| `gala` | Çapraz Test Gecesi | seat | `satis-akisi` → T3, T4; `demo` (API ön siparişi) → T6 | (başlıksız) / `10.66.0.4` |
| `koltuk` | Çapraz Sandalye Gecesi | seat | `sandalye` → T1, T2, T3; `iki-boyut` → T5, T6 | `10.66.0.2` / `10.66.0.3` |
| `masa` | Çapraz Masa Gecesi | table | `masa-bazli` → T1; `yonetim` (kilit, salt okuma) | `10.66.0.5` |
| `icerik` | Çapraz İçerik Gecesi | seat | `yonetim` (içerik + görsel) | `10.66.0.1` |

---

### Task 1: Tohum ekleri, destek modülleri, config ve mevcut spec'in onarımı

**Files:**
- Modify: `satis/e2e-cross/seed-core.ts`, `satis/e2e-cross/support/state.ts`, `satis/playwright.cross.config.ts`, `satis/e2e-cross/satis-akisi.spec.ts`
- Create: `satis/e2e-cross/support/core.ts`, `satis/e2e-cross/support/buyer.ts`

**Interfaces:**
- Consumes: `web/tests/helpers/{factories,seating,planning}.ts` (`createEvent`, `createTable`, `openOnline`, `setFinalPrices`, `setSaleSettings` — `saleMode` alanı P0 ile), `web/src/db/schema` (`eventSiteContent`, `artists`, `events.coverImage`), `web/src/features/uploads/images.ts` (`saveImage(file, "event" | "artist", root)`), `web/scripts/create-admin-dev.ts` (`ADMIN_PASSWORD` ortamı), çekirdeğin kullanıcı oluşturma servisi (`web/tests/helpers/actors.ts` `createLoginAccount`'ın çağırdığı `createLoginUser`), `POST /api/auth/sign-in/username` (kalıp: `web/e2e/global-setup.ts`).
- Produces:
  - `seed-core.ts`: yukarıdaki dört etkinlik. Hepsi `published` + `on_sale`, `startsAt = now + 30 gün`, 6 masa `T1`–`T6` (8 sandalye, `T1`–`T2` premium) + `C1` (casino), fiyat `standard 1500.00` / `premium 2500.00`, `holdMinutes: 10`, `blockSingleLeftover: true`, `sharedTables: true`. `masa`: `saleMode: "table"`. `koltuk`: `artists` satırı (ad "Çapraz Sanatçı", `image` = tohumlanmış `artist/<uuid>.webp`), `events.cover_image` = tohumlanmış `event/<uuid>.webp`, `event_site_content` (`summary: "Çapraz test tanıtım metni."`, `ageLimit: "18+"`, `dressCode: "Şık"`, `doorsOpenAt = startsAt − 90 dk`, `sightlineSet: null`). `icerik`: içeriksiz, görselsiz. Görseller `sharp` ile bellekte üretilir (64×64 düz renk) ve `saveImage` ile `UPLOAD_DIR`'e yazılır (elle yol yazılmaz). Hesaplar: yönetici (`cross-admin`) ve Entertainment yöneticisi (`cross-ent`), parola `process.env.CROSS_USER_PASSWORD` (yoksa tohum hata verir). Mevcut `--tables` / `--seats` argümanları ve `DB_PATTERN` denetimi korunur; `--tables` yalnızca `gala`'ya uygulanır (yük betiği uyumu).
  - `.state.json`: `{ eventId, tables, events: Record<"gala" | "koltuk" | "masa" | "icerik", SeedEvent>, users: { admin: string; entertainment: string } }`; `SeedEvent = { id: string; name: string; saleMode: "table" | "seat"; tables: { id: string; label: string; seats: number }[] }`. Üstteki `eventId`/`tables` = `gala` (eski alanlar kalır). Parola yazılmaz.
  - `support/state.ts`: `CrossState` yeni alanlarla; `crossState()` imzası aynı.
  - `support/core.ts`: `salesApi(request)` → `{ get(path), post(path, data, ip?) }` (Bearer `CROSS_SECRET`, `ip` verilirse `X-Sales-Client-Ip`); `warmCore(request, eventIds)` (mevcut `beforeAll` ısıtması, `events`, `events/<id>`, `events/<id>/availability` 200 olana dek yoklar); `coreContext(browser, who: "admin" | "entertainment"): Promise<BrowserContext>` (API ile oturum açar, `baseURL = coreUrl`, `storageState` bellekte); `buyViaApi(request, { eventId, tableId, quantity, seatNos?, ip, buyer }): Promise<{ orderToken: string; pnr: string }>` (tutma + demo ödeme; gövde biçimleri `web/src/features/sales-api/contract.ts`'ten okunur).
  - `support/buyer.ts`: `openSeatPicker(page, eventId, party)` (`/etkinlik/<id>?kisi=<party>#masa-secimi`'ne gider, `section#masa-secimi` görünene dek bekler — bu kimlik P0'da dondurulmuştur); `pickSeats(page, tableLabel, seatNos)`; `pickWholeTable(page, tableLabel)`; `continueToPayment(page)`; `payDemo(page, buyer)` → `{ pnr, ticketUrl }`; `ticketSeats(page): Promise<{ table: string; seatNo: number | null }[]>`; `hasWebgl(page): Promise<boolean>`. Ödeme formu ve bilet sayfası adımları mevcut `satis-akisi.spec.ts`'ten taşınır.
  - `playwright.cross.config.ts`: `CROSS_USER_PASSWORD` üretimi (`randomBytes`), çekirdek `webServer.env`'ine `CROSS_USER_PASSWORD`; projeler: `mobil` (`testIgnore: "**/demo.spec.ts"`) ve `demo` (`testMatch: "**/demo.spec.ts"`, `dependencies: ["mobil"]`, aynı cihaz ayarı). `workers: 1`, `retries: 0`, `timeout: 90_000` değişmez.

- [ ] **Step 1: Önce mevcut durumu gör.** `CROSS e2e-cross/satis-akisi.spec.ts` → sonucu not et (P3/P4 sonrası bu spec'in seçicileri — "Masa seç" bağlantısı, "Seçiminiz" bölgesi, "Adedi artır" — büyük olasılıkla kırmızıdır; bu beklenen onarım işidir, uygulama hatası değildir).
- [ ] **Step 2: Tohumu ve durumu genişlet.** `seed-core.ts`'te etkinlik kurulumunu tek bir `seedEvent(tx, spec)` işlevine çıkar, dört kez çağır; hesapları ve görselleri ekle. Sınama: `cd web && DATABASE_URL=postgres://postgres@localhost:54329/eventflow_e2e_ss_p6 CROSS_USER_PASSWORD=<rastgele> UPLOAD_DIR=./.next-e2e/uploads node node_modules/tsx/dist/cli.mjs ../satis/e2e-cross/seed-core.ts --out ../satis/e2e-cross/.state.json` → çıkış 0; dosyada dört etkinlik, iki kullanıcı adı, parola yok. İkinci çalıştırma da 0 (kesip yeniden yazar).
- [ ] **Step 3: Destek modüllerini yaz.** `// OKU:` listesi — `pickSeats`/`pickWholeTable`/`continueToPayment`: `satis/src/features/plan/event-sales.tsx` ve çağırdığı seçim paneli (P4); `payDemo`/`ticketSeats`: `satis/src/features/checkout/*.tsx`, `satis/src/features/ticket/**` (P3); `coreContext`: `web/e2e/global-setup.ts` (köken başlığı şart). `ticketSeats` sandalye numarasını bilet kartının metninden ayrıştırır; numara gösterilmeyen bilette `null` döner.
- [ ] **Step 4: Mevcut spec'i onar.** `satis-akisi.spec.ts` üç testi korur; adımlar `support/buyer.ts` üzerinden yazılır. Ana iddialar değişmez:

```ts
test("gerçek çekirdekle: masa seç → tut → demo öde → e-bilet → planda düş → biletimi bul", …);
//  izleyen ziyaretçi 12 sn içinde T3'ü 6/8 görür; bilet sayfasında 2 QR; yanlış soyad reddi; coreRequests toEqual([])
test("gerçek çekirdekle: tek sandalye bırakan adet çekirdekte de reddedilir, masanın tamamı alınır", …);
//  POST /orders quantity 7 → 409 leaves_single_seat; arayüzden T4'ün 8 sandalyesi ödeme adımına gider
test("gerçek çekirdekle: sırsız istek 401 döner", …);
```

- [ ] **Step 5:** `CROSS e2e-cross/satis-akisi.spec.ts` → 3 passed. Kırmızıysa: API iddiası (409 kodu, 401) kırmızı → çekirdek hatası, P2'ye not; yalnız arayüz adımı kırmızı → Step 3 seçicisini bileşenle karşılaştır.
- [ ] **Step 6: Commit**

```bash
git add satis/e2e-cross/seed-core.ts satis/e2e-cross/support/state.ts satis/e2e-cross/support/core.ts satis/e2e-cross/support/buyer.ts satis/playwright.cross.config.ts satis/e2e-cross/satis-akisi.spec.ts
git commit -m "test(cross): dört etkinlikli tohum, giriş hesapları, destek modülleri ve yeni arayüze uyum" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Site içeriği + kapak görseli ve satış şekli kilidi (senaryo 1, 5)

**Files:**
- Create: `satis/e2e-cross/yonetim.spec.ts`

**Interfaces:**
- Consumes: `coreContext`, `salesApi`, `warmCore`, `crossState().events.{icerik, masa}`; çekirdek `/sales-site/<eventId>` "Site içeriği" sekmesi (P1), `/events/<id>/tables` satış kuralları bölümü (P2); `satis` `GET /api/gorsel/[kind]/[file]` (P3), `IMAGE_PATH_PATTERN` (`satis/src/lib/core/contract.ts`'ten içe aktarılır).
- Produces: yok (yalnızca test).

- [ ] **Step 1: Spec'i yaz.** `test.use({ extraHTTPHeaders: { "x-real-ip": "10.66.0.1" } })`. Yüklenecek dosya bellekte: 1×1 PNG tabanlı sabit (`Buffer.from("<base64>", "base64")`), `setInputFiles({ name: "kapak.png", mimeType: "image/png", buffer })`. `// OKU:` `web/src/app/(app)/sales-site/[eventId]/**` ve `web/src/features/sales-site/**` (alan etiketleri, kaydet düğmesi, en küçük görsel ölçüsü — 1×1 reddediliyorsa görsel `sharp` yerine elle üretilmiş daha büyük bir PNG sabitiyle değiştirilir).

```ts
test("Entertainment site içeriğini ve kapak görselini girer; etkinlik sayfasında görünür", async ({ page, browser, request }) => {
  // çekirdek: Entertainment oturumu, /sales-site → "Çapraz İçerik Gecesi" satırı → Site içeriği sekmesi
  // tanıtım "P6 tanıtım metni", yaş sınırı "21+", kıyafet "Smokin"; kapak görseli yüklenir; kaydedilir
  const detail = await (await api.get(`events/${icerik.id}`)).json();
  expect(detail.site).toMatchObject({ summary: "P6 tanıtım metni", ageLimit: "21+", dressCode: "Smokin" });
  expect(detail.coverImage).toMatch(IMAGE_PATH_PATTERN);                       // kesin iddia: çekirdek
  const img = await request.get(`/api/gorsel/${detail.coverImage}`);           // satis vekil rotası
  expect(img.status()).toBe(200); expect(img.headers()["content-type"]).toBe("image/webp");
  // site: /etkinlik/<id> — ayrıntı önbelleği 30 sn; metin görünene dek yeniden yükleyerek yokla (≤ 45 sn)
  await expect(page.getByText("P6 tanıtım metni")).toBeVisible(); // + "21+", "Smokin"
  // sayfada kaynağı "gorsel" içeren en az bir <img> yüklenmiş: naturalWidth > 0 (next/image sarmalıysa currentSrc kodlu olabilir)
  expect(coreRequests).toEqual([]);                                            // tarayıcı çekirdeğe gitmedi
});
test("görsel vekil rotası bilinmeyen ve desen dışı yolu sunmaz", async ({ request }) => {
  // /api/gorsel/event/<rastgele uuid>.webp → 404; /api/gorsel/logo/<uuid>.webp → 404; yanıt gövdesinde çekirdek adresi yok
});
test("içeriği girilmemiş etkinlik sitede boş kutu göstermez", …);
//  koşulun başında (yüklemeden önce) API: icerik site alanları null, coverImage null; ana sayfada etkinlik kartı görünür ve kartta kırık <img> yok
test("satış başladıktan sonra satış şekli değiştirilemez", async ({ browser }) => {
  // çekirdek: /events/<masa.id>/tables → "Satış şekli" denetimi. // OKU: P2 bileşeni
  // ya denetim devre dışıdır, ya da "Sandalye bazlı" seçilip kaydedilince "Satış başladıktan sonra satış şekli değiştirilemez" görünür
  expect((await (await api.get(`events/${masa.id}`)).json()).sale.mode).toBe("table"); // kesin iddia
});
```

  Sıra önemlidir: "içeriği girilmemiş" testi dosyada ilk sıradadır (`test.describe.configure({ mode: "serial" })`).
- [ ] **Step 2:** `CROSS e2e-cross/yonetim.spec.ts` → 4 passed.
- [ ] **Step 3: Kırmızıysa ayır.** `detail.site`/`coverImage` yanlış → P1 (kaydetme ya da katalog okuması). API doğru, `/api/gorsel` 404 → önce çekirdek ucu doğrudan denenir (`salesApi.get("images/…")`): o da 404 ise P1, 200 ise P3 (rota). Metin API'de var, sayfada 45 sn sonra yok → P3. Kilit: `sale.mode` değiştiyse P2 (ciddi; spec §2 hedefi). Menüde `/sales-site` yoksa `SALES_SITE_READY` kapalı kalmış → P1.
- [ ] **Step 4: Commit**

```bash
git add satis/e2e-cross/yonetim.spec.ts
git commit -m "test(cross): site içeriği, kapak görseli vekil rotası ve satış şekli kilidi" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 3: Sandalye bazlı, masa bazlı ve 2B satın alma (senaryo 2, 3, 6)

**Files:**
- Create: `satis/e2e-cross/sandalye.spec.ts`, `satis/e2e-cross/masa-bazli.spec.ts`, `satis/e2e-cross/iki-boyut.spec.ts`

**Interfaces:**
- Consumes: `support/buyer.ts`, `support/core.ts`; çekirdek `/events/<id>/orders` (P2 sandalye no gösterimi); `EventSales` davranış sözleşmesi (P0-T5), spec §5.6 seçim kuralları; hata metni spec §5.3: "Seçtiğiniz sandalyelerden biri az önce alındı".
- Produces: yok.

- [ ] **Step 1: `sandalye.spec.ts`** (`x-real-ip: 10.66.0.2`; `koltuk` T1–T3). En küçük numaralar bilerek seçilmez: sunucu `seatNos`'u yok sayarsa `[1, 2]` verir ve test yakalar.

```ts
test("sandalye bazlı: iki masadan numaralı sandalye seç → öde → bilette ve çekirdek sipariş ekranında aynı numaralar", async ({ page, browser }) => {
  await openSeatPicker(page, koltuk.id, 4);
  await pickSeats(page, "T1", [3, 4]); await pickSeats(page, "T2", [5, 6]);
  await continueToPayment(page);                       // toHaveURL(/\/odeme\//), /Kalan süre 0\d:\d{2}/
  const { pnr } = await payDemo(page, { firstName: "Ayşe", lastName: "Kaya", email: "ayse@example.com" });
  const expected = [{ table: "T1", seatNo: 3 }, { table: "T1", seatNo: 4 }, { table: "T2", seatNo: 5 }, { table: "T2", seatNo: 6 }];
  expect(sortSeats(await ticketSeats(page))).toEqual(expected);                       // bilet sayfası
  const av = await (await api.get(`events/${koltuk.id}/availability`)).json();
  expect(av.tables.find((t) => t.id === t1.id).freeSeats).toEqual([1, 2, 5, 6, 7, 8]); // kesin iddia
  // çekirdek: admin oturumu, /events/<koltuk.id>/orders → PNR'lı sipariş satırı/ayrıntısı. // OKU: P2 bileşeni
  // aynı dört (masa, sandalye no) çifti görünür; ibare "DEMO - gerçek ödeme alınmadı" korunur
});
test("sandalye bazlı: kişi sayısı dolunca yeni sandalye eklenmez", …);
//  kisi=2, T3'te 2 sandalye seçili; üçüncü düğme seçimi değiştirmez, "önce birini bırakın" anlamındaki uyarı görünür (// OKU: P4 metni)
test("sandalye bazlı: az önce alınan sandalyeyi isteyen ikinci alıcı seats_unavailable mesajını görür", async ({ page, browser, request }) => {
  // ikinci alıcı (ayrı bağlam, aynı IP başlığı) T3'te [4, 5] seçer; sonra yoklaması kesilir:
  await second.route("**/api/durum/**", (r) => r.abort());
  await buyViaApi(request, { eventId: koltuk.id, tableId: t3.id, quantity: 2, seatNos: [3, 4], ip: "10.66.1.1", buyer });
  // ikinci alıcı "Devam et" → sayfa /odeme'ye gitmez; "Seçtiğiniz sandalyelerden biri az önce alındı" görünür
  const res = await api.post("orders", { eventId: koltuk.id, clientKey: randomUUID(), items: [{ tableId: t3.id, quantity: 2, seatNos: [4, 5] }] }, "10.66.1.2");
  expect(res.status()).toBe(409); expect((await res.json()).error.code).toBe("seats_unavailable"); // kesin iddia
  // yoklama yeniden açılınca (unroute + reload) sandalye 3 ve 4 seçilemez durumdadır
});
```

- [ ] **Step 2: `masa-bazli.spec.ts`** (`x-real-ip: 10.66.0.5`; `masa` T1).

```ts
test("masa bazlı: masa bütün satılır, fiyat paneli bütün masayı yazar, bilette sandalye numarası yok", async ({ page, request }) => {
  await openSeatPicker(page, masa.id, 2);
  await pickWholeTable(page, "T1");                    // numaralı sandalye düğmesi sunulmaz
  // panelde "8 kişilik masa · 8 bilet" (spec §5.3 kalıbı) ve 8 × 2.500,00 ₺ toplamı
  await continueToPayment(page); await payDemo(page, buyer);
  const seats = await ticketSeats(page);
  expect(seats).toHaveLength(8); expect(seats.every((s) => s.table === "T1" && s.seatNo === null)).toBe(true);
  // kesin iddia: sipariş yanıtında tickets.every(seatNo === null); availability T1 free 0
});
test("masa bazlı: eksik adet ve seatNos çekirdekte reddedilir", …);
//  POST /orders T2 quantity 3 → 409 whole_table_required; T2 quantity 8 seatNos [1..8] → 400 invalid
```

- [ ] **Step 3: `iki-boyut.spec.ts`** (`x-real-ip: 10.66.0.3`; `koltuk` T5, T6).

```ts
test.describe("2B yolu", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("hareket azaltma açıkken 3B sunulmaz ve aynı satın alma tamamlanır", async ({ page }) => {
    await openSeatPicker(page, koltuk.id, 2);
    await expect(page.locator("#masa-secimi canvas")).toHaveCount(0);   // 3B yok; 3B'ye geçiş düğmesi de yok (// OKU: P4)
    await pickSeats(page, "T5", [7, 8]); await continueToPayment(page); await payDemo(page, buyer);
    expect(sortSeats(await ticketSeats(page))).toEqual([{ table: "T5", seatNo: 7 }, { table: "T5", seatNo: 8 }]);
  });
});
test("WebGL varsa sayfa 3B açılır ve panelden satın alma yine tamamlanır", async ({ page }) => {
  await openSeatPicker(page, koltuk.id, 2);
  test.skip(!(await hasWebgl(page)), "bu tarayıcıda WebGL yok; 3B iddiası atlanır");
  await expect(page.locator("#masa-secimi canvas")).toBeVisible();
  await pickSeats(page, "T6", [1, 2]); await continueToPayment(page); // ödeme adımına varmak yeterli
});
```

- [ ] **Step 4:** `CROSS e2e-cross/sandalye.spec.ts`, `CROSS e2e-cross/masa-bazli.spec.ts`, `CROSS e2e-cross/iki-boyut.spec.ts` → 3 + 2 + 2 passed (WebGL yoksa son test "skipped").
- [ ] **Step 5: Kırmızıysa ayır.** `freeSeats` ya da sipariş `seatNo` beklenenden farklı (`[1, 2]` gelmesi dahil) → P2 (`seatNos` onurlandırılmıyor ya da P4, P2'den önce birleşmiş). API doğru, bilet sayfası numarayı göstermiyor → P3 (`features/ticket`). Sipariş ekranı göstermiyor → P2. Panelde numaralı düğme yok / 2B'de seçim yapılamıyor → P4 (spec §5.6 ihlali). `seats_unavailable` 409 geliyor ama mesaj görünmüyor → P4 (hata gösterimi) ya da P3 (hata metni eşlemesi); önce `satis/src/features/checkout/result.ts` eşlemesine bakılır. Masa bazlıda numara görünüyorsa → çekirdek `seatNo` null mı diye bakılır: null ise P3, değilse P2. 429 görülürse test hatasıdır (IP başlığı bağlama geçmemiş).
- [ ] **Step 6: Commit**

```bash
git add satis/e2e-cross/sandalye.spec.ts satis/e2e-cross/masa-bazli.spec.ts satis/e2e-cross/iki-boyut.spec.ts
git commit -m "test(cross): numaralı sandalye, masa bazlı satış ve 2B yolu uçtan uca" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: Demo anahtarı (senaryo 4)

**Files:**
- Create: `satis/e2e-cross/demo.spec.ts`

**Interfaces:**
- Consumes: `coreContext("admin")`, `buyViaApi`, `support/buyer.ts`; çekirdek `/admin/settings` "Satış sitesi demo aktif" anahtarı (P5), `/sales-site` "DEMO AKTİF" bandı (P1), `/reports` (P5 ayıklaması), `/check-in/<eventId>` (kalıp: `web/e2e/ticket-checkin.spec.ts` — "Ara" sekmesi, `#guest-search`, "Sipariş" bölgesi; yardımcılar kopyalanmaz, akış okunup `demo.spec.ts` içinde yazılır).
- Produces: yok. Proje `demo` (`mobil`'den sonra koşar); dosya `serial`.

- [ ] **Step 1: Spec'i yaz.** `test.setTimeout(300_000)` (ilk açılış 161 masa + 12 localı birkaç konseri tohumlar). `afterAll`: anahtar açık kaldıysa admin oturumuyla kapatılır (sonraki koşu ve yerel yeniden deneme temiz başlasın). Yoklama yardımcısı: `await expect.poll(async () => { await page.reload(); return …; }, { timeout: 45_000, intervals: [2_000] })`.

```ts
test("demo anahtarı: açıkken yalnız demo konserler, kapalıyken yalnız gerçek etkinlikler; eski siparişler çalışmaya devam eder", async ({ page, browser, request }) => {
  // 0) ön koşul: anahtar kapalı. Gerçek ön sipariş API ile: gala T6 × 2 → { orderToken: realToken, pnr: realPnr }
  // 1) site "/": "Çapraz Sandalye Gecesi" görünür; hiçbir kartta "DEMO" rozeti yok
  // 2) çekirdek /reports: özet bölgesinin metni kaydedilir (reportsBefore). // OKU: P5 rapor bileşeni, bölge adı
  // 3) /admin/settings → "Satış sitesi demo aktif" aç (role switch/checkbox, ad spec'ten); kayıt onayı beklenir
  // 4) site "/" yoklanır: gerçek etkinlik adları yok; en az bir kart var; her etkinlik kartı "DEMO" rozeti taşır
  const list = await (await api.get("events")).json();
  expect(list.events.length).toBeGreaterThan(0); expect(list.events.every((e) => e.isDemo)).toBe(true); // kesin iddia (// OKU: yanıt zarfı contract.ts)
  // 5) gizli kümeye yeni tutma reddedilir: POST /orders gala T5 × 2 → 2xx değil (// OKU: P5'in döndürdüğü kod; beklenen event_not_found)
  // 6) eski gerçek sipariş: /bilet/<realToken> açılır, 2 QR görünür
  // 7) demo satın alma: ilk demo kartından etkinliğe → openSeatPicker(demoId, 2) → ilk seçilebilir masadan 2 sandalye → payDemo
  //    bilet sayfası: "DEMO - gerçek ödeme alınmadı", 2 bilet, sandalye numaraları dolu → { demoToken, demoPnr, demoEventId }
  // 8) çekirdek /sales-site: "DEMO AKTİF" bandı; demo etkinliğin sipariş ekranında demoPnr görünür (demo'nun asıl amacı, spec §1)
  // 9) çekirdek /reports: özet metni reportsBefore ile aynı; demo konser adı raporda geçmez (spec §2 başarısızlık ölçütü)
  // 10) anahtar kapatılır → site yoklanır: yalnız gerçek etkinlikler, "DEMO" rozeti yok; api events.every(!isDemo)
  // 11) kapatma veri silmez: /bilet/<demoToken> hâlâ açılır; /biletimi-bul demoPnr + soyad ile aynı bilete götürür
  // 12) check-in: /check-in/<demoEventId> → demoPnr aranır → biletler içeri alınır ("… bilet içeri alındı" durumu);
  //     /check-in/<gala.id> → realPnr için aynı (adım 3–10 arasında, anahtar AÇIKKEN yapılır: gizli kümedeki gerçek etkinliğin check-in'i)
});
```

  Adım 12'nin gerçek sipariş yarısı adım 6'nın hemen ardına yerleştirilir (anahtar açıkken); demo yarısı kapatıldıktan sonra. Test tek gövdedir, adımlar `test.step("…")` ile adlandırılır (iz dosyasında hangi adımın düştüğü okunur).
- [ ] **Step 2:** `CROSS e2e-cross/demo.spec.ts` → `mobil` projesi önce koşar (bağımlılık), ardından `demo` 1 passed. Yalnız bu dosyayı yinelemek için: `CROSS --project=demo --no-deps`.
- [ ] **Step 3: Kırmızıysa ayır.** Adım 4/10'da API listesi yanlış küme → P5 (katalog süzgeci). API doğru, site 45 sn sonra eski listeyi gösteriyor → önce `EVENTS_TTL_MS` değişmiş mi bakılır; değişmediyse P3 (sayfa ek önbellek koymuş). Adım 5 tutmayı kabul ediyor → P5 (`orders-service`). Adım 6/11 bilet sayfası 404 → P5 (süzgeç var olan siparişe uygulanmış; spec §5.3 ihlali) ya da `satis` `read.ts` kimlik süzgeci bilet yolunu da kesiyorsa P0 sahibine/entegratöre. Adım 9 rapor değişti → P5 (ölçüt `events.is_demo` olmalı). Adım 12 check-in etkinliği bulamıyor → P5/P2 (check-in listesi demo süzgecine takılmış). Tohumlama 300 sn'de bitmiyor → P5 (performans); zaman aşımı büyütülmez.
- [ ] **Step 4: Commit**

```bash
git add satis/e2e-cross/demo.spec.ts
git commit -m "test(cross): demo anahtarı, rapor ayrımı ve anahtar öncesi siparişlerin sürekliliği" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: `DEPLOYMENT.md`, tam koşu ve `main`'e birleştirme

**Files:**
- Modify: `<kök>/DEPLOYMENT.md` ("Satış sitesi (`satis/`)" bölümü)

- [ ] **Step 1: Yeni ortam değişkeni var mı doğrula.** `git diff d4523bd..main -- web/src/lib/env.ts satis/src/lib/env.ts docker-compose.coolify.yaml docker-compose.yml satis/Dockerfile` (yol adları depoda doğrulanır). Yeni değişken yoksa yalnızca aşağıdaki iki not yazılır; varsa durulur ve ekleyen pakete not bırakılır (değişkenin belgesi sahibinindir).
- [ ] **Step 2: Belgeyi güncelle.** (a) "Satış sitesini açmak için" madde 3'teki "Bu fazda çekirdekte şema/migration değişikliği yoktur" cümlesi şu notla değiştirilir: satış sitesi yönetimi/numaralı sandalye/demo işi `0023_satis_sitesi` migration'ını getirir; `migrate` adımı kendiliğinden uygular, yeni ortam değişkeni yoktur, demo anahtarı Sistem Ayarları'ndadır (varsayılan kapalı). (b) "Bilinen sınırlar"a: `satis/public/sightline/diamond/` sahne görüşü fotoğrafları imaja girer; gerçek dosya sayısı ve toplam boyut `main`'de ölçülüp yazılır (`ls | wc -l`, `du -sh`; spec beklentisi 174 dosya, ~14 MB), yalnızca istenen dosya indirilir. Aynı paragraftaki "plan varsayılan olarak 2B'dir" cümlesi artık yanlışsa tek cümleyle düzeltilir (uygun cihazda 3B açılır, aksi halde 2B). "Doğrulama durumu (satış sitesi)"ne çapraz koşunun kapsadığı altı senaryo bir satırla eklenir. Tire olarak yalnızca kısa tire kullanılır (belgenin mevcut üslubu).
- [ ] **Step 3: Tam çapraz koşu (şerit).** `E2E_PORT=3612 SATIS_E2E_PORT=3726 E2E_DB_NAME=eventflow_e2e_ss_p6 npm run test:cross` → beklenen: `mobil` 14 passed (WebGL yoksa 13 passed + 1 skipped), `demo` 1 passed, 0 failed, 0 flaky. Koşu iki kez üst üste yeşil olmalı (tohum yalıtımı ve anahtarın `afterAll`'da kapanması kanıtı). `npm run typecheck && npm run lint` (`satis/`) yeşil.
- [ ] **Step 4: Commit**

```bash
git add DEPLOYMENT.md
git commit -m "docs(deploy): 0023 migration ve sahne görüşü varlık boyutu notu" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

- [ ] **Step 5: Birleştir.** `git rebase main` (çatışma çıkarsa sahiplik ihlali: dur) → `gh pr create` (gövde: senaryo listesi, bırakılan hata notları; son satır `🤖 Generated with [Claude Code](https://claude.com/claude-code)`) → `gh pr merge --merge` (yerel kapı yeşilse sorulmadan).
- [ ] **Step 6: `main`'de son doğrulama.** Ana depoda `git pull`, `satis/` içinde varsayılan portlarla `npm run test:cross` → Step 3'teki sayılarla yeşil. Kırmızıysa birleştirme geri alınmaz (yalnızca test/belge girdi); hata Task 2–4'teki ayrım kurallarıyla sahibine yazılır. Sahibinden Coolify dağıtım günlüğü istenir (bu PR uygulama kodunu değiştirmez; yalnızca iki servisin ayağa kalktığı teyit edilir).

---

## Entegratöre notlar

1. **Mevcut çapraz spec büyük olasılıkla kırık devralınır.** P0 koordinasyonu `test:cross`'u "Dalga 2 sonu ve P5 sonrası `main`'de bir kez" koşturur, ama `satis/e2e-cross/**` yalnızca P6'nındır; P3/P4 arayüzü değiştirdiğinde spec'i onaracak sahip yoktu. Onarım T1'e alındı. Dalga 2 sonunda bu koşu kırmızı çıktıysa nedeni budur.
2. **Demo anahtarı sitede ~30 sn gecikir.** Spec §5.4 "anında etkilidir (katalog önbelleği geçersiz kılınır)" der; çekirdek önbelleği P5'te temizlense bile `satis`'in 30 sn'lik liste/ayrıntı önbelleği (`read.ts`, dondurulmuş) durur. Testler 45 sn yoklar. Sahibi "anında" isterse ayrı iş gerekir (TTL kısaltma ya da çekirdekten sürüm damgası).
3. **Hız sınırı:** testler `x-real-ip` başlığıyla IP ayırır; bu, `satis`'in güvenilen başlığı körü körüne okuduğunu varsayar (üretimde Traefik yazar). Başlık okunmuyorsa T1 durur.
4. **Seçici borcu:** `// OKU:` notlu her satır P1–P5 bileşenleri okunarak doldurulur; erişilebilir adı olmayan denetim bulunursa sahibine erişilebilirlik hatası olarak yazılır, `data-testid` eklenmesi istenmez.
5. **Rapor iddiası** özet bölgesinin metin eşitliğine dayanır; rapor sayfası saat/"son güncelleme" damgası basıyorsa iddia damgasız alt bölgeye daraltılır (T4 Step 1).
6. **Kapsam dışı bırakılanlar:** "Demo verilerini sıfırla/sil", tekrar açınca verinin geri gelmesi, e-bilet e-postasındaki sandalye numarası (çapraz düzenekte SMTP yok), çevrimdışı check-in, sahne görüşü fotoğrafı (tohumda `sightlineSet` boş; demo etkinlikte fotoğrafın görünmesi P4/P5 kendi testlerindedir).
7. **Süre:** tam koşu iki `next dev` derlemesi + demo tohumlaması nedeniyle 6–10 dk sürebilir; `webServer.timeout` (300 sn / 120 sn) değiştirilmedi.

## Self-review notları

- **Kapsam eşlemesi:** senaryo 1 → T2 (içerik + görsel + vekil rotası); 2 → T3 `sandalye.spec.ts` (iki masa, aynı numaralar, `seats_unavailable`); 3 → T3 `masa-bazli.spec.ts`; 4 → T4 (rozet, süzgeç, eski sipariş bileti + check-in, rapor); 5 → T2 (kilit); 6 → T3 `iki-boyut.spec.ts`; tohum ekleri (`sale_mode`, site içeriği, görsel) → T1; `DEPLOYMENT.md` → T5; `main`'de yeşil + birleştirme → T5.
- **Kodda doğrulananlar:** `playwright.cross.config.ts` portları/DB adını ortamdan okuyor ve tek proje (`mobil`) tanımlıyor; `start-core.mjs` tohumu çekirdeğin `tsx`'iyle `cwd: web/` çalıştırıyor ve süreç ortamını geçiriyor; `seed-core.ts` `tests/helpers/{factories,seating,planning}.ts`'i dinamik yüklüyor ve `DB_PATTERN` ile korunuyor; `sales_hold` sınırı 6 / 10 dk, `sales_lookup_ip` 5 / 10 dk; `EVENTS_TTL_MS`/`DETAIL_TTL_MS` 30 sn, `AVAILABILITY_TTL_MS` 3 sn; `canOffer3d` `reducedMotion` açıkken yanlış döner; çekirdek girişi `POST /api/auth/sign-in/username` + köken başlığı; check-in konsolu `/check-in/<eventId>`; `saveImage` `sharp` ile WebP'ye çevirir (≤ 5 MB); `DEPLOYMENT.md` satır 210 ve 243 güncellenecek cümleleri taşıyor.
- **Doğrulanamayanlar (P1–P5 henüz yok):** tüm yönetim ekranı etiketleri, seçim paneli düğme adları, bilet kartındaki sandalye metni, gizli kümeye tutmanın hata kodu, rapor bölgesi adı. Hepsi `// OKU:` ile işaretli; kesin iddialar API yanıtlarına bağlandı.
- **Oran:** 5 görev, 15 test (3 onarılan + 12 yeni); adımlar test adı ve ana iddiayı taşır, gövde taşımaz.
