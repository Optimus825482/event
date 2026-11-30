# Merit Royal Etkinlik Sistemi: Yeniden Yapılandırma İnceleme Raporu

Tarih: 25 Kasım 2026
Kapsam: `web/` altındaki mevcut uygulamanın (şema, yetki, modüller, canlı güncelleme, check-in, 3B plan) incelenmesi ve yeni iş akışına geçiş için yapılması gerekenler.

## 1. Özet

Mevcut uygulama yeni sistemin **operasyon tarafını büyük ölçüde karşılıyor**: alan düzeni, masa grupları, ekip ve servis noktası atamaları, rezervasyon, QR'lı check-in, canlı güncelleme ve 3B plan hazır.

Eksik olan üç büyük parça var:

1. **Departman modeli.** Sistem bugün "etkinliğin tek sahibi olan organizatör" varsayımıyla çalışıyor. Yeni akışta aynı etkinlik üzerinde sırayla Entertainment, Food & Beverage ve Casino çalışacak.
2. **Bilet satışı ve ödeme.** Sipariş, ödeme, PNR, koltuk tutma (hold) ve herkese açık satış sitesi hiç yok.
3. **Finans ve arşiv.** Gider/gelir, tavsiye fiyat ve organizasyon arşivi için hiçbir tablo ya da ekran yok.

En kritik teknik karar verildi: **online satış sandalye bazında yapılacak.** Veritabanı bugün "bir masada tek aktif rezervasyon" kuralını zorluyor; bu karar online masalar için yeni bir bilet modeli gerektiriyor (bkz. Bölüm 6).

## 1.1 Kesinleşen kararlar (25 Kasım 2026)

Bu kararlar, raporun aşağıdaki bölümlerinde yer alan öneri ve soruların **önüne geçer**. Görsel anlatım için: [iş akış diyagramı](merit-is-akisi.html), [sunum](merit-sunum.html).

| Konu | Karar |
|------|-------|
| Yetki modeli | Her departmanda **Yönetici**, **Yönetici Asistanı** ve **Kullanıcı** kademeleri. Atamalar Sistem Yönetimi modülünden yapılır; kullanıcılar departmanın modüllerinde tek tek yetkilendirilebilir ya da kısıtlanabilir |
| Satış birimi | Online satış sandalye bazında |
| Sandalye seçimi | Misafir salon planından masayı seçer ve o masadan **adet** alır; belirli sandalye seçimi yok |
| Casino masaları | Casino önce rezervasyon yapacağı masaları **ayırır**; ayrılan masalar satışa kapanır. Rezervasyonlar bu masalara yapılır. Etkinlik yaklaşırken rezerve edilmemiş masaları Casino **serbest bırakabilir**; Entertainment isterse bu masaları satışa açar |
| Paylaşımlı masa, tek kalan sandalye | Entertainment tarafından **organizasyon bazında** ayarlanır |
| Localar | Online satılıp satılmayacağına Entertainment organizasyon bazında karar verir |
| Casino masalarının maliyet payı | Entertainment organizasyon bazında karar verir |
| Sanal POS | Basit bir **demo** POS; yönlendirme, 3D Secure ve imzalı geri bildirim yok. Gerçek sağlayıcı henüz belli değil |
| Satış sitesi | **Ayrı bir site ve platform** olarak geliştirilecek |
| İptal ve iade | Şimdilik kapsam dışı |
| Dil | Şimdilik yalnızca Türkçe |
| Müşteri havuzu | Online alıcılar ile casino misafirleri **ayrı** tutulur |
| Yerleşim kilidi | Satış başladıktan sonra bileti satılmış, rezervasyonu yapılmış ya da Casino'nun ayırdığı masaların düzeni değiştirilemez |
| Mevcut veri | Taşıma yok; sistem boş veritabanıyla kurulacak |
| Check-in | Ayrı departman değil; mevcut departmanlardaki kullanıcılara verilen bir modül yetkisi |
| Yönetici Asistanı | Yönetici ile aynı yetkiler, **silme hariç** |
| Kullanıcı izinleri | Kullanıcı eklenirken modül modül belirlenir; sonradan güncellenebilir |
| Çoklu departman | Bir kullanıcı birden fazla departmana üye olabilir |

