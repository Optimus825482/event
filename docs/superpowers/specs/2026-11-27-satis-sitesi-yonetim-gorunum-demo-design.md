# Satış Sitesi: EventFlow Yönetimi, Yeni Görünüm, 3B Salon, Numaralı Sandalye ve Demo Modu — Tasarım

Tarih: 27 Kasım 2026 · Durum: onay bekliyor

**Kaynaklar:** `docs/superpowers/specs/2026-11-26-faz4-9-sozlesme.md` (ortak kurallar §0 aynen geçerlidir; bu belge oradaki "kapsam dışı" listesinden *belirli sandalye seçimi* ve *etkinlik görseli yayını* maddelerini kapsama alır), `…/plans/2026-11-26-faz2-3-paralel-yurutme.md` (worktree/şerit/migration mekanizması), `web/AGENTS.md`, `satis/AGENTS.md`.

**Referans prototipler (depo dışında, yalnızca bu makinede):**
- bilet1 = `D:\PROJECTS\meritevent` (yayında: bilet1.erkanerdem.online) — **arayüz** referansı.
- bilet2 = `D:\PROJECTS\MERR` (yayında: bilet2.erkanerdem.online) — **3B salon ve sahne görüşü** referansı.

İkisi de sabit veriyle çalışan düz HTML/JS prototiptir. Kodları kopyalanmaz; görünüş, ölçü, kamera konumu, doku çizimi ve varlık dosyaları (`satis/` Next.js + React Three Fiber yapısına) aktarılır. Gereken varlıklar görevler tarafından depoya kopyalanır; çalışan kod depo dışı yola bağımlı kalmaz.

## 1. Amaç ve neden

Sistem şu anda müşteriye demo olarak gösterilmek üzere kuruluyor. Satış sitesi çalışıyor ama görsel olarak çok yalın, ve EventFlow tarafında siteyi yöneten bir yer yok. Sahibi iki prototip hazırlattı; bilet1'in arayüzünü ve bilet2'nin 3B salonunu beğendi. İstenen:

1. Gerçek satış sitesi bilet1 gibi görünsün, masa seçimi bilet2'deki 3B salonla yapılsın.
2. Sitede ne yayınlandığı EventFlow'da, **Entertainment** modülünün içinden yönetilsin ve satış oradan takip edilsin.
3. Entertainment, etkinliği oluştururken satışın **masa bazlı** mı **sandalye bazlı** mı olacağını seçsin. Sandalye bazlıda müşteri **numaralı sandalyeleri tek tek** seçer.
4. Sistem Ayarları'nda **"Satış sitesi demo aktif"** anahtarı olsun. Açıkken site hazır demo konserleri gösterir; kapalıyken yalnızca EventFlow'da girilen gerçek etkinlikleri.

Demo'da asıl gösterilmek istenen: sitede alınan biletin EventFlow'da belirmesi. Bu yüzden demo konserler de EventFlow'da gerçek etkinlik satırlarıdır; site tek yoldan çalışır.

## 2. Hedefler, hedef olmayanlar, başarısızlık sayılacaklar

**Hedefler**
- Site her zaman çekirdekten okur; demo ile gerçek arasında kod yolu farkı yoktur, fark yalnızca hangi etkinliklerin listelendiğidir.
- Entertainment bir etkinliğin site içeriğini (görseller, tanıtım, saatler) tek ekrandan girer ve tüm etkinliklerin satışını tek ekranda görür.
- Satış şekli etkinlik başına seçilir ve satış başladıktan sonra değiştirilemez.
- 3B açılamayan cihazda satın alma eksiksiz tamamlanır (2B plan + liste + sandalye düğmeleri).

