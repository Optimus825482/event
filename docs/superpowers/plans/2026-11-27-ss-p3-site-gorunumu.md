# Satış Sitesi P3: Site Görünümü (bilet1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `satis/` sitesine bilet1 prototipinin görünümünü vermek: yeni tema ve yerel yazı tipleri, üst menü ve alt bilgi, ana sayfa (karusel + "Gelecek Organizasyonlar"), `/etkinlikler`, `/takvim`, yeniden düzenlenmiş etkinlik sayfası (görseller, site içeriği, DEMO rozeti, kişi sayısı adımı), ödeme/bilet/"Biletim (PNR)" sayfalarının yeni görünümü, sabit içerik sayfaları ve görselleri kendi kökenimizden sunan vekil rota.

**Architecture:** Satın alma mantığı, güvenlik başlıkları ve çekirdek istemcisi yerinde kalır; P3 yalnızca sunum katmanını değiştirir. Renklerin tek kaynağı `src/lib/theme.ts`'tir: **mevcut 14 token adı korunur** (P4'ün `features/plan/**` bileşenleri aynı sınıfları kullanır), değerleri bilet1 paletine çekilir, iki ad eklenir. Sayfalar incedir: veriyi `getReader()`/`getCore()` ile okur, saf yardımcılarla biçimler, sunum bileşenlerine prop geçer; tarih/saat metni **yalnızca sunucuda** üretilir. İstemci JS'i üç küçük bileşenle sınırlıdır (menü, görsel yedeği, karusel); takvim ve kişi sayısı adımı JS'siz çalışır (bağlantı ve `GET` formu). Masa seçimi P0'da dondurulan `EventSales` ile çağrılır; `features/plan/**` içine (verilen iki dosya dışında) dokunulmaz. Görseller `GET /api/gorsel/[kind]/[file]` üzerinden gelir; görsel yoksa ya da 404 ise kart altın çizgili metin kartına düşer.

**Tech Stack:** Next.js 16.4.6 (App Router, `proxy.ts`), React 19.3.0, Tailwind CSS 4.3.3, Zod 4, Vitest 5 + Testing Library (jsdom), Playwright. Yeni bağımlılık **yok** (`package.json` dondurulmuş).