Karar bekleyen konu kalmadı.

Adet seçiminin sonuçları (belirli sandalye seçimi değerlendirildi ve vazgeçildi):

- Misafir satış planında masaya dokunur, kalan sandalye sayısını görür ve kaç kişilik alacağını seçer.
- Bilet ve e-bilet üzerinde yalnızca **masa** yer alır; sandalye numarası yoktur. "Masamı bul" sayfası masayı gösterir.
- Sandalyelerin masadaki konumunu tutmaya gerek yoktur. Bölüm 6.2'deki sandalye satırları yine kullanılır, ama yalnızca çifte satışı veritabanında engelleyen **isimsiz yuvalar** olarak; sistem biletleri boş yuvalara kendisi yerleştirir.
- Entertainment sandalye eksiltirken yalnızca sayıyı girer.
- "Tek kalan sandalye" kuralı, alınan adet masada tek boş sandalye bırakıyorsa satın almayı engelleyerek uygulanır.

### Ayrı satış platformunun mimari sonucu

- Satış platformu ayrı bir uygulama olarak yayınlanır; çekirdek sistemle bir **satış API'si** üzerinden konuşur.
- Sandalye doluluğunun tek doğru kaynağı çekirdek sistemdir. Tutma ve satış işlemleri çekirdekte, veritabanı kısıtıyla kesinleşir; platform yalnızca istekte bulunur. Aksi halde iki sistem arasında çifte satış riski doğar.
- Çekirdek, masa durumu değişikliklerini platforma anlık olarak iletir; platform da satışları çekirdeğe bildirir.
- Online alıcı kayıtları satış tarafında, casino misafir kayıtları çekirdekte kalır.

## 2. Hedef iş akışı

| # | Adım | Sorumlu | Mevcut durum |
|---|------|---------|--------------|
| 1 | Organizasyonu tanımla (tarih, saat, tip, sanatçı) | Entertainment | Etkinlik oluşturma var; sanatçı alanı yok |
| 2 | Alan düzeni, masalar, azami sandalye sayıları | F&B | Var (yerleşim düzenleyici, şablonlar) |
| 3 | Personel → masa, masa grubu → şef/süpervizör, süpervizör → kaptan | F&B | Büyük ölçüde var |
| 4 | Servis noktası ve loca personeli | F&B | Servis noktası var; loca için ayrı akış yok |
| 5 | Düzeni kaydet ve devret | F&B | Bildirim türleri var; aşama kilidi yok |
| 6 | Masaları VIP / Premium / Standart olarak sınıfla, sandalye eksilt | Entertainment | Yalnızca `is_vip` bayrağı var |
| 7 | Casino'ya ayrılacak masaları belirle | Casino | Yok (tahsis kavramı yok) |
| 8 | Tahmini giderleri gir, tavsiye fiyatı al, fiyatı kesinleştir | Entertainment | Yok |
| 9 | Online satışı aç / kapat | Entertainment | Yalnızca `reservation_enabled` anahtarı var |
| 10 | Online bilet satışı (sanal POS), anlık güncelleme | Misafir | Yok |
| 11 | Casino misafir rezervasyonları | Casino | Var (mevcut rezervasyon modülü) |
| 12 | Kapıda check-in (QR, PNR, ad soyad) | Kapı ekibi | QR ve ad araması var; PNR yok |
| 13 | Misafirin telefonunda 3B krokide masasını bulması | Misafir | 3B plan var ama yalnızca oturumlu personele açık |
| 14 | Personel değerlendirmesi | F&B şef/süpervizör/kaptan | Var ama yalnızca ekip lideri yapabiliyor |
| 15 | Değerlendirme, arşiv, raporlama | Entertainment | Yok |

