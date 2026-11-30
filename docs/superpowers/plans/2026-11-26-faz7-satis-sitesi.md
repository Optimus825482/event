# Herkese Açık Satış Sitesi `satis/` ve Canlı Masa Durumu (Faz 7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Misafirin telefonda etkinliği açıp salon planından masaya dokunduğu, kalan sandalyeyi ("5/8") görüp adet seçtiği, geri sayımlı ödeme adımından (demo) PNR'lı e-biletine ulaştığı ayrı bir Next.js uygulaması (`satis/`) kurmak; başka ziyaretçilerin tutma/satın almaları planda sayfa yenilenmeden görünür.

**Architecture:** `satis/` veritabanı olmayan, kendi `package.json`'ı olan ayrı bir uygulamadır; çekirdekle (`web/`) yalnızca satış API'si v1 (sözleşme §4.4) üzerinden, yalnızca sunucu tarafında ve paylaşılan sırla konuşur. Okuma yolu süreç içi tek uçuşlu önbellekten geçer (etkinlik listesi/ayrıntısı 30 sn, doluluk 3 sn); tarayıcı yalnızca `satis`'in `GET /api/durum/[eventId]` ucunu 5 sn ± 1 sn aralıkla sorgular. Yazma yolu (tutma, ödeme, bırakma, PNR araması) sunucu eylemleridir; tarayıcıya açık yazma API rotası yoktur. Plan 2B SVG'dir (sözleşme: 3B kapsam dışı); ürün sahibinin prototipindeki görsel dil (koyu lacivert zemin, altın `#d4af37`, fildişi metin, cam/altın düğmeler) SVG plana ve tüm sayfalara token'larla uygulanır. Testler sözleşme türlerinden kurulan sahte bir çekirdeğe karşı koşar; tek bir çapraz uygulama görevi gerçek çekirdek + `satis` ile tutma → demo ödeme → e-bilet akışını doğrular.

**Tech Stack:** Next.js 16.4.6 (App Router, server actions, `proxy.ts`), React 19.3.0, Tailwind CSS 4.3.3 (`@tailwindcss/turbopack`), Zod 4, `qrcode`, Vitest 5, Testing Library + jsdom, Playwright. Veritabanı, ORM, kimlik doğrulama, three.js **yok**.

**Spec:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` — §0, §1 "Faz 7" (kapsam + kabul 1–6), §4.4 (uçlar, türler, hata kodları, hız sınırları), §4.5 (PNR, sipariş belirteci), §5 (rotalar, `satis/` iskeleti), §6 (sahiplik), §7 (güvenlik, yük zinciri), §8 (karar 1, 2, 16, 17, 18, 25; risk 26, 27). `docs/merit-yeniden-yapilandirma-raporu.md` §1.1, §4.6, §4.7, §6.5.

## Global Constraints

- **Yollar:** aksi yazılmadıkça `satis/` köküne göredir; komutlar `satis/` içinde çalıştırılır. Depo kökündeki dosyalar `<kök>/…`, çekirdek dosyaları `web/…` diye yazılır.
- **Sahiplik (sözleşme §6.1):** bu faz yalnızca `satis/**` yaratır/değiştirir; ayrıca `<kök>/docker-compose.coolify.yaml`, `<kök>/docker-compose.yml`, `<kök>/DEPLOYMENT.md`, `<kök>/package.json` (yalnızca `satis` betikleri) değiştirilebilir. `web/**` altında **hiçbir dosya** değiştirilmez, yaratılmaz. Çekirdekte eksik/yanlış bir şey bulunursa görev durur ve entegratöre not bırakır (Faz 8 ve Faz 9 aynı anda paralel worktree'lerde çalışıyor).
- **Önkoşul:** Faz 4, 5, 6 `main`'dedir. Çekirdekten dayanılan her ad sözleşme §4.3–4.5'teki imzadır; adı tutmayan bir şey bulunursa görev durur (adı kendin uydurma).
- **Next.js:** `satis/AGENTS.md` geçerlidir: bu Next.js sürümünde API'ler, kurallar ve dosya yapısı eğitim verisinden farklıdır. Sayfa, rota işleyicisi, sunucu eylemi, `proxy.ts`, `next.config.ts` ya da metadata kodu yazmadan önce `satis/node_modules/next/dist/docs/` altındaki ilgili kılavuz okunur (özellikle: `params`'ın biçimi, `proxy` dosyası, önbellekleme/dinamik üretim, sunucu eylemleri, `headers()`).
- **Sır:** `SALES_API_SECRET` yalnızca sunucu ortamındadır. `NEXT_PUBLIC_` önekli hiçbir değişken tanımlanmaz. `src/lib/env.ts` ve `src/lib/core/client.ts` `"use client"` dosyalarından (dolaylı da olsa) içe aktarılmaz. Tarayıcı çekirdeğe doğrudan istek atmaz (CSP `connect-src 'self'`). Sır, parola ya da gerçek alan adı hiçbir dosyaya yazılmaz; testlerde sır koşu başına rastgele üretilir.
- **Kişisel veri:** PNR, e-posta, ad URL'ye, sorgu parametresine ya da günlüğe yazılmaz. Sipariş belirteçli sayfalar (`/odeme/*`, `/bilet/*`) ve `/biletimi-bul` `noindex`, `Cache-Control: no-store`; site genelinde `Referrer-Policy: no-referrer`.
- **Kart verisi yok:** hiçbir form kart alanı içermez; ödeme gövdesi yalnızca `{ provider: "demo", action }` taşır.
- **Dil ve saat:** arayüz metni, hata mesajı, test adı, kod yorumu Türkçe; tanımlayıcılar İngilizce. Saat dilimi yalnızca `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`); `Europe/Istanbul` yazılmaz. Çoklu dil yok.
- **Görsel dil ve kontrast:** renkler yalnızca `src/lib/theme.ts` token'larından gelir; bileşenlerde ham hex ve Tailwind'in varsayılan palet sınıfları (`text-white`, `bg-slate-…` vb.) kullanılmaz (Task 5 testi zorlar). Metin taşıyan her yüzey opak token rengidir (yarı saydam "cam" yalnızca metinsiz süslemede). Metin/zemin çiftleri WCAG 4.5:1'i, masa çerçevesi ve odak halkası 3:1'i geçer; eşik tutmuyorsa test gevşetilmez, ton değiştirilir. Sınıf birleştirme yalnızca `cn()` (`src/lib/cn.ts`) ile yapılır. Dokunma hedefi en az 44 px.
- **Hukuki metinler:** `/kvkk` ve `/mesafeli-satis` yer tutucudur; sayfada görünür "yer tutucu" uyarısı taşır ve gerçek metin sahibinden beklenir (içerik yazılmaz, uydurulmaz).
- **Demo:** demo ödeme yüzeylerinde görünür ibare birebir `DEMO - gerçek ödeme alınmadı`.
- **Şerit:** worktree şeridi `f7`. Çekirdek geliştirme portu 3070, çekirdek `E2E_PORT` 3460 / `E2E_PROD_PORT` 3461, veritabanları `eventflow_{dev,test,e2e}_f7`. `satis` geliştirme portu 3370 (`PORT`), `satis` E2E portu 3380 (`SATIS_E2E_PORT`), sahte çekirdek portu 3390 (`SATIS_FAKE_CORE_PORT`). Alt şerit k için her biri `+k`.
- **Git:** `git add -A` / `git add .` kullanılmaz; dosyalar tek tek yollarıyla eklenir. `docs/**`, `ilerleme.html`, `.superpowers/**`, `.env*` (yalnızca `satis/.env.example` hariç), `.next*`, `e2e/.state/**`, `test-results/**`, `playwright-report/**` commit edilmez. Her commit mesajının son satırı: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- **TDD:** her görevde önce başarısız test, sonra uygulama. Her görev sonunda: `npm run typecheck`, `npm run lint`, `npm test` yeşil. DRY, YAGNI: bu planda yazmayan soyutlama eklenmez.

## Kararlar

1. Karar: plan 2B SVG'dir; prototipteki three.js balo salonu sahnesi ve kamera ön ayarları yapılmaz, prototipin paleti ve düğme dili SVG plana uygulanır — sözleşme "2B SVG plandan masa + adet seçimi" der, "3B plan"ı Faz 7 kapsam dışı sayar, `satis` bağımlılıklarında three yoktur ve `satis` `web/` dosyalarını içe aktaramaz; 2B aynı zamanda düşük donanımlı telefonların yoludur — yanlışsa: `PlanSvg` ile aynı prop'ları alan bir `Plan3d` bileşeni, three bağımlılığı ve `web/src/features/venue/components/venue-3d-*` dosyalarının kopyası gerekir (≈1 görev + sözleşme değişikliği); model ve seçim mantığı değişmez.
2. Karar: grafiksiz yedek olarak plana ek "Liste" görünümü (satılabilir masalar, "5/8") — çok küçük ekran ve ekran okuyucu için plan şart olmasın — yanlışsa: tek bileşen silinir.
3. Karar: dağıtım, mevcut compose yığınına eklenen `satis` servisidir (Coolify'da aynı kaynağın ikinci servisi + ikinci alan adı); ayrı bir Coolify uygulaması değildir — sözleşme "compose servisi" der ve §7.8 çekirdeğe iç ağdan erişim ister — yanlışsa: `satis/Dockerfile` tek başına ayrı uygulama olarak da derlenir; o durumda `CORE_API_URL` herkese açık çekirdek adresi olur ve §7.8 yalıtımı kaybolur (yalnızca sır kalır).
4. Karar: çekirdeğin `/api/sales/*` yolu dışarıya, `web` servisine eklenen Traefik etiketleriyle (yüksek öncelikli yönlendirici + `replacepath`) kapatılır; `satis` çekirdeğe `http://eventflow-core:3000` iç ağ takma adıyla gider — çekirdek koduna dokunmadan §7.8'i sağlayan tek yer compose — yanlışsa (Coolify etiketi yok sayar ya da yönlendirici adları çakışırsa): yol dışarıdan 401 döner, tek koruma sır olur; sahibi dağıtım sonrası `curl` ile doğrular (Task 12).
5. Karar: bir sipariş tek masadan alınır (`items` tek öğe) — "masaya dokun, adet seç" akışı; sepet durumu gerekmez — yanlışsa: iki masa isteyen grup iki sipariş verir (IP başına 6 tutma / 10 dk sınırına takılabilir); sepet için seçim paneli ve `holdFlow` genişler, API değişmez.
6. Karar: yazma yolu sunucu eylemleridir; tarayıcıya açık `POST` rotası yoktur — sır sunucuda kalır, köken denetimi çerçeveden gelir — yanlışsa: yerel uygulama/başka istemci gerekirse rota işleyicileri eklenir (`flows.ts` aynen kullanılır).
7. Karar: çekirdeğin başarılı yanıtları çalışma zamanında şemayla doğrulanmaz; yalnızca sözleşme türleri kullanılır — `contract.ts`'teki Zod şema adları sözleşmede sabit değil; sapmayı dosya eşitliği testi ve çapraz e2e yakalar — yanlışsa: bozuk yanıt arayüzde çalışma zamanı hatası olur; `client.ts`'e `parse` eklenir.
8. Karar: `/api/durum/[eventId]` ve etkinlik sayfası yalnızca 30 sn önbellekli etkinlik listesinde bulunan kimlikler için çekirdeğe gider; önbellekler en çok 200 girdi tutar — rastgele kimliklerle önbellek delme saldırısı çekirdeğe ulaşmasın — yanlışsa: yeni satışa açılan etkinlik en çok 30 sn 404 görünür.
9. Karar: sahte çekirdek bellek içidir ve hem doğrudan (`handle`) hem HTTP (`listen`) ile kullanılır; Playwright'ta etkinlikler koşu başında bir kez tohumlanır — `satis` etkinlikleri 30 sn önbelleğe aldığı için koşu ortasında etkinlik değiştirmek testleri bekletir — yanlışsa: testler aynı etkinliğin masalarını paylaşır; her spec kendi masalarını kullanır.
10. Karar: çapraz e2e tohumu `satis/e2e-cross/seed-core.ts` içindedir ve çekirdeğin kendi `tsx`'iyle (`cwd: web/`) çalıştırılır; çekirdeğin test yardımcılarını (`tests/helpers/{factories,seating,planning}.ts`) dinamik içe aktarır — §6.1 Faz 7'ye `web/**` altında dosya vermez — yanlışsa (yol/takma ad çözümü kırılgan çıkarsa): tohum entegratör onayıyla `web/e2e/support/faz7.ts`'e taşınır.
11. Karar: yük betiğinde 300 tutma doğrudan çekirdeğe, her biri farklı `X-Sales-Client-Ip` ile gider; `availability` sayımı betiğin açtığı sayan vekilden yapılır — IP başına 6 tutma / 10 dk sınırı tek makineden 300 tutmayı engeller; sunucu eylemi betikle çağrılamaz — yanlışsa: tutma yolunda `satis` katmanı yük altında sınanmamış kalır (ince sarmalayıcı; risk düşük).
12. Karar: `satis` nonce'lu CSP'yi kendi `src/proxy.ts`'inde üretir (çekirdeğin kalıbı), web yazı tipi kullanmaz (sistem yazı tipi yığını) — kişisel veri toplayan herkese açık site; derleme dış ağa bağlı olmasın — yanlışsa: tüm sayfalar dinamik üretilir (zaten çekirdekten veri çekiyorlar); marka yazı tipi istenirse `next/font` + CSP güncellenir.
13. Karar: sözleşmedeki bağımlılık listesine `clsx`, `tailwind-merge` (`cn()`), `@tailwindcss/turbopack`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@vitejs/plugin-react` eklenir, sürümler `web/package.json` ile aynı — `cn()` ve bileşen testleri için — yanlışsa: bileşen testleri silinir, mantık saf işlevlerde kalır.
14. Karar: masalar sabit boyutla (`TABLE_SIZE = 40`; loca 48×36, dikdörtgen 40×24) ve tek düzlemde çizilir; `decor`/`lines` hoşgörülü ayrıştırılır, bozuk öğe atlanır — `PlanTablePublic` boyut ve kat taşımıyor — yanlışsa: F&B planındaki özel boyutlu/çok katlı yerleşim satış planında farklı ya da üst üste görünür; `v1`'e isteğe bağlı `size`/`floor` alanı gerekir.
15. Karar: DEMO ibaresi `order.demoNotice !== null` **ya da** etkinliğin `sale.demo === true` olması hâlinde gösterilir; metin `order.demoNotice ?? DEMO_NOTICE` — bekleyen siparişte `demoNotice`'in dolu olup olmadığı sözleşmede belirsiz — yanlışsa: ibare gereğinden fazla görünür (güvenli yön).
16. Karar: canlı görünürlük e2e'de 12 sn sınırıyla sınanır — zincir 6 sn (sorgulama + sapma) + 3 sn (`satis`) + 2 sn (çekirdek) = 11 sn'ye kadar çıkabilir — yanlışsa: ürün sahibi 8 sn'yi katı isterse sorgulama aralığı 3 sn'ye iner (yük 1,7 katı).
17. Karar: geri sayım sunucu saatine göre düzeltilir (sayfa `serverNow` taşır) — cihaz saati yanlış telefonlar — yanlışsa: yalnızca gösterim etkilenir; kesin kural çekirdektedir (`hold_expired`).
18. Karar: `DEPLOYMENT_CHECKLIST.md`'ye dokunulmaz (eski yığının belgesi); satış sitesi notları `DEPLOYMENT.md`'ye yazılır — yanlışsa: bir bölüm kopyalanır.

## Sözleşme sorunları

Hiçbirinde sessizce sapılmadı; en yakın okuma izlendi ve ilgili Karar'a bağlandı.

1. **3B plan çelişkisi.** Sözleşme §1 Faz 7 "2B SVG plan" der ve "3B plan"ı kapsam dışı sayar; ürün sahibinin masa seçimi prototipi three.js balo salonu + kamera ön ayarları ister. Sözleşme izlendi (Karar 1). Entegratör/ürün sahibi kararı gerekir.
2. **Dağıtım biçimi.** Görev tanımı "ikinci bir Coolify uygulaması" der; sözleşme §1/§6.1 "compose servisi" ve §7.8 iç ağ yalıtımı ister. Sözleşme izlendi (Karar 3).
3. **~8 sn iddiası.** Kabul 1 "5 sn sorgulama + 3 sn önbellek = ~8 sn" der; §7 zinciri 5 ± 1 sn + 3 sn + çekirdekte 2 sn (+ ara vekilde `stale-while-revalidate=5`) verir. Parametreler yazıldığı gibi uygulandı; test sınırı 12 sn (Karar 16).
4. **Yanlış atıf.** Kabul 3 hata tablosu için "§4.5" der; tablo §4.4'tedir. §4.4 kullanıldı.
5. **`contract.ts` kopyası.** "Birebir kopya" ancak dosya yalnızca `zod` içe aktarırsa `satis`'te derlenir; sözleşme bunu şart koşmuyor. Ayrıca Zod şemalarının dışa aktarım adları tanımsız. Task 2 bunu sınar; `zod` dışı içe aktarma varsa görev durur. Plan yalnızca §4.4'te adı geçen türlere ve `SALES_ERROR_CODES`'a dayanır (Karar 7).
6. **Plan verisi eksikleri.** `PlanTablePublic` masa boyutu ve kat taşımıyor; `decor`/`lines` `unknown[]` (Karar 14).
7. **`demoNotice` belirsizliği.** Bekleyen (`pending`) siparişte `isDemo`/`demoNotice` değeri tanımsız; ödeme sayfası ibareyi göstermek zorunda (Karar 15).
8. **Sahiplik tutarsızlığı.** §6.1 Faz 7'ye yalnızca `satis/**` verir; §6.2 "fazlar `e2e/support/<faz>.ts` ekler" der. Ayrıca §0 "yollar `web/` köküne göredir" derken Faz 7'nin değiştirebileceği dağıtım dosyaları depo kökündedir. Dar okuma izlendi: `web/**`'a dokunulmaz (Karar 10); dağıtım dosyaları kökte kabul edildi.
9. **§7.8 yalıtımının sahibi ve yöntemi yok.** Compose dosyalarının Dalga 3 sahibi Faz 7 olduğu için burada üstlenildi (Karar 4); Docker bu makinede yok, etiketler kapsayıcıda denenemez.
10. **Yük kabulü ile hız sınırı.** Kabul 6 "300 eşzamanlı tutma" ister; §4.4 IP başına 6 tutma / 10 dk verir. Betik farklı `X-Sales-Client-Ip` değerleri gönderir (Karar 11).

## Review Focus

1. **Sırrın tarayıcıya sızması** (`NEXT_PUBLIC_`, istemci bileşeninin `env`/`client` içe aktarması, statik üretimde yakalanma): içe aktarma grafiği testi (Task 3), tarayıcının çekirdek kökenine hiç istek atmadığı ve yanıtlarda sırrın geçmediği e2e (Task 7), derleme çıktısında nöbetçi sır taraması (Task 10).
2. **Önbellek sürüsü ve önbellek delme:** 100 eşzamanlı doluluk isteği çekirdeğe tek istek olur; 50 rastgele etkinlik kimliği çekirdeğe hiç `availability` isteği üretmez (Task 4); yük betiği çekirdeğe giden `availability` oranını ölçer (Task 11).
3. **Çift gönderim / idempotency anahtarı:** aynı seçimde yeniden deneme aynı `clientKey` ile tek sipariş üretir, seçim değişince anahtar yenilenir (Task 7); çift "Öde" tek ödeme ve aynı PNR (Task 8).
4. **İstemci IP sahteciliği:** `clientIp` yalnızca `TRUSTED_IP_HEADER`'ı okur; `x-forwarded-for` gönderen istemci hız sınırı anahtarını değiştiremez; başlık yokken `X-Sales-Client-Ip` hiç gönderilmez; okuma isteklerinde gönderilmez (Task 3).
5. **Belirteçli sayfaların ve PNR'ın sızması:** `/odeme/*`, `/bilet/*`, `/biletimi-bul` `noindex` + `no-store` + `no-referrer` (Task 1 saf test, Task 8 e2e); PNR aramasında yanlış soyad ile bilinmeyen PNR birebir aynı sonucu verir ve PNR URL'de hiç görünmez (Task 9).

---

## Yürütme sırası ve dosya sahipliği

Görevler sırayla, her biri yeni bir uygulayıcıyla yürütülür: `T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11 → T12`. (T8 ve T9 birbirinden bağımsızdır; T10 yalnızca T1'e dayanır. Entegratör isterse bunları alt şeritlerde eşzamanlı koşturabilir; ortak dosyaları `src/features/checkout/{schemas,flows,actions}.ts` yalnızca T7 ve T8'dedir.)

| Görev | Sahip olduğu dosyalar (hepsi `satis/` altında; "değiştirir" yazmayanlar yeni) |
| --- | --- |
| T1 | `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `AGENTS.md`, `.env.example`, `src/app/{layout.tsx,page.tsx,globals.css}`, `src/app/api/health/route.ts`, `src/proxy.ts`, `src/lib/{env,time-zone,format,cn,security-headers,csp}.ts`, `tests/lib/**`, `tests/app/health.test.ts`, `tests/lint/time-zone.test.ts`; değiştirir: `<kök>/package.json` |
| T2 | `src/lib/core/contract.ts`, `tests/helpers/fake-core.ts`, `tests/core/{contract-sync,fake-core}.test.ts` |
| T3 | `src/lib/core/{client,errors}.ts`, `src/lib/client-ip.ts`, `tests/core/{client,errors}.test.ts`, `tests/lib/client-ip.test.ts`, `tests/lint/server-only.test.ts` |
| T4 | `src/lib/cache.ts`, `src/features/plan/{read,durum}.ts`, `src/app/api/durum/[eventId]/route.ts`, `tests/lib/cache.test.ts`, `tests/features/plan/{read,durum}.test.ts` |
| T5 | `src/lib/theme.ts`, `src/components/ui/{button,notice}.tsx`, `src/components/{site-header,site-footer}.tsx`, `src/content/legal.ts`, `src/app/{kvkk,mesafeli-satis}/page.tsx`, `src/features/plan/sale-state.ts`, `src/features/plan/event-card.tsx`, `playwright.config.ts`, `e2e/global-setup.ts`, `e2e/support/{fake,layout}.ts`, `e2e/smoke.spec.ts`, `tests/lib/theme.test.ts`, `tests/lint/colors.test.ts`, `tests/features/plan/sale-state.test.ts`; değiştirir: `src/app/{layout.tsx,page.tsx,globals.css}` |
| T6 | `src/features/plan/{model,decor,table-style,view-math}.ts`, `src/features/plan/{use-pan-zoom.ts,plan-svg.tsx,plan-legend.tsx,plan-viewer.tsx}`, `src/app/etkinlik/[eventId]/{page.tsx,not-found.tsx}`, `tests/features/plan/{model,decor,table-style,view-math}.test.ts`, `tests/features/plan/plan-svg.test.tsx`, `e2e/etkinlik.spec.ts` |
| T7 | `src/features/plan/{quantity,poll,selection}.ts`, `src/features/plan/{use-availability.ts,selection-panel.tsx,table-list.tsx,event-sales.tsx}`, `src/features/checkout/{result,schemas,flows,actions}.ts`, `tests/features/plan/{quantity,poll,selection}.test.ts`, `tests/features/plan/use-availability.test.tsx`, `tests/features/checkout/hold-flow.test.ts`, `e2e/secim.spec.ts`; değiştirir: `src/app/etkinlik/[eventId]/page.tsx` |
| T8 | `src/features/checkout/{countdown,token,demo}.ts`, `src/features/checkout/{countdown.tsx,payment-form.tsx,order-summary.tsx}`, `src/app/odeme/[orderToken]/page.tsx`, `tests/features/checkout/{countdown,token,pay-flow}.test.ts`, `e2e/odeme.spec.ts`; değiştirir: `src/features/checkout/{schemas,flows,actions}.ts` |
| T9 | `src/features/ticket/{pnr,qr,lookup,actions}.ts`, `src/features/ticket/{ticket-card.tsx,lookup-form.tsx}`, `src/app/bilet/[orderToken]/page.tsx`, `src/app/biletimi-bul/page.tsx`, `tests/features/ticket/{pnr,qr,lookup}.test.ts`, `e2e/bilet.spec.ts` |
| T10 | `Dockerfile`, `.dockerignore`, `scripts/{bundle-scan,check-bundle}.mjs`, `tests/scripts/bundle-scan.test.ts`, `tests/deploy/compose.test.ts`; değiştirir: `<kök>/docker-compose.coolify.yaml`, `<kök>/docker-compose.yml` |
| T11 | `playwright.cross.config.ts`, `e2e-cross/{start-core.mjs,seed-core.ts,satis-akisi.spec.ts}`, `e2e-cross/support/state.ts`, `scripts/{load,load-lib}.mjs`, `tests/scripts/load-lib.test.ts` |
| T12 | değiştirir: `<kök>/DEPLOYMENT.md` |

Arayüz sözleşmesi: her görev yalnızca kendi Interfaces bloğunda yazan adlara dayanır. Çekirdekten gelen adlar `// SÖZLEŞME §4.4` yorumuyla işaretlenir.

---

### Task 1: İskelet, ortam, yardımcılar, sağlık ucu, güvenlik başlıkları

**Files:**
- Create: `package.json`, `package-lock.json` (üretilir), `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `AGENTS.md`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/api/health/route.ts`, `src/proxy.ts`, `src/lib/env.ts`, `src/lib/time-zone.ts`, `src/lib/format.ts`, `src/lib/cn.ts`, `src/lib/security-headers.ts`, `src/lib/csp.ts`
- Test: `tests/lib/{env,time-zone,format,security-headers,csp}.test.ts`, `tests/app/health.test.ts`, `tests/lint/time-zone.test.ts`
- Modify: `<kök>/package.json` (yalnızca `dev:satis`, `build:satis`, `test:satis` betikleri: `npm --prefix satis run dev|build|test`)

**Interfaces:**
- Consumes: yok (çekirdekten hiçbir şey). Örnek alınacak dosyalar (yalnızca okunur): `web/package.json`, `web/next.config.ts`, `web/tsconfig.json`, `web/eslint.config.mjs`, `web/src/lib/{csp,security-headers}.ts`, `web/src/proxy.ts`, `web/AGENTS.md`.
- Produces:
  - `package.json` sürümleri (birebir): `next` `16.4.6`, `react` / `react-dom` `19.3.0`, `zod` `^4.6.7`, `qrcode` `^1.5.4`, `clsx` `^2.1.1`, `tailwind-merge` `^3.7.1`; dev: `tailwindcss` `4.3.3`, `@tailwindcss/turbopack` `4.3.3`, `typescript` `^5`, `@types/node` `^24.19.2`, `@types/react` `^19`, `@types/react-dom` `^19`, `@types/qrcode` `^1.5.6`, `eslint` `^9`, `eslint-config-next` `16.4.6`, `vitest` `^5.1.1`, `@vitejs/plugin-react` `^6.3.0`, `@testing-library/react` `^16.3.3`, `@testing-library/jest-dom` `^8.0.0`, `jsdom` `^31.0.1`, `@playwright/test` `^1.65.1`. `"type": "module"`, `"private": true`. Betikler: `dev` (`next dev`), `build`, `start`, `typecheck` (`tsc --noEmit`), `lint` (`eslint`), `test` (`vitest run`), `test:e2e` (`playwright test`), `test:cross` (`playwright test -c playwright.cross.config.ts`), `check:bundle` (`node scripts/check-bundle.mjs`), `load` (`node scripts/load.mjs`).
  - `next.config.ts`: `distDir: process.env.NEXT_DIST_DIR || ".next"`, `output: "standalone"`, `poweredByHeader: false`, `headers()` → `securityHeaders(production)`, `turbopack` bloğu `web/next.config.ts` ile aynı (`root`, `*.css` kuralı). `tsconfig.json`: `web/tsconfig.json` ile aynı seçenekler (`strict`, `noUncheckedIndexedAccess`, `@/*` → `./src/*`).
  - `vitest.config.ts`: `@` takma adı, `environment: "node"`, `include: ["tests/**/*.test.{ts,tsx}"]`, `test.env`: `CORE_API_URL=http://core.test`, `SALES_API_SECRET=test-secret-test-secret-test-secret-0123`, `SITE_URL=http://localhost:3370`, `NODE_ENV=test`.
  - `src/lib/env.ts`: `type SatisEnv = { CORE_API_URL: string; SALES_API_SECRET: string; SITE_URL: string; TRUSTED_IP_HEADER: string | undefined }`; `parseEnv(source: Record<string, string | undefined>): SatisEnv` (hata: `Error("Geçersiz ortam değişkenleri: <alan: neden; …>")`); `export const env: SatisEnv = parseEnv(process.env)`. Kurallar: `CORE_API_URL` http/https URL, sondaki `/` atılır; `SALES_API_SECRET` en az 32 karakter; `SITE_URL` URL, `NODE_ENV=production` iken `https://`; `TRUSTED_IP_HEADER` küçük harfe çevrilir, üretimde zorunlu; kaynakta `NEXT_PUBLIC_` ile başlayıp `SECRET` içeren herhangi bir anahtar varsa hata "Sır NEXT_PUBLIC_ önekiyle verilemez".
  - `src/lib/time-zone.ts`: `APP_TIME_ZONE = "Asia/Famagusta"`; `formatEventWhen(iso: string): string` — `"31 Aralık 2026 Perşembe · 21:00"` biçimi (tarih ve saat iki ayrı `Intl.DateTimeFormat("tr-TR", { timeZone: APP_TIME_ZONE, … })` çıktısının `" · "` ile birleşimi).
  - `src/lib/format.ts`: `formatMoney(amount: string, currency: string): string` — `tr-TR` sayı biçimi (iki ondalık) + boşluk + simge (`TRY → ₺`, `EUR → €`, `USD → $`, `GBP → £`, diğerleri kodun kendisi); `multiplyMoney(amount: string, quantity: number): string` (kuruş tam sayısıyla; kayan nokta yok).
  - `src/lib/cn.ts`: `cn(...inputs: ClassValue[]): string` (`twMerge(clsx(inputs))`).
  - `src/lib/security-headers.ts`: `type HeaderEntry = { key: string; value: string }`; `securityHeaders(production: boolean): HeaderEntry[]`; `PRIVATE_PATH_PREFIXES = ["/odeme", "/bilet", "/biletimi-bul"] as const`; `isPrivatePath(pathname: string): boolean`; `privateHeaders(): HeaderEntry[]` (`X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store`).
  - `src/lib/csp.ts`: `generateNonce(): string`, `buildCsp(options: { nonce: string; production: boolean }): string`.
  - `src/proxy.ts`: her istekte nonce'lu CSP; `isPrivatePath` ise `privateHeaders()` eklenir. `/api/*` yanıtlarına CSP eklenmez.
  - `GET /api/health` → `200 { "status": "ok" }`, çekirdeğe istek atmaz.