**Spec:** `docs/superpowers/specs/2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` §5.5, §6 ("P3 Site görünümü"). Koordinasyon ve dondurulmuş arayüzler: `docs/superpowers/plans/2026-11-27-ss-p0-temel.md` ("Koordinasyon: P1–P6"). Görünüm kaynağı (depo dışı, yalnızca okunur): `D:\PROJECTS\meritevent\` — `merit-bilet.html` (ana sayfa; `index.html` yalnızca yönlendirmedir), `yaklasan.html`, `takvim.html`, `etkinlik.html`, `biletim.html`, `kurumsal.html`, `sss.html`, `iade.html`, `assets/royal-demo/*.woff2`.

## Global Constraints

- **Yollar:** aksi yazılmadıkça `satis/` köküne göredir; komutlar `satis/` içinde çalışır. Önkoşul: P0 `main`'dedir (sözleşme alanları `coverImage`, `artistImage`, `isDemo`, `site`, `sale.mode`, bilet `seatNo`; `imageUrl`, `CoreClient.getImage`, `parsePartySize`, `EventSales`, `FAKE_IMAGES`, e2e tohumu `gala/bahar/kapali/masa`). Adı tutmayan bir şey bulunursa görev durur.
- **Sahiplik (P0 tablosu):** yalnızca şunlara dokunulur: `src/app/**` (`api/durum/**` hariç), `src/components/**`, `src/content/**`, `src/lib/{theme,format,time-zone,csp,security-headers,cn}.ts`, `src/proxy.ts`, `next.config.ts`, `public/fonts/**`, `src/features/ticket/**`, `src/features/checkout/*.tsx`, `src/features/plan/{event-card.tsx,sale-state.ts}`, `e2e/{smoke,etkinlik,odeme,bilet}.spec.ts` + yeni spec'ler, `tests/{lib,lint,app}/**`, `tests/features/{ticket,checkout}/**` (`hold-flow`, `pay-flow`, `token` hariç). **Dokunulmaz:** `src/features/plan/**` (iki dosya dışında), `src/lib/core/**`, `src/lib/image-url.ts`, `src/features/checkout/{actions,flows,schemas,result,token}.ts`, `tests/helpers/**`, `tests/core/**`, `tests/features/plan/**`, `e2e/support/**`, `e2e/global-setup.ts`, `e2e/{secim,plan-3d}.spec.ts`, `playwright.config.ts`, `package.json`, `scripts/**`, `web/**`.
- **Next.js:** `satis/AGENTS.md` geçerlidir. Sayfa, rota işleyicisi, `proxy.ts`, `next.config.ts`, metadata ya da `public/` kullanımı yazmadan önce `node_modules/next/dist/docs/01-app/` altındaki ilgili kılavuz okunur (özellikle `03-api-reference/03-file-conventions/{page,route,proxy,public-folder}.md`: `params` ve `searchParams` `Promise`'tir).
- **Renk ve tipografi:** bileşenlerde ham hex ve Tailwind varsayılan palet sınıfı yok (`tests/lint/colors.test.ts`). Metin taşıyan her yüzey opak token rengidir; **görselin üstüne metin yazılmaz** (başlık/altyazı görselin altındaki ya da yanındaki opak yüzeyde durur). Metin çiftleri ≥ 4,5:1; eşik tutmazsa test gevşetilmez, ton değişir. Sınıf birleştirme yalnızca `cn()`. Dokunma hedefi ≥ 44 px.
- **Görsel:** `<img>` adresi yalnızca `imageUrl(...)` çıktısıdır; `next/image`, dış köken ve çekirdek adresi kullanılmaz. Yazı tipi yalnızca `public/fonts/`'tan yüklenir; Google Fonts ya da başka köken yazılmaz.
- **Kişisel veri ve sır:** P0 kuralları aynen: `kisi` ve `ay` sorgu parametresi olabilir; PNR/e-posta/ad olamaz. `client.ts`/`env.ts` `"use client"` dosyalarına girmez (`tests/lint/server-only.test.ts`).
- **Korunan metinler:** `DEMO - gerçek ödeme alınmadı`, `Bu metin yer tutucudur…`, satış durumu etiketleri (`Satışta`, `Satış yakında`, `Satış sona erdi`, `Satış kapalı`), ödeme/bilet/arama formlarının etiket ve düğme adları değişmez. `/kvkk` ve `/mesafeli-satis` yer tutucu kalır; hukuki metin uydurulmaz.
- **Dil ve saat:** arayüz metni, test adı, yorum Türkçe; tanımlayıcılar İngilizce. Saat dilimi yalnızca `APP_TIME_ZONE` (`Asia/Famagusta`); `Europe/Istanbul` yazılmaz. Çoklu dil ve dil düğmesi yok.
- **Test politikası:** her görev yalnızca kendi hedefli testlerini koşar. Tam paket yalnızca Task 8'de. E2E komutları şeridin portlarıyla koşar (PowerShell): `$env:SATIS_E2E_PORT=3723; $env:SATIS_FAKE_CORE_PORT=3743; npx playwright test <dosya>`; aşağıda `E2E: <dosya>` diye kısaltılır.
- **Şerit:** `ss-p3`, dal `ss/p3-site-gorunumu`, worktree `D:/PROJELLER/event-wt/ss-p3`, `satis` dev `PORT=3703`, `SATIS_E2E_PORT=3723`, `SATIS_FAKE_CORE_PORT=3743`, veritabanı yok. `npm ci` yalnızca `satis/` içinde.
- **Git:** `git add -A`/`git add .` yok. `docs/**`, `.env*`, `.next*`, `e2e/.state/**`, `test-results/**`, `playwright-report/**` commit edilmez. Her commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- **TDD, DRY, YAGNI:** önce başarısız test. Arama kutusu, otel süzgeci, geri sayım, harita, video, sosyal medya bağlantıları yazılmaz (bkz. "Spec/P0 ile farklar").

## Tasarım değerleri (bilet1'den; tek kaynak bu tablo)

| Token (`COLORS` / `--color-*`) | Değer | bilet1 karşılığı |
| --- | --- | --- |
| `bg` | `#08090d` | `--bg` |
| `surface` | `#11131a` | `--bg-elev` |
| `surfaceRaised` | `#161923` | `--bg-card` |
| `footer` (yeni) | `#06070a` | alt bilgi zemini |
| `line` | `#24262c` | `--line-soft` (beyaz %8'in opak karşılığı) |
| `lineGold` (yeni) | `#352e16` | `--line` (altın %22'nin opak karşılığı) |
| `gold` / `goldBright` | `#d4af37` / `#f0d068` | `--gold` / `--gold-bright` |
| `ivory` / `muted` | `#f7f5f0` / `#a6aab8` | `--ink` / `--muted` |
| `onGold` | `#08090d` | altın düğme metni |
| `glass` | `#252013` | `--gold-dim` (altın %14'ün opak karşılığı; çerçeveli düğmenin üzerine gelme zemini) |
| `danger` / `success` | `#fda4af` / `#34d399` | durum renkleri |
| `disabledBg` / `disabledText` | `#24262c` / `#a6aab8` | — |

Hesaplanan en düşük metin kontrastı `disabledText/disabledBg` 6,53:1; `muted/surfaceRaised` 7,57:1; `gold/glass` 7,71:1 (hepsi ≥ 4,5).

- **Yazı tipleri:** gövde `"DM Sans"` (değişken ağırlık 100–1000), başlık `"Cormorant Garamond"` (yalnızca 500, normal + italik). Yığınlar: `--font-sans: "DM Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`; `--font-serif: "Cormorant Garamond", Georgia, "Times New Roman", serif`. Gövde `15px/1.6`. `h1,h2,h3`: serif, `font-weight: 500`, `font-synthesis-weight: none`, `line-height: 1.05`.
- **Ölçüler:** sayfa kabı en çok `1320px` (içerik sayfaları `960px`, etkinlik ayrıntısı `1180px`), yan boşluk `clamp(16px, 3.5vw, 36px)`; sayfa başlığı `clamp(34px, 5vw, 56px)`, karusel başlığı `clamp(32px, 6.2vw, 76px)`, bölüm başlığı `clamp(30px, 4vw, 44px)`, kart başlığı `26px`; kart yarıçapı `16px`, çerçeve `22px`, bilgi kutusu `14px`, alan `12px`, düğme `999px`; kart ızgarası `repeat(auto-fill, minmax(min(100%, 290px), 1fr))` aralık `20px`; üst menü yapışkan, iç boşluk `14px clamp(16px, 4vw, 44px)`, alt çizgi `line`, menü bağlantısı `13.5px/500` `muted` → üzerine gelince/`aria-current` `ivory`, dar ekran eşiği `860px`.
- **"Eyebrow":** `11.5px`, `700`, büyük harf, harf aralığı `.24em`, `gold`, önünde `28px × 1px` altın çizgi.
- **Düğme:** `gold` = `bg-gold text-on-gold`, üzerine gelince `bg-gold-bright`; `glass` = `border-line-gold text-ivory`, üzerine gelince `border-gold bg-glass`; `ghost` = `text-gold`, üzerine gelince `bg-glass`. Hepsi `rounded-full`, `font-bold`, `min-h-11`.
- **Odak:** `:focus-visible { outline: 2px solid var(--color-gold-bright); outline-offset: 2px }`.

## Kararlar

1. **Palet:** bilet1'de iki palet var (`tickets.css` sıcak kahve `#100e0c`/`#e8bf83`; sayfalar lacivert-siyah `#08090d`/`#d4af37`). Görev listesindeki sayfaların paleti alındı; yanlışsa yalnızca yukarıdaki tablo ve `globals.css` değişir.
2. **Yazı tipi:** bilet1 sayfaları Google'dan Plus Jakarta Sans ve Cormorant 500/600/700 yükler; depoya konabilecek yerel dosyalar DM Sans (değişken) ve Cormorant 500'dür (P0 varlık tablosu). Gövde DM Sans, başlıklar 500 ağırlık.
3. **Kişi sayısı adımı:** etkinlik sayfasındaki `#bilet-al` bölümü JS'siz bir `GET` formudur (1…`min(12, maxSeatsPerOrder)` radyo düğmesi, varsayılan `DEFAULT_PARTY_SIZE`), `/etkinlik/<id>?kisi=<n>#masa-secimi`'ye gider. Kartlardaki ve karuseldeki "Bilet Al" `/etkinlik/<id>#bilet-al`'a, üst menüdeki "Bilet Al" `/etkinlikler`'e gider (bilet1'deki modal yerine; JS gerektirmez). Sayfa, doluluk okunabildiği sürece `kisi` olsa da olmasa da `<section id="masa-secimi">` içinde `EventSales` çizer (P0'ın izin verdiği "gizleme" kullanılmaz; P4 bileşeni `kisi` yokken kendi sorusunu sorabilir).
4. **Karusel:** en yakın `HERO_SLIDE_COUNT = 4` etkinlik; 7 sn'de bir kendiliğinden ilerler, yalnızca `prefers-reduced-motion: no-preference` iken; üzerine gelince/odaklanınca durur, "Duraklat" düğmesi vardır. JS'siz ilk slayt görünür.
5. **Takvim:** bilet1'in "takvim"i süzgeçli afiş ızgarasıdır; spec ay görünümü ister. Ay, `?ay=YYYY-AA` ile seçilir (bağlantı; JS yok). ≥ 640 px'te 7 sütunlu tablo, altında gün gün ajanda listesi.
6. **P3 spec'leri seçim arayüzüne dayanmaz:** dondurulmuş `e2e/support/checkout.ts` `startCheckout`'u P4'ün yeniden yazacağı seçim paneline ("Seçiminiz", "Adedi artır", "Devam et") bağlıdır. `odeme`/`bilet` spec'leri siparişi sahte çekirdeğin `holdAs` denetim çağrısıyla açar; böylece P3 ve P4 birbirini kırmadan birleşir.
7. **Sabit metinler:** `/hakkimizda`, `/sss`, `/iade` bilet1 metinlerinden alınır; yeni satış modeline uymayan cümleler değiştirilir (Task 7). `/iade` görünür "taslak" uyarısı taşır; bilet1'deki KVKK maddesi alınmaz (`/kvkk`'ya bağlantı verilir).
8. **Marka:** logo dosyası kopyalanmaz (P0 varlık tablosunda yok); üst menüde metin işareti "Merit Entertainment" kullanılır.

## Review Focus

1. **Görsel rotasında yol enjeksiyonu ve sızıntı:** yalnızca `<event|artist>/<uuid>.webp` çekirdeğe gider; hata gövdesiz 404 + `no-store`; yanıtta sır/çekirdek adresi yok. (Task 2 testi)
2. **Kırık görsel boş kutu bırakır:** yol `null`, rota 404 ya da görsel hidrasyondan **önce** hata vermişse (`onError` kaçar) kart metin kartına düşmeli. (Task 3 `event-image` testleri, Task 4 e2e)
3. **Tema değişimi P4'ü ya da kontrastı kırar:** mevcut 14 token adı silinirse/yeniden adlandırılırsa `features/plan/**` sınıfları boşa düşer; yeni çift 4,5:1'in altında kalabilir. (Task 1 tema testi)
4. **`kisi` sözleşmesi:** geçersiz/aşırı değer sayfayı bozmamalı, form JS'siz `?kisi=<n>#masa-secimi` üretmeli, seçenekler `maxSeatsPerOrder`'ı aşmamalı, kapsayıcı `id="masa-secimi"` her zaman bulunmalı. (Task 5 testleri)
5. **Saat dilimi ve hidrasyon:** gece yarısına yakın etkinlik takvimde yanlış güne düşer; tarih metni istemcide üretilirse sunucu/istemci farkı hidrasyon hatası verir. (Task 1 `dateKeyOf` testi, Task 4 ay ızgarası testi; istemci bileşenleri hazır metin alır)

---

## Yürütme sırası ve dosya sahipliği (P3 içi)

```
T1 ∥ T2  →  T3 ∥ T7  →  T4 ∥ T5 ∥ T6  →  T8
```

Aynı satırdaki görevler ayrık dosya kümelerine sahiptir ve alt şeritlerde eşzamanlı koşabilir (alt şerit adı `ss-p3-<harf>`, portları entegratör `3800–3899` aralığından verir). Tek şeritte sıra: T1, T2, T3, T7, T4, T5, T6, T8.

| Görev | Dosyalar (`satis/` altında) |
| --- | --- |
| T1 | `src/lib/{theme,time-zone}.ts`, `src/app/globals.css`, `public/fonts/**`, `src/proxy.ts`, `next.config.ts`, `src/components/ui/{button,notice}.tsx`, `src/components/ui/form-field.ts`, `tests/lib/{theme,time-zone,csp}.test.ts`, `tests/app/proxy.test.ts`, yeni `tests/lint/fonts.test.ts`, `e2e/smoke.spec.ts` (yalnızca renk testi) |
| T2 | yeni `src/app/api/gorsel/[kind]/[file]/route.ts`, yeni `tests/app/gorsel-route.test.ts` |
| T3 | yeni `src/content/site.ts`, `src/components/{site-header,site-footer}.tsx`, yeni `src/components/{site-nav,event-image,poster-fallback}.tsx`, `src/app/layout.tsx`, `src/features/plan/event-card.tsx`, yeni `src/app/_lib/load-events.ts`, `src/app/page.tsx` (yalnızca `loadEvents` içe aktarımı), yeni `e2e/sayfa-yardimcilari.ts`, yeni `tests/app/{site-nav,event-image,event-card}.test.tsx`, `e2e/smoke.spec.ts` |
| T4 | `src/app/page.tsx`, yeni `src/app/{etkinlikler,takvim}/page.tsx`, yeni `src/components/home/{slides.ts,hero-carousel.tsx}`, yeni `src/components/calendar/{month.ts,month-view.tsx}`, yeni `tests/app/{slides,month}.test.ts`, yeni `e2e/liste.spec.ts` |
| T5 | `src/app/etkinlik/[eventId]/{page,not-found}.tsx`, yeni `src/components/event/{facts.ts,event-facts.tsx,party-picker.tsx}`, yeni `tests/app/{event-facts.test.ts,party-picker.test.tsx}`, `e2e/etkinlik.spec.ts` |
| T6 | `src/app/{odeme,bilet}/[orderToken]/page.tsx`, `src/app/biletimi-bul/page.tsx`, `src/features/checkout/{payment-form,order-summary,expired-view,countdown-timer}.tsx`, `src/features/ticket/{ticket-card,lookup-form}.tsx`, yeni `src/components/checkout-steps.tsx`, yeni `tests/features/ticket/ticket-card.test.tsx`, `e2e/{odeme,bilet}.spec.ts` |
| T7 | `src/content/legal.ts`, yeni `src/content/{about,faq,refund}.ts`, yeni `src/components/content-page.tsx`, yeni `src/app/{hakkimizda,sss,iade}/page.tsx`, `src/app/{kvkk,mesafeli-satis}/page.tsx`, yeni `tests/app/content.test.ts`, yeni `e2e/sabit-sayfalar.spec.ts` |
| T8 | yalnızca kapılar ve birleştirme |

---

### Task 1: Tema, yerel yazı tipleri, saat yardımcıları

**Files:**
- Create: `public/fonts/{cormorant-garamond-latin-500-normal,cormorant-garamond-latin-ext-500-normal,cormorant-garamond-latin-500-italic,cormorant-garamond-latin-ext-500-italic,dm-sans-latin-wght-normal,dm-sans-latin-ext-wght-normal}.woff2`, `public/fonts/{cormorant-license,dm-sans-license}.txt` (kaynak: `D:\PROJECTS\meritevent\assets\royal-demo\`; adlar değişmez), `tests/lint/fonts.test.ts`
- Modify: `src/lib/theme.ts`, `src/lib/time-zone.ts`, `src/app/globals.css`, `src/proxy.ts`, `next.config.ts`, `src/components/ui/{button,notice}.tsx`, `src/components/ui/form-field.ts`, `e2e/smoke.spec.ts`
- Test: `tests/lib/{theme,time-zone,csp}.test.ts`, `tests/app/proxy.test.ts`, `tests/lint/fonts.test.ts`

**Interfaces:**
- Consumes: mevcut `COLORS`, `TEXT_PAIRS`, `contrastRatio`, `APP_TIME_ZONE`, `formatEventWhen`, `buildCsp`, `buttonClass`.
- Produces:
  - `src/lib/theme.ts`: `COLORS` "Tasarım değerleri" tablosundaki 16 anahtar (mevcut 14 ad + `footer`, `lineGold`); `TEXT_PAIRS`'e eklenenler: `ivory/footer`, `muted/surfaceRaised`, `muted/footer`, `goldBright/bg`, `goldBright/surface`, `goldBright/surfaceRaised`, `goldBright/footer`, `danger/bg`, `success/bg`. `contrastRatio` ve `ColorName` imzası aynı.
  - `src/app/globals.css`: 6 `@font-face` (`font-family: "DM Sans"` `font-weight: 100 1000`; `"Cormorant Garamond"` `500` normal ve italik; `font-display: swap`; `-latin-ext-` dosyalarında `unicode-range: U+0100-02FF, U+1E00-1EFF`; `src: url("/fonts/<ad>.woff2") format("woff2")`); `@theme` içinde 16 `--color-*`, `--font-sans`, `--font-serif`; yardımcı sınıflar `.eyebrow`, `.page-gutter` (`padding-inline: clamp(16px, 3.5vw, 36px)`), `.hero-glow` (`radial-gradient(900px 500px at 75% 25%, color-mix(in srgb, var(--color-gold) 16%, transparent), transparent 65%)`), `.card-grid`; `html { color-scheme: dark; scroll-padding-top: 88px }`; odak kuralı; `@media (prefers-reduced-motion: reduce)` içinde tüm `animation`/`transition` süreleri `0.01ms` ve `scroll-behavior: auto`; `@media print` içinde `.no-print { display: none !important }`.
  - `src/lib/time-zone.ts` (ekler; hepsi `APP_TIME_ZONE` ile): `dateKeyOf(iso: string): string` (`"2027-01-15"`); `formatEventDate(iso: string): string` (`"15 Ocak 2027 Cuma"`); `formatEventTime(iso: string): string` (`"20:00"`); `formatMonthTitle(year: number, month: number): string` (`"Ocak 2027"`; `month` 1–12); `todayKey(now?: Date): string`.
  - `src/proxy.ts`: `config.matcher = ["/((?!api/|_next/static|_next/image|fonts/|favicon\\.ico$).*)"]` (dosya sonundaki "public varlığı yok" yorumu güncellenir). `next.config.ts`: `{ source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] }`.
  - `components/ui/button.tsx`: `ButtonVariant`, `buttonClass`, `Button`, `ButtonLink` imzaları **aynı**; yalnızca sınıflar "Düğme" satırına göre. `notice.tsx`: tonlar aynı; `rounded-[14px]`, `demo` tonu `border-gold`. `form-field.ts`: `inputClass` alan yarıçapı `12px`.
  - `src/lib/csp.ts` değişmez (`font-src 'self' data:` ve `img-src 'self' data:` yeterli).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/lib/theme.test.ts (güncelle; mevcut testler kalır)
const KEPT = ["bg","surface","surfaceRaised","line","gold","goldBright","ivory","muted","onGold","glass","danger","success","disabledBg","disabledText"];
it("mevcut token adları korunur (P4 bileşenleri bu sınıfları kullanır)", () => expect(Object.keys(COLORS)).toEqual(expect.arrayContaining(KEPT)));
it("palet bilet1 değerleridir", () => expect(COLORS).toMatchObject({ bg: "#08090d", surface: "#11131a", surfaceRaised: "#161923", footer: "#06070a",
  line: "#24262c", lineGold: "#352e16", gold: "#d4af37", goldBright: "#f0d068", ivory: "#f7f5f0", muted: "#a6aab8", onGold: "#08090d", glass: "#252013" }));
it("alt bilgi ve parlak altın çiftleri denetim listesindedir", () => {
  const has = (fg: string, bg: string) => TEXT_PAIRS.some((p) => p.fg === fg && p.bg === bg);
  expect([has("muted", "footer"), has("goldBright", "bg"), has("muted", "surfaceRaised"), has("ivory", "footer")]).toEqual([true, true, true, true]);
});
it("odak halkası zeminlerden en az 3:1 ayrışır", () => { for (const bg of ["bg", "surface", "surfaceRaised", "footer"] as const)
  expect(contrastRatio(COLORS.goldBright, COLORS[bg])).toBeGreaterThanOrEqual(3); });
// "$fg / $bg metin kontrastı en az 4.5:1" ve "globals.css her token'ı aynı değerle tanımlar" testleri aynen kalır ve yeni adları da kapsar.

// tests/lib/time-zone.test.ts (ekle)
it("gün anahtarı Kıbrıs saatine göredir: UTC 22:30 ertesi güne düşer", () => expect(dateKeyOf("2027-01-15T22:30:00.000Z")).toBe("2027-01-16"));
it("yaz saatinde UTC 20:59 aynı gün, 21:00 ertesi gün", () => { expect(dateKeyOf("2027-07-10T20:59:00Z")).toBe("2027-07-10"); expect(dateKeyOf("2027-07-10T21:00:00Z")).toBe("2027-07-11"); });
it("tarih ve saat ayrı biçimlenir", () => { expect(formatEventDate("2027-01-15T18:00:00.000Z")).toBe("15 Ocak 2027 Cuma"); expect(formatEventTime("2027-01-15T18:00:00.000Z")).toBe("20:00"); });
it("ay başlığı", () => expect(formatMonthTitle(2027, 1)).toBe("Ocak 2027"));
it("bugünün anahtarı verilen ana göre hesaplanır", () => expect(todayKey(new Date("2026-12-31T22:30:00Z"))).toBe("2027-01-01"));

// tests/lint/fonts.test.ts
const FONTS = ["cormorant-garamond-latin-500-normal", "cormorant-garamond-latin-ext-500-normal", "cormorant-garamond-latin-500-italic",
  "cormorant-garamond-latin-ext-500-italic", "dm-sans-latin-wght-normal", "dm-sans-latin-ext-wght-normal"];
it("yazı tipi dosyaları ve lisans metinleri depodadır", () => { for (const f of [...FONTS.map((n) => `${n}.woff2`), "cormorant-license.txt", "dm-sans-license.txt"])
  expect(existsSync(resolve(PUBLIC, "fonts", f))).toBe(true); });
it("lisans metinleri SIL OFL'dir", () => { for (const f of ["cormorant-license.txt", "dm-sans-license.txt"])
  expect(readFileSync(resolve(PUBLIC, "fonts", f), "utf8")).toContain("SIL OPEN FONT LICENSE"); });
it("globals.css yalnızca depodaki yerel yazı tiplerini yükler", () => {
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]!.replace(/["']/g, ""));
  expect(urls.sort()).toEqual(FONTS.map((n) => `/fonts/${n}.woff2`).sort());
});
it("kaynakta dış yazı tipi kökeni geçmez", /* src/** içindeki .ts/.tsx/.css dosyalarında "fonts.googleapis.com" ve "fonts.gstatic.com" yok */);
it("gövde ve başlık yığınları yerel aileyle başlar", () => { expect(css).toMatch(/--font-sans:\s*"DM Sans"/); expect(css).toMatch(/--font-serif:\s*"Cormorant Garamond"/); });
it("hareket azaltma ve yazdırma kuralları vardır", () => { expect(css).toContain("prefers-reduced-motion: reduce"); expect(css).toContain("@media print"); });