## 3. Mevcut altyapı envanteri

Teknoloji: Next.js 16, PostgreSQL 17, Drizzle, Better Auth, TanStack Query, Zod, react-konva (2B düzenleyici), react-three-fiber (3B plan). Kod `web/src/features/` altında özellik bazında ayrılmış; yaklaşık 35.000 satır.

| Alan | Konum | Yeni sistemdeki yeri |
|------|-------|----------------------|
| Yerleşim düzenleyici, şablonlar, Merit Ballroom ön ayarı | `features/venue` | Aynen kullanılır (F&B) |
| Masalar (`event_tables`): kapasite, tip, loca, VIP, kat | `db/schema/events.ts` | Genişletilir (kategori, satılabilir sandalye, tahsis, fiyat) |
| Ekipler, masa grupları, atamalar, ek personel, organizasyon şablonları | `features/staffing` | Aynen kullanılır (F&B) |
| Servis noktaları ve rol bazlı personel ihtiyacı | `service_points`, `service_point_role_requirements` | Aynen kullanılır |
| Personel değerlendirme (8 kategori puanı, yorumlar) | `features/reviews`, `/leader/*` | F&B'ye taşınır, sadeleştirilir |
| Rezervasyon, müşteri kaydı, kara liste, no-show | `features/reservations`, `features/customers` | Casino modülünün çekirdeği |
| İmzalı QR belirteci (HMAC, masa bilgisi taşımaz) | `features/reservations/qr-token.ts` | Biletler için de kullanılır |
| Check-in: kamera, ad araması, çevrimdışı kuyruk, kapı satışı, istatistik | `features/check-in` | Genişletilir (PNR, bilet) |
| Kapı görevlisi için plan ve masaya odaklanma (`?masa=`) | `features/check-in/plan-queries.ts` | Herkese açık "masamı bul" sayfasının temeli |
| Canlı güncelleme: PostgreSQL LISTEN/NOTIFY + SSE | `features/realtime` | Genişletilir (satış olayları, herkese açık akış) |
| Davetiye tasarımcısı, e-posta gönderimi, herkese açık `/i/[token]` | `features/invitations` | E-bilet şablonu olarak yeniden kullanılır |
| Rol + modül bazlı yetki | `features/auth/policy.ts` | Yeniden tasarlanır (departman) |
| Bildirimler | `features/notifications` | Devir teslim adımları için genişletilir |
| Excel içe/dışa aktarım | `features/import`, exceljs | Raporlamada kullanılır |

Hazır olup kullanılmayan alanlar: `reservations.total_amount`, `reservations.is_paid` ve `table_types.base_price` sütunları şemada var ama iş mantığında kullanılmıyor.

## 4. Boşluk analizi

### 4.1 Departman ve yetki modeli (temel değişiklik)

Bugünkü durum:

- Roller: `admin`, `organizer`, `staff`, `leader`, `controller`, `venue_owner`.
- `events.organizer_id` zorunlu ve organizatör **yalnızca kendi etkinliğini** görüyor (`features/events/access.ts`).
- `organizer` rolü etkinlik, yerleşim, personel, rezervasyon ve check-in'in tamamına tam yetkili; departman ayrımı yok.

Gereken:

- Kullanıcıya bağlı bir **departman** kavramı: Entertainment, F&B, Casino, Kapı/Check-in, Sistem Yönetimi.
- Etkinlik sahipliği kişiden departmana geçmeli: her departman tüm etkinlikleri görür, yalnızca kendi alanını düzenler.
- Yetki modülleri iş alanlarına bölünmeli. Örnek: `events` (Entertainment), `venues` + `staff` + `reviews` (F&B), `casino_reservations` (Casino), `ticketing` ve `finance` (Entertainment), `check_in` (Kapı).
- Modül seçim ekranı ve menü (`features/auth/nav.ts`, `features/dashboard/modules.ts`) yeni yapıya göre düzenlenmeli: **Entertainment**, **Food & Beverage**, **Casino**, **Check-in**, **Sistem Yönetimi**.
- `leader` rolü F&B içinde kademelere ayrılmalı (kaptan, şef/süpervizör, kısım sorumlusu). `venue_owner` rolü büyük olasılıkla gereksiz kalıyor.

