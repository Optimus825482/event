# Satış Sitesi P0–P6 — Entegrasyon Kararları (bağlayıcı)

Bu belge yedi paket planı (`2026-11-27-ss-p0-temel.md` … `2026-11-27-ss-p6-uctan-uca.md`) ayrı ayrı yazıldıktan sonra aralarındaki çelişkileri çözer. **Bir paket planı bu belgeyle çelişirse bu belge geçerlidir.** Uygulayıcı her paketten önce bu belgeyi ve ilgili paket planını okur.

Okuma sırası: tasarım `docs/superpowers/specs/2026-11-27-satis-sitesi-yonetim-gorunum-demo-design.md` → bu belge → `ss-p0-temel.md` (özellikle "Koordinasyon: P1–P6") → yürütülecek paket planı.

## K1. Salon ölçeği: 15 px = 1 m (P4 geçerli, P5 düzeltilir)

- P4 Karar 1 geçerlidir: `PX_PER_METER = 15` (plan masayı 40 px çizer ≈ bilet2'de masa + sandalye halkası 2,66 m).
- **P5 planındaki `metre × 30 + 60` dönüşümü ve `2040 × 1470` tuvali geçersizdir.** P5 şunu kullanır: `x_px = 480 + x_m · 15`, `y_px = (z_m + 22) · 15`, tuval ≈ `960 × 710` (kesin değer: tüm birimlerin sınır kutusu + her yanda 30 px pay, tamsayıya yuvarlanır; P5 Task 1 bu değeri sabit olarak dışa aktarır ve testleri ona göre yazar).
- Ana sahne `kind: "stage"` dekoru (`17,4 × 8,5 m` → `261 × 128 px`), podyum `kind: "catwalk"`. P4'ün sahne bulucusu bu türlere bakar.
- P5'in testlerindeki `2040`, `1470` ve bunlardan türeyen beklentiler (`layoutDecor.width` vb.) yeni değerlerle yazılır.

## K2. Demo masa/loca etiketleri

- Etiketler `satis/public/sightline/diamond/` klasöründeki dosya adlarıyla **birebir** aynıdır (uzantısız): `M-1`…`M-161`, `L-1`, `L-2`, `L-3A`, `L-3B`, `L-4`…`L-8`, `L-8B`, `L-9A`, `L-9B` (klasörde `L-3`, `L-9`, `L-8A` yoktur). P5 Task 1 ilk adımda klasörü listeler ve etiket kümesini oradan doğrular (bir test, tohumdaki her etiketin klasörde dosyası olduğunu iddia eder).
- Sitede etiket olduğu gibi yazılır: "Masa M-12", "Loca L-3A". Ayrı görünen ad alanı yoktur.
- Demo masa kapasitesi 12; kategoriler P5 Task 1'deki türetme (42 vip / 68 premium / 51 standard) geçerlidir.

## K3. Kişi sayısı adımının sahibi

- **Kişi sayısı seçicisi `EventSales` içindedir (P4).** `initialPartySize` `?kisi=`'den gelir (`parsePartySize`). `kisi` yoksa `EventSales` önce kişi sayısını (1–12) sorar, seçilince plan açılır; sayı sonradan değiştirilebilir.
- P3'ün sayfadaki `#bilet-al` formu ve üst menü "Bilet Al" düğmesi yalnızca **yönlendirir**: `/etkinlik/<id>?kisi=<n>#masa-secimi`. P3 sayfası `EventSales`'i her zaman çizer, onu gizlemez.
- P0 Task 5'teki "P3 gizleyebilir" ifadesi geçersizdir.

## K4. Demo / gerçek ayrımı

- Tek ölçüt `events.is_demo`. P1 özeti ve P5'in `ticketing/stats.ts` değişikliği buna göre yazılır; P5 sonrası `OrdersLive` kartları da aynı ölçütü kullanır. `orders.is_demo` yalnızca ödeme sağlayıcısını anlatır, raporlamada kullanılmaz.
- P5 Task 5'in demo süzgeci P1'in `isListedImagePath`'ine de uygulanır (gizli kümedeki etkinliğin görseli 404).

## K5. Demo anahtarının sitede gecikmesi

- `satis/src/features/plan/read.ts` ve çekirdek uç önbelleği nedeniyle anahtar sitede **en çok ~30 sn** gecikmeyle etkili olur. Bu kabul edilmiştir; ayar ekranında anahtarın altına "Sitede değişiklik en geç 1 dakika içinde görünür." yazılır (P5 Task 4). P6 testleri 45 sn'ye kadar yoklar.

## K6. Satış şekli ve `shared_tables`

- P2 Karar geçerlidir: `shared_tables` `saleMode === "seat"`'ten türetilir; "Paylaşımlı masa" anahtarı kalkar. P5 tohumu `sale_mode='seat'` + `shared_tables=true` yazar. P1 yalnızca `saleMode` okur.
- Kilit `on_sale` ve `sales_closed` için geçerlidir. Yeni etkinlik sihirbazı iki adımda yazar (etkinlik, ardından `setSaleModeAction`) — kabul.
- `seatNos`, `wholeOnly` olan her masada (`sale_mode='table'` ya da loca) `invalid`'dir; P4 bu kalemlerde `seatNos` göndermez.

## K7. Dondurulmuş dosyalarda izin verilen istisnalar

| Dosya | İzin | Neden |
| --- | --- | --- |
| `web/tests/features/auth/nav.test.ts` (P0-T3) | P0 bu testi **`vi.mock("@/features/sales-site/ready")` ile** yazar; böylece P1 bayrağı `true` yaptığında test kırılmaz. P1 bu dosyaya dokunmaz. | P1 raporu |
| `satis/e2e/support/checkout.ts` | **P4** yeni seçim paneline göre günceller (rol/erişilebilir ad tabanlı yardımcılar). P3'ün ödeme/bilet spec'leri siparişi `holdAs` ile açar, bu yardımcıya bağlanmaz. | P3 raporu |
| `web/src/features/events/{service,board}.ts` | **P5** yalnızca DEMO rozeti için `isDemo` alanını sorguya/görünüme ekler. | P5 raporu |
| `web/src/features/check-in/**` `CheckInSuccess` | P2 varsayılanlı `seatNo` ekler. | P2 raporu |
| `satis/e2e-cross/**` | Dalga 2 sonundaki `test:cross` koşusu **bilgi amaçlıdır**; kırılan mevcut spec'leri P6 Task 1 onarır. | P6 raporu |
| Kök `DEPLOYMENT.md` | P6 Task 5, "migration yok" ve "varsayılan 2B" ifadelerini günceller (`0023`, 3B varsayılan, `satis/public/sightline` ≈14 MB). | P6 raporu |

Bileşen testi klasörü: P3'ün `event-card.tsx` vb. bileşen testleri `satis/tests/components/**` altına gider (P3'ün). `satis/tests/features/plan/**` P4'ündür.