// tests/lib/csp.test.ts (ekle)
it("yazı tipi ve görsel yalnızca kendi kökenimizden; politika dış köken içermez", () => {
  const csp = buildCsp({ nonce: "N", production: true });
  expect(csp).toContain("font-src 'self' data:"); expect(csp).not.toMatch(/https?:\/\//);
});

// tests/app/proxy.test.ts (ekle)
it("yazı tipi dosyaları proxy'den geçmez", () => expect(matches("/fonts/dm-sans-latin-wght-normal.woff2")).toBe(false));
it.each(["/etkinlikler", "/takvim", "/hakkimizda"])("%s proxy'den geçer", (p) => expect(matches(p)).toBe(true));
it("/fonts/:path* uzun ömürlü önbellek başlığı taşır", async () => {
  const rule = (await nextConfig.headers!()).find((r) => r.source === "/fonts/:path*");
  expect(rule?.headers).toContainEqual({ key: "Cache-Control", value: "public, max-age=2592000" });
});
```

- [ ] **Step 2:** `npx vitest run tests/lib/theme.test.ts tests/lib/time-zone.test.ts tests/lib/csp.test.ts tests/lint/fonts.test.ts tests/app/proxy.test.ts` → yeni testler FAIL (CSP testi zaten geçebilir; beklenen).
- [ ] **Step 3:** Yazı tipi ve lisans dosyalarını kopyala. `theme.ts`, `globals.css`, `time-zone.ts`, `proxy.ts`, `next.config.ts`, `ui/*` değişikliklerini Interfaces'e göre yap. `theme.test.ts`'teki "altın vurgu prototipteki tondur" testi aynen geçer (`#d4af37`). `e2e/smoke.spec.ts`'te "altın düğmenin metni okunur" beklentisini `["rgb(8, 9, 13)", "rgb(212, 175, 55)"]` yap.
- [ ] **Step 4:** Aynı vitest komutu + `npx vitest run tests/lint/colors.test.ts` → PASS. `npm run typecheck`. Elle doğrula (dev sunucusu, `PORT=3703`): `GET /fonts/dm-sans-latin-wght-normal.woff2` 200 döner ve tarayıcı konsolunda `document.fonts.check('16px "DM Sans"')` `true`'dur; `url("/fonts/…")` derlemede çözülmüyorsa `public-folder.md` kılavuzuna göre düzelt (dosyaları `src/` altına taşıma; sahiplik `public/fonts/`'tur).
- [ ] **Step 5:** Commit: `git add public/fonts src/lib/theme.ts src/lib/time-zone.ts src/app/globals.css src/proxy.ts next.config.ts src/components/ui tests/lib/theme.test.ts tests/lib/time-zone.test.ts tests/lib/csp.test.ts tests/app/proxy.test.ts tests/lint/fonts.test.ts e2e/smoke.spec.ts` — mesaj `feat(satis): bilet1 paleti, yerel yazı tipleri ve saat yardımcıları` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

Not: bu commit'ten Task 3'e kadar `e2e/smoke.spec.ts`'in kart ve başlık testleri eski görünüme göre yeşil kalır; Task 3 günceller.

---

### Task 2: Görsel vekil rotası `GET /api/gorsel/[kind]/[file]`

**Files:**
- Create: `src/app/api/gorsel/[kind]/[file]/route.ts`
- Test: `tests/app/gorsel-route.test.ts`

**Interfaces:**
- Consumes (P0, dondurulmuş): `getCore(): CoreClient`; `CoreClient.getImage(path: string): Promise<{ body: ArrayBuffer; contentType: "image/webp" }>` (desene uymayan yolda çekirdeğe gitmeden `CoreError("event_not_found", 404)`); `CoreError`; testte `createCoreClient`, `createFakeCore`, `FAKE_IMAGES`, `fake.requests`.
- Produces: `export const dynamic = "force-dynamic"`; `export async function GET(request: Request, ctx: { params: Promise<{ kind: string; file: string }> }): Promise<Response>` — `getCore().getImage(`${kind}/${file}`)`; başarı `200`, `Content-Type: image/webp`, `Cache-Control: public, max-age=300`, `X-Content-Type-Options: nosniff`, gövde baytlar; `CoreError` (her kod) → `404`, gövdesiz, `Cache-Control: no-store`; başka hata yeniden fırlatılır. Yanıtta sır, çekirdek adresi ya da hata metni geçmez. Proxy bu yolu zaten dışlar (`api/`).

- [ ] **Step 1: Başarısız testi yaz**

```ts
// tests/app/gorsel-route.test.ts (kalıp: tests/app/durum-route.test.ts; gerçek istemci + sahte çekirdek)
let client: CoreClient; let fake: FakeCore;
vi.mock("@/lib/core/client", async (orig) => ({ ...(await orig<typeof import("@/lib/core/client")>()), getCore: () => client }));
import { GET } from "@/app/api/gorsel/[kind]/[file]/route";
const call = (kind: string, file: string) =>
  GET(new Request(`http://satis.test/api/gorsel/${kind}/${file}`), { params: Promise.resolve({ kind, file }) });
const [coverKind, coverFile] = FAKE_IMAGES.cover.split("/") as [string, string];
beforeEach(() => {
  fake = createFakeCore();
  client = createCoreClient({ baseUrl: "http://core.test", secret: fake.secret, fetch: (i, init) => fake.handle(new Request(i, init)) });
  fake.addEvent({ coverImage: FAKE_IMAGES.cover });
});

it("tohumlanmış görseli önbellek başlıklarıyla verir", async () => {
  const res = await call(coverKind, coverFile);
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/webp");
  expect(res.headers.get("cache-control")).toBe("public, max-age=300");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
});
it.each([["logo", "00000000-0000-4000-8000-0000000000c1.webp"], ["event", "..%2Fx.webp"], ["event", "a.webp"],
  ["event", "00000000-0000-4000-8000-0000000000c1.png"], ["event", ""]])("geçersiz yol %s/%s çekirdeğe gitmeden 404", async (kind, file) => {
  const before = fake.requests.length;
  const res = await call(kind, file);
  expect(res.status).toBe(404); expect(await res.text()).toBe(""); expect(res.headers.get("cache-control")).toBe("no-store");
  expect(fake.requests.length).toBe(before);
});
it("çekirdekte olmayan görsel 404 ve no-store", async () => {
  const res = await call("artist", "00000000-0000-4000-8000-00000000dead.webp");
  expect([res.status, await res.text(), res.headers.get("cache-control")]).toEqual([404, "", "no-store"]);
});
it("çekirdeğe ulaşılamazsa 404 döner (kart metne düşer), 5xx değil", async () => {
  client = createCoreClient({ baseUrl: "http://core.test", secret: fake.secret, fetch: () => Promise.reject(new TypeError("ağ yok")) });
  expect((await call(coverKind, coverFile)).status).toBe(404);
});
it("hiçbir yanıt sırrı ya da çekirdek adresini taşımaz", async () => {
  for (const res of [await call(coverKind, coverFile), await call("event", "a.webp")]) {
    const dump = JSON.stringify([...res.headers]) + new TextDecoder().decode(await res.arrayBuffer());
    expect(dump).not.toContain(fake.secret); expect(dump).not.toContain("core.test");
  }
});
```

- [ ] **Step 2:** `npx vitest run tests/app/gorsel-route.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `route.md` kılavuzunu oku; rotayı Interfaces'e göre yaz (kalıp: `src/app/api/durum/[eventId]/route.ts`).
- [ ] **Step 4:** Aynı komut + `npx vitest run tests/lint/server-only.test.ts` → PASS.
- [ ] **Step 5:** Commit: `git add "src/app/api/gorsel/[kind]/[file]/route.ts" tests/app/gorsel-route.test.ts` — mesaj `feat(satis): görsel vekil rotası /api/gorsel` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 3: Site kabuğu — üst menü, alt bilgi, görsel yedeği, etkinlik kartı

**Files:**
- Create: `src/content/site.ts`, `src/components/{site-nav,event-image,poster-fallback}.tsx`, `src/app/_lib/load-events.ts`, `e2e/sayfa-yardimcilari.ts`, `tests/app/{site-nav,event-image,event-card}.test.tsx`
- Modify: `src/components/{site-header,site-footer}.tsx`, `src/app/layout.tsx`, `src/features/plan/event-card.tsx`, `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: Task 1 token'ları ve `formatEventDate`/`formatEventTime`; P0 `imageUrl`, `EventCard` türü (`coverImage`, `artistImage`, `isDemo`); `saleStateLabel`, `formatMoney`, `ButtonLink`; e2e'de `holdAs`, `fakeState` (içe aktarılır, değiştirilmez).
- Produces:
  - `src/content/site.ts`: `SITE_NAME = "Merit Entertainment"`; `SITE_TAGLINE = "Konser & Gala Biletleri"`; `NAV_ITEMS = [{ href: "/", label: "Ana Sayfa" }, { href: "/etkinlikler", label: "Yaklaşan Etkinlikler" }, { href: "/takvim", label: "Takvim" }, { href: "/biletimi-bul", label: "Biletim (PNR)" }, { href: "/hakkimizda", label: "Hakkımızda" }] as const`; `NAV_CTA = { href: "/etkinlikler", label: "Bilet Al" } as const`; `FOOTER_DESCRIPTION = "Kuzey Kıbrıs'ın en prestijli gala salonlarında dünya standartlarında sahne prodüksiyonları ve unutulmaz konser geceleri."`; `FOOTER_EXPLORE` (= `NAV_ITEMS` + `{ "/sss", "Sık Sorulan Sorular" }`, `{ "/iade", "İade Koşulları" }`); `FOOTER_LEGAL = [{ href: "/kvkk", label: "KVKK" }, { href: "/mesafeli-satis", label: "Mesafeli Satış" }]`; `CONTACT = { venue: "Merit Royal Diamond Hotel & Spa", address: "Alsancak, Girne / KKTC", phone: "+90 392 650 40 00", phoneHref: "tel:+903926504000", email: "entertainment@merithotels.com" } as const`; `COPYRIGHT = "© 2026 Merit Entertainment. Tüm hakları saklıdır."`; `isCurrentPath(pathname: string, href: string): boolean` (`"/"` yalnızca tam eşleşme; diğerleri tam eşleşme ya da `href + "/"` öneki).
  - `src/components/site-nav.tsx` (`"use client"`): `SiteNav(): React.JSX.Element` — `usePathname()` ile `aria-current="page"`; ≥ 860 px'te yatay liste (`data-nav="desktop"`), altında `<details data-nav="mobile">` + `<summary>Menü</summary>` (yol değişince ve `Escape` ile kapanır); her iki listede `NAV_ITEMS` sırası + `NAV_CTA` (altın düğme). Kapsayıcı `<nav aria-label="Ana menü">`.
  - `site-header.tsx`: yapışkan `header`, solda `Link href="/"` metin işareti (`SITE_NAME`, `13.5px/700`, büyük harf, `.2em`, `gold-bright`), sağda `SiteNav`; `no-print`. `site-footer.tsx`: zemin `footer`, üst çizgi `line-gold`; dört sütun (≤ 860 px iki, ≤ 520 px tek): marka + `FOOTER_DESCRIPTION`; `<nav aria-label="Keşfet">`; "İletişim" (`CONTACT`; telefon `tel:`, e-posta `mailto:` bağlantısı); `<nav aria-label="Hukuki">`; altta `COPYRIGHT`; sütun başlıkları `h2` (`12px`, büyük harf, `.18em`, `gold-bright`, sans); `no-print`.
  - `layout.tsx`: `metadata.title = { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s | ${SITE_NAME}` }`; `body` içinde ilk öğe `<a href="#icerik" class="sr-only focus:not-sr-only …">İçeriğe geç</a>`, sonra `SiteHeader`, `<div id="icerik" tabIndex={-1}>{children}</div>`, `SiteFooter`. `await headers()` satırı kalır.
  - `src/components/poster-fallback.tsx`: `PosterFallback({ title, subtitle, className }: { title: string; subtitle?: string | null; className?: string }): React.JSX.Element` — kök `data-variant="text"`, zemin `surface-raised`, üstte ve altta `1px` altın çizgi, ortada serif `title`, altında `subtitle` (`gold-bright`); boş kutu yoktur.
  - `src/components/event-image.tsx` (`"use client"`): `EventImage({ src, alt, fallback, className, priority }: { src: string | null; alt: string; fallback: React.ReactNode; className?: string; priority?: boolean }): React.JSX.Element` — `src === null` → `fallback`; değilse `<img>` (`loading` `priority ? "eager" : "lazy"`, `decoding="async"`, `fetchPriority` `priority ? "high" : undefined`); `onError` **ve** ilk etkide `img.complete && img.naturalWidth === 0` denetimi `fallback`'e geçirir.
  - `src/features/plan/event-card.tsx`: `EventCard({ event, headingLevel }: { event: EventCardData; headingLevel?: 2 | 3 }): React.JSX.Element` (varsayılan `2`). `article`; üstte `EventImage` (`src = imageUrl(event.coverImage ?? event.artistImage)`, `alt = event.artistName ?? event.name`, oran `4/3`, `fallback = <PosterFallback title={event.artistName ?? event.name} subtitle={formatEventDate(event.startsAt)} />`); gövdede `"<formatEventDate> · <formatEventTime>"` (`gold-bright`), başlık `event.name`, `event.artistName` (varsa), `Başlangıç: <formatMoney> ` (fiyat varsa; biçim `Başlangıç: 1.500,00 ₺`), `isDemo` ise `DEMO` rozeti (`border-gold text-gold`), satış açık değilse `saleStateLabel` rozeti; altta `Detaylar` (`glass`, `/etkinlik/<id>`) ve yalnızca `saleState === "open"` iken `Bilet Al` (`gold`, `/etkinlik/<id>#bilet-al`).
  - `src/app/_lib/load-events.ts`: `loadEvents(): Promise<{ events: EventCardData[] } | { error: string }>` (mevcut `page.tsx`'teki `load`'un taşınmış hâli; `startsAt`'e göre artan sıralar).
  - `e2e/sayfa-yardimcilari.ts`: `expectHeadingOrder(page: Page): Promise<void>` (tam bir `h1`; hiçbir başlık bir öncekinden birden fazla düzey atlamaz); `openCheckout(page: Page, label: string, options?: { quantity?: number; event?: EventDetail }): Promise<string>` (`holdAs(event.id, tableId(event, label), quantity)` → `page.goto(`/odeme/${orderToken}`)`, belirteci döner; varsayılan etkinlik `gala`, adet `1`).

- [ ] **Step 1: Başarısız testleri yaz**

```tsx
// tests/app/site-nav.test.tsx (// @vitest-environment jsdom; vi.mock("next/navigation", () => ({ usePathname: () => path })))
it("menü öğeleri sabit sırada ve sonda Bilet Al", () => {
  path = "/"; render(<SiteNav />);
  const links = within(document.querySelector('[data-nav="desktop"]') as HTMLElement).getAllByRole("link");
  expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Ana Sayfa", "/"], ["Yaklaşan Etkinlikler", "/etkinlikler"],
    ["Takvim", "/takvim"], ["Biletim (PNR)", "/biletimi-bul"], ["Hakkımızda", "/hakkimizda"], ["Bilet Al", "/etkinlikler"]]);
});
it("yalnızca bulunulan sayfa aria-current taşır", () => {
  path = "/takvim"; render(<SiteNav />);
  const desktop = within(document.querySelector('[data-nav="desktop"]') as HTMLElement);
  expect(desktop.getByRole("link", { name: "Takvim" })).toHaveAttribute("aria-current", "page");
  expect(desktop.getByRole("link", { name: "Ana Sayfa" })).not.toHaveAttribute("aria-current");
});
it("mobil menü yol değişince kapanır", /* details.open = true; path = "/sss"; rerender → details.open false */);
it.each([["/", "/", true], ["/takvim", "/", false], ["/takvim", "/takvim", true], ["/etkinlikler/x", "/etkinlikler", true], ["/etkinlik/x", "/etkinlikler", false]])(
  "isCurrentPath(%s, %s) = %s", (p, h, out) => expect(isCurrentPath(p, h)).toBe(out));