**Hedef değil (bu belgede)**
- **Afiş stüdyosu** (şablonlu görsel oluşturma). Ayrı tasarım belgesi yazılacak; Davetiye editörünün (`web/src/features/invitations`, Konva) üzerine kurulacak. Bu belge yalnızca bağlantı noktasını sabitler: stüdyonun çıktısı etkinliğin kapak görseli olur (§5.2). O gelene kadar görseller elle yüklenir.
- Çoklu dil (bilet1'deki 10 dil). Site Türkçe kalır.
- Gerçek banka ödemesi, iade/iptal işlemi, üyelik, kupon.
- Sitede "öne çıkan etkinlik" seçimi; sıralama tarihe göredir.
- Masa başına özel fiyat; fiyat kategori başınadır (mevcut).

**Başarısızlık sayılacaklar**
- Demo siparişlerin gerçek satış rakamlarına, raporlara ya da arşive karışması.
- Aynı sandalyenin iki kişiye satılabilmesi (mevcut `tickets_active_seat_uq` güvencesi korunur).
- Sahne fotoğrafının gerçek çekim gibi sunulması; her yerde "temsili görünüm" olarak etiketlenir.
- Demo anahtarının kapatılmasıyla veri kaybı.

## 3. Mevcut durum (doğrulandı)

- `satis/`: Next.js 16, React 19, R3F + drei + three. Sayfalar: `/`, `/etkinlik/[eventId]`, `/odeme/[orderToken]`, `/bilet/[orderToken]`, `/biletimi-bul`, `/kvkk`, `/mesafeli-satis`. Plan: 2B SVG varsayılan, uygun cihazda 3B düğmesi (`features/plan/plan-viewer.tsx`, `device.ts`). 3B sahne `features/plan/three/`. Çekirdek sözleşmesinin kopyası `src/lib/core/contract.ts`; eşitliği `tests/core/contract-sync.test.ts` zorlar.
- `web/`: satış API'si `src/features/sales-api/` (`contract.ts`, `catalog.ts`, `handlers.ts`). Etkinlik sitede yalnızca `planningStage ∈ {on_sale, sales_closed}` ve `status ∈ {published, active}` iken görünür (`ticketing/sale-state.ts`).
- Sandalye yuvaları zaten var: `table_seat_slots(seat_no)`; her etkin bilet bir yuvaya bağlıdır ve yuva başına tek etkin bilet veritabanında zorlanır. Bugün alıcı yalnızca adet verir, yuvayı sunucu seçer.
- `event_sale_settings.shared_tables` var: `false` ise masalar bütün satılır.
- `events.cover_image` sütunu var, hiçbir yerde kullanılmıyor. `artists` tablosunda görsel alanı yok. Görsel yükleme altyapısı hazır (`features/uploads/images.ts`, tür listesi `avatar | event | invitation | logo`).
- Ödeme sağlayıcısı yalnızca `demo`; `orders.is_demo` ve gerçek/demo ayrı toplamlar (`ticketing/stats.ts`) mevcut.
- Sipariş takibi yalnızca etkinlik bazında: `/events/[id]/orders`.
- Sistem ayarları tek satır: `system_settings`; ekran `/admin/settings` (yalnızca yönetici).
- Son migration `0022_faz9_arsiv`.

## 4. Yaklaşımlar

**Demo modu**
- *A — Demo konserler EventFlow'a yüklenir (seçildi).* Anahtar açılınca demo etkinlikler görselleri ve salon planıyla çekirdeğe eklenir. Tek kod yolu; sipariş takibi ve check-in demo'da da çalışır. Bedeli: bir tohumlama servisi ve "demo" işaretinin raporlardan ayıklanması.
- *B — Yalnızca vitrin.* Demo veri sitenin içinde durur, satın alma tarayıcıda taklit edilir. Daha az çekirdek işi, ama iki ayrı yol bakılır ve demo'da EventFlow boş kalır. Sahibi A'yı seçti.

**Prototiplerin aktarımı**
- *Görünüşü mevcut siteye taşımak (seçildi).* Satın alma mantığı, güvenlik başlıkları, testler yerinde kalır.
- *Prototipi çekirdeğe bağlayıp siteyi değiştirmek.* Elendi: prototipler düz HTML, tutma/ödeme/erişilebilirlik/CSP baştan yazılırdı.

**Numaralı sandalye**
- *Mevcut yuvaları alıcıya seçtirmek (seçildi).* Yuva ve `seat_no` zaten var; tutma isteğine isteğe bağlı sandalye numaraları eklenir. Şema değişikliği küçük.
- *Ayrı koltuk tablosu.* Elendi: mevcut yuvayla aynı şeyi ikinci kez modeller.

## 5. Tasarım

### 5.1 Veri (tek migration: `0023_satis_sitesi`)

- `system_settings.sales_demo_enabled boolean not null default false`.
- `events.is_demo boolean not null default false`.
- `event_sale_settings.sale_mode text not null default 'seat'`, `CHECK (sale_mode IN ('table','seat'))`.
  - `table`: her masa bütün satılır. `shared_tables` bu kipte `false` kabul edilir; iki alanın tutarlılığını servis sağlar.
  - `seat`: alıcı numaralı sandalye seçer. Localar bu kipte de bütün satılır (mevcut davranış).
- `artists.image text` (yükleme yolu, boş olabilir) ve `artists.is_demo boolean not null default false` (tohumlamanın yarattığı sanatçı kayıtlarını işaretler).
- Yeni tablo `event_site_content` (etkinlik başına tek satır, `event_id` birincil anahtar, `on delete cascade`): `hero_image text`, `summary text`, `doors_open_at timestamptz`, `age_limit text`, `dress_code text`, `sightline_set text`. Kapak/afiş görseli için mevcut `events.cover_image` kullanılır.
- `uploads/images.ts` tür listesine `artist` eklenir.

### 5.2 EventFlow: Entertainment ▸ Satış Sitesi

Menü öğesi `/sales-site`, grup `entertainment`, yetki modülü `events` (görüntüleme `view`, değişiklik `edit`). Yeni yetki modülü açılmaz.

**Liste ekranı** (`/sales-site`): demo anahtarı açıksa üstte "DEMO AKTİF" bandı; bugünkü ve toplam bilet/ciro özeti (gerçek ve demo ayrı); etkinlik tablosu: ad, tarih, sitedeki durum (`saleStateOf` çıktısı ya da "sitede değil"), doluluk yüzdesi, satılan bilet, satış şekli, görsel durumu (tam / eksik).

**Etkinlik ayrıntısı** (`/sales-site/[eventId]`), iki sekme:
- *Site içeriği:* kapak görseli, hero görseli, sanatçı görseli (sanatçı kaydına yazılır; etkinlik bir sanatçı kaydına bağlı değilse alan gizlenir ve hero görseli kullanılır), tanıtım metni, kapı saati, yaş sınırı, kıyafet, sahne görüşü seti (şimdilik tek seçenek: "Merit Royal Diamond"; boş = fotoğraf yok). Sitede nasıl görüneceğinin küçük önizlemesi.
- *Siparişler:* mevcut `/events/[id]/orders` içeriğinin aynısı (bileşenler yeniden kullanılır, kopyalanmaz).

**Satış şekli:** yeni etkinlik sihirbazına (`new-event-wizard.tsx`) ve `/events/[id]/tables` satış kuralları bölümüne "Satış şekli: Masa bazlı / Sandalye bazlı" eklenir. Etkinlik `on_sale` aşamasına geçtikten sonra alan kilitlenir (`DomainError`: "Satış başladıktan sonra satış şekli değiştirilemez").

**Afiş stüdyosu bağlantısı (ileride):** stüdyo, ürettiği görseli `saveImage(…, "event")` ile kaydedip `events.cover_image`'a yazar. Bu ekrandaki kapak alanının yanına sonradan "Stüdyoda hazırla" düğmesi gelir; şimdi eklenmez.

### 5.3 Satış API'si sözleşme ekleri (`web` ve `satis` kopyası birlikte)

- `eventCard` += `coverImage: string | null`, `artistImage: string | null`, `isDemo: boolean`.
- `eventDetail` += `site: { heroImage, summary, doorsOpenAt, ageLimit, dressCode, sightlineSet }` (hepsi boş olabilir), `sale.mode: "table" | "seat"`.
- `availability.tables[]` += `freeSeats: number[]` (boş sandalye numaraları; `table` kipinde ve localarda boş dizi dönebilir, `free` sayısı geçerliliğini korur).
- Tutma isteği += isteğe bağlı `seatNos: number[]`. Kurallar:
  - `seat` kipinde masa (loca değil) için `seatNos` verilirse uzunluğu adetle eşit olmalı, hepsi o masanın boş yuvaları olmalı; değilse mevcut `seats_unavailable` kodu ("Seçtiğiniz sandalyelerden biri az önce alındı"). Verilmezse sunucu bugünkü gibi en küçük numaralı boş yuvaları seçer (JS'siz ve eski istemci yolu).
  - `table` kipinde ve localarda `seatNos` yok sayılmaz, reddedilir (mevcut `invalid` kodu). Yeni hata kodu eklenmez.
  - `seatNos` kalem başınadır (`items[].seatNos`). Bir sipariş bugünkü gibi birden çok masaya yayılabilir (en çok 5 kalem); kişi sayısı kalemlerin toplamıdır.
  - `table` kipinde ve localarda alıcı masanın tamamını alır ve tamamını öder (mevcut kural: adet = masanın satılabilir sandalyesi). Kişi sayısı yalnızca yeterli büyüklükteki masaları öne çıkarmak için kullanılır; fiyat panelinde "12 kişilik masa · 12 bilet" açıkça yazar.
  - `blockSingleLeftover` ve `maxSeatsPerOrder` kuralları aynen uygulanır.
  - Sandalye numaraları yuva listesinden gelir, 1..N varsayılmaz: yuvalar satılabilir sandalye sayısına göre oluşur ve numaralarda boşluk olabilir (`features/seating/slots.ts`).
- Sipariş ve bilet yanıtlarında bilet satırına `seatNo: number` eklenir; e-bilet e-postası, bilet sayfası ve check-in ekranı sandalye numarasını gösterir (`table` kipinde ve localarda gösterilmez).
- Görseller: çekirdek, yükleme yolunu döner; `satis` bunları kendi kökeninden sunan bir rota ile aktarır (tarayıcı çekirdeğe doğrudan gitmez, sır tarayıcıya çıkmaz). Yalnızca sitede listelenebilen etkinliklerin ve onların sanatçılarının görselleri bu yoldan verilir.
- Katalog süzgeci: `sales_demo_enabled` açıkken yalnızca `is_demo = true`, kapalıyken yalnızca `is_demo = false` etkinlikler listelenir, açılabilir ve **yeni tutma** kabul eder. Mevcut görünürlük kuralı (`saleStateOf`) ikisine de uygulanır.
- Süzgeç var olan siparişlere uygulanmaz: gizli kümedeki bir etkinliğin ödeme, bilet, "biletimi bul" sayfaları, e-bilet bağlantıları ve check-in'i çalışmaya devam eder.
- **`isDemo` anlamı:** `eventCard.isDemo` = `events.is_demo`. `orders.is_demo` bugünkü gibi ödeme sağlayıcısından gelir ve yalnızca "gerçek ödeme alınmadı" ibaresini sürer; tek sağlayıcı `demo` olduğu için bugün her siparişte `true`'dur. Demo/gerçek ayrımı gereken her yerde (özetler, Raporlar, Arşiv, Pano) ölçüt **`events.is_demo`**'dur, `orders.is_demo` değil.

### 5.4 Demo modu

- Anahtar `/admin/settings` ekranında, yalnızca yönetici. Açma/kapama anında etkilidir (katalog önbelleği geçersiz kılınır).
- **İlk açılışta tohumlama:** demo etkinlik yoksa bir servis şunları oluşturur: bilet1'deki konserler (ad, sanatçı, tarih, görseller), Diamond salon planı (bilet2 `plan-data.js`: 161 masa + 12 loca, etiketler sahne görüşü dosya adlarıyla eşleşecek biçimde), kategori ve fiyatlar, satış ayarları (`sale_mode = 'seat'`), site içeriği, `sightline_set = 'diamond'`. Etkinlikler doğrudan `on_sale` + `published` olarak yazılır; bildirim üretilmez. Tohumlama tek işlemde ve yinelenebilir (ikinci kez çağrılırsa bir şey eklemez).
- **Tarihler görelidir:** demo konser tarihleri tohumlama gününe göre (ör. +15, +34, +36 gün…) hesaplanır ki demo eskimesin.
- **"Demo verilerini sıfırla":** onaylı düğme; aşağıdaki silmeyi yapar ve hemen yeniden tohumlar. Demo eskidiğinde ya da karıştığında temiz başlangıç budur; kısmi onarım ya da tarih kaydırma yoktur.
- **Kapatınca:** demo etkinlikler ve siparişleri silinmez; siteden kalkar. Tekrar açınca aynı veriler geri gelir.
- **"Demo verilerini sil":** ayrı, onaylı düğme; demo etkinlikleri (hangi aşamada olursa olsun, arşiv kaydı dahil), siparişlerini, biletlerini ve görsellerini kalıcı siler. Yalnızca `is_demo = true` satırlara dokunur.
- **Sanatçılar:** tohumlama, aynı ad anahtarıyla (`name_key`) kayıtlı sanatçı varsa onu kullanır ve dolu görseline dokunmaz; yoksa `is_demo = true` sanatçı yaratır. Silme, demo sanatçıyı yalnızca gerçek bir etkinlik ona bağlı değilse kaldırır; bağlıysa kaydı bırakır ve `is_demo`'yu kapatır. Salon planı doğrudan demo etkinliğin masalarına yazılır; yerleşim şablonu yaratılmaz.
- **EventFlow içinde:** demo etkinlikler etkinlik listelerinde "DEMO" rozetiyle görünür; Raporlar, Arşiv ve Pano toplamlarına girmez. Demo etkinlikteki her sipariş `is_demo = true` yazılır.
- Demo görselleri depoda tohum varlığı olarak durur (`web/` altında, plan yazarı yeri belirler) ve tohumlamada normal yükleme yolundan geçirilir.

### 5.5 Satış sitesi görünümü (bilet1)

Renk, yazı tipi, boşluk ve bileşen dili bilet1'den alınır; `satis/src/lib/theme.ts` tek renk kaynağı olmaya devam eder ve kontrast testi (≥ 4,5:1) geçmek zorundadır. Yazı tipleri depoya yerel dosya olarak konur.

Sayfalar:
- `/` — sanatçı görselli karusel (tarihe göre en yakın etkinlikler), altında "Gelecek Organizasyonlar" kartları. Görseli olmayan etkinlik için altın çizgili metin kartı (boş kutu gösterilmez).
- `/etkinlikler` — yaklaşan etkinlikler listesi.
- `/takvim` — ay görünümü.
- `/etkinlik/[eventId]` — hero, tarih/kapı/konser saati, yaş sınırı, kıyafet, tanıtım, fiyat başlangıcı, "Bilet Al".
- Masa seçimi (§5.6), `/odeme/…`, `/bilet/…`, `/biletimi-bul` — mevcut akış, yeni görünüm.
- `/hakkimizda`, `/sss`, `/iade` — sabit içerik (`src/content/`), bilet1 metinleri temel alınır. `/kvkk`, `/mesafeli-satis` kalır.
- Üst menü: Ana Sayfa, Yaklaşan Etkinlikler, Takvim, Biletim (PNR), Hakkımızda, "Bilet Al". Dil düğmesi yok.

"Bilet Al" önce kişi sayısını sorar (1–12 tam liste, `maxSeatsPerOrder` ile sınırlı), sonra masa seçimine götürür. Kişi sayısı masa seçiminde değiştirilebilir. Demo etkinlikte sayfalarda mevcut "DEMO - gerçek ödeme alınmadı" ibaresi korunur.

### 5.6 3B salon ve sahne görüşü (bilet2)

**Yerleşim:** salon solda, sağda seçim paneli ve sahne görüşü; dar ekranda alt alta. Uygun cihazda sayfa 3B açılır, 2B'ye geçiş düğmesi kalır; uygun olmayan cihazda (mevcut `canOffer3d` kuralı) ve WebGL bağlamı kaybında 2B plan gösterilir.

**bilet2'den aktarılanlar** (`assets/royal-demo/hall.js`): bölmeli duvar ve kapılar, halı dokusu, sanatçı görselli sahne ekranı ve yan ekranlar, numara etiketli masalar, tek tek sandalyeler, kamera düğmeleri (sola/sağa döndür, yakınlaştır, uzaklaştır, üstten, genel), masaya tıklayınca yakınlaşma, "masadan sahneye bak" kamerası (göz hizası 1,22 m). Sahne ekranındaki görsel etkinliğin hero/sanatçı görselidir.

Salon, bilet2'deki gibi tek bir sabit salona göre değil, çekirdekten gelen plana göre çizilir (masa konumları, sahne, podyum, duvarlar `PlanModel`'den); bilet2'den alınan şey çizim dilidir.

**Seçim**
- `seat` kipi: masaya tıklanınca yakınlaşılır; boş sandalyeler seçilebilir, dolular soluk. Masada kapasite kadar sandalye çizilir; yuvası olanlar yuva numarasını taşır, yuvası olmayanlar (satışa kapalı) dolu gibi görünür ve seçilemez. Sandalyeye tıklamak seçimi açar/kapatır. Aynı seçim sağ panelde numaralı düğmeler olarak da durur (klavye ve ekran okuyucu yolu; 2B kipte tek yol budur). Kişi sayısı dolunca yeni seçim en eskiyi bırakmaz, kullanıcıya "önce birini bırakın" denir.
- `table` kipi ve localar: masa bütün seçilir; sandalyeler yalnızca görseldir.
- Masa numarasıyla arama ve Tümü / Masa / Loca süzgeci (bilet1'den).
- Müsaitlik mevcut yoklamayla (`use-availability.ts`) güncellenir; seçili sandalye bu arada alınırsa seçimden düşer ve kullanıcı uyarılır.

**Sahne görüşü fotoğrafı:** etkinliğin `sightlineSet`'i varsa, seçili masanın fotoğrafı `satis/public/` altındaki setten masa etiketiyle bulunur (bilet2'nin 174 WebP dosyası, ~14 MB, depoya kopyalanır; yalnızca istenen dosya yüklenir). Fotoğraf yoksa ya da set boşsa panelde fotoğraf yerine "3B'de masadan bak" düğmesi gösterilir. Fotoğrafın altında her zaman "Temsili görünüm · krokiye göre yaklaşık açı" yazar. bilet1'in yan masalarda başka masanın fotoğrafını gösteren çalışma-zamanı eşleştirmesi alınmaz.

**Sınırlar:** mevcut paket bütçesi denetimi (`npm run check:bundle`) geçmeli; three zaten bağımlılık, ikinci kopya eklenmez. `prefers-reduced-motion` açıkken mevcut kural gereği 3B sunulmaz, 2B plan gösterilir.

## 6. İş paketleri ve paralel yürütme

Sözleşme belgesindeki şerit/worktree mekanizması kullanılır. Migration üreten tek görev P0'dır.

| Dalga | Paket | Yer | Sahip olduğu alan |
| --- | --- | --- | --- |
| 1 | **P0 Temel** | `web` + `satis` | Migration `0023`, şema, sözleşme ekleri (iki kopya + `fake-core`), menü öğesi (hazır bayrağıyla gizli), `ImageKind` |
| 2 | **P1 Site yönetimi** | `web` | `/sales-site/**`, `features/sales-site/**`, görsel yükleme, katalog/görsel uçları |
| 2 | **P2 Numaralı sandalye** | `web` | tutma/müsaitlik/bilet servisleri, e-bilet, check-in gösterimi, satış şekli alanı (sihirbaz + masalar ekranı) |
| 2 | **P3 Site görünümü** | `satis` | `app/**` sayfaları, `components/**`, `content/**`, tema, yazı tipleri |
| 2 | **P4 3B salon** | `satis` | `features/plan/**`, sahne görüşü varlıkları |
| 3 | **P5 Demo** | `web` | ayar anahtarı, tohumlama, rozetler, rapor/arşiv/pano ayıklaması, demo varlıkları |
| 3 | **P6 Uçtan uca** | ikisi | çapraz E2E: demo aç → sitede sandalye seç → öde → EventFlow'da sipariş → check-in |

- Dalga 2'deki dört paket birbirinin dosyasına dokunmaz. P3 ile P4 arasındaki sınır: etkinlik sayfası P3'ündür ve masa seçimini `features/plan`'ın tek bir bileşeni olarak çağırır; o bileşenin imzası P0'da sabitlenir.
- P5, P1 ve P2 birleştikten sonra başlar.
- Her paket sonunda yalnızca kendi hedefli testleri koşar; tam paket dalga sonunda ve `main`'e birleştirmede koşar. Yerel testler yeşilse birleştirme sorulmadan yapılır.

## 7. Uygulayıcıya bırakılanlar

Dosya ve bileşen adları (yukarıda sabitlenenler dışında), ekranların ayrıntılı düzeni, takvim bileşeninin iç yapısı, 3B'de örnekleme (instancing) ve ayrıntı düzeyi kararları, önbellek süreleri, tohum varlıklarının depodaki yeri, sahne görüşü dosya adı eşlemesinin biçimi, bilet1 metinlerinin hangi ölçüde kısaltılacağı.

## 8. Sonraki belgeler

1. Afiş stüdyosu (şablonlu görsel oluşturma) — ayrı tasarım.
2. Çoklu dil — istenirse.