## K8. Tema

- P3 14 token adını korur, değerlerini bilet1 sayfa paletine çeker, `footer` ve `lineGold` ekler. P4 3B malzeme renklerini `satis/src/lib/theme.ts`'ten okur; P3 birleşmeden P4 birleşirse eski değerlerle de çalışır (yalnızca ad kullanılır).
- Gövde yazı tipi DM Sans, başlık Cormorant Garamond (yerel woff2 + lisans).

## K9. Hata metinleri

- `seats_unavailable` için sözleşmedeki genel metin değişmez. P2 çekirdekte sandalye durumunda `SalesError` mesajını "Seçtiğiniz sandalyelerden biri az önce alındı" verir; P4 kendi `seatTakenNotice` metnini gösterir. Sahte çekirdek (`satis/tests/helpers/fake-core.ts`) aynı ayrımı yapar — P0 Task 4 bunu bir testle sabitler.

## K10. Birleştirme sırası (güncel)

```
Dalga 1: P0 → main
Dalga 2: P1, P2, P3 (serbest sıra) ; P4 en son (P2'den SONRA, tercihen P3'ten de sonra)
Dalga 3: P5 (P1+P2 main'de) → P6 (P1–P5 main'de)
```

Her birleştirmeden önce paket kapısı (P0 "Dalgalar ve birleştirme sırası") yeşil olmalı.

## K11. Sahibin onayını bekleyen içerik (kodu durdurmaz)

- Site adı "Merit Entertainment"; iletişim bilgileri ve `/iade` metni bilet1 prototipinden alınır, `/iade` "taslak" uyarısıyla yayınlanır. Hukuki metinler (`/kvkk`, `/mesafeli-satis`, `/iade`) yayından önce sahibi tarafından onaylanmalıdır.
- `web/public/demo-seed/` herkese açık sunulur (yalnızca demo görselleri; kişisel veri içermez).