// tests/app/event-image.test.tsx (jsdom)
const fb = <span data-testid="fb">metin</span>;
it("yol yoksa yalnızca yedek çizilir", () => { render(<EventImage src={null} alt="x" fallback={fb} />);
  expect(screen.getByTestId("fb")).toBeInTheDocument(); expect(screen.queryByRole("img")).toBeNull(); });
it("yol varsa görsel tembel yüklenir", () => { render(<EventImage src="/api/gorsel/event/a.webp" alt="Sanatçı" fallback={fb} />);
  expect(screen.getByRole("img", { name: "Sanatçı" })).toHaveAttribute("loading", "lazy"); expect(screen.queryByTestId("fb")).toBeNull(); });
it("öncelikli görsel hemen yüklenir", /* priority → loading "eager" */);
it("görsel yüklenemezse yedeğe düşer", () => { render(<EventImage src="/api/gorsel/event/a.webp" alt="x" fallback={fb} />);
  fireEvent.error(screen.getByRole("img")); expect(screen.getByTestId("fb")).toBeInTheDocument(); expect(screen.queryByRole("img")).toBeNull(); });
it("hidrasyondan önce kırılmış görsel de yedeğe düşer", /* HTMLImageElement.prototype.complete → true, naturalWidth → 0 (vi.spyOn getter);
  render → findByTestId("fb") görünür, img yok */);

// tests/app/event-card.test.tsx (jsdom)
const base: EventCardData = { id: "e1", name: "Yılbaşı Galası", startsAt: "2027-01-15T18:00:00.000Z", endsAt: null, artistName: "Demo Sanatçı", eventType: null,
  currency: "TRY", minPrice: "1500.00", saleState: "open", coverImage: FAKE_IMAGES.cover, artistImage: null, isDemo: false };
it("kapak görseli vekil rotadan gelir", () => { render(<EventCard event={base} />);
  expect(screen.getByRole("img", { name: "Demo Sanatçı" })).toHaveAttribute("src", `/api/gorsel/${FAKE_IMAGES.cover}`); });
it("kapak yoksa sanatçı görseli, o da yoksa metin kartı", () => {
  const { container, rerender } = render(<EventCard event={{ ...base, coverImage: null, artistImage: FAKE_IMAGES.artist }} />);
  expect(screen.getByRole("img")).toHaveAttribute("src", `/api/gorsel/${FAKE_IMAGES.artist}`);
  rerender(<EventCard event={{ ...base, coverImage: null, artistImage: null }} />);
  expect(container.querySelector('[data-variant="text"]')).not.toBeNull(); expect(screen.queryByRole("img")).toBeNull();
});
it("desene uymayan görsel yolu metin kartına düşer", /* coverImage: "https://evil.example/a.webp" → img yok */);
it("tarih, fiyat ve bağlantılar", () => { render(<EventCard event={base} />);
  expect(screen.getByText("15 Ocak 2027 Cuma · 20:00")).toBeInTheDocument(); expect(screen.getByText("Başlangıç: 1.500,00 ₺")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Detaylar" })).toHaveAttribute("href", "/etkinlik/e1");
  expect(screen.getByRole("link", { name: "Bilet Al" })).toHaveAttribute("href", "/etkinlik/e1#bilet-al"); });
it("satış açık değilken Bilet Al yoktur, durum yazılır", () => { render(<EventCard event={{ ...base, saleState: "not_started" }} />);
  expect(screen.queryByRole("link", { name: "Bilet Al" })).toBeNull(); expect(screen.getByText("Satış yakında")).toBeInTheDocument(); });
it("demo etkinlik DEMO rozeti taşır; gerçek etkinlik taşımaz", /* isDemo true → getByText("DEMO"); false → queryByText("DEMO") null */);
it("başlık düzeyi verilebilir", () => { render(<EventCard event={base} headingLevel={3} />);
  expect(screen.getByRole("heading", { level: 3, name: "Yılbaşı Galası" })).toBeInTheDocument(); });
```

- [ ] **Step 2:** `npx vitest run tests/app/site-nav.test.tsx tests/app/event-image.test.tsx tests/app/event-card.test.tsx` → FAIL.
- [ ] **Step 3:** Interfaces'teki dosyaları yaz (`layout.md` kılavuzunu oku). Mevcut `src/app/page.tsx` yalnızca `loadEvents`'i içe aktaracak ve kartlara `headingLevel` vermeyecek kadar değişir (sayfanın yeni düzeni Task 4).
- [ ] **Step 4:** `e2e/smoke.spec.ts`'i güncelle: ana sayfa testi `card.getByText("Başlangıç: 1.500,00 ₺")`, `card.getByRole("link", { name: "Bilet Al" })` → `href` `/etkinlik/<gala.id>#bilet-al`; renk testi bağlantısı `page.getByRole("article").first().getByRole("link", { name: "Bilet Al" })`; yeni test:

```ts
test("üst menü ve alt bilgi: bağlantılar, içeriğe geç, 375 px'te menü açılır", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused();
  await page.getByText("Menü", { exact: true }).click();
  const menu = page.getByRole("navigation", { name: "Ana menü" });
  for (const name of ["Ana Sayfa", "Yaklaşan Etkinlikler", "Takvim", "Biletim (PNR)", "Hakkımızda", "Bilet Al"]) await expect(menu.getByRole("link", { name }).last()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Keşfet" }).getByRole("link", { name: "İade Koşulları" })).toHaveAttribute("href", "/iade");
  await expect(page.getByRole("navigation", { name: "Hukuki" }).getByRole("link", { name: "KVKK" })).toHaveAttribute("href", "/kvkk");
  await expect(page.getByText("© 2026 Merit Entertainment. Tüm hakları saklıdır.")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
```

- [ ] **Step 5:** Aynı vitest komutu + `npx vitest run tests/lint` → PASS. `npm run typecheck && npm run lint`. `E2E: e2e/smoke.spec.ts` → PASS.
- [ ] **Step 6:** Commit: `git add src/content/site.ts src/components/site-nav.tsx src/components/event-image.tsx src/components/poster-fallback.tsx src/components/site-header.tsx src/components/site-footer.tsx src/app/layout.tsx src/app/page.tsx src/app/_lib/load-events.ts src/features/plan/event-card.tsx e2e/sayfa-yardimcilari.ts e2e/smoke.spec.ts tests/app/site-nav.test.tsx tests/app/event-image.test.tsx tests/app/event-card.test.tsx` — mesaj `feat(satis): üst menü, alt bilgi, görsel yedekli etkinlik kartı` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 4: Ana sayfa, `/etkinlikler`, `/takvim`

**Files:**
- Create: `src/components/home/{slides.ts,hero-carousel.tsx}`, `src/components/calendar/{month.ts,month-view.tsx}`, `src/app/etkinlikler/page.tsx`, `src/app/takvim/page.tsx`, `tests/app/{slides,month}.test.ts`, `e2e/liste.spec.ts`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: Task 3 `loadEvents`, `EventCard`, `EventImage`, `PosterFallback`, `expectHeadingOrder`; Task 1 saat yardımcıları; P0 `imageUrl`; `saleStateLabel`, `formatMoney`, `Notice`, `ButtonLink`.
- Produces:
  - `components/home/slides.ts` (saf): `HERO_SLIDE_COUNT = 4`; `HOME_CARD_COUNT = 6`; `AUTO_ADVANCE_MS = 7000`; `type HeroSlide = { id: string; name: string; artistName: string | null; dateLabel: string; timeLabel: string; priceLabel: string | null; open: boolean; stateLabel: string; image: string | null; isDemo: boolean }`; `toHeroSlides(events: EventCardData[]): HeroSlide[]` (ilk `HERO_SLIDE_COUNT`; `image = imageUrl(artistImage ?? coverImage)`; `dateLabel = formatEventDate`, `timeLabel = formatEventTime`, `priceLabel = formatMoney(...)` ya da `null`); `nextIndex(current: number, count: number, step: 1 | -1): number` (sarmalı); `shouldAutoAdvance(i: { slideCount: number; reducedMotion: boolean; paused: boolean }): boolean` (= `slideCount > 1 && !reducedMotion && !paused`).
  - `components/home/hero-carousel.tsx` (`"use client"`): `HeroCarousel({ slides }: { slides: HeroSlide[] }): React.JSX.Element` — `<section aria-roledescription="karusel" aria-label="En yakın etkinlikler">`, zemin `.hero-glow`; her slayt `role="group"` `aria-roledescription="slayt"` `aria-label="<i> / <n>"`, etkin olmayan `hidden`; iki sütun (≤ 960 px tek): solda eyebrow `"<dateLabel> · Saat <timeLabel>"`, `h2` `name` + italik `gold-bright` satırda `artistName`, bilgi kutusu (`Tarih:`, `Saat:`, varsa `Başlangıç:` + `priceLabel`), `isDemo` ise `DEMO` rozeti, düğmeler `Bilet Al` (yalnızca `open`; `/etkinlik/<id>#bilet-al`) ya da `stateLabel` rozeti, `Detaylar` (`/etkinlik/<id>`), `Etkinlik Takvimi →` (`/takvim`); sağda çerçeve (oran `9/11`, en çok `540px` yükseklik, genişlik `min(440px, 100%)`, yarıçap `22px`, kenar `line-gold`) içinde `EventImage` (ilk slayt `priority`) + `PosterFallback`. Denetimler: `Önceki etkinlik`, `Sonraki etkinlik`, nokta düğmeleri (`aria-label="<i>. etkinlik: <name>"`, etkin olanda `aria-current="true"`; çubuk `28×4px`, etkin `48px` `gold`; dokunma alanı 44 px), `Duraklat`/`Oynat` (yalnızca `slides.length > 1` ve hareket azaltma kapalıyken çizilir). Slayt yoksa hiçbir şey çizmez. Metin üretmez; hazır etiketleri basar.
  - `src/app/page.tsx`: `<main>`: `h1` `sr-only` "Konser ve Gala Biletleri"; `HeroCarousel`; `<section aria-labelledby="gelecek-baslik">` eyebrow "Merit Entertainment", `h2#gelecek-baslik` "Gelecek Organizasyonlar", `Tüm Yaklaşan Etkinlikler →` (`glass`, `/etkinlikler`), `.card-grid` içinde ilk `HOME_CARD_COUNT` `EventCard` (`headingLevel={3}`). Hata → `Notice tone="error"`; boş → `Notice` "Şu anda satışta etkinlik yok.". `export const dynamic = "force-dynamic"` kalır.
  - `src/app/etkinlikler/page.tsx`: `metadata.title = "Yaklaşan Etkinlikler"`; eyebrow "Merit Entertainment", `h1` "Yaklaşan Etkinlikler", tüm etkinlikler `.card-grid` (`headingLevel={2}`); aynı hata/boş durumları.
  - `components/calendar/month.ts` (saf): `type Month = { year: number; month: number }`; `parseMonthParam(raw: string | string[] | undefined): Month | undefined` (yalnızca `^\d{4}-(0[1-9]|1[0-2])$`, yıl 2020–2100); `monthParam(m: Month): string` (`"2027-01"`); `shiftMonth(m: Month, by: 1 | -1): Month`; `defaultMonth(events: { startsAt: string }[], today: string): Month` (bugün ya da sonrasındaki en erken etkinliğin ayı; yoksa bugünün ayı; `today` = `todayKey()`); `buildMonthGrid(m: Month): { key: string; day: number; inMonth: boolean }[][]` (haftalar Pazartesi başlar; yalnızca gereken satırlar); `groupByDateKey<T extends { startsAt: string }>(events: T[]): Map<string, T[]>` (`dateKeyOf` ile); `WEEKDAYS = [["Pzt", "Pazartesi"], ["Sal", "Salı"], ["Çar", "Çarşamba"], ["Per", "Perşembe"], ["Cum", "Cuma"], ["Cmt", "Cumartesi"], ["Paz", "Pazar"]] as const`.
  - `components/calendar/month-view.tsx` (sunucu bileşeni): `MonthView({ month, events }: { month: Month; events: EventCardData[] }): React.JSX.Element` — `h2` `formatMonthTitle`; önceki/sonraki ay bağlantıları (`← <ay başlığı>`, `<ay başlığı> →`; `href="/takvim?ay=<monthParam>"`); `<table class="hidden sm:table">` (`caption` `sr-only` ay başlığı; `th scope="col"` kısaltma + `abbr title`; ay dışı günler `muted`; etkinliği olan hücrede `/etkinlik/<id>` bağlantıları: `"<formatEventTime> <name>"`); altında `<ol aria-label="Ayın etkinlikleri">` ajanda (her öğe `formatEventDate · formatEventTime`, ad, durum rozeti, bağlantı); ayda etkinlik yoksa `Notice` "Bu ay etkinlik yok.".
  - `src/app/takvim/page.tsx`: `metadata.title = "Takvim"`; `searchParams: Promise<{ ay?: string | string[] }>`; eyebrow "Merit Entertainment", `h1` "Etkinlik Takvimi"; `month = parseMonthParam(ay) ?? defaultMonth(events, todayKey())`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/app/slides.test.ts
const ev = (i: number, o: Partial<EventCardData> = {}): EventCardData => ({ id: `e${i}`, name: `E${i}`, startsAt: `2027-01-${10 + i}T18:00:00.000Z`, endsAt: null,
  artistName: null, eventType: null, currency: "TRY", minPrice: "1500.00", saleState: "open", coverImage: null, artistImage: null, isDemo: false, ...o });
it("en çok dört slayt üretir ve sırayı korur", () => expect(toHeroSlides([1, 2, 3, 4, 5].map((i) => ev(i))).map((s) => s.id)).toEqual(["e1", "e2", "e3", "e4"]));
it("slayt görseli önce sanatçı, sonra kapak; ikisi de yoksa null", () => {
  expect(toHeroSlides([ev(1, { artistImage: FAKE_IMAGES.artist, coverImage: FAKE_IMAGES.cover })])[0]!.image).toBe(`/api/gorsel/${FAKE_IMAGES.artist}`);
  expect(toHeroSlides([ev(1, { coverImage: FAKE_IMAGES.cover })])[0]!.image).toBe(`/api/gorsel/${FAKE_IMAGES.cover}`);
  expect(toHeroSlides([ev(1)])[0]!.image).toBeNull();
});
it("etiketler sunucuda Kıbrıs saatiyle hazırlanır", () => expect(toHeroSlides([ev(5, { saleState: "closed" })])[0]).toMatchObject({
  dateLabel: "15 Ocak 2027 Cuma", timeLabel: "20:00", priceLabel: "1.500,00 ₺", open: false, stateLabel: "Satış kapalı" }));
it.each([[0, 4, 1, 1], [3, 4, 1, 0], [0, 4, -1, 3]] as const)("nextIndex(%i, %i, %i) = %i", (c, n, s, out) => expect(nextIndex(c, n, s)).toBe(out));
it.each([[{ slideCount: 4, reducedMotion: false, paused: false }, true], [{ slideCount: 4, reducedMotion: true, paused: false }, false],
  [{ slideCount: 4, reducedMotion: false, paused: true }, false], [{ slideCount: 1, reducedMotion: false, paused: false }, false]])(
  "shouldAutoAdvance(%o) = %s", (i, out) => expect(shouldAutoAdvance(i)).toBe(out));

// tests/app/month.test.ts
it.each([["2027-01", { year: 2027, month: 1 }], ["2027-13", undefined], ["2027-1", undefined], ["abc", undefined], [undefined, undefined], [["2027-01", "2027-02"], undefined], ["1999-01", undefined]])(
  "parseMonthParam(%o)", (raw, out) => expect(parseMonthParam(raw)).toEqual(out));
it("ay kaydırma yıl sınırını geçer", () => { expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 }); expect(monthParam(shiftMonth({ year: 2026, month: 12 }, 1))).toBe("2027-01"); });
it("Ocak 2027 ızgarası Pazartesi başlar: ilk hafta 28 Aralık–3 Ocak, beş hafta", () => {
  const grid = buildMonthGrid({ year: 2027, month: 1 });
  expect(grid).toHaveLength(5); expect(grid.every((w) => w.length === 7)).toBe(true);
  expect(grid[0]![0]).toEqual({ key: "2026-12-28", day: 28, inMonth: false }); expect(grid[0]![4]).toEqual({ key: "2027-01-01", day: 1, inMonth: true });
  expect(grid[4]![6]).toEqual({ key: "2027-01-31", day: 31, inMonth: true });
});
it("etkinlikler Kıbrıs gününe göre gruplanır: UTC 22:30 ertesi günün hücresindedir", () => {
  const map = groupByDateKey([{ startsAt: "2027-01-15T18:00:00.000Z" }, { startsAt: "2027-01-15T22:30:00.000Z" }]);
  expect([...map.keys()]).toEqual(["2027-01-15", "2027-01-16"]);
});
it("varsayılan ay en yakın gelecek etkinliğin ayıdır; yoksa bugünün ayı", () => {
  expect(defaultMonth([{ startsAt: "2026-11-01T18:00:00Z" }, { startsAt: "2027-01-15T18:00:00Z" }], "2026-11-27")).toEqual({ year: 2027, month: 1 });
  expect(defaultMonth([], "2026-11-27")).toEqual({ year: 2026, month: 11 });
});
```

```ts
// e2e/liste.spec.ts
const { gala, bahar } = fakeState().events;
const monthOf = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Asia/Famagusta", month: "long", year: "numeric" }).format(new Date(iso));
const ayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Famagusta", year: "numeric", month: "2-digit" }).format(new Date(iso)); // "2027-01"