- [ ] **Step 1: İskeleti kur.** `satis/` klasörünü ve yapılandırma dosyalarını yaz; `npm install` (yalnızca `satis/` içinde; `package-lock.json` üretilir). `AGENTS.md` içeriği `web/AGENTS.md` ile aynı bloktur. `.env.example` dört anahtarı değersiz/örnek yerel değerle ve Türkçe açıklamayla taşır (gerçek sır yok). Geçici `src/app/page.tsx` yalnızca `<main>` içinde site adını basar (Task 5 değiştirir). Next kılavuzlarından `proxy`, `headers` ve yapılandırma sayfalarını oku.
- [ ] **Step 2: Başarısız testleri yaz**

```ts
// tests/lib/env.test.ts
const ok = { CORE_API_URL: "http://core:3000/", SALES_API_SECRET: "s".repeat(32), SITE_URL: "http://localhost:3370", NODE_ENV: "test" };
it("geçerli ortamı ayrıştırır ve sondaki eğik çizgiyi atar", () =>
  expect(parseEnv(ok)).toEqual({ CORE_API_URL: "http://core:3000", SALES_API_SECRET: "s".repeat(32), SITE_URL: "http://localhost:3370", TRUSTED_IP_HEADER: undefined }));
it("31 karakterlik sır reddedilir", () => expect(() => parseEnv({ ...ok, SALES_API_SECRET: "s".repeat(31) })).toThrow(/SALES_API_SECRET/));
it("üretimde http SITE_URL reddedilir", () => expect(() => parseEnv({ ...ok, NODE_ENV: "production", TRUSTED_IP_HEADER: "x-real-ip" })).toThrow(/SITE_URL/));
it("üretimde TRUSTED_IP_HEADER zorunludur", () => expect(() => parseEnv({ ...ok, NODE_ENV: "production", SITE_URL: "https://bilet.example" })).toThrow(/TRUSTED_IP_HEADER/));
it("başlık adı küçük harfe çevrilir", () => expect(parseEnv({ ...ok, TRUSTED_IP_HEADER: "X-Real-IP" }).TRUSTED_IP_HEADER).toBe("x-real-ip"));
it("sır NEXT_PUBLIC_ önekiyle verilemez", () =>
  expect(() => parseEnv({ ...ok, NEXT_PUBLIC_SALES_API_SECRET: "x" })).toThrow("Sır NEXT_PUBLIC_ önekiyle verilemez"));

// tests/lib/time-zone.test.ts
it("etkinlik zamanı Kıbrıs saatiyle yazılır (kış, UTC+2)", () => expect(formatEventWhen("2026-12-31T19:00:00Z")).toBe("31 Aralık 2026 Perşembe · 21:00"));
it("yaz saatinde UTC+3", () => expect(formatEventWhen("2027-07-10T18:30:00Z")).toBe("10 Temmuz 2027 Cumartesi · 21:30"));

// tests/lint/time-zone.test.ts
it("src altında Europe/Istanbul geçmez", /* src/** dosyaları okunur; hiçbirinde "Europe/Istanbul" yok */);

// tests/lib/format.test.ts
it.each([["1250.00", "TRY", "1.250,00 ₺"], ["99.5", "EUR", "99,50 €"], ["10.00", "CHF", "10,00 CHF"]])("formatMoney(%s, %s) = %s", (a, c, out) => expect(formatMoney(a, c)).toBe(out));
it.each([["1250.50", 3, "3751.50"], ["0.10", 3, "0.30"], ["4000.00", 1, "4000.00"]])("multiplyMoney(%s, %i) = %s", (a, q, out) => expect(multiplyMoney(a, q)).toBe(out));

// tests/lib/security-headers.test.ts
it("site genelinde no-referrer, çerçeve yasağı; HSTS yalnızca üretimde", () => {
  const dev = securityHeaders(false); const prod = securityHeaders(true);
  expect(dev).toContainEqual({ key: "Referrer-Policy", value: "no-referrer" });
  expect(dev).toContainEqual({ key: "X-Frame-Options", value: "DENY" });
  expect(dev).toContainEqual({ key: "X-Content-Type-Options", value: "nosniff" });
  expect(dev.some((h) => h.key === "Strict-Transport-Security")).toBe(false);
  expect(prod.some((h) => h.key === "Strict-Transport-Security")).toBe(true);
});
it.each([["/odeme/abc.def", true], ["/bilet/abc.def", true], ["/biletimi-bul", true], ["/", false], ["/etkinlik/x", false], ["/biletler", false], ["/kvkk", false]])(
  "isPrivatePath(%s) = %s", (p, out) => expect(isPrivatePath(p)).toBe(out));
it("belirteçli sayfalar noindex ve no-store alır", () => expect(privateHeaders()).toEqual([
  { key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-store" }]));

// tests/lib/csp.test.ts
it("tarayıcı yalnızca kendi kökenine bağlanabilir", () => {
  const csp = buildCsp({ nonce: "N", production: true });
  expect(csp).toContain("connect-src 'self'"); expect(csp).toContain("script-src 'self' 'nonce-N' 'strict-dynamic'");
  expect(csp).toContain("frame-ancestors 'none'"); expect(csp).toContain("form-action 'self'"); expect(csp).not.toContain("unsafe-eval");
});
it("geliştirmede unsafe-eval yalnızca script-src içindedir", () => expect(buildCsp({ nonce: "N", production: false })).toMatch(/script-src[^;]*'unsafe-eval'/));

// tests/app/health.test.ts
it("sağlık ucu çekirdeğe gitmeden 200 döner", async () => {
  const spy = vi.spyOn(globalThis, "fetch");
  const res = await GET(); expect(res.status).toBe(200); expect(await res.json()).toEqual({ status: "ok" }); expect(spy).not.toHaveBeenCalled();
});
```

- [ ] **Step 3:** `npx vitest run` → FAIL (modüller yok).
- [ ] **Step 4:** Modülleri yaz (`buildCsp` yönergeleri `web/src/lib/csp.ts` ile aynı; `media-src` ve `worker-src` yok, `img-src 'self' data:`). → PASS.
- [ ] **Step 5:** `PORT=3370 npm run dev` ile aç: `/` ve `/api/health` yanıt veriyor; yanıt başlıklarında CSP, `Referrer-Policy: no-referrer` var. `npm run typecheck && npm run lint && npm test && npm run build` → yeşil (derleme için `.env.local` ya da komut ortamında yer tutucu `CORE_API_URL`, `SALES_API_SECRET`, `SITE_URL`).
- [ ] **Step 6:** Commit (dosyalar tek tek): `feat(satis): uygulama iskeleti, ortam doğrulaması ve güvenlik başlıkları`

---

### Task 2: Sözleşme kopyası ve sahte çekirdek

**Files:**
- Create: `src/lib/core/contract.ts` (kopya), `tests/helpers/fake-core.ts`
- Test: `tests/core/contract-sync.test.ts`, `tests/core/fake-core.test.ts`