### 4.2 Etkinlik aşamaları ve devir teslim

Bugün tek bir durum zinciri var: `draft → published → active → completed`. Departmanlar arası sıra ve kilit yok.

Gereken, durumdan bağımsız bir **planlama aşaması**:

`tanımlandı → yerleşim hazır → personel planı hazır → masalar sınıflandı → casino tahsisi tamam → fiyatlandı → satışta → satış kapalı`

- Her geçiş ilgili departmana bildirim göndermeli. `venue_layout_completed` ve `team_organization_completed` bildirim türleri zaten tanımlı; yenileri eklenir.
- **Yerleşim kilidi şart:** satış başladıktan sonra F&B, bilet satılmış ya da casino'ya ayrılmış bir masayı silememeli, kapasitesini satılan sayının altına indirememeli.
- Etkinliğe sanatçı ve organizasyon tipi alanları eklenmeli (bugün `event_type` serbest metin).

### 4.3 Masa sınıflandırma, sandalye ve tahsis

Bugün `event_tables` üzerinde `capacity`, `table_type_id`, `is_vip`, `is_loca` var. VIP işaretini yerleşim düzenleyicide F&B veriyor.

Gereken:

- **Kategori:** Standart / Premium / VIP. Bunu F&B değil Entertainment belirleyecek; ayrı bir ekran ve ayrı yetki gerekir.
- **İki ayrı sandalye sayısı:** F&B'nin girdiği azami kapasite ve Entertainment'ın belirlediği satılabilir sandalye (azamiyi aşamaz). Toplu ve tek tek düzenleme.
- **Tahsis:** her masa için `casino`, `online satış`, `beklemede`, `kapalı`. Casino kendi masalarını bu ekrandan seçer.
- **Fiyat:** masa ya da sandalye başına kesin fiyat; tavsiye fiyat ayrı saklanır.

Mevcut `table_types` kataloğu fiziksel tipi (şekil, varsayılan kapasite) tutmaya devam etmeli; satış kategorisi bununla karıştırılmamalı.

### 4.4 Food & Beverage modülü

Hiyerarşinin büyük kısmı veritabanında hazır:

- Personel → masa: `event_staff_assignments` + `assignment_tables`
- Masa grubu → süpervizör: `table_groups.supervisor_staff_id`
- Masa grubu → ekip → kaptan: `table_groups.team_id` → `teams.leader_staff_id`
- Servis noktası personeli: `assignment_type = 'service_point'`

Eksikler:

- **Loca personeli** için ayrı bir akış yok; locaların grup tipi ya da ayrı bir adım olarak ele alınması gerekir (`table_groups.group_type` alanı var, bugün hep `standard`).
- **Ekip Lideri modülünün F&B'ye taşınması:** `/leader/*` sayfaları F&B menüsüne alınır.
- **Değerlendirme yetkisi dar:** bugün yalnızca ekibin lideri (`teams.leader_staff_id`) değerlendirme yapabiliyor. Masa grubu süpervizörü ve kısım sorumlusu değerlendiremiyor. Kapsam kuralı (`features/reviews/leader-scope.ts`) hiyerarşiye göre genişletilmeli.
- **Form ağır:** mevcut form 8 kategori puanı ve 3 liste istiyor. "Kısa değerlendirme" hedefi için sadeleştirilmiş bir sürüm (genel puan + kısa not + bir sonraki etkinlik notu) önerilir; mevcut veriler korunur.
- Geçmiş değerlendirmelerin yeni etkinlik planlarken personel seçiminde gösterilmesi (bugün `review_history_visible` anahtarı var, planlama ekranına bağlı değil).

