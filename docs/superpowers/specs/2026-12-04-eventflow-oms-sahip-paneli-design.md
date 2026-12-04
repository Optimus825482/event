# Eventflow OMS (Operation Monitoring System) — Sahip İzleme Paneli (Tasarım)

Tarih: 4 Aralık 2026 · Durum: onaylandı (4 Aralık 2026)

> Ad kullanıcı tarafından belirlendi: "Eventflow OMS (Operation Monitoring System)". Kodda ad tek bir sabitten okunur (`PANEL_NAME`), rota `/oms` altındadır. `recharts` kurulumu onaylandı.

## 1. Amaç ve neden

Eventflow Pro, etkinliğin planlanıp biletinin satıldığı operasyon sistemidir. OMS onun üzerinde duran, Merit Royal'in sahibinin kullandığı **salt-okunur** izleme panelidir. Sahip teknik değildir, zamanı azdır, çoğunlukla iPhone'dan bakar. Bir etkinlik seçer ve şunu tek bakışta görür: etkinlik hangi aşamada, salon ne kadar dolu, para durumu ne, dikkat gerektiren ne var; etkinlik bitince de tek bir sonuç raporu alır.

Panel **etkinlik bazlıdır**. Otel/tesis kırılımı yoktur (kullanıcı kararı, 4 Aralık 2026).

## 2. Hedefler

- Tüm etkinlikleri listeleyip birini seçmek; seçilen etkinliğin tüm aşamalarını canlı izlemek.
- Salon doluluğunu 2B ve 3B kroki üzerinde göstermek.
- Finansal durumu grafiklerle göstermek.
- Etkinlik bitince genel sonuç raporu üretmek ve PDF olarak paylaşmak.
- iPhone Safari'de ve ana ekrana eklenmiş uygulama olarak düzgün çalışmak; masaüstünde şık ve prestijli görünmek.

## 3. Hedef olmayanlar

- OMS'ten hiçbir veri değiştirilmez (onay, düzenleme, iptal yok).
- Otel/tesis kırılımı, çok-otel karşılaştırması yok.
- Anlık bildirim (push) ilk sürümde yok; ayrı bir iş olarak sonra eklenebilir.
- Açık tema yok; panel koyu temadır.
- Etkinlikler arası dönemsel trend raporları yok (mevcut `/reports` bunu karşılıyor).

## 4. Başarısızlık sayılacak durumlar

- OMS'teki bir rakamın operasyon ekranındaki karşılığından farklı çıkması.
- Sahibin ilk ekranda durumu anlamak için kaydırmak ya da menü aramak zorunda kalması.
- iPhone'da arka plandan dönünce ekranın eski veriyle "canlı" görünmesi.
- 3B görünümün iPhone'da sayfayı çökertmesi.
- Operasyon menüsünün ya da kalabalık tabloların sahip ekranına sızması.

## 5. Kısıtlar