**Interfaces:**
- Consumes (SÖZLEŞME §4.4, çekirdek dosyası `web/src/features/sales-api/contract.ts`; yalnızca kopyalanır): türler `EventCard`, `SaleState`, `EventDetail`, `PlanTablePublic`, `Availability`, `OrderResponse` (= `OrderView & { orderToken: string; demoNotice: string | null }`), `SaleCategory` (`"standard" | "premium" | "vip"`), `SalesErrorCode`; sabit `SALES_ERROR_CODES`. Hata gövdesi `{ error: { code: string; message: string; details?: object } }`. Uçlar 1–8 ve durum kodları §4.4 tablosundaki gibidir.
- Produces (`tests/helpers/fake-core.ts`; sözleşme türleriyle tiplenir, tür sapması `typecheck`'i kırar):
  - `type FakeTable = PlanTablePublic`
  - `type FakeEventSeed = { id?: string; name?: string; startsAt?: string; saleState?: SaleState; demo?: boolean; holdMinutes?: number; maxSeatsPerOrder?: number; blockSingleLeftover?: boolean; currency?: string; prices?: Partial<Record<SaleCategory, string>>; tables?: FakeTable[]; decor?: unknown[]; lines?: unknown[] }` — varsayılanlar: `saleState "open"`, `demo true`, `holdMinutes 10`, `maxSeatsPerOrder 12`, `blockSingleLeftover true`, `currency "TRY"`, fiyatlar `standard "1500.00"`, `premium "2500.00"`, `vip "4000.00"`, `tables = defaultTables()`.
  - `defaultTables(): FakeTable[]` — `A1`…`A6` (standard, 8), `P1`…`P3` (premium, 8), `V1`, `V2` (vip, 6), `L1` (loca, vip, 6, `wholeOnly: true`), `C1`, `C2` (`sellable: false`, `category: null`, `seats: null`); kimlikler sabit UUID'ler, koordinatlar 1200×800 tuvalde çakışmasız.
  - `type FakeRequest = { method: string; path: string; authorization: string | null; clientIp: string | null }`
  - `type FakeCore = { readonly secret: string; readonly requests: FakeRequest[]; addEvent(seed?: FakeEventSeed): EventDetail; free(eventId: string, tableId: string): number; holdAs(eventId: string, tableId: string, quantity: number): OrderResponse; expireOrder(orderToken: string): void; advance(ms: number): void; failNext(pathPattern: RegExp, status: number): void; resetOrders(): void; handle(request: Request): Promise<Response>; listen(port: number): Promise<{ url: string; close(): Promise<void> }> }`
  - `createFakeCore(options?: { secret?: string; now?: () => number }): FakeCore`
  - HTTP denetim uçları (yalnızca `listen` ile; sır istemez, Playwright kullanır): `POST /__fake/events` (gövde `FakeEventSeed` → `EventDetail`), `POST /__fake/hold-as` (`{ eventId, tableId, quantity }`), `POST /__fake/expire-order` (`{ orderToken }`), `POST /__fake/fail-next` (`{ pattern, status }`), `POST /__fake/reset-orders`, `GET /__fake/requests`.

Sahte çekirdeğin kuralları (sırayla; sözleşmenin kopyası, fazlası değil): sır yok/yanlış → `401 unauthorized`. Tutma: etkinlik yok → `404 event_not_found`; `saleState !== "open"` → `409 sales_closed`; aynı `clientKey` → `200` aynı sipariş; 5'ten fazla masa ya da toplam adet > `maxSeatsPerOrder` → `409 limit_exceeded`; masa yok/`sellable` değil → `409 table_not_sellable`; kategorinin fiyatı yok → `409 price_missing`; `wholeOnly` iken (`free < seats` ya da `quantity !== seats`) → `409 whole_table_required` (`details { tableId, seats }`); `quantity > free` → `409 seats_unavailable` (`details { tableId, free }`); `blockSingleLeftover` ve `free − quantity === 1` → `409 leaves_single_seat` (`details { tableId }`); başarı → `201`, `holdExpiresAt = now + holdMinutes`. Sipariş okuma: belirteç tanınmıyor → `404 order_not_found`; süresi geçen bekleyen sipariş `expired` olur ve sandalyeleri bırakır. Ödeme: gövdede eksik alıcı alanı/`acceptTerms !== true` → `400 invalid` (`details.fieldErrors`); `expired` → `409 hold_expired`; `decline` → `402 payment_declined` (sipariş `pending` kalır); `approve` → `paid`, 8 karakterlik PNR (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ` alfabesi), adet kadar `tickets`, `isDemo: true`, `demoNotice: "DEMO - gerçek ödeme alınmadı"`; tekrar → aynı yanıt. `DELETE`: ödenmiş → `409 already_paid`; bekleyen → `204`. Arama: PNR (boşluk/tire atılmış, büyük harf) + soyad (Türkçe büyük harf) eşleşirse `{ orderToken }`, değilse `404 order_not_found`. Yanıtlarda alıcı bilgisi yoktur.

- [ ] **Step 1: Sözleşmeyi kopyala.** `web/src/features/sales-api/contract.ts` dosyasını bayt bayt `src/lib/core/contract.ts`'e kopyala (elle düzenleme yok). Dosya `zod` dışında bir şey içe aktarıyorsa ya da yukarıdaki tür/sabit adlarından biri yoksa **dur**, entegratöre bildir (sözleşme §6.3: "F7 değişiklik isterse durur").
- [ ] **Step 2: Başarısız eşitlik testini yaz** (`tests/core/contract-sync.test.ts`)

```ts
const read = (p: string) => readFileSync(resolve(import.meta.dirname, p), "utf8").replace(/\r\n/g, "\n");
it("contract.ts çekirdektekiyle birebir aynıdır", () =>
  expect(read("../../src/lib/core/contract.ts")).toBe(read("../../../web/src/features/sales-api/contract.ts")));
it("contract.ts yalnızca zod içe aktarır", () => {
  const sources = [...read("../../src/lib/core/contract.ts").matchAll(/^\s*import[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);
  expect(sources.filter((s) => s !== "zod")).toEqual([]);
});
it("hata kodları sözleşmedeki 17 koddur", () => expect([...SALES_ERROR_CODES].sort()).toEqual([
  "already_paid", "event_not_found", "hold_expired", "invalid", "leaves_single_seat", "limit_exceeded", "order_not_found",
  "payment_declined", "payments_disabled", "price_missing", "rate_limited", "sales_api_disabled", "sales_closed",
  "seats_unavailable", "table_not_sellable", "unauthorized", "whole_table_required"]));
```

- [ ] **Step 3: Başarısız sahte çekirdek testlerini yaz** (`tests/core/fake-core.test.ts`; `call(fake, method, path, body?, headers?)` yardımcısı `fake.handle(new Request("http://core.test" + path, …))` çağırır ve varsayılan olarak doğru `Authorization` başlığını ekler)

```ts
it("sırsız istek 401 unauthorized döner", /* Authorization yok → 401, body.error.code "unauthorized" */);
it("liste ve ayrıntı: masalar sözleşme alanlarını taşır, satılamaz masada kategori ve sandalye null", /* C1 → sellable false, category null, seats null */);
it("doluluk yalnızca satılabilir masaları verir", /* tables uzunluğu 12; C1, C2 yok; A1 free 8 */);
it("tutma 201 döner ve doluluğu düşürür", /* A1 ×3 → 201, status "pending", free(A1) 5, items[0] { tableLabel "A1", quantity 3, unitPrice "1500.00" }, total "4500.00" */);
it("aynı clientKey aynı siparişi 200 ile döndürür", /* iki çağrı → ikincisi 200, aynı orderToken, free(A1) hâlâ 5 */);
it("yetersiz sandalye: seats_unavailable ve kalan sayı", /* holdAs A2 ×6; A2 ×3 → 409, details { tableId, free: 2 } */);
it("tek sandalye bırakan adet reddedilir, masanın tamamı serbesttir", /* A3 ×7 → 409 leaves_single_seat; A3 ×8 → 201 */);
it("loca yalnızca bütün alınır", /* L1 ×2 → 409 whole_table_required details { seats: 6 }; L1 ×6 → 201 */);
it("satış kapalıyken tutma 409 sales_closed", /* saleState "closed" etkinlik */);
it("süresi dolan tutma sandalyeyi bırakır ve ödenemez", /* advance(10 dk + 1 sn) → GET status "expired", free(A1) 8, pay → 409 hold_expired */);
it("ödeme: reddet 402 ve sipariş bekler; onay PNR ve kişi başı bilet üretir; tekrar aynı sonucu verir",
  /* decline → 402 payment_declined, GET status "pending"; approve → paid, pnr /^[2-9A-HJ-NP-Z]{8}$/, tickets.length === quantity,
     demoNotice "DEMO - gerçek ödeme alınmadı"; ikinci approve → aynı pnr */);
it("onay kutusu olmadan ödeme 400 invalid", /* acceptTerms false → details.fieldErrors.acceptTerms tanımlı */);
it("bırakma: bekleyen 204 ve sandalyeler döner; ödenmiş 409 already_paid");
it("PNR araması: doğru soyadla belirteç, yanlış soyad ve bilinmeyen PNR aynı 404", /* "abcd-2345" biçimi ve küçük harf soyad da eşleşir */);
it("yanıtlar alıcı bilgisi taşımaz", /* ödeme sonrası JSON.stringify(body) e-postayı ve soyadı içermez */);
it("istek günlüğü yöntemi, yolu ve X-Sales-Client-Ip başlığını kaydeder");
it("listen: HTTP üzerinden aynı davranış ve denetim uçları", /* listen(0) → fetch(url + "/api/sales/v1/events") 200; POST /__fake/hold-as sonrası doluluk düşer; close() */);
```

- [ ] **Step 4:** `npx vitest run tests/core` → FAIL. `tests/helpers/fake-core.ts`'i yaz → PASS.
- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `test(satis): satış API sözleşmesi kopyası ve sahte çekirdek`

---

### Task 3: Çekirdek istemcisi, hata çevirisi, istemci IP'si

**Files:**
- Create: `src/lib/core/client.ts`, `src/lib/core/errors.ts`, `src/lib/client-ip.ts`
- Test: `tests/core/client.test.ts`, `tests/core/errors.test.ts`, `tests/lib/client-ip.test.ts`, `tests/lint/server-only.test.ts`

**Interfaces:**
- Consumes: Task 2 `contract.ts` türleri ve `SALES_ERROR_CODES`; `createFakeCore` (`fake.handle`, `fake.requests`, `fake.failNext`); Task 1 `env`. Çekirdek kuralları (SÖZLEŞME §4.4): kimlik `Authorization: Bearer <SALES_API_SECRET>`; yazma isteklerinde `X-Sales-Client-Ip`; `429`'da `Retry-After` başlığı; yollar `/api/sales/v1/events`, `/events/{eventId}`, `/events/{eventId}/availability`, `POST /orders`, `GET|DELETE /orders/{orderToken}`, `POST /orders/{orderToken}/pay`, `POST /orders/lookup`.
- Produces:
  - `errors.ts`: `type SiteErrorCode = SalesErrorCode | "core_unreachable"`; `class CoreError extends Error { readonly code: SiteErrorCode; readonly status: number; readonly details: Record<string, unknown> | undefined; readonly retryAfterSeconds: number | undefined }`; `ERROR_MESSAGES: Record<SiteErrorCode, string>`; `messageFor(error: { code: SiteErrorCode; details?: Record<string, unknown>; retryAfterSeconds?: number }): string`.
  - `client.ts`: `type WriteContext = { clientIp: string | null }`; `type HoldInput = { eventId: string; items: { tableId: string; quantity: number }[]; clientKey: string }`; `type PayInput = { buyer: { firstName: string; lastName: string; email: string; phone?: string }; acceptTerms: true; payment: { provider: "demo"; action: "approve" | "decline" } }`; `type CoreClient = { listEvents(): Promise<EventCard[]>; getEvent(eventId: string): Promise<EventDetail>; getAvailability(eventId: string): Promise<Availability>; createHold(input: HoldInput, ctx: WriteContext): Promise<OrderResponse>; getOrder(orderToken: string): Promise<OrderResponse>; payOrder(orderToken: string, input: PayInput, ctx: WriteContext): Promise<OrderResponse>; releaseOrder(orderToken: string, ctx: WriteContext): Promise<void>; lookupOrder(input: { pnr: string; lastName: string }, ctx: WriteContext): Promise<{ orderToken: string }> }`; `createCoreClient(config: { baseUrl: string; secret: string; fetch?: typeof fetch; timeoutMs?: number }): CoreClient` (varsayılan zaman aşımı 8000 ms; otomatik yeniden deneme yok; `cache: "no-store"`); `getCore(): CoreClient` (`env`'den, tekil).
  - `client-ip.ts`: `clientIp(headers: Headers, trustedHeader: string | undefined): string | null` — yalnızca `trustedHeader` okunur; değer virgüllüyse ilk parça; `node:net` `isIP` geçmezse `null`.

Mesajlar (`ERROR_MESSAGES`, birebir): `invalid` "Bilgileri kontrol edip tekrar deneyin." · `unauthorized` "Satış sistemi şu anda kullanılamıyor." · `payment_declined` "Ödeme reddedildi. Süreniz dolana kadar yeniden deneyebilirsiniz." · `event_not_found` "Etkinlik bulunamadı ya da satışta değil." · `order_not_found` "Sipariş bulunamadı." · `sales_closed` "Bu etkinlik için satış şu anda kapalı." · `seats_unavailable` "Bu masa az önce doldu. Lütfen başka bir masa seçin." · `leaves_single_seat` "Bu adet masada tek boş sandalye bırakıyor. Lütfen adedi değiştirin." · `whole_table_required` "Bu masa yalnızca bütün olarak alınabilir." · `table_not_sellable` "Bu masa satışta değil." · `limit_exceeded` "Tek siparişte alınabilecek adet aşıldı." · `price_missing` "Bu masanın fiyatı henüz belirlenmedi." · `hold_expired` "Süreniz doldu. Masayı yeniden seçmeniz gerekiyor." · `already_paid` "Bu siparişin ödemesi zaten alınmış." · `rate_limited` "Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin." · `payments_disabled` "Ödeme şu anda alınamıyor." · `sales_api_disabled` "Satış sistemi şu anda kullanılamıyor." · `core_unreachable` "Satış sistemine ulaşılamıyor. Lütfen biraz sonra tekrar deneyin."
`messageFor` ayrıntıyla zenginleştirir: `seats_unavailable` + `details.free > 0` → `` `Bu masada yalnızca ${free} boş sandalye kaldı.` ``; `whole_table_required` + `details.seats` → `` `Bu masa yalnızca bütün olarak (${seats} kişilik) alınabilir.` ``; `rate_limited` + `retryAfterSeconds` → `` `Çok fazla deneme yapıldı. ${Math.ceil(s / 60)} dakika sonra tekrar deneyin.` ``. Çekirdeğin `message` alanı kullanıcıya gösterilmez.

İstemci hata eşlemesi: 2xx dışı ve gövdede geçerli `error.code` (`SALES_ERROR_CODES` içinde) → `CoreError(code, status, details)`; ağ hatası, zaman aşımı, JSON olmayan gövde, bilinmeyen kod → `CoreError("core_unreachable", status ya da 0)`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/core/client.test.ts — kurulum: fake = createFakeCore(); client = createCoreClient({ baseUrl: "http://core.test",
//   secret: fake.secret, fetch: (input, init) => fake.handle(new Request(input, init)) }); ev = fake.addEvent();
it("her istek Bearer sırrını taşır", async () => { await client.listEvents(); expect(fake.requests.at(-1)?.authorization).toBe(`Bearer ${fake.secret}`); });
it("okuma isteklerinde X-Sales-Client-Ip gönderilmez", async () => {
  await client.listEvents(); await client.getEvent(ev.id); await client.getAvailability(ev.id);
  expect(fake.requests.every((r) => r.clientIp === null)).toBe(true);
});
it("yazma isteği güvenilir IP'yi iletir; IP yoksa başlık hiç gönderilmez", async () => {
  await client.createHold(hold("A1", 2), { clientIp: "203.0.113.7" }); expect(fake.requests.at(-1)?.clientIp).toBe("203.0.113.7");
  await client.createHold(hold("A2", 2), { clientIp: null }); expect(fake.requests.at(-1)?.clientIp).toBeNull();
});
it("409 hata gövdesi kod ve ayrıntıyla CoreError olur", async () => {
  fake.holdAs(ev.id, id("A2"), 6);
  await expect(client.createHold(hold("A2", 3), ctx)).rejects.toMatchObject({ code: "seats_unavailable", status: 409, details: { tableId: id("A2"), free: 2 } });
});
it("429 Retry-After saniyesini taşır", /* fetch sahtesi 429 + Retry-After: 120 + rate_limited gövdesi → { code: "rate_limited", retryAfterSeconds: 120 } */);
it("ağ hatası core_unreachable olur", /* fetch reddeder → { code: "core_unreachable", status: 0 } */);
it("JSON olmayan 500 core_unreachable olur", /* fake.failNext(/events/, 500) → { code: "core_unreachable", status: 500 } */);
it("bilinmeyen hata kodu core_unreachable olur", /* gövde { error: { code: "yeni_kod" } } */);
it("zaman aşımında core_unreachable ile reddeder", /* timeoutMs: 20, fetch hiç çözülmez */);
it("sipariş belirteci yolda kodlanır", /* getOrder("a/b.c") → son isteğin yolu "/api/sales/v1/orders/a%2Fb.c" */);
it("bırakma 204'te değer döndürmez", async () => { const o = await client.createHold(hold("A3", 2), ctx); await expect(client.releaseOrder(o.orderToken, ctx)).resolves.toBeUndefined(); });
it("ödeme gövdesi yalnızca alıcı, onay ve demo eylemi taşır", /* fetch sahtesi gövdeyi yakalar → Object.keys sıralı ["acceptTerms","buyer","payment"]; payment { provider: "demo", action: "approve" } */);

// tests/core/errors.test.ts
it("her sözleşme kodunun boş olmayan Türkçe mesajı vardır", () => { for (const code of [...SALES_ERROR_CODES, "core_unreachable"] as const) expect(ERROR_MESSAGES[code].length).toBeGreaterThan(10); });
it.each([
  [{ code: "seats_unavailable", details: { free: 2 } }, "Bu masada yalnızca 2 boş sandalye kaldı."],
  [{ code: "seats_unavailable", details: { free: 0 } }, "Bu masa az önce doldu. Lütfen başka bir masa seçin."],
  [{ code: "whole_table_required", details: { seats: 6 } }, "Bu masa yalnızca bütün olarak (6 kişilik) alınabilir."],
  [{ code: "rate_limited", retryAfterSeconds: 130 }, "Çok fazla deneme yapıldı. 3 dakika sonra tekrar deneyin."],
  [{ code: "rate_limited" }, "Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin."],
  [{ code: "hold_expired" }, "Süreniz doldu. Masayı yeniden seçmeniz gerekiyor."],
] as const)("messageFor(%o) = %s", (err, out) => expect(messageFor(err)).toBe(out));

// tests/lib/client-ip.test.ts
const h = (init: Record<string, string>) => new Headers(init);
it("güvenilir başlık tanımsızsa IP yoktur", () => expect(clientIp(h({ "x-forwarded-for": "198.51.100.9", "x-real-ip": "203.0.113.7" }), undefined)).toBeNull());
it("yalnızca güvenilir başlık okunur", () => expect(clientIp(h({ "x-forwarded-for": "198.51.100.9", "x-real-ip": "203.0.113.7" }), "x-real-ip")).toBe("203.0.113.7"));
it("istemcinin gönderdiği x-forwarded-for anahtarı değiştiremez", () => expect(clientIp(h({ "x-forwarded-for": "198.51.100.9" }), "x-real-ip")).toBeNull());
it("virgüllü değerde ilk adres alınır", () => expect(clientIp(h({ "x-real-ip": "203.0.113.7, 10.0.0.1" }), "x-real-ip")).toBe("203.0.113.7"));
it("IP olmayan değer reddedilir", () => expect(clientIp(h({ "x-real-ip": "<script>" }), "x-real-ip")).toBeNull());
it("IPv6 kabul edilir", () => expect(clientIp(h({ "x-real-ip": "2001:db8::1" }), "x-real-ip")).toBe("2001:db8::1"));

// tests/lint/server-only.test.ts
it("'use client' dosyaları env ve çekirdek istemcisini dolaylı da olsa içe aktarmaz",
  /* src/** içinde ilk ifadesi "use client" olan her dosyadan başlayıp göreli ve "@/…" içe aktarmaları izleyen kapanış
     hesaplanır; kapanışta src/lib/env.ts ve src/lib/core/client.ts bulunmamalı. Bulunursa hata mesajı zinciri yazar. */);
```

- [ ] **Step 2:** `npx vitest run tests/core tests/lib/client-ip.test.ts tests/lint` → FAIL.
- [ ] **Step 3:** `errors.ts`, `client.ts`, `client-ip.ts` yaz → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(satis): çekirdek istemcisi, hata çevirisi ve güvenilir istemci IP'si`

---

### Task 4: Önbellekli okuma katmanı ve `GET /api/durum/[eventId]`

**Files:**
- Create: `src/lib/cache.ts`, `src/features/plan/read.ts`, `src/features/plan/durum.ts`, `src/app/api/durum/[eventId]/route.ts`
- Test: `tests/lib/cache.test.ts`, `tests/features/plan/read.test.ts`, `tests/features/plan/durum.test.ts`

**Interfaces:**
- Consumes: Task 3 `CoreClient` (`listEvents`, `getEvent`, `getAvailability`), `CoreError`, `getCore`; Task 2 türleri `EventCard`, `EventDetail`, `Availability` (`{ at: string; tables: { id: string; free: number }[] }`) ve `createFakeCore`.
- Produces:
  - `cache.ts`: `type TtlCache<T> = { get(key: string, load: () => Promise<T>): Promise<T>; clear(): void }`; `createTtlCache<T>(options: { ttlMs: number; maxEntries: number; now?: () => number }): TtlCache<T>` — tek uçuş (aynı anahtarın eşzamanlı çağrıları tek `load`), reddedilen yükleme önbelleğe alınmaz, `maxEntries` aşılınca en eski girdi atılır.
  - `read.ts`: `EVENTS_TTL_MS = 30_000`, `DETAIL_TTL_MS = 30_000`, `AVAILABILITY_TTL_MS = 3_000`, `MAX_CACHE_ENTRIES = 200`; `type Reader = { events(): Promise<EventCard[]>; event(eventId: string): Promise<EventDetail | null>; availability(eventId: string): Promise<Availability | null> }`; `createReader(deps: { core: Pick<CoreClient, "listEvents" | "getEvent" | "getAvailability">; now?: () => number }): Reader`; `getReader(): Reader` (`getCore()` ile, tekil). `event` ve `availability`: kimlik UUID değilse ya da `events()` listesinde yoksa çekirdeğe gitmeden `null`; çekirdek `event_not_found` derse `null`; diğer `CoreError`'lar fırlatılır.
  - `durum.ts`: `DURUM_CACHE_CONTROL = "public, max-age=3, stale-while-revalidate=5"`; `availabilityEtag(a: Availability): string` (yalnızca `tables`'ın özeti; `at` katılmaz; çift tırnaklı); `durumResponse(a: Availability | null, ifNoneMatch: string | null): Response` — `null` → `404 { "error": "not_found" }` + `Cache-Control: no-store`; eşleşen `If-None-Match` → `304` (gövdesiz, `ETag` + `Cache-Control`); aksi `200` gövde `Availability`, `ETag`, `Cache-Control: DURUM_CACHE_CONTROL`; `unavailableResponse(): Response` → `503 { "error": "unavailable" }` + `no-store`.
  - Rota: `GET /api/durum/[eventId]` → `getReader().availability(eventId)` + `durumResponse`; `CoreError` → `unavailableResponse()`.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/lib/cache.test.ts
it("eşzamanlı 100 çağrı tek yükleme yapar", async () => {
  let loads = 0; const cache = createTtlCache<number>({ ttlMs: 1000, maxEntries: 10 });
  const load = async () => { loads++; await new Promise((r) => setTimeout(r, 5)); return 42; };
  expect(await Promise.all(Array.from({ length: 100 }, () => cache.get("k", load)))).toEqual(Array(100).fill(42)); expect(loads).toBe(1);
});
it("süre dolunca yeniden yükler", /* now sahtesi: 0 → yükle; 999 → önbellek; 1001 → yeniden; loads 2 */);
it("reddedilen yükleme önbelleğe alınmaz", /* ilk load reddeder → get reddeder; ikinci get yeni load çağırır ve değeri döner */);
it("girdi sınırı aşılınca en eski atılır", /* maxEntries 2: a, b, c → a yeniden yüklenir, c önbellekte */);

// tests/features/plan/read.test.ts — fake + createCoreClient(fetch: fake.handle) + createReader({ core, now })
const availabilityHits = () => fake.requests.filter((r) => r.path.endsWith("/availability")).length;
it("100 eşzamanlı doluluk isteği çekirdeğe tek istek olur", async () => {
  await Promise.all(Array.from({ length: 100 }, () => reader.availability(ev.id))); expect(availabilityHits()).toBe(1);
});
it("3 sn içinde çekirdeğe yeniden gidilmez, 3 sn sonra gidilir", /* now 0 → 1; now 2999 → 1; now 3001 → 2 */);
it("listede olmayan 50 rastgele kimlik çekirdeğe doluluk isteği üretmez", async () => {
  for (let i = 0; i < 50; i++) expect(await reader.availability(crypto.randomUUID())).toBeNull();
  expect(availabilityHits()).toBe(0); expect(fake.requests.filter((r) => r.path === "/api/sales/v1/events").length).toBe(1);
});
it("UUID olmayan kimlik çekirdeğe hiç gitmez", async () => { expect(await reader.event("../orders")).toBeNull(); expect(fake.requests).toHaveLength(0); });
it("etkinlik ayrıntısı 30 sn önbellekte kalır", /* iki event() → çekirdeğe 1 ayrıntı isteği; now 30001 → 2 */);
it("çekirdek arızası fırlatılır ve önbelleğe alınmaz", /* fake.failNext(/availability/, 500) → rejects { code: "core_unreachable" }; sonraki çağrı başarılı */);

// tests/features/plan/durum.test.ts
const a = { at: "2026-12-01T10:00:00.000Z", tables: [{ id: "t1", free: 5 }] };
it("200: gövde, ETag ve önbellek başlığı", async () => {
  const res = durumResponse(a, null); expect(res.status).toBe(200); expect(await res.json()).toEqual(a);
  expect(res.headers.get("Cache-Control")).toBe("public, max-age=3, stale-while-revalidate=5"); expect(res.headers.get("ETag")).toBe(availabilityEtag(a));
});
it("ETag yalnızca masa durumuna bağlıdır", () => {
  expect(availabilityEtag({ ...a, at: "2026-12-01T10:00:05.000Z" })).toBe(availabilityEtag(a));
  expect(availabilityEtag({ ...a, tables: [{ id: "t1", free: 4 }] })).not.toBe(availabilityEtag(a));
});
it("eşleşen If-None-Match 304 döner", async () => { const res = durumResponse(a, availabilityEtag(a)); expect(res.status).toBe(304); expect(await res.text()).toBe(""); });
it("bilinmeyen etkinlik 404 ve no-store", () => { const res = durumResponse(null, null); expect(res.status).toBe(404); expect(res.headers.get("Cache-Control")).toBe("no-store"); });
it("çekirdek arızası 503 ve no-store", () => { const res = unavailableResponse(); expect(res.status).toBe(503); expect(res.headers.get("Cache-Control")).toBe("no-store"); });
```

- [ ] **Step 2:** `npx vitest run tests/lib/cache.test.ts tests/features/plan` → FAIL.
- [ ] **Step 3:** `cache.ts`, `read.ts`, `durum.ts` ve rota işleyicisini yaz (rota işleyicisi imzası için Next kılavuzunu oku) → PASS.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `feat(satis): tek uçuşlu önbellekli okuma katmanı ve canlı durum ucu`

---

### Task 5: Tema, kabuk, hukuki yer tutucular, etkinlik listesi, Playwright düzeneği

**Files:**
- Create: `src/lib/theme.ts`, `src/components/ui/button.tsx`, `src/components/ui/notice.tsx`, `src/components/site-header.tsx`, `src/components/site-footer.tsx`, `src/content/legal.ts`, `src/app/kvkk/page.tsx`, `src/app/mesafeli-satis/page.tsx`, `src/features/plan/sale-state.ts`, `src/features/plan/event-card.tsx`, `playwright.config.ts`, `e2e/global-setup.ts`, `e2e/support/fake.ts`, `e2e/support/layout.ts`, `e2e/smoke.spec.ts`
- Modify: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- Test: `tests/lib/theme.test.ts`, `tests/lint/colors.test.ts`, `tests/features/plan/sale-state.test.ts`

**Interfaces:**
- Consumes: Task 1 `cn`, `formatEventWhen`, `formatMoney`, `env.SITE_URL`; Task 3 `CoreError`, `messageFor`; Task 4 `getReader().events()`; Task 2 `EventCard` (`{ id, name, startsAt, endsAt, artistName, eventType, currency, minPrice: string | null, saleState }`), `SaleState`, `createFakeCore` (`listen`, denetim uçları), `FakeEventSeed`.
- Produces:
  - `theme.ts`: `COLORS = { bg: "#0b1220", surface: "#141b2d", surfaceRaised: "#1c2540", line: "#2a3555", gold: "#d4af37", goldBright: "#e6c558", ivory: "#f4f0e8", muted: "#b9ae9a", onGold: "#141b2d", glass: "#262c3c", danger: "#ff8a80", success: "#7fd1a3", disabledBg: "#2a3555", disabledText: "#b9ae9a" } as const`; `type ColorName = keyof typeof COLORS`; `contrastRatio(fg: string, bg: string): number` (WCAG göreli parlaklık); `TEXT_PAIRS: readonly { fg: ColorName; bg: ColorName }[]` — `ivory`/`bg`, `ivory`/`surface`, `ivory`/`surfaceRaised`, `ivory`/`glass`, `muted`/`bg`, `muted`/`surface`, `gold`/`bg`, `gold`/`surface`, `gold`/`surfaceRaised`, `gold`/`glass`, `onGold`/`gold`, `onGold`/`goldBright`, `danger`/`surface`, `success`/`surface`, `disabledText`/`disabledBg`.
  - `globals.css`: Tailwind 4 `@theme` içinde her `COLORS` girdisi `--color-<kebab-ad>: <hex>` (ör. `--color-surface-raised`); `body` zemini `bg`, metni `ivory`; odak halkası `gold` 2 px; `font-family` sistem yığını (başlıklar serif: `Georgia, "Times New Roman", serif`); web yazı tipi yok.
  - `button.tsx`: `type ButtonVariant = "gold" | "glass" | "ghost"`; `buttonClass(variant?: ButtonVariant, size?: "md" | "lg"): string`; `<Button variant size …>` (yerel `button` prop'ları; en az 44 px yükseklik; `disabled` iken `disabledBg`/`disabledText`); `<ButtonLink href variant size>` (Next `Link`). `gold`: zemin `gold`, metin `onGold`, üstüne gelince `goldBright`. `glass`: zemin `glass`, metin `ivory`, 1 px `gold` çerçeve. `ghost`: zemin yok, metin `gold`.
  - `notice.tsx`: `<Notice tone="info" | "error" | "demo">` (`role`: hata için `alert`, diğerleri `status`); `demo` tonu `gold` çerçeveli, metin `ivory`.
  - `sale-state.ts`: `saleStateLabel(state: SaleState): string` — `open` "Satışta", `not_started` "Satış yakında", `ended` "Satış sona erdi", `closed` "Satış kapalı".
  - `content/legal.ts`: `LEGAL_PLACEHOLDER_NOTICE = "Bu metin yer tutucudur. Yayına almadan önce işletmenin onayladığı hukuki metinle değiştirilmelidir."`; `LEGAL_PAGES: { kvkk: { title: "KVKK Aydınlatma Metni" }, mesafeliSatis: { title: "Mesafeli Satış Sözleşmesi" } }`. Sayfalar başlık + `data-placeholder="legal"` öznitelikli `Notice` basar; gövde metni yazılmaz. Dosya başında yorum: `// SAHİBİ: gerçek hukuki metin gerekli (sözleşme §8 risk 26).`
  - `/`: satıştaki etkinlikler (`EventCard` başına ad, `formatEventWhen`, sanatçı, `minPrice` varsa `` `${formatMoney(minPrice, currency)}'den başlayan fiyatlarla` `` yerine ek sorunu olmaması için `` `Başlangıç fiyatı: ${formatMoney(minPrice, currency)}` ``, durum rozeti, `open` ise `ButtonLink` "Masa seç" → `/etkinlik/[id]`, değilse "İncele"). Boş liste: "Şu anda satışta etkinlik yok." Çekirdek hatası: `Notice tone="error"` + `messageFor`. Üstbilgi: site adı + "Biletimi bul" bağlantısı; altbilgi: "KVKK", "Mesafeli Satış" bağlantıları.
  - `layout.tsx`: `lang="tr"`, `metadataBase: new URL(env.SITE_URL)`, görünüm alanı `width=device-width, initial-scale=1`.
  - Playwright düzeneği: `playwright.config.ts` (`testDir: "./e2e"`, tek proje `mobil`: Chromium, görünüm alanı 375×812, `hasTouch: true`, `locale: "tr-TR"`, `timezoneId: "Asia/Famagusta"`, `workers: 1`; en üstte `process.env.SATIS_E2E_SECRET ??= randomBytes(32).toString("hex")`; `webServer`: `npx next dev -p <SATIS_E2E_PORT|3380>` ortamı `CORE_API_URL=http://127.0.0.1:<SATIS_FAKE_CORE_PORT|3390>`, `SALES_API_SECRET=<SATIS_E2E_SECRET>`, `SITE_URL=http://localhost:<port>`, `TRUSTED_IP_HEADER=x-real-ip`, `NEXT_DIST_DIR=.next-e2e`; hazır olma adresi `/api/health`). `e2e/global-setup.ts`: sahte çekirdeği `createFakeCore({ secret: SATIS_E2E_SECRET }).listen(port)` ile başlatır, üç etkinlik tohumlar — `"Yılbaşı Galası"` (`open`, `demo`), `"Bahar Konseri"` (`not_started`), `"Kapalı Gece"` (`closed`) — kimliklerini `e2e/.state/fake.json`'a yazar; kapatma işlevini döndürür. `e2e/support/fake.ts`: `fakeState(): { coreUrl: string; events: { gala: EventDetail; bahar: EventDetail; kapali: EventDetail } }`, `tableId(event: EventDetail, label: string): string`, `holdAs(eventId, tableId, quantity)`, `expireOrder(orderToken)`, `resetOrders()`, `fakeRequests()`. `e2e/support/layout.ts`: `expectNoHorizontalOverflow(page: Page): Promise<void>` (`documentElement.scrollWidth <= clientWidth`).

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/lib/theme.test.ts
it.each(TEXT_PAIRS)("$fg / $bg metin kontrastı en az 4.5:1", ({ fg, bg }) => expect(contrastRatio(COLORS[fg], COLORS[bg])).toBeGreaterThanOrEqual(4.5));
it("contrastRatio bilinen değerleri verir", () => {
  expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1); expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
});
it("altın vurgu prototipteki tondur", () => expect(COLORS.gold).toBe("#d4af37"));
it("globals.css her token'ı aynı değerle tanımlar", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../../src/app/globals.css"), "utf8").toLowerCase();
  for (const [name, hex] of Object.entries(COLORS)) expect(css).toContain(`--color-${name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}: ${hex}`);
});

// tests/lint/colors.test.ts
it("bileşenlerde ham hex renk yoktur", /* src/**/*.tsx içinde /#[0-9a-fA-F]{3,8}\b/ eşleşmesi yok (theme.ts ve globals.css hariç) */);
it("Tailwind'in varsayılan palet sınıfları kullanılmaz", /* src/**/*.tsx içinde
  /\b(text|bg|border|ring|fill|stroke|from|to|via|outline|decoration|placeholder)-(white|black|gray|slate|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)\b/ yok */);

// tests/features/plan/sale-state.test.ts
it("satış durumu etiketleri", () => expect((["open", "not_started", "ended", "closed"] as const).map(saleStateLabel))
  .toEqual(["Satışta", "Satış yakında", "Satış sona erdi", "Satış kapalı"]));
```

- [ ] **Step 2:** `npx vitest run tests/lib/theme.test.ts tests/lint/colors.test.ts tests/features/plan/sale-state.test.ts` → FAIL. `theme.ts`, `globals.css`, `sale-state.ts` yaz → PASS. Bir çift 4.5'in altında kalırsa testi değil tonu değiştir ve `globals.css`'i eşitle (`gold` sabit kalır).
- [ ] **Step 3:** Bileşenleri, kabuğu, hukuki sayfaları ve `/` sayfasını yaz (sayfa/metadata için Next kılavuzunu oku; `/` her istekte çekirdek önbelleğinden okur, derlemede çekirdeğe gitmez).
- [ ] **Step 4: Playwright düzeneğini ve duman testini yaz** (`e2e/smoke.spec.ts`), `npx playwright install chromium` gerekirse.

```ts
test("ana sayfa satıştaki etkinliği durumuyla listeler ve 375 px'te taşmaz", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("article").filter({ hasText: "Yılbaşı Galası" });
  await expect(card.getByText("Satışta")).toBeVisible(); await expect(card.getByText("Başlangıç fiyatı: 1.500,00 ₺")).toBeVisible();
  await expect(card.getByRole("link", { name: "Masa seç" })).toHaveAttribute("href", `/etkinlik/${fakeState().events.gala.id}`);
  await expect(page.getByRole("article").filter({ hasText: "Bahar Konseri" }).getByText("Satış yakında")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
test("yanıt başlıkları: no-referrer, CSP yalnızca kendi kökenine bağlanır", async ({ page }) => {
  const res = await page.goto("/"); const headers = res!.headers();
  expect(headers["referrer-policy"]).toBe("no-referrer"); expect(headers["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers["x-powered-by"]).toBeUndefined();
});
test("hukuki sayfalar yer tutucu olduğunu açıkça söyler", async ({ page }) => {
  for (const path of ["/kvkk", "/mesafeli-satis"]) {
    await page.goto(path); await expect(page.locator('[data-placeholder="legal"]')).toContainText("Bu metin yer tutucudur"); await expectNoHorizontalOverflow(page);
  }
});
test("altın düğmenin metni okunur: hesaplanan renkler token'lardır", async ({ page }) => {
  await page.goto("/"); const link = page.getByRole("link", { name: "Masa seç" }).first();
  expect(await link.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor])).toEqual(["rgb(20, 27, 45)", "rgb(212, 175, 55)"]);
});
```

- [ ] **Step 5:** `npm run test:e2e -- e2e/smoke.spec.ts` → yeşil. `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 6:** Commit: `feat(satis): tema token'ları, kabuk, hukuki yer tutucular ve etkinlik listesi`

---

### Task 6: Plan modeli, 2B SVG plan ve etkinlik sayfası (salt görüntüleme)

**Files:**
- Create: `src/features/plan/model.ts`, `decor.ts`, `table-style.ts`, `view-math.ts`, `use-pan-zoom.ts`, `plan-svg.tsx`, `plan-legend.tsx`, `plan-viewer.tsx`, `src/app/etkinlik/[eventId]/page.tsx`, `src/app/etkinlik/[eventId]/not-found.tsx`
- Test: `tests/features/plan/{model,decor,table-style,view-math}.test.ts`, `tests/features/plan/plan-svg.test.tsx`, `e2e/etkinlik.spec.ts`

**Interfaces:**
- Consumes: Task 2 türleri — `EventDetail` (`EventCard & { description: string | null; sale: { state: SaleState; opensAt: string | null; closesAt: string | null; holdMinutes: number; maxSeatsPerOrder: number; blockSingleLeftover: boolean; demo: boolean }; prices: { category: SaleCategory; label: string; price: string }[]; plan: { canvas: { width: number; height: number }; tables: PlanTablePublic[]; decor: unknown[]; lines: unknown[] } }`), `PlanTablePublic` (`{ id, label, x, y, rotation, shape: "round" | "rectangle" | "square", isLoca, sellable, category: SaleCategory | null, seats: number | null, wholeOnly }`; `x`,`y` masanın merkezidir), `Availability`; Task 4 `getReader()`; Task 5 `COLORS`, `contrastRatio`, `Notice`, `saleStateLabel`, e2e destekleri; Task 1 `formatEventWhen`, `formatMoney`, `cn`.
- Produces:
  - `model.ts`: `TABLE_SIZE = 40`; `tableDims(shape: PlanTablePublic["shape"], isLoca: boolean): { width: number; height: number }` (loca 48×36, `rectangle` 40×24, diğerleri 40×40); `type TableStatus = "available" | "sold_out" | "not_sellable"`; `type PlanTableModel = { id: string; label: string; x: number; y: number; rotation: number; shape: PlanTablePublic["shape"]; isLoca: boolean; width: number; height: number; category: SaleCategory | null; categoryLabel: string | null; seats: number | null; free: number | null; wholeOnly: boolean; status: TableStatus; countLabel: string | null; ariaLabel: string }`; `type PlanModel = { canvas: { width: number; height: number }; tables: PlanTableModel[]; decor: PlanDecor[]; lines: PlanLine[] }`; `buildPlanModel(plan: EventDetail["plan"], prices: EventDetail["prices"], availability: Availability): PlanModel`.
  - Model kuralları: `sellable` değil → `not_sellable`, `free`/`countLabel` `null`, `ariaLabel` `` `Masa ${label}, satışta değil` ``. Satılabilir masada `free` = doluluktaki değer (dolulukta yoksa 0); `free === 0` ya da (`wholeOnly` ve `free < seats`) → `sold_out`, `ariaLabel` `` `Masa ${label}, ${categoryLabel}, dolu` ``; aksi `available`, `countLabel` `` `${free}/${seats}` ``, `ariaLabel` `` `Masa ${label}, ${categoryLabel}, boş sandalye ${free}/${seats}` ``; `wholeOnly` ve boş → `` `… , yalnızca bütün olarak ${seats} kişilik` ``. Loca için önek "Loca". `sold_out` masada da `countLabel` `` `${free}/${seats}` `` yazılır.
  - `decor.ts`: `type PlanDecor = { id: string; kind: "stage" | "area" | "wall" | "label" | "bar" | "catwalk"; x: number; y: number; width: number; height: number; rotation: number; label: string }`; `type PlanLine = { id: string; x1: number; y1: number; x2: number; y2: number; width: number }`; `parseDecor(raw: unknown[]): PlanDecor[]`; `parseLines(raw: unknown[]): PlanLine[]` — geçersiz öğe atlanır, hata fırlatılmaz; `rotation` yoksa 0, `label` yoksa `""` (en çok 60 karakter); çizginin rengi yok sayılır.
  - `table-style.ts`: `type TableVisual = "standard" | "premium" | "vip" | "sold_out" | "not_sellable" | "selected"`; `tableVisual(table: Pick<PlanTableModel, "status" | "category">, selected: boolean): TableVisual`; `TABLE_STYLES: Record<TableVisual, { fill: ColorName; stroke: ColorName; text: ColorName }>` — `standard` { `surfaceRaised`, `ivory`, `ivory` }, `premium` { `surfaceRaised`, `gold`, `gold` }, `vip` { `gold`, `goldBright`, `onGold` }, `sold_out` { `disabledBg`, `line`, `disabledText` }, `not_sellable` { `surface`, `line`, `muted` }, `selected` { `goldBright`, `ivory`, `onGold` }.
  - `view-math.ts`: `type Point = { x: number; y: number }`, `type Size = { width: number; height: number }`, `type View = { scale: number; x: number; y: number }`; `MIN_SCALE = 0.2`, `MAX_SCALE = 4`; `fitView(canvas: Size, container: Size, padding?: number): View` (varsayılan dolgu 12; ortalar); `zoomAround(view: View, anchor: Point, nextScale: number): View` (ölçek sınırlanır, çapa noktası sabit kalır); `panBy(view: View, dx: number, dy: number): View`; `pinchView(start: { view: View; a: Point; b: Point }, now: { a: Point; b: Point }): View`; `TAP_SLOP_PX = 8`; `isTap(start: Point, end: Point): boolean`.
  - `use-pan-zoom.ts`: `usePanZoom(canvas: Size): { ref: RefObject<HTMLDivElement | null>; view: View; zoomIn(): void; zoomOut(): void; fit(): void }` (Pointer Events; iki parmak `pinchView`, tek parmak `panBy`; kapsayıcıda `touch-action: none`; kapsayıcı boyutu `ResizeObserver` ile).
  - `plan-svg.tsx` (istemci): `type PlanSvgProps = { model: PlanModel; selectedId: string | null; onSelect?: (tableId: string) => void; height?: number }`; `<PlanSvg>` — `<svg role="group" aria-label="Salon planı">`; her masa `<g role="button" data-table-id data-status aria-label aria-pressed aria-disabled tabIndex>`; yalnızca `available` masa odaklanır ve `onSelect` çağırır (dokunma `isTap` ise, klavyede Enter/Boşluk); masa içinde etiket ve `countLabel` metni; `sold_out` masada "Dolu"; araç düğmeleri "Yakınlaştır", "Uzaklaştır", "Sığdır" (her biri 44 px).
  - `plan-legend.tsx`: `<PlanLegend prices currency />` — kategori etiketi + `formatMoney(price, currency)` + örnek masa rengi; "Dolu" ve "Satışta değil" örnekleri.
  - `plan-viewer.tsx` (istemci): `<PlanViewer model />` — `PlanSvg`'yi seçimsiz gösterir (Task 7 `EventSales` ile değiştirir).
  - `/etkinlik/[eventId]`: `getReader().event(id)` `null` → `notFound()`; başlık (ad, `formatEventWhen`, sanatçı, açıklama); `sale.state !== "open"` ise `Notice` ile `saleStateLabel`; fiyat açıklaması; doluluk `null` ya da `CoreError` ise `Notice tone="error"` "Canlı masa durumu alınamadı. Sayfayı yenileyin."; aksi `PlanViewer`.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// tests/features/plan/model.test.ts — plan: A1 (standard, 8), L1 (loca, vip, 6, wholeOnly), C1 (sellable false); prices: Standart/Premium/VIP
const model = (free: Record<string, number>) => buildPlanModel(plan, prices, { at: "2026-12-01T10:00:00Z", tables: Object.entries(free).map(([id, f]) => ({ id, free: f })) });
it("boş sandalyesi olan masa: 5/8 ve erişilebilir ad", () => expect(model({ a1: 5, l1: 6 }).tables[0]).toMatchObject({
  status: "available", free: 5, seats: 8, countLabel: "5/8", categoryLabel: "Standart", width: 40, height: 40, ariaLabel: "Masa A1, Standart, boş sandalye 5/8" }));
it("dolu masa", () => expect(model({ a1: 0, l1: 6 }).tables[0]).toMatchObject({ status: "sold_out", countLabel: "0/8", ariaLabel: "Masa A1, Standart, dolu" }));
it("dolulukta olmayan satılabilir masa dolu sayılır", () => expect(model({ l1: 6 }).tables[0]).toMatchObject({ status: "sold_out", free: 0 }));
it("satışta olmayan masa sayı ve kategori göstermez", () => expect(model({ a1: 5, l1: 6 }).tables[2]).toMatchObject({
  status: "not_sellable", free: null, countLabel: null, category: null, ariaLabel: "Masa C1, satışta değil" }));
it("bütün satılan loca boşken alınabilir, kısmen doluysa dolu sayılır", () => {
  expect(model({ a1: 5, l1: 6 }).tables[1]).toMatchObject({ status: "available", width: 48, height: 36, ariaLabel: "Loca L1, VIP, yalnızca bütün olarak 6 kişilik" });
  expect(model({ a1: 5, l1: 4 }).tables[1]).toMatchObject({ status: "sold_out" });
});
it("plandaki olmayan doluluk satırı yok sayılır", () => expect(model({ a1: 5, l1: 6, x9: 3 }).tables).toHaveLength(3));

// tests/features/plan/decor.test.ts
it("geçerli sahne korunur, bozuk öğeler atlanır", () => expect(parseDecor([
  { id: "s", kind: "stage", x: 600, y: 60, width: 300, height: 80, label: "Sahne", color: "#fff" },
  { id: "w", kind: "wall", x: 1, y: 2, height: 5 }, { id: "u", kind: "ufo", x: 1, y: 2, width: 3, height: 4 }, null, "metin",
])).toEqual([{ id: "s", kind: "stage", x: 600, y: 60, width: 300, height: 80, rotation: 0, label: "Sahne" }]));
it("çizgiler: sayısal olmayan koordinat atlanır", () => expect(parseLines([{ id: "l", x1: 0, y1: 0, x2: 10, y2: 0, width: 2, color: "#ef4444" }, { id: "k", x1: "a" }]))
  .toEqual([{ id: "l", x1: 0, y1: 0, x2: 10, y2: 0, width: 2 }]));

// tests/features/plan/table-style.test.ts
it.each(Object.entries(TABLE_STYLES))("%s: masa metni dolgu üzerinde en az 4.5:1", (_, s) => expect(contrastRatio(COLORS[s.text], COLORS[s.fill])).toBeGreaterThanOrEqual(4.5));
it.each(["standard", "premium", "vip", "selected"] as const)("%s: çerçeve zemin üzerinde en az 3:1", (v) =>
  expect(contrastRatio(COLORS[TABLE_STYLES[v].stroke], COLORS.bg)).toBeGreaterThanOrEqual(3));
it("seçim ve durum kategori renginin önüne geçer", () => {
  expect(tableVisual({ status: "available", category: "vip" }, true)).toBe("selected");
  expect(tableVisual({ status: "sold_out", category: "vip" }, false)).toBe("sold_out");
  expect(tableVisual({ status: "available", category: "premium" }, false)).toBe("premium");
});

// tests/features/plan/view-math.test.ts
it("fitView tuvali telefona sığdırır ve ortalar", () => {
  const v = fitView({ width: 1200, height: 800 }, { width: 375, height: 420 });
  expect(v.scale).toBeCloseTo(0.2925, 4); expect(v.x).toBeCloseTo(12, 4); expect(v.y).toBeCloseTo(93, 4);
});
it("zoomAround çapa noktasını sabit tutar ve ölçeği sınırlar", () => {
  expect(zoomAround({ scale: 1, x: 0, y: 0 }, { x: 100, y: 100 }, 2)).toEqual({ scale: 2, x: -100, y: -100 });
  expect(zoomAround({ scale: 1, x: 0, y: 0 }, { x: 0, y: 0 }, 9).scale).toBe(4); expect(zoomAround({ scale: 1, x: 0, y: 0 }, { x: 0, y: 0 }, 0.01).scale).toBe(0.2);
});
it("pinchView: parmaklar iki katına açılınca orta nokta sabit, ölçek iki katı", () => expect(pinchView(
  { view: { scale: 1, x: 0, y: 0 }, a: { x: 100, y: 150 }, b: { x: 200, y: 150 } }, { a: { x: 50, y: 150 }, b: { x: 250, y: 150 } }))
  .toEqual({ scale: 2, x: -150, y: -150 }));
it("pinchView: orta nokta kayınca görünüm de kayar", () => expect(pinchView(
  { view: { scale: 1, x: 0, y: 0 }, a: { x: 100, y: 100 }, b: { x: 200, y: 100 } }, { a: { x: 120, y: 130 }, b: { x: 220, y: 130 } }))
  .toEqual({ scale: 1, x: 20, y: 30 }));
it("8 pikselden kısa hareket dokunmadır", () => { expect(isTap({ x: 0, y: 0 }, { x: 5, y: 5 })).toBe(true); expect(isTap({ x: 0, y: 0 }, { x: 9, y: 0 })).toBe(false); });
```

- [ ] **Step 2:** `npx vitest run tests/features/plan` → FAIL. `model.ts`, `decor.ts`, `table-style.ts`, `view-math.ts` yaz → PASS.
- [ ] **Step 3: Başarısız bileşen testini yaz** (`tests/features/plan/plan-svg.test.tsx`, dosya başında `// @vitest-environment jsdom`)

```tsx
it("masalar erişilebilir adla ve kalan sandalyeyle çizilir", () => {
  render(<PlanSvg model={m} selectedId={null} onSelect={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Masa A1, Standart, boş sandalye 5/8" })).toBeTruthy(); expect(screen.getByText("5/8")).toBeTruthy();
});
it("boş masaya tıklamak kimliği bildirir; dolu ve satışta olmayan masa bildirmez", () => {
  const onSelect = vi.fn(); render(<PlanSvg model={m} selectedId={null} onSelect={onSelect} />);
  fireEvent.click(screen.getByRole("button", { name: /Masa A1/ })); expect(onSelect).toHaveBeenCalledWith("a1");
  fireEvent.click(screen.getByRole("button", { name: /Masa A2, Standart, dolu/ })); fireEvent.click(screen.getByRole("button", { name: /Masa C1/ }));
  expect(onSelect).toHaveBeenCalledTimes(1);
});
it("klavyede Enter seçer; yalnızca alınabilir masa odaklanır", () => {
  const onSelect = vi.fn(); render(<PlanSvg model={m} selectedId={null} onSelect={onSelect} />);
  const a1 = screen.getByRole("button", { name: /Masa A1/ }); expect(a1.getAttribute("tabindex")).toBe("0");
  expect(screen.getByRole("button", { name: /Masa C1/ }).getAttribute("tabindex")).toBe("-1");
  fireEvent.keyDown(a1, { key: "Enter" }); expect(onSelect).toHaveBeenCalledWith("a1");
});
it("seçili masa aria-pressed taşır", () => { render(<PlanSvg model={m} selectedId="a1" />); expect(screen.getByRole("button", { name: /Masa A1/ }).getAttribute("aria-pressed")).toBe("true"); });
```

- [ ] **Step 4:** Çalıştır → FAIL. `use-pan-zoom.ts`, `plan-svg.tsx`, `plan-legend.tsx`, `plan-viewer.tsx` ve sayfayı yaz (sayfa `params` biçimi için Next kılavuzunu oku) → PASS.
- [ ] **Step 5: e2e yaz** (`e2e/etkinlik.spec.ts`) ve çalıştır

```ts
test("etkinlik sayfası planı kalan sandalyelerle gösterir ve taşmaz", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`);
  await expect(page.getByRole("heading", { name: "Yılbaşı Galası" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Masa A1, Standart, boş sandalye 8/8" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Masa C1, satışta değil" })).toBeVisible();
  await expect(page.getByText("Premium")).toBeVisible(); await expect(page.getByText("2.500,00 ₺")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
test("yakınlaştırma düğmeleri planı büyütür, Sığdır geri getirir", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`); const a1 = page.getByRole("button", { name: /Masa A1/ });
  const before = (await a1.boundingBox())!.width; await page.getByRole("button", { name: "Yakınlaştır" }).click();
  expect((await a1.boundingBox())!.width).toBeGreaterThan(before); await page.getByRole("button", { name: "Sığdır" }).click();
  expect((await a1.boundingBox())!.width).toBeCloseTo(before, 0); await expectNoHorizontalOverflow(page);
});
test("satışı kapalı etkinlikte durum yazılır", async ({ page }) => { await page.goto(`/etkinlik/${kapali.id}`); await expect(page.getByText("Satış kapalı")).toBeVisible(); });
test("bilinmeyen etkinlik 404 verir ve çekirdeğe doluluk isteği gitmez", async ({ page }) => {
  const before = (await fakeRequests()).filter((r) => r.path.endsWith("/availability")).length;
  const res = await page.goto(`/etkinlik/${crypto.randomUUID()}`); expect(res!.status()).toBe(404);
  expect((await fakeRequests()).filter((r) => r.path.endsWith("/availability")).length).toBe(before);
});
```

- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test && npm run test:e2e -- e2e/etkinlik.spec.ts` → yeşil. Commit: `feat(satis): 2B salon planı ve etkinlik sayfası`

---

### Task 7: Masa ve adet seçimi, canlı durum, tutma

**Files:**
- Create: `src/features/plan/quantity.ts`, `poll.ts`, `selection.ts`, `use-availability.ts`, `selection-panel.tsx`, `table-list.tsx`, `event-sales.tsx`, `src/features/checkout/result.ts`, `schemas.ts`, `flows.ts`, `actions.ts`
- Modify: `src/app/etkinlik/[eventId]/page.tsx` (`PlanViewer` yerine `EventSales`; `sale.state !== "open"` iken `PlanViewer` kalır)
- Test: `tests/features/plan/{quantity,poll,selection}.test.ts`, `tests/features/plan/use-availability.test.tsx`, `tests/features/checkout/hold-flow.test.ts`, `e2e/secim.spec.ts`

**Interfaces:**
- Consumes: Task 6 `PlanModel`, `PlanTableModel`, `buildPlanModel`, `PlanSvg`, `PlanLegend`; Task 4 `GET /api/durum/[eventId]` (200 `Availability`, 304, 404, 503); Task 3 `CoreClient.createHold(input: HoldInput, ctx: WriteContext): Promise<OrderResponse>`, `CoreError`, `messageFor`, `SiteErrorCode`, `clientIp`, `getCore`; Task 2 `EventDetail`, `Availability`, `createFakeCore`; Task 1 `env.TRUSTED_IP_HEADER`, `formatMoney`, `multiplyMoney`; Task 5 `Button`, `Notice`, e2e destekleri.
- Produces:
  - `quantity.ts`: `quantityOptions(table: { free: number; seats: number; wholeOnly: boolean }, rules: { maxSeatsPerOrder: number; blockSingleLeftover: boolean }): number[]` — `wholeOnly`: `free === seats && seats <= maxSeatsPerOrder` ise `[seats]`, değilse `[]`; aksi `1..min(free, maxSeatsPerOrder)` içinden, `blockSingleLeftover` iken `free − q === 1` olanlar çıkarılır.
  - `selection.ts`: `type Selection = { tableId: string; quantity: number }`; `reconcileSelection(selection: Selection | null, model: PlanModel, rules: { maxSeatsPerOrder: number; blockSingleLeftover: boolean }): { selection: Selection | null; notice: string | null }` — masa artık alınamıyorsa seçim `null` + "Seçtiğiniz masa doldu. Lütfen başka bir masa seçin."; adet geçersizleştiyse en yakın küçük geçerli adet (yoksa en küçük geçerli) + "Masa durumu değişti; adet güncellendi."; değişiklik yoksa aynı nesne ve `null`.
  - `poll.ts`: `POLL_BASE_MS = 5000`, `POLL_JITTER_MS = 1000`, `STALE_AFTER_FAILURES = 3`; `nextPollDelay(random?: () => number): number` (`[4000, 6000)`); `applyAvailability(current: Availability, incoming: Availability): Availability` (`incoming.at < current.at` ise `current`).
  - `use-availability.ts`: `useAvailability(eventId: string, initial: Availability): { availability: Availability; stale: boolean; refresh(): void; patch(tableId: string, free: number): void }` — `/api/durum/<id>` sorgular; sekme gizliyken zamanlayıcı kurmaz, görünür olunca hemen sorgular; ardışık 3 hata → `stale`; `patch` yerel değeri değiştirir ve `at`'i şimdiye çeker (önbellekteki eski yanıt geri alamasın).
  - `checkout/result.ts`: `type ActionResult<T> = { ok: true; data: T } | { ok: false; code: SiteErrorCode; message: string; fieldErrors?: Record<string, string>; details?: { tableId?: string; free?: number; seats?: number }; retryAfterSeconds?: number }`; `failure(error: unknown): Extract<ActionResult<never>, { ok: false }>` (`CoreError` → kod + `messageFor`; diğerleri `core_unreachable`).
  - `checkout/schemas.ts`: `holdInputSchema = z.strictObject({ eventId: z.uuid(), tableId: z.uuid(), quantity: z.number().int().min(1).max(50), clientKey: z.uuid() })`.
  - `checkout/flows.ts`: `holdFlow(core: Pick<CoreClient, "createHold">, raw: unknown, ctx: WriteContext): Promise<ActionResult<{ orderToken: string }>>` — şema hatası → `invalid` (çekirdeğe gidilmez); `items` tek öğe.
  - `checkout/actions.ts` (`"use server"`): `holdAction(input: { eventId: string; tableId: string; quantity: number; clientKey: string }): Promise<ActionResult<{ orderToken: string }>>` (`clientIp(await headers(), env.TRUSTED_IP_HEADER)` + `holdFlow(getCore(), …)`).
  - `event-sales.tsx` (istemci): `<EventSales event={EventDetail} initialAvailability={Availability} />` — plan + "Plan / Liste" geçişi + alt seçim paneli. Panel: "Masa A1 · Standart", "Boş sandalye 5/8", adet (− / + ile yalnızca `quantityOptions` değerleri arasında gezer), atlanan adet varsa ipucu "Masada tek boş sandalye kalmaması için bazı adetler seçilemez.", toplam `formatMoney(multiplyMoney(price, q), currency)`, `Button variant="gold"` "Devam et". `clientKey`: seçim (masa ya da adet) değişince `crypto.randomUUID()` ile yenilenir, aynı seçimde yeniden denemede **aynı** kalır. Başarı → `router.push("/odeme/" + orderToken)`. Hata → `Notice tone="error"` mesaj; `details.tableId` ve `details.free` varsa `patch`, her hatada `refresh()`; `sales_closed` → `router.refresh()`. `stale` iken "Canlı durum güncellenemiyor." bildirimi. Bekleme sırasında düğme devre dışı.
  - `table-list.tsx`: `<TableList model selectedId onSelect />` — alınabilir masalar etikete göre (`localeCompare("tr", { numeric: true })`), satır: "A1 · Standart · 5/8 · 1.500,00 ₺".

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// tests/features/plan/quantity.test.ts
const rules = { maxSeatsPerOrder: 12, blockSingleLeftover: true };
it.each([
  [{ free: 5, seats: 8, wholeOnly: false }, rules, [1, 2, 3, 5]],
  [{ free: 5, seats: 8, wholeOnly: false }, { ...rules, blockSingleLeftover: false }, [1, 2, 3, 4, 5]],
  [{ free: 8, seats: 8, wholeOnly: false }, { ...rules, maxSeatsPerOrder: 3 }, [1, 2, 3]],
  [{ free: 2, seats: 8, wholeOnly: false }, rules, [2]],
  [{ free: 1, seats: 8, wholeOnly: false }, rules, [1]],
  [{ free: 0, seats: 8, wholeOnly: false }, rules, []],
  [{ free: 6, seats: 6, wholeOnly: true }, rules, [6]],
  [{ free: 4, seats: 6, wholeOnly: true }, rules, []],
  [{ free: 6, seats: 6, wholeOnly: true }, { ...rules, maxSeatsPerOrder: 4 }, []],
] as const)("quantityOptions(%o, %o) = %j", (t, r, out) => expect(quantityOptions(t, r)).toEqual(out));

// tests/features/plan/selection.test.ts
it("seçim geçerliyse aynı nesne döner", /* A1 5/8, { a1, 2 } → selection toBe(aynı), notice null */);
it("masa dolunca seçim düşer", /* A1 0/8 → { selection: null, notice: "Seçtiğiniz masa doldu. Lütfen başka bir masa seçin." } */);
it("adet geçersizleşince en yakın küçük geçerli adede iner", /* seçim { a1, 4 }, A1 5/8 (4 tek sandalye bırakır) → { a1, 3 }, "Masa durumu değişti; adet güncellendi." */);
it("küçük geçerli adet yoksa en küçük geçerli adede çıkar", /* seçim { a1, 1 }, A1 2/8 → { a1, 2 } */);

// tests/features/plan/poll.test.ts
it("sorgulama aralığı 4–6 sn arasındadır", () => { expect(nextPollDelay(() => 0)).toBe(4000); expect(nextPollDelay(() => 0.5)).toBe(5000); expect(nextPollDelay(() => 0.999)).toBeLessThan(6000); });
it("eski zaman damgalı yanıt güncel durumu geri almaz", () => {
  const cur = { at: "2026-12-01T10:00:05.000Z", tables: [{ id: "t", free: 2 }] }; const old = { at: "2026-12-01T10:00:01.000Z", tables: [{ id: "t", free: 5 }] };
  expect(applyAvailability(cur, old)).toBe(cur); expect(applyAvailability(old, cur)).toBe(cur);
});

// tests/features/checkout/hold-flow.test.ts — fake + createCoreClient(fetch: fake.handle)
const input = (label: string, quantity: number, clientKey = crypto.randomUUID()) => ({ eventId: ev.id, tableId: id(label), quantity, clientKey });
it("tutma belirteç döner ve güvenilir IP'yi iletir", async () => {
  const res = await holdFlow(core, input("A1", 2), { clientIp: "203.0.113.7" });
  expect(res).toEqual({ ok: true, data: { orderToken: expect.any(String) } }); expect(fake.requests.at(-1)?.clientIp).toBe("203.0.113.7"); expect(fake.free(ev.id, id("A1"))).toBe(6);
});
it("aynı clientKey ile yeniden deneme tek sipariş üretir", async () => {
  const i = input("A2", 2); const a = await holdFlow(core, i, ctx); const b = await holdFlow(core, i, ctx);
  expect(b).toEqual(a); expect(fake.free(ev.id, id("A2"))).toBe(6);
});
it("yetersiz sandalyede kalan sayıyı ve Türkçe mesajı döner", async () => {
  fake.holdAs(ev.id, id("A3"), 6);
  expect(await holdFlow(core, input("A3", 3), ctx)).toEqual({ ok: false, code: "seats_unavailable", message: "Bu masada yalnızca 2 boş sandalye kaldı.", details: { tableId: id("A3"), free: 2 } });
});
it("geçersiz girdi çekirdeğe gitmez", async () => {
  const before = fake.requests.length;
  expect(await holdFlow(core, { ...input("A1", 0) }, ctx)).toMatchObject({ ok: false, code: "invalid" });
  expect(await holdFlow(core, { ...input("A1", 2), cardNumber: "4111" }, ctx)).toMatchObject({ ok: false, code: "invalid" }); expect(fake.requests.length).toBe(before);
});
it("çekirdek arızasında core_unreachable mesajı", /* fake.failNext(/orders/, 500) → { ok: false, code: "core_unreachable", message: "Satış sistemine ulaşılamıyor. Lütfen biraz sonra tekrar deneyin." } */);
```

- [ ] **Step 2:** Çalıştır → FAIL. `quantity.ts`, `selection.ts`, `poll.ts`, `result.ts`, `schemas.ts`, `flows.ts` yaz → PASS.
- [ ] **Step 3: Başarısız kanca testini yaz** (`tests/features/plan/use-availability.test.tsx`, `// @vitest-environment jsdom`, sahte zamanlayıcı, `fetch` sahtesi, `Math.random` → 0.5)

```tsx
it("5 sn sonra /api/durum/<id> sorgulanır ve durum güncellenir", /* renderHook; advanceTimersByTime(5000) → fetch("/api/durum/ev1") 1 kez; availability.tables[0].free 4 */);
it("sekme gizliyken sorgulamaz, görünür olunca hemen sorgular", /* visibilityState "hidden" + 20 sn → 0 çağrı; "visible" + visibilitychange → 1 çağrı */);
it("ardışık üç hatada stale olur, başarıyla düzelir", /* 3 kez 503 → stale true; sonraki 200 → stale false */);
it("patch yerel değeri değiştirir ve daha eski yanıt onu geri almaz", /* patch("t", 0); at'i eski 200 yanıtı gelir → free hâlâ 0 */);
it("304 yanıtında durum aynı kalır", /* fetch 304 → availability aynı nesne */);
```

- [ ] **Step 4:** Çalıştır → FAIL. `use-availability.ts`, `actions.ts`, `selection-panel.tsx`, `table-list.tsx`, `event-sales.tsx` yaz; sayfayı bağla (sunucu eylemi kılavuzunu oku) → PASS. `tests/lint/server-only.test.ts` hâlâ yeşil olmalı (`event-sales.tsx` yalnızca `actions.ts`'i içe aktarır; `flows.ts`'i değil).
- [ ] **Step 5: e2e yaz** (`e2e/secim.spec.ts`; her test kendi masasını kullanır; başta `resetOrders()`)

```ts
test("masa ve adet seçilir, tek sandalye bırakan adet sunulmaz, tutma ödeme sayfasına götürür", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`); await page.getByRole("button", { name: /Masa A1,/ }).click();
  const panel = page.getByRole("region", { name: "Seçiminiz" });
  await expect(panel.getByText("Boş sandalye 8/8")).toBeVisible(); await expect(panel.getByText("1.500,00 ₺")).toBeVisible();
  for (let i = 0; i < 5; i++) await panel.getByRole("button", { name: "Adedi artır" }).click();   // 1 → 6
  await panel.getByRole("button", { name: "Adedi artır" }).click();                                  // 7 atlanır → 8
  await expect(panel.getByText("8 kişi")).toBeVisible(); await expect(panel.getByText("12.000,00 ₺")).toBeVisible();
  await panel.getByRole("button", { name: "Adedi azalt" }).click(); await expect(panel.getByText("6 kişi")).toBeVisible();
  await panel.getByRole("button", { name: "Devam et" }).click(); await expect(page).toHaveURL(/\/odeme\/[\w-]+\.[\w-]+$/);
});
test("başka ziyaretçinin tutması sayfa yenilenmeden planda görünür", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`); await expect(page.getByRole("button", { name: "Masa A2, Standart, boş sandalye 8/8" })).toBeVisible();
  await holdAs(gala.id, tableId(gala, "A2"), 3);
  await expect(page.getByRole("button", { name: "Masa A2, Standart, boş sandalye 5/8" })).toBeVisible({ timeout: 12_000 });
});
test("yetersiz sandalye: mesaj çıkar ve plan hemen güncellenir", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`); await page.getByRole("button", { name: /Masa P1,/ }).click();
  const panel = page.getByRole("region", { name: "Seçiminiz" }); await panel.getByRole("button", { name: "Adedi artır" }).click();  // 2
  await holdAs(gala.id, tableId(gala, "P1"), 8);
  await panel.getByRole("button", { name: "Devam et" }).click();
  await expect(page.getByRole("alert")).toContainText("Bu masa az önce doldu"); await expect(page.getByRole("button", { name: "Masa P1, Premium, dolu" })).toBeVisible({ timeout: 2000 });
});
test("tarayıcı çekirdeğe hiç istek atmaz ve hiçbir yanıtta sır geçmez", async ({ page }) => {
  const urls: string[] = []; const bodies: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  page.on("response", async (r) => { if (/javascript|html|json|x-component/.test(r.headers()["content-type"] ?? "")) bodies.push(await r.text().catch(() => "")); });
  await page.goto(`/etkinlik/${gala.id}`); await page.getByRole("button", { name: /Masa A3,/ }).click();
  await page.getByRole("region", { name: "Seçiminiz" }).getByRole("button", { name: "Devam et" }).click(); await expect(page).toHaveURL(/\/odeme\//);
  expect(urls.filter((u) => u.startsWith(fakeState().coreUrl))).toEqual([]);
  expect(bodies.some((b) => b.includes(process.env.SATIS_E2E_SECRET!))).toBe(false);
});
test("liste görünümünden de seçilir ve 375 px'te taşmaz", async ({ page }) => {
  await page.goto(`/etkinlik/${gala.id}`); await page.getByRole("button", { name: "Liste" }).click();
  await page.getByRole("button", { name: /A4 · Standart · 8\/8/ }).click(); await expect(page.getByRole("region", { name: "Seçiminiz" }).getByText("Masa A4")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
```

- [ ] **Step 6:** `npm run typecheck && npm run lint && npm test && npm run test:e2e -- e2e/secim.spec.ts` → yeşil (ödeme sayfası henüz yok: ilk ve dördüncü test yalnızca adresi doğrular). Commit: `feat(satis): masa/adet seçimi, canlı masa durumu ve tutma`

---

### Task 8: Ödeme sayfası (geri sayım, alıcı formu, demo ödeme)

**Files:**
- Create: `src/features/checkout/countdown.ts`, `token.ts`, `demo.ts`, `countdown.tsx`, `payment-form.tsx`, `order-summary.tsx`, `src/app/odeme/[orderToken]/page.tsx`
- Modify: `src/features/checkout/schemas.ts`, `flows.ts`, `actions.ts`
- Test: `tests/features/checkout/{countdown,token,pay-flow}.test.ts`, `e2e/odeme.spec.ts`

**Interfaces:**
- Consumes: Task 3 `CoreClient.getOrder(orderToken): Promise<OrderResponse>`, `payOrder(orderToken, input: PayInput, ctx): Promise<OrderResponse>`, `releaseOrder(orderToken, ctx): Promise<void>`, `CoreError`, `clientIp`, `getCore`; Task 7 `ActionResult`, `failure`, `holdAction` (e2e kurulumu arayüzden); Task 4 `getReader().event(eventId)`; Task 2 `OrderResponse` (`{ orderId, eventId, eventName, startsAt, status: "pending" | "paid" | "expired", holdExpiresAt, currency, total, isDemo, pnr: string | null, items: { tableId, tableLabel, category: SaleCategory, quantity, unitPrice }[], tickets: { ticketId, tableId, tableLabel, qrPayload }[], orderToken, demoNotice: string | null }`), `createFakeCore`; Task 5 `Button`, `Notice`, e2e destekleri (`expireOrder`); Task 1 `formatEventWhen`, `formatMoney`, `multiplyMoney`, `privateHeaders` (proxy zaten uygular).
- Produces:
  - `countdown.ts`: `remainingMs(holdExpiresAt: string, nowMs: number): number` (alt sınır 0); `formatCountdown(ms: number): string` (`"mm:ss"`, saniye yukarı yuvarlanır); `clockSkewMs(serverNowIso: string, clientNowMs: number): number`.
  - `token.ts`: `isOrderTokenShape(token: string): boolean` — `/^[A-Za-z0-9_-]{8,200}\.[A-Za-z0-9_-]{16,128}$/`.
  - `demo.ts`: `DEMO_NOTICE = "DEMO - gerçek ödeme alınmadı"`; `demoNoticeFor(order: Pick<OrderResponse, "demoNotice" | "isDemo">, saleDemo: boolean): string | null` (`order.demoNotice ?? (order.isDemo || saleDemo ? DEMO_NOTICE : null)`).
  - `schemas.ts` += `buyerSchema = z.strictObject({ firstName, lastName, email, phone, acceptTerms })` — `firstName`/`lastName`: kırpılır, boşsa "Ad gerekli" / "Soyad gerekli", 100'den uzunsa "Ad en fazla 100 karakter olabilir" / "Soyad en fazla 100 karakter olabilir"; `email`: "Geçerli bir e-posta girin", en fazla 254; `phone`: isteğe bağlı, kırpılır, boş metin → alan yok, en fazla 30 ("Telefon en fazla 30 karakter olabilir"); `acceptTerms`: `true` değilse "Devam etmek için metinleri onaylamalısınız".
  - `flows.ts` += `payFlow(core: Pick<CoreClient, "payOrder">, orderToken: string, raw: unknown, action: "approve" | "decline", ctx: WriteContext): Promise<ActionResult<{ status: "paid" }>>` (şema hatası → `invalid` + `fieldErrors`, çekirdeğe gidilmez; çekirdeğin `invalid` yanıtındaki `details.fieldErrors` alan adlarıyla eşlenir); `releaseFlow(core: Pick<CoreClient, "releaseOrder">, orderToken: string, ctx: WriteContext): Promise<ActionResult<null>>`.
  - `actions.ts` += `payAction(orderToken: string, action: "approve" | "decline", form: { firstName: string; lastName: string; email: string; phone: string; acceptTerms: boolean }): Promise<ActionResult<{ status: "paid" }>>`; `releaseAction(orderToken: string): Promise<ActionResult<null>>`. İkisi de `isOrderTokenShape` geçmezse `order_not_found` döner.
  - `/odeme/[orderToken]`: biçim bozuk ya da `order_not_found` → `notFound()`; `paid` → `redirect("/bilet/<token>")`; `expired` → "Süreniz doldu" görünümü + `ButtonLink` "Masayı yeniden seç" → `/etkinlik/<eventId>`; `pending` → `OrderSummary` (etkinlik adı, `formatEventWhen`, satırlar "Masa A1 · Standart · 2 × 1.500,00 ₺", "Toplam 3.000,00 ₺"), `Countdown` (`aria-live="polite"`, "Kalan süre 09:59"; sıfırda form kapanır ve "Süreniz doldu" görünümüne geçer), DEMO `Notice` (`demoNoticeFor(order, event?.sale.demo ?? false)`), `PaymentForm`. Sayfa `serverNow` (ISO) taşır. `metadata.robots = { index: false, follow: false }`.
  - `payment-form.tsx` (istemci): alanlar "Ad", "Soyad", "E-posta", "Telefon (isteğe bağlı)" (`autocomplete` öznitelikleriyle), onay kutusu "KVKK Aydınlatma Metni'ni ve Mesafeli Satış Sözleşmesi'ni okudum, kabul ediyorum." (bağlantılar `/kvkk`, `/mesafeli-satis`, yeni sekme, `rel="noopener"`); düğmeler: `gold` "Öde", demo ise `glass` "Reddet (deneme)", `ghost` "Vazgeç". Gönderim sırasında tüm düğmeler devre dışı (çift tıklama tek istek). Başarı → `router.replace("/bilet/<token>")`; `hold_expired` → `router.refresh()`; diğer hatalar `Notice tone="error"` + alan hataları alanın altında (`aria-describedby`). "Vazgeç" → `releaseAction` → `/etkinlik/<eventId>`. Kart alanı yoktur.

- [ ] **Step 1: Başarısız saf testleri yaz**

```ts
// tests/features/checkout/countdown.test.ts
it.each([[599_000, "09:59"], [61_000, "01:01"], [999, "00:01"], [0, "00:00"], [600_000, "10:00"]])("formatCountdown(%i) = %s", (ms, out) => expect(formatCountdown(ms)).toBe(out));
it("kalan süre negatife düşmez", () => expect(remainingMs("2026-12-01T10:00:00.000Z", Date.parse("2026-12-01T10:00:05.000Z"))).toBe(0));
it("kalan süre sunucu saatine göre düzeltilir", () => {
  const skew = clockSkewMs("2026-12-01T10:00:00.000Z", Date.parse("2026-12-01T09:57:00.000Z"));   // cihaz 3 dk geride
  expect(skew).toBe(180_000); expect(remainingMs("2026-12-01T10:10:00.000Z", Date.parse("2026-12-01T09:57:00.000Z") + skew)).toBe(600_000);
});

// tests/features/checkout/token.test.ts
it.each([["b3JkZXItMQ.c2lnbmF0dXJlLXNpZ25hdHVyZQ", true], ["", false], ["tek-parca", false], ["a.b", false], ["../etc/passwd.aaaaaaaaaaaaaaaa", false], ["x".repeat(300) + "." + "y".repeat(20), false]])(
  "isOrderTokenShape(%s) = %s", (t, out) => expect(isOrderTokenShape(t)).toBe(out));

// tests/features/checkout/pay-flow.test.ts — her testte fake.holdAs ile bekleyen sipariş
const form = { firstName: " Ayşe ", lastName: "Kaya", email: "ayse@example.com", phone: "", acceptTerms: true };
it("onaylanan ödeme paid döner; ad kırpılır, boş telefon gönderilmez", /* payFlow(core, token, form, "approve", ctx) → { ok: true, data: { status: "paid" } };
  fetch sahtesinin yakaladığı gövde buyer { firstName: "Ayşe", lastName: "Kaya", email: "ayse@example.com" } (phone anahtarı yok), acceptTerms true */);
it("onay kutusu işaretsizse çekirdeğe gidilmez", async () => {
  const before = fake.requests.length; const res = await payFlow(core, token, { ...form, acceptTerms: false }, "approve", ctx);
  expect(res).toMatchObject({ ok: false, code: "invalid", fieldErrors: { acceptTerms: "Devam etmek için metinleri onaylamalısınız" } }); expect(fake.requests.length).toBe(before);
});
it("alan hataları Türkçe döner", /* email "x", firstName "" → fieldErrors { firstName: "Ad gerekli", email: "Geçerli bir e-posta girin" } */);
it("kart alanı taşıyan gövde reddedilir", /* { ...form, cardNumber: "4111111111111111" } → code "invalid"; çekirdeğe istek yok */);
it("reddedilen ödeme sonrası sipariş bekler ve yeniden ödenebilir", /* decline → { ok: false, code: "payment_declined", message: "Ödeme reddedildi. Süreniz dolana kadar yeniden deneyebilirsiniz." }; approve → ok */);
it("çift ödeme isteği tek PNR üretir", /* Promise.all iki approve → ikisi de ok; getOrder().pnr tek ve aynı */);
it("süresi dolan sipariş ödenemez", /* fake.expireOrder(token) → { ok: false, code: "hold_expired" } */);
it("bırakma sandalyeleri geri verir; ödenmiş sipariş bırakılamaz", /* releaseFlow → { ok: true, data: null }, free eski değerine döner; ödenmişte code "already_paid" */);
it("demo ibaresi: demoNotice yoksa etkinlik demo ise sabit metin", () => {
  expect(demoNoticeFor({ demoNotice: null, isDemo: false }, true)).toBe("DEMO - gerçek ödeme alınmadı");
  expect(demoNoticeFor({ demoNotice: null, isDemo: false }, false)).toBeNull();
  expect(demoNoticeFor({ demoNotice: "DEMO - gerçek ödeme alınmadı", isDemo: true }, false)).toBe("DEMO - gerçek ödeme alınmadı");
});
```

- [ ] **Step 2:** Çalıştır → FAIL. `countdown.ts`, `token.ts`, `demo.ts`, şema ve akışları yaz → PASS.
- [ ] **Step 3:** Sayfayı ve bileşenleri yaz (`redirect`, `notFound`, `params`, sunucu eylemi kılavuzlarını oku).
- [ ] **Step 4: e2e yaz** (`e2e/odeme.spec.ts`; yardımcı `startCheckout(page, label)` etkinlik sayfasından masayı seçip "Devam et"e basar; masalar: A5, A6, P2, P3, V1, V2)

```ts
test("ödeme sayfası: özet, geri sayım, DEMO ibaresi, gizlilik başlıkları", async ({ page }) => {
  await startCheckout(page, "A5"); const res = await page.reload(); const h = res!.headers();
  expect(h["x-robots-tag"]).toContain("noindex"); expect(h["cache-control"]).toContain("no-store"); expect(h["referrer-policy"]).toBe("no-referrer");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByText("Masa A5 · Standart · 1 × 1.500,00 ₺")).toBeVisible(); await expect(page.getByText("DEMO - gerçek ödeme alınmadı")).toBeVisible();
  const first = await page.getByText(/Kalan süre \d{2}:\d{2}/).textContent(); await page.waitForTimeout(2100);
  expect(await page.getByText(/Kalan süre \d{2}:\d{2}/).textContent()).not.toBe(first);
  await expect(page.getByLabel(/kart/i)).toHaveCount(0); await expectNoHorizontalOverflow(page);
});
test("onay kutusu işaretlenmeden ödenemez", async ({ page }) => {
  await startCheckout(page, "A6"); await fillBuyer(page); await page.getByRole("button", { name: "Öde" }).click();
  await expect(page.getByText("Devam etmek için metinleri onaylamalısınız")).toBeVisible(); await expect(page).toHaveURL(/\/odeme\//);
});
test("reddet: mesaj çıkar, sayfada kalınır; ardından öde e-bilete götürür", async ({ page }) => {
  await startCheckout(page, "P2"); await fillBuyer(page); await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Reddet (deneme)" }).click(); await expect(page.getByRole("alert")).toContainText("Ödeme reddedildi");
  await page.getByRole("button", { name: "Öde" }).click(); await expect(page).toHaveURL(/\/bilet\//);
});
test("süresi dolan siparişte form kapanır", async ({ page }) => {
  await startCheckout(page, "P3"); await expireOrder(page.url().split("/odeme/")[1]!); await fillBuyer(page); await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Öde" }).click(); await expect(page.getByRole("heading", { name: "Süreniz doldu" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Masayı yeniden seç" })).toHaveAttribute("href", `/etkinlik/${gala.id}`); await expect(page.getByRole("button", { name: "Öde" })).toHaveCount(0);
});
test("vazgeç: etkinliğe döner ve sandalyeler serbest kalır", async ({ page }) => {
  await startCheckout(page, "V1"); await page.getByRole("button", { name: "Vazgeç" }).click(); await expect(page).toHaveURL(`/etkinlik/${gala.id}`);
  await expect(page.getByRole("button", { name: "Masa V1, VIP, boş sandalye 6/6" })).toBeVisible({ timeout: 12_000 });
});
test("bozuk belirteç 404 verir ve çekirdeğe gitmez", async ({ page }) => {
  const before = (await fakeRequests()).length; expect((await page.goto("/odeme/bozuk"))!.status()).toBe(404); expect((await fakeRequests()).length).toBe(before);
});
```

- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test && npm run test:e2e -- e2e/odeme.spec.ts e2e/secim.spec.ts` → yeşil (e-bilet sayfası yok: "öde" testi yalnızca adresi doğrular). Commit: `feat(satis): geri sayımlı ödeme adımı ve demo ödeme`

---

### Task 9: E-bilet sayfası ve "biletimi bul"

**Files:**
- Create: `src/features/ticket/pnr.ts`, `qr.ts`, `lookup.ts`, `actions.ts`, `ticket-card.tsx`, `lookup-form.tsx`, `src/app/bilet/[orderToken]/page.tsx`, `src/app/biletimi-bul/page.tsx`
- Test: `tests/features/ticket/{pnr,qr,lookup}.test.ts`, `e2e/bilet.spec.ts`

**Interfaces:**
- Consumes: Task 3 `CoreClient.getOrder`, `CoreClient.lookupOrder(input: { pnr: string; lastName: string }, ctx: WriteContext): Promise<{ orderToken: string }>`, `CoreError`, `clientIp`, `getCore`; Task 7 `ActionResult`, `failure`; Task 8 `isOrderTokenShape`, `demoNoticeFor`, e2e yardımcıları `startCheckout`/`fillBuyer` (bu görev onları `e2e/support/checkout.ts`'e taşıyabilir; `e2e/odeme.spec.ts` içe aktarımı güncellenir); Task 2 `OrderResponse` (`pnr`, `tickets: { ticketId, tableId, tableLabel, qrPayload }[]`, `isDemo`, `demoNotice`), `createFakeCore`; Task 5 `Notice`, `Button`, `ButtonLink`; Task 1 `formatEventWhen`. SÖZLEŞME §4.5: PNR 8 karakter, gösterim `XXXX-XXXX`; PNR tek başına yeterli değildir (ikinci etken soyad); sipariş belirteci tek başına yeterlidir. QR içeriği yalnızca `qrPayload` belirtecidir.
- Produces:
  - `pnr.ts`: `formatPnr(pnr: string): string` (8 karakterse `XXXX-XXXX`, değilse girdinin kendisi).
  - `qr.ts`: `qrDataUrl(payload: string): Promise<string>` (`qrcode`, PNG veri adresi, hata düzeltme `M`, kenar 2, genişlik 320, siyah-beyaz).
  - `lookup.ts`: `LOOKUP_FAILED = "PNR ya da soyad hatalı."`; `lookupSchema = z.strictObject({ pnr: z.string().trim().min(1, "PNR gerekli").max(20, "PNR çok uzun"), lastName: z.string().trim().min(1, "Soyad gerekli").max(100, "Soyad en fazla 100 karakter olabilir") })`; `lookupFlow(core: Pick<CoreClient, "lookupOrder">, raw: unknown, ctx: WriteContext): Promise<ActionResult<{ orderToken: string }>>` — `order_not_found` mesajı `LOOKUP_FAILED`.
  - `actions.ts` (`"use server"`): `lookupAction(form: { pnr: string; lastName: string }): Promise<ActionResult<{ orderToken: string }>>`.
  - `/bilet/[orderToken]`: biçim bozuk/`order_not_found` → `notFound()`; `pending` → `redirect("/odeme/<token>")`; `expired` → "Bu siparişin süresi doldu" + ana sayfa bağlantısı; `paid` → başlık "E-biletiniz", `PNR ABCD-2345` (büyük, seçilebilir metin), etkinlik adı ve `formatEventWhen`, DEMO `Notice` (`demoNoticeFor(order, false)`), bilet başına `TicketCard` ("Bilet 1 / 2", "Masa A1", beyaz zemin üzerinde QR `<img alt="Bilet 1 QR kodu">`), açıklama "Girişte her misafir kendi QR kodunu okutur. E-biletiniz e-posta adresinize de gönderildi." ve "Bu sayfanın bağlantısı biletinizdir; yalnızca birlikte geleceğiniz kişilerle paylaşın." `metadata.robots` noindex.
  - `/biletimi-bul`: `LookupForm` (istemci) — alanlar "PNR" (`autocapitalize="characters"`, `autocomplete="off"`), "Soyad"; düğme "Biletimi bul"; başarı → `router.push("/bilet/<token>")` (PNR adrese yazılmaz; form `GET` ile gönderilmez); hata → `Notice tone="error"`; `rate_limited` mesajı süreyle. `metadata.robots` noindex.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/features/ticket/pnr.test.ts
it.each([["ABCD2345", "ABCD-2345"], ["ABC", "ABC"], ["", ""]])("formatPnr(%s) = %s", (i, o) => expect(formatPnr(i)).toBe(o));

// tests/features/ticket/qr.test.ts
it("QR PNG veri adresi üretir; farklı içerik farklı görsel verir", async () => {
  const a = await qrDataUrl("belirtec-1"); const b = await qrDataUrl("belirtec-2");
  expect(a.startsWith("data:image/png;base64,")).toBe(true); expect(a).not.toBe(b); expect(await qrDataUrl("belirtec-1")).toBe(a);
});

// tests/features/ticket/lookup.test.ts — fake: ödenmiş sipariş (soyad "Kaya"), pnr = order.pnr
it("doğru PNR ve soyadla belirteç döner (tireli, küçük harf de olur)", async () =>
  expect(await lookupFlow(core, { pnr: formatPnr(pnr).toLowerCase(), lastName: "kaya" }, ctx)).toEqual({ ok: true, data: { orderToken: paid.orderToken } }));
it("yanlış soyad ile bilinmeyen PNR birebir aynı sonucu verir", async () => {
  const wrongName = await lookupFlow(core, { pnr, lastName: "Demir" }, ctx); const unknown = await lookupFlow(core, { pnr: "ZZZZ9999", lastName: "Kaya" }, ctx);
  expect(wrongName).toEqual({ ok: false, code: "order_not_found", message: "PNR ya da soyad hatalı." }); expect(unknown).toEqual(wrongName);
});
it("boş alanlar çekirdeğe gitmez", /* { pnr: " ", lastName: "" } → code "invalid", fieldErrors { pnr: "PNR gerekli", lastName: "Soyad gerekli" }; istek sayısı değişmez */);
it("hız sınırı süreyle iletilir", /* fetch sahtesi 429 Retry-After 600 → { ok: false, code: "rate_limited", message: "Çok fazla deneme yapıldı. 10 dakika sonra tekrar deneyin.", retryAfterSeconds: 600 } */);
it("arama güvenilir IP'yi iletir", /* ctx.clientIp "203.0.113.7" → fake.requests.at(-1).clientIp */);
```

- [ ] **Step 2:** Çalıştır → FAIL. `pnr.ts`, `qr.ts`, `lookup.ts` yaz → PASS.
- [ ] **Step 3:** Sayfaları, `ticket-card.tsx`, `lookup-form.tsx`, `actions.ts` yaz.
- [ ] **Step 4: e2e yaz** (`e2e/bilet.spec.ts`; masalar: V2, L1)

```ts
test("ödeme sonrası e-bilet: PNR, kişi başı QR, masa, DEMO ibaresi, gizlilik başlıkları", async ({ page }) => {
  await startCheckout(page, "V2", { quantity: 2 }); await fillBuyer(page, { lastName: "Kaya" }); await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Öde" }).click(); await expect(page).toHaveURL(/\/bilet\//);
  await expect(page.getByText(/PNR [2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}/)).toBeVisible(); await expect(page.getByText("DEMO - gerçek ödeme alınmadı")).toBeVisible();
  await expect(page.getByRole("img", { name: /Bilet \d QR kodu/ })).toHaveCount(2); await expect(page.getByText("Masa V2")).toHaveCount(2);
  const h = (await page.reload())!.headers(); expect(h["x-robots-tag"]).toContain("noindex"); expect(h["cache-control"]).toContain("no-store");
  await expect(page.getByText("ayse@example.com")).toHaveCount(0); await expectNoHorizontalOverflow(page);
});
test("bütün satılan loca alınır ve bilet sayısı sandalye sayısıdır", /* L1 → panelde "6 kişi", artır/azalt devre dışı; öde → 6 QR */);
test("biletimi bul: PNR + soyad e-bilete götürür, PNR adrese yazılmaz", async ({ page }) => {
  const pnr = await payAndReadPnr(page, "A4", "Demir");                       // "XXXX-XXXX"
  await page.goto("/biletimi-bul"); await page.getByLabel("PNR").fill(pnr); await page.getByLabel("Soyad").fill("demir");
  await page.getByRole("button", { name: "Biletimi bul" }).click(); await expect(page).toHaveURL(/\/bilet\//);
  expect(page.url()).not.toContain(pnr.replace("-", "")); await expect(page.getByText(`PNR ${pnr}`)).toBeVisible();
});
test("yanlış soyad tek mesaj verir", async ({ page }) => {
  const pnr = await payAndReadPnr(page, "A2", "Demir");
  await page.goto("/biletimi-bul"); await page.getByLabel("PNR").fill(pnr); await page.getByLabel("Soyad").fill("Yılmaz");
  await page.getByRole("button", { name: "Biletimi bul" }).click(); await expect(page.getByRole("alert")).toHaveText("PNR ya da soyad hatalı."); await expect(page).toHaveURL("/biletimi-bul");
});
test("ödenmemiş siparişin bilet adresi ödeme sayfasına yönlenir", /* startCheckout → adres /odeme/T; goto /bilet/T → /odeme/T */);
```

- [ ] **Step 5:** `npm run typecheck && npm run lint && npm test && npm run test:e2e` (tüm sahte çekirdek e2e'leri) → yeşil. Commit: `feat(satis): e-bilet sayfası ve PNR ile bilet bulma`

---

### Task 10: Dockerfile, compose servisi, derleme çıktısında sır taraması

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `scripts/bundle-scan.mjs`, `scripts/check-bundle.mjs`
- Modify: `<kök>/docker-compose.coolify.yaml`, `<kök>/docker-compose.yml`
- Test: `tests/scripts/bundle-scan.test.ts`, `tests/deploy/compose.test.ts`

**Interfaces:**
- Consumes: Task 1 `next.config.ts` (`output: "standalone"`, `NEXT_DIST_DIR`), `env.ts` anahtarları (`CORE_API_URL`, `SALES_API_SECRET`, `SITE_URL`, `TRUSTED_IP_HEADER`), `GET /api/health`. Örnek: `web/Dockerfile`, `web/.dockerignore`. Faz 6'nın compose'a eklediği çekirdek değişkenleri (SÖZLEŞME §4.4): `SALES_API_SECRET`, `PAYMENT_PROVIDER`, `SALES_SITE_URL` — compose dosyalarında yoksa **dur** ve entegratöre bildir.
- Produces:
  - `scripts/bundle-scan.mjs`: `findLeaks(dir: string, needles: readonly string[]): string[]` — `dir` altındaki tüm dosyaları (ikili dahil, `latin1` okuyarak) tarar; iğnelerden birini içeren dosyaların `dir`'e göreli yollarını sıralı döndürür.
  - `scripts/check-bundle.mjs`: koşu başına rastgele 64 karakterlik nöbetçi sır üretir; `NEXT_DIST_DIR=.next-check`, `SALES_API_SECRET=<nöbetçi>`, yer tutucu `CORE_API_URL=http://core.invalid`, `SITE_URL=http://localhost:3370` ile `next build` çalıştırır; `findLeaks(".next-check", [nöbetçi])` boş değilse dosyaları yazıp çıkış kodu 1; ayrıca `findLeaks(".next-check/static", ["SALES_API_SECRET", "CORE_API_URL"])` boş olmalı (ortam modülü istemci paketine girmemiş). Başarıda "Derleme çıktısında sır yok" yazar.
  - `Dockerfile`: `web/Dockerfile` kalıbı, migrator aşaması olmadan — `deps` (`npm ci`) → `builder` (yalnızca derleme için yer tutucu `CORE_API_URL`, `SALES_API_SECRET`, `SITE_URL`; `npm run build`) → `runner` (`node:24-alpine`, `NODE_ENV=production`, `HOSTNAME=0.0.0.0`, `PORT=3000`, `nextjs` kullanıcısı, `.next/standalone` + `.next/static` + varsa `public`, `HEALTHCHECK` `/api/health`, `CMD ["node", "server.js"]`).
  - `<kök>/docker-compose.coolify.yaml`: yeni `satis` servisi — `build: { context: ./satis, dockerfile: Dockerfile }`, `image: eventflow-satis:coolify`, `pull_policy: build`, `restart: unless-stopped`, `depends_on: web (service_healthy)`, ortam `NODE_ENV: production`, `CORE_API_URL: http://eventflow-core:3000`, `SALES_API_SECRET: ${SALES_API_SECRET:?SALES_API_SECRET zorunlu (en az 32 karakter)}`, `SITE_URL: ${SALES_SITE_URL:?SALES_SITE_URL zorunlu (https://...)}`, `TRUSTED_IP_HEADER: ${TRUSTED_IP_HEADER:?…}`; `expose: ["3000"]` (port yayınlanmaz); sağlık denetimi `web` ile aynı kalıp; ağlar `coolify` + `default`; bellek sınırı 512M. `web` servisine: `default` ağında takma ad `eventflow-core` (paylaşılan `coolify` ağındaki başka `web` adlarıyla karışmasın) ve `/api/sales` yolunu dışarı kapatan etiketler: `traefik.http.middlewares.eventflow-sales-block.replacepath.path=/__satis-api-disaridan-kapali`, `traefik.http.routers.eventflow-sales-block.rule=Host(\`${WEB_PUBLIC_HOST:?WEB_PUBLIC_HOST zorunlu (çekirdeğin alan adı, şemasız)}\`) && PathPrefix(\`/api/sales\`)`, `…priority=1000`, `…entrypoints=http,https`, `…middlewares=eventflow-sales-block`, `…service=eventflow-sales-block`, `traefik.http.services.eventflow-sales-block.loadbalancer.server.port=3000`. Dosya başındaki açıklamaya `satis` ve yalıtım notu eklenir; etiketlerin kapsayıcıda denenmediği yorumla yazılır.
  - `<kök>/docker-compose.yml`: `satis` servisi (`image: eventflow-satis:local`, `ports: ["127.0.0.1:3001:3000"]`, `CORE_API_URL: http://web:3000`, aynı zorunlu değişkenler); yorum: "Ters vekilinizde çekirdek alan adının `/api/sales` yolunu dışarıya kapatın."

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// tests/scripts/bundle-scan.test.ts — mkdtemp ile geçici dizin
it("iğneyi içeren dosyaları göreli yollarıyla bulur", () => {
  write("static/chunks/a.js", "var x='NÖBETÇİ-123'"); write("server/app/page.js", "temiz"); write("static/b.css", ".x{}");
  expect(findLeaks(dir, ["NÖBETÇİ-123"])).toEqual(["static/chunks/a.js"]);
});
it("temiz dizinde boş liste döner", () => { write("a.js", "temiz"); expect(findLeaks(dir, ["yok"])).toEqual([]); });
it("alt dizinleri ve birden çok iğneyi tarar", /* a/b/c.js "X", d.map "Y" → ["a/b/c.js", "d.map"] */);

// tests/deploy/compose.test.ts — dosyalar metin olarak okunur (YAML ayrıştırıcı bağımlılığı yok)
const coolify = read("../../../docker-compose.coolify.yaml"); const local = read("../../../docker-compose.yml"); const dockerfile = read("../../Dockerfile");
it("coolify: satis servisi kendi imajını ./satis'ten derler", () => { expect(coolify).toMatch(/\n  satis:\n/); expect(coolify).toContain("context: ./satis"); expect(coolify).toContain("image: eventflow-satis:coolify"); });
it("coolify: satis çekirdeğe iç ağ takma adıyla gider ve sır zorunludur", () => {
  expect(coolify).toContain("CORE_API_URL: http://eventflow-core:3000"); expect(coolify).toMatch(/SALES_API_SECRET: \$\{SALES_API_SECRET:\?/); expect(coolify).toMatch(/SITE_URL: \$\{SALES_SITE_URL:\?/);
  expect(coolify).toMatch(/aliases:\s*\n\s*- eventflow-core/);
});
it("coolify: /api/sales dışarıya kapalıdır", () => { expect(coolify).toContain("eventflow-sales-block"); expect(coolify).toContain("PathPrefix(`/api/sales`)"); expect(coolify).toMatch(/WEB_PUBLIC_HOST:\?/); });
it("hiçbir compose dosyasında NEXT_PUBLIC_ değişkeni yoktur", () => { expect(coolify).not.toContain("NEXT_PUBLIC_"); expect(local).not.toContain("NEXT_PUBLIC_"); });
it("yerel compose: satis yalnızca 127.0.0.1'e bağlanır", () => expect(local).toContain('"127.0.0.1:3001:3000"'));
it("Dockerfile: kök olmayan kullanıcı, sağlık denetimi, standalone", () => {
  expect(dockerfile).toContain("USER nextjs"); expect(dockerfile).toMatch(/HEALTHCHECK[\s\S]*\/api\/health/); expect(dockerfile).toContain(".next/standalone"); expect(dockerfile).toContain('CMD ["node", "server.js"]');
});
it("Dockerfile çalışma aşaması sır ya da çekirdek adresi gömmez", () => {
  const runner = dockerfile.slice(dockerfile.lastIndexOf("FROM ")); expect(runner).not.toContain("SALES_API_SECRET"); expect(runner).not.toContain("CORE_API_URL");
});
```

- [ ] **Step 2:** `npx vitest run tests/scripts tests/deploy` → FAIL.
- [ ] **Step 3:** `bundle-scan.mjs`, `check-bundle.mjs`, `Dockerfile`, `.dockerignore` yaz; compose dosyalarını düzenle (yalnızca yukarıdaki eklemeler; mevcut servislerin başka satırına dokunma) → PASS.
- [ ] **Step 4:** `npm run check:bundle` → "Derleme çıktısında sır yok". Sızıntı bulunursa testi değil kaynağı düzelt (hangi istemci bileşeni `env`'i çekiyor: `tests/lint/server-only.test.ts` zinciri gösterir).
- [ ] **Step 5:** Docker varsa `docker compose -f <kök>/docker-compose.yml config` (yer tutucu ortamla) ve `docker build satis/` dene; yoksa denenmediğini Task 12 notuna yaz (uydurma "denendi" yazma). `npm run typecheck && npm run lint && npm test` → yeşil.
- [ ] **Step 6:** Commit: `feat(satis): imaj, compose servisi ve derleme çıktısında sır taraması`

---

### Task 11: Çapraz uygulama uçtan uca testi ve yük betiği (gerçek çekirdek)

**Files:**
- Create: `playwright.cross.config.ts`, `e2e-cross/start-core.mjs`, `e2e-cross/seed-core.ts`, `e2e-cross/support/state.ts`, `e2e-cross/satis-akisi.spec.ts`, `scripts/load-lib.mjs`, `scripts/load.mjs`
- Test: `tests/scripts/load-lib.test.ts`

**Interfaces:**
- Consumes (çekirdek; yalnızca çalıştırılır/içe aktarılır, değiştirilmez): satış API'si v1 uçları ve hız sınırları (SÖZLEŞME §4.4: `sales_hold` IP başına 6 / 10 dk, `sales_pay` 10 / 10 dk, `sales_lookup_ip` 5 / 10 dk); ortam değişkenleri `SALES_API_SECRET`, `PAYMENT_PROVIDER` (`"demo"`), `SALES_SITE_URL`; çekirdek test yardımcıları — `web/tests/helpers/factories.ts` (`createEvent`, `createTable`), `web/tests/helpers/seating.ts` (`openOnline(tx, eventId: string, tableIds: string[]): Promise<void>`, `setFinalPrices(ex, eventId: string, prices: Partial<Record<SaleCategory, string>>): Promise<void>`, `setSaleSettings(ex, eventId, patch: Partial<SaleSettings>): Promise<void>`), `web/tests/helpers/planning.ts` (`setStage(ex, eventId: string, stage: PlanningStage): Promise<void>`); `web/drizzle/` migration klasörü; `web/node_modules/tsx/dist/cli.mjs`. `satis` tarafı: tüm sayfalar (Task 5–9), `GET /api/durum/[eventId]`.
- Produces:
  - `e2e-cross/seed-core.ts` — çekirdeğin `tsx`'iyle, `cwd = web/` ile çalışır; **statik içe aktarması yoktur** (çekirdek paketleri `createRequire(path.resolve("package.json"))` ile, çekirdek modülleri `import(pathToFileURL(path.resolve("tests/helpers/…")).href)` ile yüklenir). Argümanlar: `--out <dosya>`, `--tables <n>` (varsayılan 6), `--seats <n>` (varsayılan 8). İş: `DATABASE_URL`'deki veritabanını yoksa yaratır, migration'ları uygular, tüm tabloları boşaltır (`web/e2e/global-setup.ts` kalıbı), yayımlanmış (`status: "published"`, başlangıcı 30 gün sonra) bir etkinlik "Çapraz Test Gecesi" + `n` satılabilir masa (`T1`…`Tn`; ilk ikisi `premium`, diğerleri `standard`) + bir `casino` masa (`C1`) kurar, masaları `openOnline` ile satışa açar, fiyatları `standard "1500.00"`, `premium "2500.00"` yazar, `setSaleSettings` (`holdMinutes: 10`, `blockSingleLeftover: true`, `sharedTables: true`), `setStage(…, "on_sale")`. `--out` dosyasına `{ eventId, tables: [{ id, label, seats }] }` yazar. Veritabanı adı `^eventflow_e2e[a-z0-9_]*$` desenine uymuyorsa çalışmayı reddeder.
  - `e2e-cross/start-core.mjs` — tohumu `spawnSync` ile çalıştırır (başarısızsa çıkış kodu 1 ve çıktısı), ardından `web/` içinde `next dev -p <E2E_PORT>` başlatır ve sinyalleri iletir.
  - `e2e-cross/support/state.ts`: `crossState(): { eventId: string; tables: { id: string; label: string; seats: number }[]; coreUrl: string }`.
  - `playwright.cross.config.ts`: `testDir: "./e2e-cross"`, tek proje (375×812, `hasTouch`), `workers: 1`; en üstte `CROSS_SECRET`, `CROSS_AUTH_SECRET` koşu başına rastgele; `webServer[0]`: `node e2e-cross/start-core.mjs`, hazır olma `http://localhost:<E2E_PORT|3460>/api/health`, zaman aşımı 300 sn, ortam `DATABASE_URL=postgres://postgres@localhost:54329/<E2E_DB_NAME|eventflow_e2e_f7>`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_DIST_DIR=.next-e2e`, `UPLOAD_DIR=./.next-e2e/uploads`, `SALES_API_SECRET=<CROSS_SECRET>`, `PAYMENT_PROVIDER=demo`, `SALES_SITE_URL=http://localhost:<SATIS_E2E_PORT>`; `webServer[1]`: `npx next dev -p <SATIS_E2E_PORT|3380>` ortamı `CORE_API_URL=http://localhost:<E2E_PORT>`, `SALES_API_SECRET=<CROSS_SECRET>`, `SITE_URL`, `TRUSTED_IP_HEADER=x-real-ip`, `NEXT_DIST_DIR=.next-cross`.
  - `scripts/load-lib.mjs`: `planHolds(input: { tables: { id: string; free: number }[]; count: number; random: () => number }): { tableId: string; quantity: number; clientKey: string; clientIp: string }[]` (adet 2–4; her tutma farklı `10.x.y.z`); `summarize(input: { initialFree: Record<string, number>; finalFree: Record<string, number>; holds: { tableId: string; quantity: number; status: number; code: string | null }[]; availabilityHits: number; durationMs: number; pollTotal: number; pollErrors: number }): { ok: boolean; violations: string[]; held: number; rejectedByCode: Record<string, number>; availabilityPerSecond: number; pollErrorRate: number }`. İhlaller: bir masada başarılı adet toplamı > başlangıçtaki boş sayı ("çifte satış: <masa>"); `initialFree − başarılı ≠ finalFree` ("doluluk tutarsız: <masa>"); beklenmeyen tutma sonucu (2xx değil ve kod `seats_unavailable`/`leaves_single_seat` dışında) ("beklenmeyen yanıt: <durum> <kod>"); `availabilityHits > ceil(durationMs / 2000) + 1` ("çekirdeğe giden doluluk isteği sınırı aştı"); `pollErrors / pollTotal > 0.01` ("sorgulama hata oranı %1'i aştı").
  - `scripts/load.mjs` — argümanlar `--satis <url> --core <url> --proxy-port <n> --event <uuid> --clients 5000 --holds 300 --duration 30`; sır yalnızca `SALES_API_SECRET` ortam değişkeninden okunur (argüman olarak kabul edilmez, günlüğe yazılmaz). İş: `--proxy-port`'ta çekirdeğe ileten ve `/availability` isteklerini sayan vekil açar (`satis` `CORE_API_URL` olarak bu vekile bakacak şekilde **önceden** başlatılmış olmalıdır); çekirdekten başlangıç doluluğunu okur; `duration` saniye boyunca `clients / 5` istek/sn hızında `GET <satis>/api/durum/<event>` gönderir (bağlantılar yeniden kullanılır); 5. saniyede `holds` tutmayı aynı anda doğrudan çekirdeğe gönderir (`Authorization`, her biri kendi `X-Sales-Client-Ip`); bitişten 3 sn sonra son doluluğu okur; `summarize` sonucunu JSON yazar; `ok` değilse çıkış kodu 1.

- [ ] **Step 1: Başarısız saf testi yaz** (`tests/scripts/load-lib.test.ts`)

```ts
const base = { initialFree: { a: 8, b: 8 }, finalFree: { a: 4, b: 8 }, availabilityHits: 10, durationMs: 30_000, pollTotal: 30_000, pollErrors: 0 };
const okHold = (tableId: string, quantity: number) => ({ tableId, quantity, status: 201, code: null });
it("temiz koşu geçer", () => expect(summarize({ ...base, holds: [okHold("a", 2), okHold("a", 2), { tableId: "a", quantity: 6, status: 409, code: "seats_unavailable" }] }))
  .toMatchObject({ ok: true, violations: [], held: 4, rejectedByCode: { seats_unavailable: 1 } }));
it("çifte satışı yakalar", () => expect(summarize({ ...base, finalFree: { a: 0, b: 8 }, holds: [okHold("a", 6), okHold("a", 4)] }).violations).toContain("çifte satış: a"));
it("doluluk tutarsızlığını yakalar", () => expect(summarize({ ...base, finalFree: { a: 6, b: 8 }, holds: [okHold("a", 4)] }).violations).toContain("doluluk tutarsız: a"));
it("beklenmeyen yanıtı yakalar", () => expect(summarize({ ...base, finalFree: { a: 8, b: 8 }, holds: [{ tableId: "a", quantity: 2, status: 500, code: null }] }).violations).toContain("beklenmeyen yanıt: 500 null"));
it("çekirdeğe giden doluluk isteği 2 saniyede 1'i aşarsa ihlaldir", () => {
  expect(summarize({ ...base, holds: [okHold("a", 4)], availabilityHits: 16 }).ok).toBe(true);
  expect(summarize({ ...base, holds: [okHold("a", 4)], availabilityHits: 17 }).violations).toContain("çekirdeğe giden doluluk isteği sınırı aştı");
});
it("sorgulama hata oranı %1'i aşarsa ihlaldir", () => expect(summarize({ ...base, holds: [okHold("a", 4)], pollErrors: 301 }).violations).toContain("sorgulama hata oranı %1'i aştı"));
it("planHolds: her tutma ayrı IP ve anahtar taşır, adet 2–4", () => {
  const plan = planHolds({ tables: [{ id: "a", free: 10 }, { id: "b", free: 10 }], count: 300, random: Math.random });
  expect(plan).toHaveLength(300); expect(new Set(plan.map((p) => p.clientIp)).size).toBe(300); expect(new Set(plan.map((p) => p.clientKey)).size).toBe(300);
  expect(plan.every((p) => p.quantity >= 2 && p.quantity <= 4)).toBe(true);
});
```

- [ ] **Step 2:** Çalıştır → FAIL. `load-lib.mjs` ve `load.mjs` yaz → PASS.
- [ ] **Step 3: Çapraz düzeneği yaz.** `seed-core.ts`, `start-core.mjs`, `state.ts`, `playwright.cross.config.ts`. Önce tohumu tek başına dene: `E2E_DB_NAME=eventflow_e2e_f7` ile `node e2e-cross/start-core.mjs` → çekirdek açılıyor ve `curl -H "Authorization: Bearer $CROSS_SECRET" http://localhost:3460/api/sales/v1/events` etkinliği `saleState: "open"` ile döndürüyor. Tohum çekirdek yardımcılarını bu yolla yükleyemiyorsa (takma ad/paket çözümü) ya da yardımcı imzaları yukarıdakilerle uyuşmuyorsa **dur**, entegratöre bildir (Karar 10'un yedeği); `web/` altına dosya ekleme.
- [ ] **Step 4: Çapraz spec'i yaz** (`e2e-cross/satis-akisi.spec.ts`; aynı IP'den en çok 5 tutma ve 4 arama yapılır — hız sınırlarının altında kalınır)

```ts
test("gerçek çekirdekle: masa seç → tut → demo öde → e-bilet → planda düş → biletimi bul", async ({ page, browser }) => {
  const { eventId, coreUrl } = crossState(); const coreRequests: string[] = [];
  page.on("request", (r) => { if (r.url().startsWith(coreUrl)) coreRequests.push(r.url()); });

  await page.goto("/"); await page.getByRole("article").filter({ hasText: "Çapraz Test Gecesi" }).getByRole("link", { name: "Masa seç" }).click();
  await expect(page).toHaveURL(`/etkinlik/${eventId}`);
  await expect(page.getByRole("button", { name: "Masa T3, Standart, boş sandalye 8/8" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Masa C1, satışta değil" })).toBeVisible();

  const watcher = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();   // ikinci ziyaretçi
  await watcher.goto(`/etkinlik/${eventId}`);

  await page.getByRole("button", { name: /Masa T3,/ }).click(); const panel = page.getByRole("region", { name: "Seçiminiz" });
  await panel.getByRole("button", { name: "Adedi artır" }).click(); await expect(panel.getByText("3.000,00 ₺")).toBeVisible();
  await panel.getByRole("button", { name: "Devam et" }).click(); await expect(page).toHaveURL(/\/odeme\//);
  await expect(watcher.getByRole("button", { name: "Masa T3, Standart, boş sandalye 6/8" })).toBeVisible({ timeout: 12_000 });   // tutma canlı görünür

  await expect(page.getByText(/Kalan süre 0\d:\d{2}/)).toBeVisible(); await expect(page.getByText("DEMO - gerçek ödeme alınmadı")).toBeVisible();
  await page.getByLabel("Ad", { exact: true }).fill("Ayşe"); await page.getByLabel("Soyad").fill("Kaya"); await page.getByLabel("E-posta").fill("ayse@example.com");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Reddet (deneme)" }).click(); await expect(page.getByRole("alert")).toContainText("Ödeme reddedildi");
  await page.getByRole("button", { name: "Öde" }).click(); await expect(page).toHaveURL(/\/bilet\//);

  const pnrText = (await page.getByText(/PNR [2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}/).textContent())!; const pnr = pnrText.replace("PNR ", "");
  await expect(page.getByText("DEMO - gerçek ödeme alınmadı")).toBeVisible(); await expect(page.getByRole("img", { name: /Bilet \d QR kodu/ })).toHaveCount(2);
  await expect(page.getByText("Masa T3")).toHaveCount(2); const ticketUrl = page.url();

  await page.goto("/biletimi-bul"); await page.getByLabel("PNR").fill(pnr); await page.getByLabel("Soyad").fill("Yılmaz");
  await page.getByRole("button", { name: "Biletimi bul" }).click(); await expect(page.getByRole("alert")).toHaveText("PNR ya da soyad hatalı.");
  await page.getByLabel("Soyad").fill("kaya"); await page.getByRole("button", { name: "Biletimi bul" }).click(); await expect(page).toHaveURL(ticketUrl);

  await watcher.reload(); await expect(watcher.getByRole("button", { name: "Masa T3, Standart, boş sandalye 6/8" })).toBeVisible();     // satış kalıcı
  expect(coreRequests).toEqual([]);                                                                                                 // tarayıcı çekirdeğe gitmedi
});
test("gerçek çekirdekle: tek sandalye bırakan adet çekirdekte de reddedilir, masanın tamamı alınır", /* T4: panel 7'yi sunmaz;
  doğrudan çekirdeğe (request fixture, Bearer sır) 7'lik tutma → 409 leaves_single_seat; arayüzden 8 → /odeme */);
test("gerçek çekirdekle: sırsız istek 401 döner", async ({ request }) => {
  const res = await request.get(`${crossState().coreUrl}/api/sales/v1/events`); expect(res.status()).toBe(401);
});
```

- [ ] **Step 5:** `npm run test:cross` → yeşil. Kırmızıysa neden çekirdekteyse (sözleşmeye uymayan yanıt) düzeltmeye çalışma: yanıtı ve beklenen sözleşme satırını entegratöre bildir.
- [ ] **Step 6: Yük koşusu (kabul 6).** Üretim derlemeleriyle: çekirdek (`web/` içinde `next build && next start -p 3461`, veritabanı `eventflow_e2e_f7`, tohum `--tables 40 --seats 10`), `satis` (`next build && next start -p 3380`, `CORE_API_URL=http://localhost:3399`), sonra `SALES_API_SECRET=… npm run load -- --satis http://localhost:3380 --core http://localhost:3461 --proxy-port 3399 --event <id> --clients 5000 --holds 300 --duration 30`. Beklenen: çıkış kodu 0, `violations: []`. Çıktı JSON'unu PR açıklamasına koy (dosyaya commit etme). Makine 1000 istek/sn'yi kaldırmıyorsa (`pollErrorRate` yüksek ve çekirdek/`satis` günlüğünde hata yoksa) bunu olduğu gibi raporla; eşikleri değiştirme.
- [ ] **Step 7:** `npm run typecheck && npm run lint && npm test` → yeşil. Commit: `test(satis): gerçek çekirdekle uçtan uca akış ve yük betiği`

---

### Task 12: Son doğrulama ve sahibi için dağıtım notu

**Files:**
- Modify: `<kök>/DEPLOYMENT.md` (yeni bölüm "Satış sitesi (`satis/`)"; mimari şemasına `satis` satırı; "Doğrulama durumu"na ekleme)

**Interfaces:**
- Consumes: Task 1–11'in tamamı. Compose değişken adları (Task 10): `SALES_API_SECRET`, `SALES_SITE_URL`, `WEB_PUBLIC_HOST`, `TRUSTED_IP_HEADER`, `PAYMENT_PROVIDER`. `satis` ortam adları: `CORE_API_URL`, `SALES_API_SECRET`, `SITE_URL`, `TRUSTED_IP_HEADER`.
- Produces: belge; kod üretmez.

- [ ] **Step 1: Tam doğrulama (hepsi yeşil olmadan devam etme; çıktıları oku, varsayma).**
  - `satis/`: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run check:bundle`, `npm run test:e2e`, `npm run test:cross`.
  - `web/` (şerit veritabanı `TEST_DB_NAME=eventflow_test_f7`; bu faz çekirdeği değiştirmedi, kanıt olarak): `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
  - `git status` ve `git diff --stat <temel>…`: `web/` altında değişiklik **yok**; değişen kök dosyalar yalnızca `docker-compose.coolify.yaml`, `docker-compose.yml`, `DEPLOYMENT.md`, `package.json`; `docs/**`, `ilerleme.html`, `.superpowers/**`, `.env*` (`.env.example` hariç) commit'lerde yok.
- [ ] **Step 2: Kabul davranışlarını tek tek eşle** (her biri için geçen testin adını PR açıklamasına yaz): 1 → `e2e/secim.spec.ts` "başka ziyaretçinin tutması…" + çapraz spec; 2 → `tests/lint/server-only`, `e2e/secim.spec.ts` "tarayıcı çekirdeğe hiç istek atmaz…", `check:bundle`; 3 → `tests/core/errors`, `e2e/secim.spec.ts` "yetersiz sandalye…"; 4 → `e2e/odeme.spec.ts`, `e2e/bilet.spec.ts` başlık ve DEMO doğrulamaları; 5 → her spec'teki `expectNoHorizontalOverflow` + `tests/features/plan/view-math`; 6 → Task 11 yük koşusu çıktısı.
- [ ] **Step 3: Elle denetim** (gerçek bir telefonda ya da tarayıcının cihaz kipinde, 375 px): planda iki parmakla yakınlaştırma ve kaydırma; masaya dokunma yanlışlıkla kaydırmayla karışmıyor; tüm düğme metinleri okunuyor (altın düğmede koyu metin, cam düğmede fildişi metin, devre dışı düğme); geri sayım akıyor; e-bilette QR başka bir telefonun kamerasıyla okunuyor. Gerçek telefonda denenemediyse nota "gerçek cihazda denenmedi" yaz.
- [ ] **Step 4: `DEPLOYMENT.md`'ye "Satış sitesi (`satis/`)" bölümünü yaz.** İçerik:
  - **Mimari:** `Traefik → satis (:3000) → eventflow-core:3000 (iç ağ) → veritabanı`; `satis`'in veritabanı yoktur; tarayıcı çekirdeğe gitmez.
  - **Coolify kurulumu:** aynı Docker Compose kaynağında ikinci servis olarak `satis` görünür; `satis` servisine satış alan adını `https://<satış-alan-adı>:3000` biçiminde atayın (ayrı bir Coolify uygulaması açmayın). Deploy sırası: veritabanı → `migrate` → `web` → `satis`.
  - **Ortam değişkenleri (Coolify'da tanımlanır; depoya yazılmaz):**

    | Değişken | Kim kullanır | Açıklama |
    | --- | --- | --- |
    | `SALES_API_SECRET` | `web` + `satis` | Paylaşılan sır, en az 32 karakter (`openssl rand -base64 48`). İki serviste aynı değer. Değişirse iki servis birlikte yeniden başlatılır |
    | `SALES_SITE_URL` | `web` (e-posta bağlantısı) + `satis` (`SITE_URL`) | Satış sitesinin herkese açık adresi, `https://` ile |
    | `WEB_PUBLIC_HOST` | compose (Traefik etiketi) | Çekirdeğin alan adı, şemasız (ör. `eventflow.example.com`); `/api/sales` yolunu dışarıya kapatır |
    | `TRUSTED_IP_HEADER` | `web` + `satis` | Zaten tanımlı (`x-real-ip`) |
    | `PAYMENT_PROVIDER` | `web` | `demo` ya da `disabled`. Üretim varsayılanı `disabled`: satış kapalı görünür. Demo satış için açıkça `demo` verilmelidir; **demo ile alınan biletler gerçek ödeme değildir** ve her yüzeyde "DEMO - gerçek ödeme alınmadı" yazar |

    `satis` kapsayıcısının kendi değişkenleri compose'da bunlardan türetilir: `CORE_API_URL` (sabit `http://eventflow-core:3000`), `SALES_API_SECRET`, `SITE_URL` (= `SALES_SITE_URL`), `TRUSTED_IP_HEADER`.
  - **Dağıtım sonrası doğrulama (sahibi yapar):** (1) `https://<satış-alan-adı>/api/health` → `{"status":"ok"}`. (2) Yalıtım: `curl -i https://<çekirdek-alan-adı>/api/sales/v1/events` JSON `401 unauthorized` **dönmemelidir** (404 ya da giriş sayfasına yönlendirme beklenir); 401 dönüyorsa Traefik etiketleri etkisizdir, yol dışarıya açıktır ve tek koruma sırdır: bildirin. (3) Satış sitesinde bir etkinlik görünüyor, demo ile bir bilet alınabiliyor, e-posta geliyor (SMTP ayarlıysa).
  - **Canlı satıştan önce yapılacaklar (sahibi):** KVKK aydınlatma metni ve mesafeli satış sözleşmesi sağlanmalı; `/kvkk` ve `/mesafeli-satis` şu anda **yer tutucudur** ve bunu sayfada açıkça yazar. Gerçek ödeme sağlayıcısı yoktur; demo dışında satış alınamaz.
  - **Bilinen sınırlar:** canlı masa durumu en çok ~11 sn gecikir; plan 2B'dir (3B sahne bu fazda yok); CAPTCHA yok (sözleşme risk 27).
  - **Doğrulama durumu:** hangi adımların yapıldığı ve yapılamadığı dürüstçe (ör. "Docker yok: `satis/Dockerfile` ve compose etiketleri kapsayıcıda denenmedi; ilk dağıtım hazırlık ortamında denenmeli").
- [ ] **Step 5:** Commit: `docs(deploy): satış sitesi dağıtım notu`. Dalı entegratöre teslim et (koordinasyon belgesinin akışı); PR açıklaması: kabul eşlemesi, yük koşusu JSON'u, "Kararlar" ve "Sözleşme sorunları" başlıkları, elle denetim sonucu.

---

## Kapsam dışı

3B plan ve kamera ön ayarları (Karar 1), sepet/çok masalı sipariş (Karar 5), alıcı hesabı/üyelik, çoklu dil, iade/iptal, gerçek ödeme sağlayıcısı, kart alanı, kupon, fatura, etkinlik görseli, hukuki metin içeriği, CAPTCHA, herkese açık SSE akışı, "masamı bul" (Faz 8, çekirdekte), çekirdekte herhangi bir şema/servis/rota değişikliği, `satis` için veritabanı ya da oturum.

## Self-review notları

- **Spec kapsamı:** §1 Faz 7 kapsam → iskelet T1, API istemcisi T2–T3, liste T5, plan + seçim T6–T7, ödeme T8, e-bilet + biletimi bul T9, canlı durum T4 + T7, dağıtım T10 + T12, yük betiği T11. Kabul 1 → T7/T11; 2 → T3/T7/T10; 3 → T3/T7; 4 → T1/T8/T9; 5 → T5–T9 e2e + T6 `view-math`; 6 → T11. §5 rotalarının tamamı (`/`, `/etkinlik/[eventId]`, `/odeme/[orderToken]`, `/bilet/[orderToken]`, `/biletimi-bul`, `/kvkk`, `/mesafeli-satis`, `/api/durum/[eventId]`, `/api/health`) bir göreve bağlı. §7 madde 1–8 → T2 (alıcı bilgisi yok), T1/T8/T9 (noindex, no-referrer, no-store), T3 (güvenilir IP), T1/T3/T10 (sır), T8 (kart yok), T7 (tek masa, adet sınırı), T7/T8/T9 (`strictObject`), T10/T12 (yalıtım).
- **Sahiplik:** hiçbir görev `web/**` altında dosya yaratmıyor/değiştirmiyor; kök dosyalardan yalnızca §6.1'in izin verdikleri (T1 `package.json`, T10 compose, T12 `DEPLOYMENT.md`). Migration yok (`0021` kullanılmadı).
- **Tür tutarlılığı:** `CoreClient`, `WriteContext`, `CoreError`, `SiteErrorCode`, `ActionResult`, `Reader`, `PlanModel`, `PlanTableModel`, `Availability`, `OrderResponse`, `FakeCore` adları ve imzaları tüm görevlerde aynı; `holdFlow`/`payFlow`/`releaseFlow`/`lookupFlow` hep `(core, …, ctx)` sırasında; `getCore()` / `getReader()` tekilleri T3/T4'te tanımlı, sonrakiler yalnızca tüketiyor.
- **Düzeltilen tutarsızlıklar (inceleme sırasında):** ana sayfadaki fiyat cümlesi Türkçe ek sorununa girmemesi için "Başlangıç fiyatı: …" olarak sabitlendi ve e2e buna göre yazıldı; `sold_out` masada `countLabel` kuralı modele açıkça eklendi (T6 testi "0/8" bekliyor); e2e yardımcılarının (`startCheckout`, `fillBuyer`) T8'de doğup T9'da paylaşılan dosyaya taşınabileceği Interfaces'e yazıldı; yük betiğinde `satis`'in vekile bakacak şekilde önceden başlatılması gerektiği T11 Step 6'ya eklendi.
- **Review Focus eşlemesi:** 1 → T3 `server-only`, T7 "tarayıcı çekirdeğe hiç istek atmaz…", T10 `check:bundle`; 2 → T4 `read.test.ts` (100 eşzamanlı, 50 rastgele kimlik), T11 `summarize` sınırı; 3 → T7 "aynı clientKey ile yeniden deneme…", T8 "çift ödeme isteği tek PNR üretir"; 4 → T3 `client-ip.test.ts` ve istemci başlık testleri; 5 → T1 `security-headers.test.ts`, T8/T9 e2e başlık doğrulamaları, T9 "yanlış soyad ile bilinmeyen PNR birebir aynı sonucu verir" ve "PNR adrese yazılmaz".
- **Yer tutucu taraması:** "TBD/sonra belirlenir" yok; yorum biçimindeki test gövdeleri beklenen değerleri açıkça yazıyor. Bilinçli belirsizlikler yalnızca "Sözleşme sorunları"nda ve her biri bir Karar'a bağlı.

---

### Task 13: Satış sitesinde 3B balo salonu (2B yedekli)

Ek görev (plan sonrası eklendi; ilerleme sayfasında "Satış sitesinde 3B balo salonu (2B yedekli)"). Kaynak: ana uygulamadaki 3B balo salonu sahnesi (commit e64fc84, `web/src/features/venue/components/venue-3d-*.ts(x)`, `floor-plan-3d.tsx`, `venue-3d-scene-data.ts`).

**Files:**
- Create: `src/features/plan/three/` altında sahne dosyaları (web'deki `venue-3d-scene.tsx`, `venue-3d-ballroom.tsx`, `venue-3d-layout.ts`, `venue-3d-walls.tsx`, `venue-3d-walls-geometry.ts`, `venue-3d-lines.tsx`'in satış sitesine uyarlanmış kopyaları), `src/features/plan/three/scene-data.ts` (PlanModel → sahne masaları, saf), `src/features/plan/device.ts` (`canOffer3d`), `src/features/plan/plan-3d.tsx` (next/dynamic ile tembel yükleyen sarmalayıcı)
- Modify: `src/features/plan/event-sales.tsx` ve `plan-viewer.tsx` (yalnız 2B/3B geçişi), `package.json` (+ kilit dosyası)
- Test: `tests/features/plan/scene-data.test.ts`, `tests/features/plan/device.test.ts`, `tests/features/plan/layout-3d.test.ts` (web'deki `venue-3d-layout.test.ts` uyarlaması), `e2e/plan-3d.spec.ts`

**Bağımlılıklar:** `three`, `@react-three/fiber`, `@react-three/drei` (yalnız gerçekten kullanılırsa) — sürümler `web/package.json` ile aynı (`three ^0.187.0`, `@react-three/fiber ^9.8.2`, `@react-three/drei ^10.7.9`). `@types/three` gerekiyorsa web'deki sürüm.

**Davranış:**
1. Varsayılan görünüm 2B (mevcut `PlanSvg`). Plan üstünde "3B görünüm" / "2B görünüm" geçiş düğmesi (`aria-pressed`). Liste görünümü (mobil) olduğu gibi kalır.
2. `canOffer3d(env)` saf işlev: WebGL bağlamı yoksa, `navigator.deviceMemory` < 4 ise, `hardwareConcurrency` < 4 ise, `connection.saveData` true ise ya da `prefers-reduced-motion: reduce` ise `false`. Bilinmeyen değer (Safari'de deviceMemory yok) engel sayılmaz. `false` ise düğme gösterilmez.
3. three.js yalnız 3B açılınca indirilir (`next/dynamic`, `ssr: false`); 2B sayfa paketi büyümez. Yükleme sırasında "3B plan yükleniyor…" (`aria-busy`). Sahne bir hata sınırıyla sarılır: hata ya da WebGL bağlam kaybında 2B'ye düşer ve "3B görünüm açılamadı; 2B plan gösteriliyor." bildirimi çıkar.
4. Sahne web'dekiyle aynı balo salonudur (halı, duvarlar, örtülü masalar ve sandalyeler, localar, avizeler, kamera açıları). Dış kaynak (doku, font, HDR) indirilmez; CSP'ye (proxy) yeni kaynak eklenmez — doku canvas'ta yerelde üretilir.
5. Masa renkleri canlı durumla aynıdır: boş / kısmen dolu / dolu / seçili, 2B'deki `table-style.ts` anlamlarıyla. Masaya tıklama (pointer) 2B'deki seçimle aynı `onSelect` yolunu çağırır; dolu ya da satışa kapalı masa seçilemez. Klavye kullanıcıları için 3B kanvas `role="img"` ve `aria-label` taşır; seçim 2B veya liste görünümünden yapılır (kanvasın yanında "Seçim için 2B plan ya da liste görünümünü kullanın." yardımcı metni, ekran okuyucuya açık).
6. 3B'deyken seçili masa ve canlı durum yoklaması korunur (aynı `useAvailability`); 2B'ye dönüşte seçim kaybolmaz.
7. Renkler: arayüz metni 4.5:1, düğme kenarı/odak 3:1 (koyu kabuk). `cn()` kullan.

**Interfaces:**
- Consumes: `PlanModel`, `PlanTableModel` (`model.ts`), `table-style.ts`, `use-availability.ts`, `event-sales.tsx` seçim durumu, `Button` (Task 5).
- Produces: `canOffer3d(env: { webgl: boolean; deviceMemory?: number; hardwareConcurrency?: number; saveData?: boolean; reducedMotion: boolean }): boolean`; `planToSceneTables(model: PlanModel, opts: { selectedId: string | null }): SceneTable[]`; `Plan3D` bileşeni (`{ model, selectedId, onSelect }`).

- [ ] **Step 1:** `device.test.ts` (her eşik ayrı test; bilinmeyen deviceMemory → true), `scene-data.test.ts` (konum/boyut/döndürme web'deki dönüşümle aynı; durum → renk eşlemesi; seçili masa işaretli), `layout-3d.test.ts` (web testinin uyarlaması) → kırmızı.
- [ ] **Step 2:** Uygulama → birim testleri yeşil.
- [ ] **Step 3:** `e2e/plan-3d.spec.ts`: (a) düğme görünür, tıklanınca kanvas (`role="img"`, ad "3B") çıkar, 2B'ye dönüşte seçim korunur; (b) `page.addInitScript` ile `WebGLRenderingContext`/`getContext("webgl2")` yok sayıldığında düğme görünmez; (c) 3B açıkken ilk sayfa yüklemesinde three.js parçası istenmez (ağ isteklerinde 3B açılmadan önce `three` içeren parça yok). Headless Chromium'da WebGL yoksa (a)'yı `test.skip` ile değil, `--use-gl=swiftshader`/`--enable-unsafe-swiftshader` başlatma argümanıyla koş; yine olmuyorsa raporla.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npx vitest run tests/features/plan && npx playwright test e2e/plan-3d e2e/secim` → yeşil. `node scripts/check-bundle.mjs` varsa (Task 10 başka dalda olabilir) atla.
- [ ] **Step 5:** Commit: `feat(satis): 3B balo salonu görünümü, 2B yedekli`