### 4.5 Casino modülü

Mevcut rezervasyon modülü neredeyse aynen Casino modülüne dönüşür. Gerekenler:

- Rezervasyon yalnızca **casino'ya tahsis edilmiş** masalara yapılabilmeli.
- Rezervasyona kaynak alanı (`casino` / `online`) eklenmeli.
- Müşteri kaydı, kara liste, VIP puanı ve misafir notları Casino'ya özel kalmalı; online alıcılarla aynı havuza karışıp karışmayacağı kararlaştırılmalı.
- Check-in'de casino personeli için ad soyad / rezervasyon numarası ile arama zaten var; kısa bir rezervasyon numarası eklenmeli (bugün yalnızca UUID ve QR var).

### 4.6 Bilet satışı ve ödeme (sıfırdan)

Hiçbiri mevcut değil:

- **Veri:** sipariş, sipariş kalemi (masa/sandalye), ödeme denemesi, iade, bilet, PNR kodu.
- **Tutma (hold):** ödeme sırasında masa birkaç dakikalığına kilitlenmeli, süre dolunca otomatik serbest kalmalı. Çifte satış veritabanı kısıtıyla engellenmeli (mevcut rezervasyon modeli bunun iyi bir örneği).
- **Sanal POS:** kart bilgisi sunucumuza hiç değmemeli (bankanın 3D Secure / ortak ödeme sayfası). Geri bildirim (callback) imza doğrulaması ve tekrar eden bildirimlere karşı idempotency gerekir.
- **Herkese açık site:** etkinlik sayfası, etkileşimli salon planından masa seçimi, ödeme, e-bilet. Bugün herkese açık tek yüzey `/i/[token]` davetiye sayfası.
- **E-bilet:** mevcut davetiye tasarımcısı, QR üretimi ve e-posta gönderimi yeniden kullanılabilir.
- **Satış kontrolü:** etkinlik bazında aç/kapat, kategori bazında fiyat, satış başlangıç/bitiş zamanı.
- **Hukuki:** KVKK aydınlatma ve açık rıza, mesafeli satış sözleşmesi, iade koşulları, fatura. Bunlar yazılım dışı kararlar gerektirir.

### 4.7 Canlı güncelleme

Altyapı sağlam: olaylar yalnızca kimlik taşıyor, istemci veriyi yetki denetimli sorgularla yeniden çekiyor; bağlantı kopunca yeniden senkron var.

Gerekenler:

- Yeni olay türleri: masa tahsisi değişti, bilet satıldı, masa tutuldu/serbest kaldı, satış açıldı/kapandı.
- Akış yetkisi bugün yalnızca `check_in` ya da `reservations` görüntüleme izni olanlara açık (`features/realtime/access.ts`); Entertainment ve F&B ekranları da dinleyebilmeli.
- **Herkese açık akış:** satış sitesindeki ziyaretçiler masa durumunu canlı görmeli. Bu akış oturumsuz, yalnızca masa kimliği + durum taşıyan ve hız sınırlı olmalı.
- **Yük:** dağıtım merkezi (hub) süreç belleğinde; yoğun bir satış açılışında binlerce eş zamanlı SSE bağlantısı tek konteynerde sınanmalı. Gerekirse herkese açık tarafta kısa aralıklı sorgulama (polling) daha güvenli bir seçenek.

### 4.8 Check-in ve "masamı bul"

Mevcut: QR okutma, ada göre arama, çevrimdışı kuyruk, kapı satışı (walk-in), istatistik, plan üzerinde masaya odaklanma.

Gerekenler:

- **PNR ile arama** ve bilet doğrulama.
- **Kısmi giriş:** online biletlerde her bilet ayrı okutulduğu için kendiliğinden çözülür (bkz. Bölüm 6.3). Casino rezervasyonları bugünkü gibi tek seferde `checked_in` olur.
- **Kapı bilgisi:** Merit Ballroom şablonunda 3 giriş kapısı var; check-in kaydına kapı eklenmesi raporlama için faydalı.
- **Misafir için herkese açık sayfa:** salon girişindeki QR → PNR girişi → telefonda 3B krokide kendi masası vurgulanmış plan. 3B bileşenler (`features/venue/components/floor-plan-3d.tsx` ve ilgili dosyalar) hazır; yapılacak iş bunları oturumsuz, kişisel veri sızdırmayan bir uçtan beslemek.
- **Güvenlik:** PNR tahmin saldırısına karşı hız sınırı ve ikinci doğrulama alanı (soyad gibi). Davetiye sayfasındaki IP bazlı hız sınırı örnek alınabilir.
- **Performans:** 2000+ misafirin telefonunda 3B sahne ağır olabilir; düşük donanımlı cihazlar için 2B görünüme düşme seçeneği olmalı.

### 4.9 Finans, tavsiye fiyat ve arşiv (sıfırdan)

- **Gider/gelir kalemleri:** etkinlik bazında, tahmini ve gerçekleşen ayrı (sanatçı ücreti, prodüksiyon, F&B maliyeti, personel vb.).
- **Tavsiye fiyat:** toplam tahmini gider + hedef kâr, satılabilir sandalyelere kategori katsayılarıyla dağıtılır. Casino masalarının hesaba nasıl gireceği (bedelsiz / iç transfer fiyatı) kararlaştırılmalı. Çıktı yalnızca öneridir; Entertainment kesin fiyatı elle girer.
- **Arşiv metrikleri:** sanatçı, sanatçı ücreti, casino'ya ayrılan masa sayısı, satılan bilet ve gelir, F&B personel sayısı, katılım ve no-show oranı.
- **Sanatçı kaydı:** geçmiş organizasyonlarla karşılaştırma için ayrı bir sanatçı tablosu.
- **Raporlama:** etkinlik bazında ve dönemsel; Excel dışa aktarım altyapısı (exceljs) mevcut.
- Etkinlik tamamlandığında metriklerin **anlık görüntüsü** saklanmalı; sonradan personel ya da masa kayıtları değişse de arşiv bozulmamalı.

## 5. Önerilen uygulama sırası

Her faz kendi başına çalışır durumda teslim edilebilir.

| Faz | İçerik | Bağımlılık |
|-----|--------|------------|
| 1 | Departman, rol ve modül yeniden yapılandırması; menü ve modül seçim ekranı; etkinlik sahipliğinin departmana geçmesi | Yok |
| 2 | Planlama aşamaları, devir teslim bildirimleri, yerleşim kilidi | Faz 1 |
| 3 | F&B: Ekip Lideri modülünün taşınması, hiyerarşik değerlendirme yetkisi, kısa değerlendirme formu, loca personeli | Faz 1 |
| 4 | Masa kategorisi, satılabilir sandalye, casino tahsisi; Casino modülünün tahsisli masalara bağlanması | Faz 2 |
| 5 | Finans kalemleri, tavsiye fiyat, kesin fiyat | Faz 4 |
| 6 | Bilet çekirdeği: sipariş, tutma, PNR, sanal POS, e-bilet | Faz 4, 5 |
| 7 | Herkese açık satış sitesi ve canlı masa durumu | Faz 6 |
| 8 | Check-in genişletmesi ve herkese açık "masamı bul" sayfası | Faz 6 |
| 9 | Arşiv, sanatçı kaydı, raporlar | Faz 5, 6 |

Faz 1-4 mevcut kodun yeniden düzenlenmesidir ve risk düşüktür. Faz 6-7 sistemin en riskli kısmıdır: gerçek para, dış servis bağımlılığı ve ilk kez internete açık yoğun trafik içerir.

## 6. Karar: online satış sandalye bazında

Karar tarihi: 25 Kasım 2026. Bu karar aşağıdaki tasarım sonuçlarını doğurur.