test("ana sayfa: karusel, Gelecek Organizasyonlar ve vekil rotadan gelen görsel", async ({ page }) => {
  const images: { status: number; type: string | undefined; cache: string | undefined }[] = [];
  page.on("response", (r) => { if (r.url().includes("/api/gorsel/")) images.push({ status: r.status(), type: r.headers()["content-type"], cache: r.headers()["cache-control"] }); });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "En yakın etkinlikler" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Gelecek Organizasyonlar" })).toBeVisible();
  const img = page.getByRole("article").filter({ hasText: gala.name }).getByRole("img");
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  expect(await img.getAttribute("src")).toMatch(/^\/api\/gorsel\/(event|artist)\/[0-9a-f-]{36}\.webp$/);
  expect(images.length).toBeGreaterThan(0);
  expect(images.every((i) => i.status === 200 && i.type === "image/webp" && i.cache === "public, max-age=300")).toBe(true);
  await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
});
test("görseli olmayan etkinlik boş kutu değil, altın çizgili metin kartı gösterir", async ({ page }) => {
  await page.goto("/etkinlikler");
  const card = page.getByRole("article").filter({ hasText: bahar.name });
  await expect(card.locator('[data-variant="text"]')).toBeVisible(); await expect(card.getByRole("img")).toHaveCount(0);
});
test("çekirdekte bulunmayan görsel 404 döner ve kart metne düşer", async ({ page }) => {
  await page.route("**/api/gorsel/**", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/etkinlikler");
  await expect(page.getByRole("article").filter({ hasText: gala.name }).locator('[data-variant="text"]')).toBeVisible();
});
test("görsel rotası geçersiz yolda 404 verir", async ({ request }) => {
  for (const p of ["/api/gorsel/logo/00000000-0000-4000-8000-0000000000c1.webp", "/api/gorsel/event/a.webp"]) expect((await request.get(p)).status()).toBe(404);
});
test("karusel: Sonraki slaytı değiştirir; hareket azaltmada Duraklat yoktur", async ({ page }) => {
  await page.goto("/");
  const carousel = page.getByRole("region", { name: "En yakın etkinlikler" });
  await expect(carousel.getByRole("group", { name: "1 / 4" })).toBeVisible();
  await carousel.getByRole("button", { name: "Sonraki etkinlik" }).click();
  await expect(carousel.getByRole("group", { name: "2 / 4" })).toBeVisible();
  await expect(carousel.getByRole("button", { name: "Duraklat" })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.reload();
  await expect(page.getByRole("region", { name: "En yakın etkinlikler" }).getByRole("button", { name: /Duraklat|Oynat/ })).toHaveCount(0);
});
test("/etkinlikler dört etkinliği tarih sırasıyla listeler", async ({ page }) => {
  await page.goto("/etkinlikler");
  await expect(page.getByRole("heading", { level: 1, name: "Yaklaşan Etkinlikler" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(4);
  await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
});
test("/takvim: etkinliğin ayı, ajanda bağlantısı, ay değiştirme ve bozuk parametre", async ({ page }) => {
  await page.goto("/takvim");
  await expect(page.getByRole("heading", { level: 2, name: monthOf(gala.startsAt), exact: true })).toBeVisible();
  const agenda = page.getByRole("list", { name: "Ayın etkinlikleri" });
  await expect(agenda.getByRole("link", { name: new RegExp(gala.name) })).toHaveAttribute("href", `/etkinlik/${gala.id}`);
  await page.getByRole("link", { name: /→$/ }).click();
  await expect(page).toHaveURL(/\/takvim\?ay=\d{4}-\d{2}$/);
  expect(page.url()).not.toContain(ayOf(gala.startsAt));
  expect((await page.goto("/takvim?ay=abc"))!.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 2, name: monthOf(gala.startsAt), exact: true })).toBeVisible();
  await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
});
test("liste sayfaları three.js parçası indirmez", /* kalıp: e2e/plan-3d.spec.ts son testi; "/" ve "/etkinlikler" için _next/static .js gövdelerinde "WebGLRenderer" yok */);
```

- [ ] **Step 2:** `npx vitest run tests/app/slides.test.ts tests/app/month.test.ts` → FAIL.
- [ ] **Step 3:** `slides.ts`, `month.ts` → vitest PASS. Sonra `hero-carousel.tsx`, `month-view.tsx` ve üç sayfayı yaz (`page.md` kılavuzu: `searchParams`).
- [ ] **Step 4:** `npm run typecheck && npm run lint`; `npx vitest run tests/lint`. `E2E: e2e/liste.spec.ts e2e/smoke.spec.ts` → PASS (karusel testi slayt sayısını tohumdaki dört etkinliğe göre bekler).
- [ ] **Step 5:** Commit: `git add src/components/home src/components/calendar src/app/page.tsx src/app/etkinlikler/page.tsx src/app/takvim/page.tsx tests/app/slides.test.ts tests/app/month.test.ts e2e/liste.spec.ts` — mesaj `feat(satis): karuselli ana sayfa, yaklaşan etkinlikler ve ay takvimi` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 5: Etkinlik sayfası — görseller, site içeriği, DEMO rozeti, kişi sayısı adımı

**Files:**
- Create: `src/components/event/{facts.ts,event-facts.tsx,party-picker.tsx}`, `tests/app/event-facts.test.ts`, `tests/app/party-picker.test.tsx`
- Modify: `src/app/etkinlik/[eventId]/{page.tsx,not-found.tsx}`, `e2e/etkinlik.spec.ts`

**Interfaces:**
- Consumes (P0, dondurulmuş): `EventSales` / `EventSalesProps` (`{ event; initialAvailability; initialPartySize? }`), `parsePartySize(raw, max)`, `PARTY_PARAM = "kisi"`, `DEFAULT_PARTY_SIZE = 2`, `imageUrl`, `EventDetail` (`site.{heroImage,summary,doorsOpenAt,ageLimit,dressCode}`, `sale.mode`, `isDemo`, `coverImage`, `artistImage`); Task 3 `EventImage`, `PosterFallback`; Task 1 saat yardımcıları; `getReader`, `saleStateLabel`, `Notice`.
- Produces:
  - `components/event/facts.ts` (saf): `type EventFact = { label: string; value: string }`; `eventFacts(event: EventDetail): EventFact[]` — sırayla ve yalnızca değeri olanlar: `Tarih` (`formatEventDate(startsAt)`), `Kapı Açılış` (`formatEventTime(site.doorsOpenAt)`), `Konser Saati` (`formatEventTime(startsAt)`), `Yaş Sınırı` (`site.ageLimit`), `Kıyafet` (`site.dressCode`), `Başlangıç Fiyatı` (`"<formatMoney(minPrice, currency)> / kişi"`). `partyOptions(maxSeatsPerOrder: number): number[]` (= `1…min(12, max)`, en az `[1]`). `saleModeNote(mode: SaleMode): string` (`seat`: "Sandalye bazlı satış: salondan masanızı ve numaralı sandalyelerinizi seçersiniz."; `table`: "Masa bazlı satış: masalar bütün olarak satılır.").
  - `components/event/event-facts.tsx`: `EventFacts({ facts }: { facts: EventFact[] }): React.JSX.Element` — `<dl>` iki sütun (≤ 480 px tek); her öğe `surface` kutu, yarıçap `14px`, `dt` `11.5px/700` büyük harf `gold-bright`, `dd` `14.5px/600`.
  - `components/event/party-picker.tsx` (sunucu bileşeni; JS yok): `PartyPicker({ eventId, maxSeatsPerOrder, selected }: { eventId: string; maxSeatsPerOrder: number; selected?: number }): React.JSX.Element` — `<form id="bilet-al" method="get" action={`/etkinlik/${eventId}#masa-secimi`}>`, `<fieldset>` + `<legend>Kaç kişilik bilet alacaksınız?</legend>`, `partyOptions` kadar `<input type="radio" name="kisi" value={n}>` + etiket `"<n> Kişi"` (işaretli olan `gold` zemin; işaret `selected ?? DEFAULT_PARTY_SIZE`, seçenek dışındaysa en büyük seçenek), gönder düğmesi `Masa Seçimine Geç →` (`gold`, `lg`).
  - `page.tsx`: `type PageProps = { params: Promise<{ eventId: string }>; searchParams: Promise<{ kisi?: string | string[] }> }`. Düzen (kap `1180px`): iki sütun `0.9fr 1.1fr` (≤ 860 px tek) — solda çerçeve (oran `4/5`, yarıçap `20px`, kenar `line-gold`) içinde `EventImage` `src = imageUrl(event.coverImage ?? event.site.heroImage ?? event.artistImage)`, `priority`, `alt = event.artistName ?? event.name`, yedek `PosterFallback`; sağda eyebrow `"<formatEventDate> · <formatEventTime>"`, `h1` `event.name`, `event.artistName` (varsa, `muted`), `event.isDemo` ise `DEMO` rozeti, `EventFacts`, tanıtım paragrafı `event.site.summary ?? event.description` (varsa), satış açıksa `PartyPicker` (`selected = parsePartySize(kisi, max)`), değilse `Notice` `saleStateLabel(event.sale.state)`. Altında `event.site.heroImage` ve kapak ikisi de varsa tam genişlik hero şeridi (`EventImage`, oran `16/7`, yarıçap `22px`, `alt=""`, yedek `null`). Sonra **her durumda** `<section id="masa-secimi" aria-labelledby="masa-secimi-baslik" class="scroll-mt-24">`: `h2#masa-secimi-baslik` "Masa Seçimi", `saleModeNote(event.sale.mode)`, doluluk okunduysa `<EventSales event={event} initialAvailability={availability} initialPartySize={parsePartySize(kisi, event.sale.maxSeatsPerOrder)} />`, okunamadıysa `Notice tone="error"` "Canlı masa durumu alınamadı. Sayfayı yenileyin.". `generateMetadata`: `title = event.name`, `description = event.site.summary ?? undefined`. `PlanViewer`, `PlanLegend`, `buildPlanModel` içe aktarılmaz (P0 Karar 7).
  - `not-found.tsx`: aynı metinler; düğme `Yaklaşan etkinliklere dön` → `/etkinlikler`.

- [ ] **Step 1: Başarısız testleri yaz**

```tsx
// tests/app/event-facts.test.ts — fixture: createFakeCore().addEvent({ ... }) ile üretilen EventDetail
it("site içeriği dolu etkinlikte altı bilgi sırayla gelir", () => {
  const ev = fake.addEvent({ startsAt: "2027-01-15T18:00:00.000Z", site: { doorsOpenAt: "2027-01-15T16:30:00.000Z", ageLimit: "18+", dressCode: "Şık" } });
  expect(eventFacts(ev)).toEqual([{ label: "Tarih", value: "15 Ocak 2027 Cuma" }, { label: "Kapı Açılış", value: "18:30" }, { label: "Konser Saati", value: "20:00" },
    { label: "Yaş Sınırı", value: "18+" }, { label: "Kıyafet", value: "Şık" }, { label: "Başlangıç Fiyatı", value: "1.500,00 ₺ / kişi" }]);
});
it("boş alanlar listede yer almaz", () => expect(eventFacts(fake.addEvent()).map((f) => f.label)).toEqual(["Tarih", "Konser Saati", "Başlangıç Fiyatı"]));
it.each([[12, 12], [20, 12], [4, 4], [0, 1]])("partyOptions(%i) %i seçenek verir", (max, n) => expect(partyOptions(max)).toEqual(Array.from({ length: n }, (_, i) => i + 1)));
it("satış şekli açıklaması kipe göre değişir", () => { expect(saleModeNote("seat")).toContain("numaralı sandalye"); expect(saleModeNote("table")).toContain("bütün olarak"); });

// tests/app/party-picker.test.tsx (jsdom)
it("form JS'siz GET ile masa seçimine gider", () => { render(<PartyPicker eventId="e1" maxSeatsPerOrder={12} />);
  const form = document.getElementById("bilet-al") as HTMLFormElement;
  expect(form.getAttribute("method")).toBe("get"); expect(form.getAttribute("action")).toBe("/etkinlik/e1#masa-secimi");
  expect(screen.getByRole("group", { name: "Kaç kişilik bilet alacaksınız?" })).toBeInTheDocument();
  expect(screen.getAllByRole("radio").map((r) => [r.getAttribute("name"), (r as HTMLInputElement).value])).toEqual(Array.from({ length: 12 }, (_, i) => ["kisi", String(i + 1)]));
  expect(screen.getByRole("button", { name: "Masa Seçimine Geç →" })).toHaveAttribute("type", "submit"); });
it("varsayılan 2 kişi; seçili değer korunur; sınır üstü seçili değer en büyük seçeneğe iner", () => {
  const { rerender } = render(<PartyPicker eventId="e1" maxSeatsPerOrder={12} />); expect(screen.getByRole("radio", { name: "2 Kişi" })).toBeChecked();
  rerender(<PartyPicker eventId="e1" maxSeatsPerOrder={12} selected={5} />); expect(screen.getByRole("radio", { name: "5 Kişi" })).toBeChecked();
  rerender(<PartyPicker eventId="e1" maxSeatsPerOrder={1} />); expect(screen.getByRole("radio", { name: "1 Kişi" })).toBeChecked(); });
it("seçenekler maxSeatsPerOrder'ı aşmaz", () => { render(<PartyPicker eventId="e1" maxSeatsPerOrder={4} />); expect(screen.getAllByRole("radio")).toHaveLength(4); });
```

```ts
// e2e/etkinlik.spec.ts (yeniden yazılır; "bilinmeyen etkinlik 404…" testi aynen kalır)
const { gala, kapali, masa } = fakeState().events;
test("etkinlik sayfası: görsel, tarih, kapı ve konser saati, yaş sınırı, kıyafet, tanıtım", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`);
  await expect(page.getByRole("heading", { level: 1, name: gala.name })).toBeVisible();
  for (const text of ["Kapı Açılış", "Konser Saati", "18+", "Şık", "Yılbaşı gecesine özel gala.", "Demo Sanatçı"]) await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  const img = page.locator('main img[src^="/api/gorsel/"]').first();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
});
test("Bilet Al kişi sayısını sorar ve masa seçimine götürür", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}#bilet-al`);
  const group = page.getByRole("group", { name: "Kaç kişilik bilet alacaksınız?" });
  await expect(group.getByRole("radio")).toHaveCount(Math.min(12, gala.sale.maxSeatsPerOrder));
  await expect(group.getByRole("radio", { name: "2 Kişi" })).toBeChecked();
  await group.getByText("4 Kişi", { exact: true }).click();
  await page.getByRole("button", { name: "Masa Seçimine Geç →" }).click();
  await expect(page).toHaveURL(`/etkinlik/${gala.id}?kisi=4#masa-secimi`);
  await expect(page.locator("section#masa-secimi").getByRole("heading", { level: 2, name: "Masa Seçimi" })).toBeInViewport();
  await expect(page.getByRole("radio", { name: "4 Kişi" })).toBeChecked();
});
test("kişi sayısı adımı JavaScript kapalıyken de çalışır", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  await page.goto(`/etkinlik/${gala.id}`);
  await page.getByText("3 Kişi", { exact: true }).click();
  await page.getByRole("button", { name: "Masa Seçimine Geç →" }).click();
  await expect(page).toHaveURL(`/etkinlik/${gala.id}?kisi=3#masa-secimi`);
  await context.close();
});
test.describe("kisi parametresi", () => {
  for (const raw of ["99", "0", "abc", "2.5", ""]) test(`geçersiz değer (${raw || "boş"}) sayfayı bozmaz`, async ({ page }) => {
    expect((await page.goto(`/etkinlik/${gala.id}?kisi=${raw}`))!.status()).toBe(200);
    await expect(page.getByRole("radio", { name: "2 Kişi" })).toBeChecked();
    await expect(page.locator("section#masa-secimi")).toBeVisible();
  });
});
test("masa seçimi kapsayıcısı kisi ile açıldığında planı çizer", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}?kisi=2#masa-secimi`);
  await expect(page.locator("section#masa-secimi").getByText(/A1/).first()).toBeVisible();
  await expect(page.getByText("Sandalye bazlı satış: salondan masanızı ve numaralı sandalyelerinizi seçersiniz.")).toBeVisible();
});
test("masa bazlı etkinlikte açıklama masa bazlıdır", async ({ page }) => {
  await page.goto(`/etkinlik/${masa.id}?kisi=2`);
  await expect(page.getByText("Masa bazlı satış: masalar bütün olarak satılır.")).toBeVisible();
});
test("satışı kapalı etkinlikte durum yazılır, kişi sayısı adımı yoktur, plan bölümü durur", async ({ page }) => {
  await page.goto(`/etkinlik/${kapali.id}`);
  await expect(page.getByText("Satış kapalı")).toBeVisible();
  await expect(page.getByRole("group", { name: "Kaç kişilik bilet alacaksınız?" })).toHaveCount(0);
  await expect(page.locator("section#masa-secimi")).toBeVisible();
});
```

- [ ] **Step 2:** `npx vitest run tests/app/event-facts.test.ts tests/app/party-picker.test.tsx` → FAIL.
- [ ] **Step 3:** `facts.ts`, `event-facts.tsx`, `party-picker.tsx` → vitest PASS. `page.tsx` ve `not-found.tsx`'i Interfaces'e göre yaz (`page.md`: `searchParams`).
- [ ] **Step 4:** `npm run typecheck && npm run lint`; `npx vitest run tests/lint`. `E2E: e2e/etkinlik.spec.ts` → PASS. Eski "yakınlaştırma düğmeleri" testi bu dosyadan çıkar (plan arayüzü P4'ündür; bkz. "Entegratöre notlar").
- [ ] **Step 5:** Commit: `git add src/components/event "src/app/etkinlik/[eventId]/page.tsx" "src/app/etkinlik/[eventId]/not-found.tsx" tests/app/event-facts.test.ts tests/app/party-picker.test.tsx e2e/etkinlik.spec.ts` — mesaj `feat(satis): etkinlik sayfası görselleri, site içeriği ve kişi sayısı adımı` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 6: Ödeme, e-bilet ve "Biletim (PNR)" görünümü; sandalye numarası

**Files:**
- Create: `src/components/checkout-steps.tsx`, `tests/features/ticket/ticket-card.test.tsx`
- Modify: `src/app/odeme/[orderToken]/page.tsx`, `src/app/bilet/[orderToken]/page.tsx`, `src/app/biletimi-bul/page.tsx`, `src/features/checkout/{payment-form,order-summary,expired-view,countdown-timer}.tsx`, `src/features/ticket/{ticket-card,lookup-form}.tsx`, `e2e/{odeme,bilet}.spec.ts`

**Interfaces:**
- Consumes: P0 `OrderResponse.tickets[].seatNo: number | null`; Task 3 `openCheckout`, `expectHeadingOrder`; e2e `holdAs(eventId, tableId, quantity, seatNos?)`, `tableId`, `fakeState().events.{gala, masa}`; mevcut eylemler (`payAction`, `releaseAction`, `lookupAction`) değişmeden.
- Produces:
  - `components/checkout-steps.tsx`: `CheckoutSteps({ current }: { current: "masa" | "odeme" | "bilet" }): React.JSX.Element` — `<ol aria-label="Satın alma adımları">`, öğeler `Masa Seçimi`, `Ödeme`, `E-Bilet`; geçerli öğe `aria-current="step"` ve altın numara dairesi (`25px`); `no-print`.
  - `features/ticket/ticket-card.tsx`: `Props += seatNo: number | null`. Kart: kesikli `line-gold` kenar, yarıçap `16px`, eyebrow `✓ Onaylı E-Bilet`, `h3` `Bilet <i> / <n>`, `Masa <tableLabel>`, `seatNo !== null` ise ayrı satırda `Sandalye <seatNo>`, QR (`alt` aynı: `Bilet <i> QR kodu`).
  - `app/bilet/[orderToken]/page.tsx`: `CheckoutSteps current="bilet"`; PNR satırı aynı metinle (`PNR XXXX-XXXX`), serif `gold-bright`; `TicketCard`'a `seatNo={ticket.seatNo}`; diğer metinler aynı. `app/odeme/[orderToken]/page.tsx`: `CheckoutSteps current="odeme"`; düzen ≥ 860 px iki sütun (özet solda, form sağda). `app/biletimi-bul/page.tsx`: eyebrow "E-Bilet Merkezi", `h1` "Biletim (PNR)", metin "PNR kodunuzu ve siparişteki soyadı girerek e-biletinizi görüntüleyin."; `metadata.title = "Biletim (PNR)"`.
  - `features/checkout/*.tsx`, `lookup-form.tsx`: **yalnızca sınıflar/düzen**; etiketler ("Ad", "Soyad", "E-posta", "Telefon (isteğe bağlı)", "PNR"), düğme adları ("Öde", "Vazgeç", "Biletimi bul"), bağlantı adresleri, `role`/`aria` öznitelikleri ve davranış değişmez.

- [ ] **Step 1: Başarısız testleri yaz**

```tsx
// tests/features/ticket/ticket-card.test.tsx (jsdom)
const props = { index: 1, total: 2, tableLabel: "A1", qrSrc: "data:image/png;base64,AA==" };
it("sandalye numarası null değilse yazılır", () => { render(<ul><TicketCard {...props} seatNo={7} /></ul>);
  expect(screen.getByText("Masa A1")).toBeInTheDocument(); expect(screen.getByText("Sandalye 7")).toBeInTheDocument(); });
it("bütün satılan masada (seatNo null) sandalye satırı yoktur", () => { render(<ul><TicketCard {...props} seatNo={null} /></ul>);
  expect(screen.queryByText(/Sandalye/)).toBeNull(); expect(screen.getByRole("img", { name: "Bilet 1 QR kodu" })).toBeInTheDocument(); });
it("adımlar: geçerli adım aria-current taşır", () => { render(<CheckoutSteps current="odeme" />);
  expect(within(screen.getByRole("list", { name: "Satın alma adımları" })).getAllByRole("listitem").map((li) => [li.textContent?.replace(/^\d/, ""), li.getAttribute("aria-current")]))
    .toEqual([["Masa Seçimi", null], ["Ödeme", "step"], ["E-Bilet", null]]); });
```

```ts
// e2e/odeme.spec.ts ve e2e/bilet.spec.ts: startCheckout(page, label, …) çağrıları openCheckout(page, label, …) olur (Karar 6); mevcut beklentiler aynen kalır.
// odeme.spec "vazgeç" testi planı değil doluluk ucunu okur:
test("vazgeç: etkinliğe döner ve sandalyeler serbest kalır", async ({ page }) => {
  await openCheckout(page, "V1");
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(page).toHaveURL(new RegExp(`/etkinlik/${gala.id}`));
  await expect.poll(async () => ((await (await page.request.get(`/api/durum/${gala.id}`)).json()) as Availability).tables.find((t) => t.id === tableId(gala, "V1"))!.free, { timeout: 12_000 }).toBe(6);
});
// bilet.spec (ekle / değiştir)
test("sandalye bazlı etkinlikte bilet kartı seçilen sandalye numaralarını gösterir", async ({ page }) => {
  await openCheckoutWithSeats(page, "A6", [4, 7]);            // yerel yardımcı: holdAs(gala.id, tableId(gala, "A6"), 2, [4, 7]) → /odeme/<belirteç>
  await fillBuyer(page); await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "Öde" }).click();
  await expect(page).toHaveURL(/\/bilet\//);
  await expect(page.getByText("Sandalye 4", { exact: true })).toBeVisible(); await expect(page.getByText("Sandalye 7", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Satın alma adımları" }).locator('[aria-current="step"]')).toHaveText(/E-Bilet/);
  await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
});
test("bütün satılan loca: bilet sayısı sandalye sayısıdır ve sandalye numarası yazılmaz", async ({ page }) => {
  await openCheckout(page, "L1", { quantity: 6 }); /* öde */
  await expect(page.getByRole("img", { name: /Bilet \d QR kodu/ })).toHaveCount(6); await expect(page.getByText(/^Sandalye \d+$/)).toHaveCount(0);
});
test("masa bazlı etkinlikte bilet kartında sandalye numarası yoktur", async ({ page }) => {
  await openCheckout(page, "A1", { quantity: 8, event: masa }); /* öde */
  await expect(page.getByText("Masa A1")).toHaveCount(8); await expect(page.getByText(/^Sandalye \d+$/)).toHaveCount(0);
});
// "biletimi bul" testlerinde sayfa başlığı beklentisi: getByRole("heading", { level: 1, name: "Biletim (PNR)" }); form etiketleri ve düğme adı aynı.
```

- [ ] **Step 2:** `npx vitest run tests/features/ticket/ticket-card.test.tsx` → FAIL. `E2E: e2e/bilet.spec.ts` → yeni testler FAIL.
- [ ] **Step 3:** `checkout-steps.tsx`, `ticket-card.tsx` ve sayfaları Interfaces'e göre güncelle; form bileşenlerinde yalnızca sınıfları değiştir.
- [ ] **Step 4:** `npx vitest run tests/features/ticket tests/features/checkout/countdown.test.ts tests/lint` → PASS. `npm run typecheck && npm run lint`. `E2E: e2e/odeme.spec.ts e2e/bilet.spec.ts` → PASS (gizlilik başlıkları, odak, geri sayım duyurusu testleri dahil hepsi yeşil kalmalı).
- [ ] **Step 5:** Commit: `git add src/components/checkout-steps.tsx "src/app/odeme/[orderToken]/page.tsx" "src/app/bilet/[orderToken]/page.tsx" src/app/biletimi-bul/page.tsx src/features/checkout/payment-form.tsx src/features/checkout/order-summary.tsx src/features/checkout/expired-view.tsx src/features/checkout/countdown-timer.tsx src/features/ticket/ticket-card.tsx src/features/ticket/lookup-form.tsx tests/features/ticket/ticket-card.test.tsx e2e/odeme.spec.ts e2e/bilet.spec.ts` — mesaj `feat(satis): ödeme ve e-bilet sayfalarının yeni görünümü, bilette sandalye numarası` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 7: Sabit içerik sayfaları — `/hakkimizda`, `/sss`, `/iade`, `/kvkk`, `/mesafeli-satis`

**Files:**
- Create: `src/content/{about,faq,refund}.ts`, `src/components/content-page.tsx`, `src/app/{hakkimizda,sss,iade}/page.tsx`, `tests/app/content.test.ts`, `e2e/sabit-sayfalar.spec.ts`
- Modify: `src/content/legal.ts` (yalnızca ek), `src/app/{kvkk,mesafeli-satis}/page.tsx`

**Interfaces:**
- Consumes: Task 1 token'ları, `Notice`, `ButtonLink`. (`CONTACT` Task 3'te `content/site.ts`'tedir; T3 ile eşzamanlı koşuluyorsa bu görev iletişim bilgilerini kendi içerik dosyalarına düz metin olarak yazar ve `site.ts`'i içe aktarmaz.)
- Produces:
  - `components/content-page.tsx`: `ContentPage({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: string; children: React.ReactNode }): React.JSX.Element` — `<main>` kap `960px`, dikey boşluk `48px`/`84px`, `.eyebrow`, `h1` (`clamp(34px, 5vw, 56px)`), `lead` (`muted`, en çok `68ch`).
  - `content/about.ts`: `ABOUT = { eyebrow: "Hakkımızda", title: "Merit Entertainment", lead: string, body: string, cards: { title: string; text: string }[] }` — `lead`, `body` ve üç kart (`Modern Organizasyon Alanları`, `Ses, Işık & Sahne Teknolojisi`, `Seçkin Misafir Deneyimi`) bilet1 `kurumsal.html`'den aynen.
  - `content/faq.ts`: `FAQ_INTRO = { eyebrow: "Bilmeniz Gerekenler", title: "Sık Sorulan Sorular" }`; `FAQ: { q: string; a: string }[]` — dokuz soru, bilet1 `sss.html` sırasıyla. Şu yanıtlar **değiştirilir** (yeni satış modeli; etkinliğe göre değişen bilgi sabit yazılmaz):
    - "Biletimi nasıl alırım?" → "Etkinlik sayfasında kişi sayısını seçin, salon planından masanızı (sandalye bazlı etkinliklerde sandalyelerinizi) belirleyin ve ödeme adımını tamamlayın. E-biletiniz ekranda oluşur ve e-posta adresinize gönderilir. Dilediğiniz zaman Biletim (PNR) sayfasından PNR kodunuz ve soyadınızla yeniden açabilirsiniz."
    - "Masa ve sandalye düzeni nasıl işliyor?" → "Etkinliğe göre satış masa bazlı ya da sandalye bazlıdır. Sandalye bazlı etkinliklerde numaralı sandalyelerinizi tek tek seçersiniz; masa bazlı etkinliklerde ve localarda masa bütün olarak satılır. Fiyatlar kategoriye göre değişir."
    - "Yaş sınırı var mı?", "Kıyafet kuralı nedir?", "Kapı açılış ve gala yemeği saatleri nasıldır?" → her biri tek cümle: ilgili bilginin (yaş sınırı / kıyafet / kapı açılış saati) etkinlik sayfasında yazdığını söyler; bilet1'deki sabit "18+", "20:00" değerleri alınmaz.
    - "İptal ve iade koşulları nelerdir?" → "İptal, devir ve iade esasları İade Koşulları sayfasında yazar."
    - Kalan üç yanıt (otopark/vale, fotoğraf/video, özel loca) bilet1'den aynen.
    Altında "Özel Rezervasyon" kutusu: `h2` "Gecenin en iyi masası sizin olsun", metin "Loca, kurumsal grup ve özel kutlamalar için ekibimiz sizinle plan yapsın.", düğmeler `Bizi arayın` (`tel:+903926504000`), `E-posta gönderin` (`mailto:entertainment@merithotels.com`).
  - `content/refund.ts`: `REFUND_INTRO = { eyebrow: "Yasal & Satış Politikası", title: "İptal & İade Koşulları", lead: "Merit Entertainment konser ve gala organizasyonlarında bilet satın alma, iptal, devir ve geri ödeme esasları aşağıda düzenlenmiştir." }`; `POLICY_DRAFT_NOTICE = "Bu metin taslaktır. Yayına almadan önce işletmenin onayladığı metinle değiştirilmelidir."`; `REFUND_CLAUSES: { title: string; paragraphs: string[]; items?: string[] }[]` — bilet1 `iade.html`'in 1–5. maddeleri aynen (başlıklar: "1. 72 Saat Kuralı ve Tam İade Hakkı", "2. Son 72 Saat İçinde İsim Devri ve Sezon Aktarımı", "3. Katılmama (No-Show) ve Geç Kalma", "4. Etkinliğin İptali veya Ertelenmesi", "5. 18 Yaş Sınırı ve Giriş Kuralları"); 6. madde (KVKK) **alınmaz**, yerine sayfa sonunda `/kvkk` bağlantısı.
  - Sayfalar: `/hakkimizda` (`metadata.title = "Hakkımızda"`; kartlar `h2`), `/sss` (`"Sık Sorulan Sorular"`; her soru `<details>` + `<summary>`, ilki `open`; yanıt içindeki sayfa adları `Link`), `/iade` (`"İade Koşulları"`; `Notice tone="demo" data-placeholder="policy"` + maddeler `h2`), `/kvkk` ve `/mesafeli-satis` (`ContentPage` eyebrow "Yasal"; `Notice tone="demo" data-placeholder="legal"` + `LEGAL_PLACEHOLDER_NOTICE` aynen).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/app/content.test.ts
it("SSS dokuz sorudur ve yeni satış modelini anlatır", () => { expect(FAQ).toHaveLength(9);
  const all = FAQ.map((f) => f.a).join(" ");
  expect(all).toContain("numaralı sandalyelerinizi tek tek seçersiniz"); expect(all).not.toContain("otomatik olarak grubunuz için ayrılır");
  expect(all).not.toMatch(/3B salonda|ME7K2Q/); });
it("etkinliğe göre değişen bilgiler sabit yazılmaz", () => { const a = (q: string) => FAQ.find((f) => f.q === q)!.a;
  for (const q of ["Yaş sınırı var mı?", "Kıyafet kuralı nedir?", "Kapı açılış ve gala yemeği saatleri nasıldır?"]) { expect(a(q)).toContain("etkinlik sayfasında"); expect(a(q)).not.toMatch(/18|20:00|22:00/); } });
it("iade maddeleri beştir; KVKK maddesi alınmaz", () => { expect(REFUND_CLAUSES.map((c) => c.title[0])).toEqual(["1", "2", "3", "4", "5"]);
  expect(JSON.stringify(REFUND_CLAUSES)).not.toContain("6698"); });
it("hakkımızda üç kart taşır", () => expect(ABOUT.cards.map((c) => c.title)).toEqual(["Modern Organizasyon Alanları", "Ses, Işık & Sahne Teknolojisi", "Seçkin Misafir Deneyimi"]));
it("içerik dosyalarında dil anahtarı, dış bağlantı ve prototip dosya adı kalmaz", /* src/content/*.ts metinlerinde "data-i18n", ".html", "http://", "https://" yok */);

// e2e/sabit-sayfalar.spec.ts
for (const [path, h1] of [["/hakkimizda", "Merit Entertainment"], ["/sss", "Sık Sorulan Sorular"], ["/iade", "İptal & İade Koşulları"], ["/kvkk", "KVKK Aydınlatma Metni"], ["/mesafeli-satis", "Mesafeli Satış Sözleşmesi"]] as const)
  test(`${path}: tek başlık, düzgün başlık sırası, 375 px'te taşma yok`, async ({ page }) => {
    expect((await page.goto(path))!.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible();
    await expectHeadingOrder(page); await expectNoHorizontalOverflow(page);
  });