- Yığın: Next.js 16 App Router, React 19, Tailwind 4, drizzle + PostgreSQL, better-auth. Mevcut tasarım sistemi korunur (`components/ui`, `components/layout`, `globals.css` token'ları, dolu renkli butonlar, emoji yok).
- Saat dilimi Asia/Famagusta.
- Canlı sistem boş veritabanıyla başlar; geri doldurma gerekmez.
- Para bigint kuruş + string olarak taşınır (`features/archive/money.ts`); OMS aynı biçimlendiriciyi kullanır.
- Yeni bağımlılık yalnızca kullanıcı onayıyla eklenir (bkz. §9 grafikler).

## 6. Yaklaşımlar

1. **Mevcut uygulamada ayrı bölüm (seçilen).** `web/` içinde kendi kabuğu ve kendi ana ekran girişi olan rota grubu. Mevcut hesap fonksiyonlarını doğrudan çağırır; rakamlar tek kaynaktan gelir.
2. **Ayrı uygulama.** Marka olarak en bağımsız; ancak hesaplar ikinci kez yazılır ya da araya veri servisi girer, rakam sapması riski ve yaklaşık iki kat iş.
3. **Yönetici panosuna sekme.** En hızlı; ama operasyon kabuğunun içinde kalır, sahip için sade deneyim ve ayrı simge olmaz.

Kullanıcı nasıl kurulacağını bize bıraktı; 1. yol seçildi çünkü "rakamlar sapmasın" ve "sade, ayrı bir deneyim" ikisini birden yalnızca o karşılıyor.

## 7. Erişim

Bugün yetki departman üyeliğinden gelir (`roles.ts` yalnızca `admin`/`user`; `policy.ts` `can()` admin değilse üyelik tavanına bakar) ve okuma fonksiyonlarının çoğu kendi içinde `authorize(actor, modül, "view")` çağırır (ör. `finance/overview.ts`, `seating/queries.ts`).

- Yeni rol: `owner` (`features/auth/roles.ts`, `user_role` pgEnum migrasyonu, rol etiketi, kullanıcı formu). Yeni modül eklenmez; `permission_module` enum'u ve departman tavanları değişmez.
- `can()` içinde rol dalı: `owner` için fiil `view` ise true, diğer tüm fiillerde false (`users` ve `settings` modülleri hariç; onlar yalnızca admin). Böylece mevcut okuma fonksiyonları `owner` ile olduğu gibi çalışır, yazma servisleri kendiliğinden reddeder.
- Rota sınırı: `owner` yalnızca `/oms/*` ve `/api/oms/*` ile etkinlik akışına girebilir; girişte `/oms`'e yönlendirilir, operasyon rotalarına giderse `/oms`'e döner. OMS sayfa ve API'leri tek bir yardımcıyla korunur (`requireMonitorActor`: `owner` ya da `admin`).
- `features/realtime/access.ts` `owner`'a etkinlik akışını açar.
- Testler: `owner` her modülde `view` dışındaki her fiilde reddedilir; `owner` operasyon rotasından yönlendirilir; OMS klasöründe server action / mutasyon importu yoktur.

*(Bizim kararlarımız: rolün yalnızca OMS'i görmesi — kullanıcı "salt-okunur izleme" dedi, operasyon ekranlarına erişimi ayrıca istemedi; ve yetkinin ayrı modül yerine "tüm modüllerde yalnızca görüntüleme" olarak kurulması — okuma fonksiyonlarının kendi yetki denetimleri atlanmadan çalışsın diye.)*

## 8. Ekranlar

Rota grubu `app/(oms)/oms/…`, operasyon kabuğundan bağımsız kendi layout'u.

```
/oms                       Etkinlikler
/oms/e/[eventId]           Özet
/oms/e/[eventId]/salon     Salon
/oms/e/[eventId]/finans    Finans
/oms/e/[eventId]/asamalar  Aşamalar
/oms/e/[eventId]/rapor     Rapor
```

**Kabuk.** Telefonda: üstte etkinlik adı + canlı bağlantı göstergesi + geri butonu (ana ekran uygulamasında tarayıcı geri tuşu yoktur), altta 5 sekmeli çubuk (Özet, Salon, Finans, Aşamalar, Rapor) `env(safe-area-inset-bottom)` ile. Masaüstünde: solda dar ray, içerik 12 kolonlu ızgarada; Özet ekranı tek ekrana sığar.

**Etkinlikler.** Üç grup: Şu an canlı, Yaklaşan, Tamamlanan (iptaller ayrı küçük grup). Kartta ad, tarih, salon, durum rozeti, doluluk çubuğu, tahmini kâr. 30 sn'de bir yenilenir.

**Özet (telefon taslağı).**

```
┌──────────────────────────────┐
│ ‹  Yılbaşı Galası    ● Canlı │
│ 31 Ara 20:00 · 27 gün kaldı  │
├──────────────────────────────┤
│ Dikkat (2)                   │
│  ! Satış hızı hedefin %78'i  │
│  ! Personel ataması eksik    │
├──────────────────────────────┤
│ Doluluk        Satış hızı    │
│ %64 ▮▮▮▮▮▯▯    ▁▂▃▅ hedef -- │
│ Gelir          Tahmini kâr   │
│ ₺1,84 Mn       ₺612 B        │
│ Hazırlık  5/8 aşama          │
├──────────────────────────────┤
│ Aşama çizgisi  ●─●─●─●─●─○─○ │
├──────────────────────────────┤
│ Özet Salon Finans Aşama Rapor│
└──────────────────────────────┘
```

Beş gösterge: Doluluk, Satış hızı, Gelir, Tahmini kâr, Hazırlık. Her birinde hedefe göre fark. Dikkat şeridi boşsa "Her şey yolunda" yazar. Etkinlik `active` olduğunda Özet **canlı moda** geçer: Hazırlık göstergesinin yerini Kapı girişi (giren / beklenen, son 15 dk akışı) alır, satış hızı yerine no-show beklentisi gelir.

**Salon.** Varsayılan 2B kroki (mevcut `FloorPlanView`), masa rengi doluluk yoğunluğu (tek ton, kırmızı-yeşil yok); tahsis türü (casino / online / kapalı) çerçeve ve lejantla ayrılır. Üstte özet: toplam koltuk, satılan, tutulan, casino, boş; canlı modda giren. Masaya dokununca alttan tek seviyeli sayfa: masa adı, kategori, kapasite, satılan/tutulan/giren. "3B görünüm" butonu mevcut `FloorPlan3D`'yi tembel yükler.

**Finans.** Gösterge satırı (gelir, gider, kâr, marj, başabaş), ardından grafikler: gelir kırılımı (bilet / F&B / sponsorluk / diğer), gider kırılımı (sanatçı / prodüksiyon / F&B / personel / pazarlama), tahmini–gerçekleşen karşılaştırması, kâr köprüsü (şelale), kümülatif satış eğrisi + hedef çizgisi, casino payı özeti. Gerçekleşen ile tahmini her yerde görsel olarak ayrılır.

**Aşamalar.** Planlama aşamaları çizgisi (8 aşama, sorumlu departman, geçiş zamanı, aşamada geçen süre) + etkinlik durumu ekseni (taslak → yayında → aktif → tamamlandı). Altında departman hazırlık tablosu: yalnızca gecikmiş/bekleyen satırlar açık gelir, tamamlananlar tek satıra çöker.

**Rapor.** Etkinlik `completed` olunca arşiv anlık görüntüsünden (dondurulmuş veri) üretilir: özet, katılım ve no-show, satış kanalı/kategori kırılımı, kâr-zarar, bütçe sapması, casino payı, aşama süreleri, salon doluluk görüntüsü. Tamamlanmadan önce aynı sayfa "ara rapor" başlığıyla canlı veriden gösterilir. "PDF paylaş" butonu.

## 9. Veri ve canlılık

- **Tek okuma modeli:** `features/monitor/snapshot.ts` → `getEventMonitor(actor, eventId)`. Operasyon ekranlarında karşılığı olan her rakam mevcut fonksiyondan gelir, yeniden hesaplanmaz: `events.status` / `planningStage`, `getSalesTotals`, `getSeatOccupancy`, `getSeatingOverview`, `toEventStats` (kapı), `getFinanceOverview` + `buildFinanceMetrics`. Sekmeler aynı modelin dilimlerini kullanır.
- **Yeni yazılacak okumalar** (bugün karşılığı yok): personel hazırlık özeti ve atanmamış görev noktası sayısı; kapı giriş akışı (15 dk'lık dilimler, `tickets.checkedInAt` / `reservations.checkedInAt`); no-show beklentisi; gün bazında kümülatif satış; etkinlik bazında casino özeti. `getCasinoDashboard` sistem geneli saydığı için kullanılmaz; casino rakamları finans metriklerindeki casino bölümünden ve masa tahsislerinden (`allocation = casino`) etkinlik bazında alınır.
- **Demo etkinlikler** (`isDemo`) OMS listesinde ve rakamlarında görünmez *(bizim kararımız; arşiv de `realArchivesOnly()` ile aynı şeyi yapıyor)*.
- **Gelir kırılımı:** bilet geliri satıştan (`buildFinanceRevenue`), diğer gelir dilimleri finans kalemlerinden (`direction = income`, kategoriye göre) gelir. Bir kategoride gelir kalemi yoksa dilim gösterilmez.
- **API:** `GET /api/oms/events` (liste), `GET /api/oms/events/[id]/snapshot`.
- **Canlı:** mevcut etkinlik başına SSE (`/api/events/[eventId]/stream`). İstemci akış olayını veri olarak kullanmaz, yalnızca "bir şey değişti" sinyali sayar ve snapshot'ı yeniden çeker (en sık 2 sn'de bir). Böylece kaçan olay veri kaybına yol açmaz.
- **Yeni akış olayları:** bugün finans kalemi/plan değişikliği ve planlama aşaması/etkinlik durumu geçişi akışa yayınlanmıyor. İki yeni tür eklenir — `finance.changed` ve `stage.changed` — ve ilgili yazma servislerinde yayınlanır *(bizim kararımız; kullanıcı tüm aşamaların canlı izlenmesini istedi)*. Personel ataması değişikliği için de aynı örüntü (`staffing.changed`).
- **iPhone dayanıklılığı:** sekme arka plana geçince akış istemci tarafından kapatılır; `visibilitychange`, `pageshow`, `online` olaylarında ~500 ms sonra yeniden açılır ve snapshot hemen çekilir. 25 sn'lik sunucu kalp atışına karşı 60 sn'lik bekçi zamanlayıcı; süre dolarsa bağlantı yenilenir. Akış kurulamazsa 30 sn'lik yoklamaya düşer. Üstteki gösterge üç durum gösterir: Canlı / Yeniden bağlanıyor / Son güncelleme ss:dd.
- **Aşama geçmişi (yeni tablo):** `event_stage_history` (eventId, axis `status|planning`, from, to, changedBy, changedAt). Etkinlik durumu ve planlama aşaması geçişlerini yapan mevcut servislerde aynı transaction içinde yazılır. Eski etkinlikler için geçmiş yoktur; çizgi yalnızca bilinen son geçiş zamanını gösterir.
- **Satış eğrisi:** siparişlerin ödeme zamanından gün bazında kümülatif hesaplanır. Hedef çizgisi, satış açılışından etkinlik gününe satılabilir koltuk sayısına giden doğrusal çizgidir *(bizim kararımız; ayrı bir satış hedefi alanı bugün yok)*. Satış açılışı sırasıyla şunlardan alınır: aşama geçmişindeki `on_sale` geçişi, yoksa ilk ödenmiş sipariş, yoksa etkinliğin oluşturulma zamanı.
- **Rapor verisi:** arşiv anlık görüntüsü (`ArchiveDetails`, `db/schema/archive.ts`) bugün masa bazlı doluluğu, satış kategori/kanal kırılımını, kapı giriş akışını ve aşama sürelerini tutmuyor. Bu alanlar anlık görüntüye eklenir (`buildArchiveSnapshot`), böylece rapor tamamen dondurulmuş veriden üretilir. Bu alanları taşımayan eski arşivlerde ilgili bölüm "kayıt yok" olarak gösterilir; canlı sistem boş başladığı için geri doldurma yapılmaz.
- **Dikkat kuralları** (`features/monitor/attention.ts`, saf fonksiyon, eşikler tek dosyada):
  - Satış hızı hedef çizgisinin %85'inin altında → uyarı, %70'inin altında → kritik.
  - Etkinliğe 14 günden az kala planlama aşaması `on_sale`'e ulaşmamış → kritik.
  - Bir planlama aşamasında 7 günden uzun bekleme → uyarı.
  - Tahmini kâr hedef kârın altında → uyarı; zarar → kritik.
  - Bir gider kategorisinde gerçekleşen tahmini %10'dan fazla aşmış → uyarı.
  - Etkinliğe 3 günden az kala atanmamış görev noktası var → uyarı.
  - Canlı modda: başlangıçtan 60 dk sonra giriş oranı %50'nin altında → uyarı.
  
  *(Eşiklerin tamamı bizim başlangıç önerimizdir; sektör verisi bulunamadı. Sahibin rakamlarıyla ayarlanmalı.)*
- **Grafikler:** depoda grafik kütüphanesi yok. Öneri: `recharts` eklemek (kullanıcı onayı gerekir). Onay verilmezse aynı grafikler elle yazılmış SVG bileşenleriyle yapılır; şelale ve eğri daha fazla iş demektir. Nokta sayıları küçüktür (en fazla ~90 gün), SVG yeterlidir.

## 10. iPhone ve ana ekran uygulaması

- OMS'e özel manifest: `id` ve `start_url` `/oms`, `scope` `/oms`, `display: standalone`, kendi 180 px apple-touch-icon'u ve ikon seti, koyu tema rengi. OMS layout'u metadata'da bu manifesti gösterir; mevcut kapı (check-in) kurulumu değişmez.
- Mevcut `public/sw.js` kök kapsamda çalışıyor: OMS yalnızca kabuğu önbellekten alır, `/api/oms/*` ve SSE asla önbelleğe alınmaz. Çevrimdışıyken son görülen veri "çevrimdışı — son güncelleme …" etiketiyle gösterilir.
- Düzen: `viewport-fit=cover` (mevcut), kabuk `min-height: 100svh`, üst ve alt çubuklarda safe-area boşlukları, tüm form alanları 16 px, dokunma hedefleri en az 44 px, `:hover` yalnızca `@media (hover: hover)` içinde, dokunma vurgusu kapalı, yatay taşma yok.
- 3B: yalnızca butona basınca yüklenir; `dpr` en fazla 2, antialias kapalı, `frameloop="demand"`, gölgeler kapalı; `webglcontextlost` olayında sahne kapatılıp 2B krokiye dönülür ve kısa bir not gösterilir. WebGL kullanılır, WebGPU'ya geçilmez.
- PDF: sunucuda `@react-pdf/renderer` ile üretilir (`/api/oms/events/[id]/report.pdf`). Buton önce `navigator.canShare({files})` ile paylaşım menüsünü dener; olmazsa PDF'i yeni görünümde açan düz bağlantıya düşer.
- Hareket: sayı değişimlerinde ve sayfa/alt sayfa geçişlerinde kısa, kesilebilir geçişler; `prefers-reduced-motion` desteklenir.

## 11. Görsel dil

Mevcut koyu tema token'ları üzerine tek bir vurgu rengi (altın) eklenir; renk yalnızca durum ve vurgu için kullanılır, miktar uzunluk ve konumla gösterilir. Durum renkleri her zaman ikon ya da metinle desteklenir. Büyük rakamlar tabular-nums. Metin kontrastı en az WCAG AA.

## 12. Doğrulama

- Birim: dikkat kuralları, satış eğrisi, snapshot birleştirme (operasyon fonksiyonlarıyla aynı rakam), yetki (`owner` yalnızca `monitor.view`), aşama geçmişi yazımı.
- E2E (Playwright, iPhone görünümü ve masaüstü): giriş → etkinlik seç → beş sekme; akış kopunca yeniden bağlanma; 3B hata verince 2B'ye dönüş.
- Uygulama Emil Kowalski skill'leriyle yapılır (`emil-design-eng`, `mobile-native`, `animate`, `animation-performance`, `break-ui`).
- **Gerçek iPhone'da elle denenmesi gerekenler** (araştırma doğrulayamadı): durum çubuğu görünümü, klavye açıkken alt çubuk, aşağı çekip yenileme, ana ekran uygulamasında PDF paylaşımı, 3B'nin bellek davranışı.

## 13. Uygulayıcıya bırakılanlar

Bileşen ve dosya bölünmesi, snapshot'ın önbellekleme ayrıntısı, grafiklerin kesin görsel ayarı, ikon çizimi, PDF sayfa düzeni, aşama geçmişi yazımının hangi servis fonksiyonlarına ekleneceği, test dosyalarının yerleşimi.

## 14. Sıra

1. Temel: rol + modül + migrasyon, OMS kabuğu, manifest, Etkinlikler ekranı.
2. Okuma modeli, canlı bağlantı, Özet ve dikkat kuralları.
3. Aşama geçmişi tablosu ve Aşamalar ekranı.
4. Salon (2B doluluk, masa ayrıntısı, 3B).
5. Finans ve grafikler.
6. Rapor ve PDF paylaşımı.
7. iPhone/masaüstü doğrulaması, tam test paketi.