### 6.1 İki ayrı doluluk modeli

- **Casino masaları masa bazında kalır.** Tahsis masa düzeyindedir; mevcut rezervasyon modeli ve "masada tek aktif rezervasyon" kısıtı casino masaları için aynen korunur.
- **Online masalar sandalye bazında satılır.** Bir masaya birden fazla sipariş düşebilir; bu masalar mevcut rezervasyon tablosunu kullanmaz, yeni bilet modelini kullanır.
- Bir masa aynı anda iki modelde olamaz: tahsisi `casino` ise rezervasyon, `online satış` ise bilet alır.

### 6.2 Önerilen veri modeli

- **Sandalye satırları:** her masa için satılabilir sandalye kadar satır (`masa`, `sıra no`, `aktif mi`). F&B'nin azami kapasitesi satır sayısının üst sınırıdır; Entertainment sandalye eksilttiğinde satır pasifleşir.
- **Bilet:** bir sandalyeye bağlı, kendi imzalı QR'ı olan kayıt. "Bir sandalyede tek aktif bilet" kuralı kısmi tekil index ile veritabanında zorlanır; çifte satış böylece imkânsız olur.
- **Sipariş:** bir ya da birden fazla bileti, ödemeyi ve PNR'ı bir arada tutar. Bir sipariş birden fazla masaya yayılabilir.
- **Tutma:** ödeme sırasında sandalye süreli olarak kilitlenir; aynı tekil kural tutulan sandalyeleri de kapsar.

Sayı bazlı alternatif (masada yalnızca "kaç sandalye satıldı" tutmak) daha az satır üretir ama çifte satışı veritabanı kısıtıyla engelleyemez; para söz konusu olduğu için önerilmez.

### 6.3 Diğer modüllere etkisi

| Alan | Etki |
|------|------|
| Sandalye eksiltme (Entertainment) | Satılmış ya da tutulan sandalye sayısının altına inilemez |
| Yerleşim kilidi (F&B) | Bileti olan masa silinemez; kapasitesi satılan sayının altına düşürülemez |
| Fiyat ve tavsiye fiyat | Kategori başına **sandalye fiyatı** üzerinden hesaplanır |
| Plan görünümü | Masa durumu ikili (boş/dolu) değil, "5/8 dolu" gibi kısmi olur; renk ve etiketler buna göre güncellenir |
| Canlı güncelleme | Olaylar masa kimliği taşımaya devam eder; istemci masanın kalan sandalye sayısını yeniden çeker |
| Check-in | Her bilet ayrı okutulur; PNR ile siparişin tüm biletleri listelenip toplu ya da tek tek giriş yapılır. Kısmi giriş böylece kendiliğinden çözülür |
| "Masamı bul" | PNR bir ya da birden fazla masayı gösterebilir |
| E-bilet | Kişi başı ayrı bilet ve QR; tek e-postada sipariş özeti |
| Arşiv | Doluluk oranı sandalye bazında raporlanabilir |

### 6.4 Bu kararın doğurduğu alt sorular

1. **Belirli sandalye mi, adet mi?** Karar: misafir masadan adet alır (bkz. Bölüm 1.1).
2. **Paylaşımlı masa.** Birbirini tanımayan gruplar aynı masaya oturabilecek mi? Sandalye bazında satışın doğal sonucu budur; istenmiyorsa "masanın tamamını satın al" seçeneği ya da kategori bazında kural gerekir (örneğin VIP masalar yalnızca bütün satılır).
3. **Tek kalan sandalye.** 8 kişilik masada 7 sandalye satılınca kalan tek sandalyenin satılması zordur. Asgari alım adedi ya da "tek sandalye bırakma" kuralı istenir mi?

### 6.5 Karar: demo sanal POS

Karar tarihi: 25 Kasım 2026. Online satış, gerçek banka entegrasyonundan önce sisteme gömülü bir **demo sanal POS** ile çalışacak.