test("SSS klavyeyle açılır ve iade sayfasına bağlanır", async ({ page }) => {
  await page.goto("/sss");
  const second = page.locator("details").nth(1);
  await second.locator("summary").focus(); await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("open", ""); await expect(second.getByText(/numaralı sandalyelerinizi/)).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "İade Koşulları" })).toHaveAttribute("href", "/iade");
});
test("iade sayfası taslak olduğunu açıkça söyler; hukuki sayfalar yer tutucudur", async ({ page }) => {
  await page.goto("/iade"); await expect(page.locator('[data-placeholder="policy"]')).toContainText("Bu metin taslaktır");
  await expect(page.locator("main").getByRole("link", { name: /KVKK/ })).toHaveAttribute("href", "/kvkk");
  for (const path of ["/kvkk", "/mesafeli-satis"]) { await page.goto(path); await expect(page.locator('[data-placeholder="legal"]')).toContainText("Bu metin yer tutucudur"); }
});
// `expectHeadingOrder` Task 3'ün `e2e/sayfa-yardimcilari.ts` dosyasındandır; T3 ile eşzamanlı koşuluyorsa bu spec T3 birleştikten sonra koşulur.
```

- [ ] **Step 2:** `npx vitest run tests/app/content.test.ts` → FAIL.
- [ ] **Step 3:** İçerik dosyalarını bilet1 dosyalarını okuyarak yaz (kod kopyalanmaz; yalnızca Türkçe metin alınır, `data-i18n` anahtarları ve satır içi stil taşınmaz); `content-page.tsx` ve beş sayfayı yaz.
- [ ] **Step 4:** Aynı vitest komutu + `npx vitest run tests/lint` → PASS. `npm run typecheck && npm run lint`. `E2E: e2e/sabit-sayfalar.spec.ts` → PASS.
- [ ] **Step 5:** Commit: `git add src/content/about.ts src/content/faq.ts src/content/refund.ts src/content/legal.ts src/components/content-page.tsx src/app/hakkimizda/page.tsx src/app/sss/page.tsx src/app/iade/page.tsx src/app/kvkk/page.tsx src/app/mesafeli-satis/page.tsx tests/app/content.test.ts e2e/sabit-sayfalar.spec.ts` — mesaj `feat(satis): hakkımızda, SSS ve iade sayfaları` + son satır `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`

---

### Task 8: Paket kapısı ve `main`'e birleştirme

- [ ] **Step 1:** `git rebase main` (çatışma çıkarsa sahiplik ihlali vardır: dur, entegratöre bildir).
- [ ] **Step 2 (paket kapısı, `satis/`):** `npm run typecheck && npm run lint && npm test && npm run build && npm run check:bundle && npm run test:e2e` (e2e şerit portlarıyla). `check:bundle` "Derleme çıktısında sır yok" yazmalı; `scripts/**` değiştirilmez.
- [ ] **Step 3 (erişilebilirlik ve mobil süpürme):** tüm yeni spec'lerde `expectHeadingOrder` ve `expectNoHorizontalOverflow` çağrıldığını doğrula (`/`, `/etkinlikler`, `/takvim`, `/etkinlik/<id>`, `/bilet/<belirteç>`, beş sabit sayfa). Elle: klavyeyle üst menü → karusel denetimleri → kişi sayısı → "Masa Seçimine Geç" sırası görünür odak halkasıyla dolaşılır; işletim sisteminde "hareketi azalt" açıkken karusel durur.
- [ ] **Step 4 (self-review):** `grep` ile doğrula: `src/` altında `Europe/Istanbul`, `fonts.googleapis`, `next/image` yok; `src/features/plan/` altında yalnızca `event-card.tsx` değişmiş (`git diff --stat main -- src/features/plan`); `src/lib/core`, `src/lib/image-url.ts`, `tests/helpers`, `e2e/support`, `package.json` değişmemiş; `id="masa-secimi"` ve `id="bilet-al"` kodda birebir var; `COLORS` 16 anahtar.
- [ ] **Step 5:** PR aç (`gh pr create`; gövde sonu `🤖 Generated with [Claude Code](https://claude.com/claude-code)`), yerel kapılar yeşilse sorulmadan birleştir (`gh pr merge --merge`). Sahibinden Coolify dağıtım günlüğü istenir: `satis` servisi derlendi ve ayağa kalktı mı.
- [ ] **Step 6:** Dalga 2'nin son birleştirmesiyse `main`'de bir kez `npm run test:cross` (P0 kuralı).

---

## Spec/P0 ile farklar

1. **`check:bundle` bir boyut eşiği değildir.** P0 "eşikleri değiştirilmez" der; `scripts/check-bundle.mjs` yalnızca sır sızıntısı ve ortam modülünün istemci paketine girmesini denetler. P3 "eşik" yerine şunu güvenceye alır: komut geçer ve liste sayfaları three.js parçası indirmez (Task 4 e2e).
2. **Kişi sayısı sorusunun sahibi.** P0 Task 5 "P3 gizleyebilir", "Açık noktaların çözümü 2" "`EventSales` sorar" der. P3 hiçbir durumda gizlemez ve soruyu `#bilet-al` formunda ayrıca sorar (Karar 3).
3. **Dondurulmuş `e2e/support/checkout.ts` seçim arayüzüne bağlı** ve sayfayı `?kisi=` olmadan açar; P0 "P4 ve P6 sayfayı her zaman `?kisi=` ile açar" der. P3 spec'leri bu yardımcıyı kullanmayı bırakır (Karar 6); yardımcının kendisi P4 birleşirken kırılabilir.
4. **Test klasörleri.** `event-card.tsx` P3'ündür ama `tests/features/plan/**` P4'ün; bileşen testleri için ayrılmış klasör yok. P3'ün tüm yeni birim testleri `tests/app/**` altındadır; `tests/features/plan/sale-state.test.ts`'e dokunulmaz (etiketler değişmez).
5. **`e2e/support/**` dondurulmuş**; P3'ün ortak e2e yardımcıları `e2e/sayfa-yardimcilari.ts`'tedir.
6. **bilet1'den alınmayanlar:** dil düğmesi/i18n (spec), sanatçı arama ve otel süzgeci (sözleşmede mekân alanı yok), "Sahneye Kalan Süre" geri sayımı, Google Haritalar çerçevesi (CSP `frame-src` ve üçüncü taraf), video döngüleri (görsel kullanılır), sosyal medya bağlantıları, logo dosyası, "Takvime Ekle"/"Yazdır" düğmeleri (yalnızca yazdırma stili var), kişi sayısı modalı (yerine JS'siz form; seçenekler bilet1'deki 1,2,3,4,5,6,8,12 yerine spec'teki tam liste).
7. **Takvim** bilet1'de ızgara + süzgeçtir; spec'e uyularak ay görünümü yazıldı (Karar 5).
8. **Yazı tipi ve palet** Karar 1–2: Plus Jakarta Sans yerine DM Sans, başlıklarda 600/700 yerine 500; iki paletten sayfa paleti.
9. **`index.html`** yalnızca `merit-bilet.html`'e yönlendirir; ana sayfa görünümü oradan alındı.
10. **`proxy.ts`** "public varlığı yok" varsayımıyla yazılmıştı; `fonts/` eşleştiriciden dışlandı.

## Entegratöre notlar

- **P4:** token adları aynı, **değerleri değişti**; `features/plan/three/palette.ts` gibi kendi sabitlerini bilet1 tonlarına çekmek P4'ün işidir. `Button`/`buttonClass` imzası aynı, görünüm hap biçimli oldu. Etkinlik sayfası `EventSales`'i her zaman `<section id="masa-secimi">` içinde çizer ve fiyat lejantı/başlık dışında hiçbir plan parçası çizmez. P3, `e2e/etkinlik.spec.ts`'ten "yakınlaştırma düğmeleri" testini çıkardı; karşılığı P4'ün plan spec'ine yazılmalı. `EventSales` `kisi` yokken kendi sorusunu sorarsa sayfada iki soru görünür (üstte form, altta bileşen); istenmiyorsa P4 `initialPartySize === undefined` iken soru yerine "kişi sayısını yukarıdan seçin" bağlantısı (`#bilet-al`) gösterebilir.
- **P6:** kartlardaki "Bilet Al" `/etkinlik/<id>#bilet-al`'a gider; masa seçimi adresi sözleşmedeki gibidir. Bilet sayfasında sandalye metni `Sandalye <no>` (tam eşleşme), yalnızca `seatNo !== null` iken.
- **P1:** görsel rotası çekirdek ucu yokken 404 → metin kartı verir; uç geldiğinde değişiklik gerekmez. Tarayıcı önbelleği `public, max-age=300`'dür: değiştirilen görsel sitede en çok 5 dk eski görünür.
- **Sahibine sorulacaklar:** (a) `/iade` ve `/sss` metinleri prototipten alındı (72 saat kuralı, ücretsiz vale, 3–5 iş günü iade); `/iade` "taslak" uyarısıyla yayınlanır — işletme onayı gerekir. (b) Alt bilgideki adres, telefon ve e-posta prototipten alındı; doğrulanmalı. (c) Site adı "Merit Royal Bilet"ten "Merit Entertainment"a çevrildi. (d) Logo istenirse varlık tablosuna eklenmeli.
- **Alt şerit:** T4 ∥ T5 ∥ T6 eşzamanlı koşulacaksa üç alt şerit portu gerekir; hepsi `e2e/sayfa-yardimcilari.ts`'i yalnızca içe aktarır.

## Self-review notları

- **Kapsam:** tema + kontrast testi (T1); yerel yazı tipleri, lisans, CSP uyumu (T1); saat yardımcıları (T1); görsel vekil rotası (T2); üst menü, alt bilgi, içeriğe geç, görsel yedeği, etkinlik kartı + DEMO rozeti (T3); `/`, `/etkinlikler`, `/takvim` (T4); `/etkinlik/[eventId]` görseller, site içeriği, kişi sayısı, `EventSales` bağlantısı (T5); ödeme/bilet/`/biletimi-bul` görünümü + `seatNo` (T6); `/hakkimizda`, `/sss`, `/iade`, `/kvkk`, `/mesafeli-satis` (T7); `check:bundle`, erişilebilirlik (odak, başlık sırası, reduced motion), mobil (T1, T3–T8). Plan/3B/seçim paneli yok.
- **Review Focus bağları:** 1 → T2 testleri; 2 → T3 `event-image` + T4 e2e; 3 → T1 tema testi; 4 → T5 birim + e2e; 5 → T1 `dateKeyOf`, T4 `month` + `slides` testleri.
- **Ad tutarlılığı:** `#bilet-al`, `#masa-secimi`, `kisi`, `ay`, `data-variant="text"`, `data-nav`, `data-placeholder="legal|policy"`, `EventImage`, `PosterFallback`, `HeroSlide`, `Month`, `openCheckout`, `expectHeadingOrder` görevler arasında aynı yazımla geçer.
- **Kodda doğrulananlar:** mevcut `COLORS` 14 anahtar ve `features/plan/*.tsx`'in kullandığı sınıflar (`text-ivory`, `text-muted`, `border-line`, `bg-surface-raised`, `border-gold`, `bg-surface`, `text-gold`, `border-gold-bright`, `bg-bg`, `bg-gold`, `bg-disabled-bg`, `border-ivory`); `tests/lib/theme.test.ts` `gold === "#d4af37"` ister (yeni palette aynı); `e2e/smoke.spec.ts` hesaplanan renk ve "Masa seç" bağlantısı bekliyor (T1, T3 günceller); `proxy.ts` eşleştiricisi `api/`'yi dışlıyor; `csp.ts` `font-src 'self' data:` ve `img-src 'self' data:` içeriyor; `satis/public/` yok; vitest ortamı `node`, bileşen testleri `// @vitest-environment jsdom` kullanıyor; Playwright tek proje `mobil` (375×812); sahte çekirdek varsayılan `startsAt` `2027-01-15T18:00:00.000Z` (Kıbrıs 20:00, Cuma); yeni palet kontrastları hesaplandı (en düşük 6,53:1).
- **Oran:** sekiz görev; adımlar imza, sabit metin ve test beklentisi taşır, gövde taşımaz.