- **Sağlayıcı arayüzü:** ödeme kodu tek bir arayüzün arkasında yazılır (`ödeme başlat`, `geri bildirimi doğrula`, `iade et`). Demo POS bu arayüzün ilk uygulamasıdır; gerçek banka sonradan ikinci uygulama olarak eklenir, sipariş ve bilet kodu değişmez.
- **Basit akış (güncel karar):** demo POS satış sitesinin içinde tek bir ödeme adımıdır. Yönlendirme, 3D Secure ekranı ve imzalı geri bildirim yoktur; "Öde" denince sipariş ödenmiş sayılır. Başarısız ödemeyi denemek için tek bir "reddet" seçeneği yeterlidir.
- **Kart verisi:** gerçek kart numarası istenmez ve hiçbir kart verisi saklanmaz.
- **Görünür uyarı:** demo modunda ödeme sayfasında ve e-bilette "DEMO - gerçek ödeme alınmadı" ibaresi yer alır.
- **Canlı ortam koruması:** hangi sağlayıcının etkin olduğu ortam ayarıyla belirlenir; demo POS canlıda gerçek satışa açık bir etkinlikte yanlışlıkla etkin kalmamalı. Demo ile oluşturulan siparişler raporlarda ve gelir toplamlarında ayrı işaretlenir.

Demo POS, Faz 6'nın (bilet çekirdeği) bir parçasıdır; sipariş ve tutma modeli olmadan tek başına bağlanacağı bir yer yoktur.

## 7. Karar bekleyen konular (ilk tur)

> Bu listedeki konuların tamamı Bölüm 1.1'de karara bağlandı; liste yalnızca kayıt için duruyor.

1. **Gerçek sanal POS sağlayıcısı.** İlk aşamada demo sanal POS kullanılacak (bkz. Bölüm 6.5). Canlıya geçiş için hangi banka ya da ödeme kuruluşu, hangi para birimleri?
2. **Satış sitesi aynı uygulamada mı, ayrı mı?** Aynı uygulama ve veritabanı içinde ayrı bir herkese açık bölüm, anlık güncelleme için en basit yoldur. Ayrı bir site, iç sistemi internetten daha iyi yalıtır ama bir API katmanı gerektirir.
3. **Localar.** Online satılacak mı, yalnızca casino'ya mı ayrılacak? Satılacaksa sandalye bazında mı, bütün olarak mı?
4. **Casino masalarının maliyet hesabındaki yeri.** Bedelsiz mi, iç transfer fiyatıyla mı?
5. **İade ve iptal kuralları.** Kim, ne zamana kadar, hangi kesintiyle? Siparişin yalnızca bir kısmı iade edilebilecek mi?
6. **Dil.** Satış sitesi ve "masamı bul" sayfası Türkçe dışında hangi dilleri destekleyecek?
7. **Müşteri havuzu.** Online alıcılar ile casino misafirleri aynı müşteri kaydında mı tutulacak?
8. Bölüm 6.4'teki üç alt soru.

## 8. Riskler

- **Çifte satış:** tutma süresi ve ödeme geri bildirimi arasındaki yarış durumları. Çözüm veritabanı kısıtı olmalı, uygulama kontrolü değil.
- **Yerleşim değişikliği:** satış başladıktan sonra F&B'nin düzeni değiştirmesi satılmış biletleri geçersiz kılabilir.
- **Kişisel veri:** herkese açık sayfalar (satış, masamı bul) ad, telefon gibi verileri sızdırmamalı; PNR tek başına yeterli kimlik sayılmamalı.
- **Yoğun trafik:** satış açılışı ve etkinlik gecesi kapı girişi, sistemin bugüne kadar görmediği yüklerdir; yük testi gerekir.
- **Mevcut veri:** `organizer` rolündeki kullanıcıların ve mevcut etkinliklerin yeni departman modeline taşınması için bir geçiş (migration) planı gerekir.
