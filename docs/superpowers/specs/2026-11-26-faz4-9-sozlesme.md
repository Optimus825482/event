# Faz 4–9 Çapraz Faz Sözleşmesi (masa/satış, finans, bilet, satış sitesi, check-in, arşiv)

Tarih: 26 Kasım 2026 · Durum: bağlayıcı. Altı faz planı (Faz 4, 5, 6, 7, 8, 9) bu belgedeki adlara, şemaya ve dosya sahipliğine göre yazılır.

**Kaynaklar:** `docs/merit-yeniden-yapilandirma-raporu.md` (§1.1 her şeyin önündedir; §4.3–4.9, §5, §6), `docs/superpowers/plans/2026-11-26-faz2-planlama-asamalari.md`, `…-faz2-3-paralel-yurutme.md` (worktree/şerit/migration mekanizması aynen kullanılır), `web/drizzle/README.md` (Kural 1–4), `web/AGENTS.md`.

**Okuma kuralı:** "Mevcut" denen her ad `main` üzerindeki kodda doğrulandı. "Yeni" denen adlar bu sözleşmeyle sabitlenir; plan yazarı adı değiştirmez, eksik bulursa durur ve entegratöre sorar. Bir faz, başka fazın ürettiği arayüze yalnızca burada yazan imzayla dayanır (Faz 2 planındaki `// SÖZLEŞME: …` geçici bildirim kuralı geçerlidir).

## 0. Ortak kurallar

- Yollar aksi yazılmadıkça `web/` köküne göredir. Arayüz metni, hata mesajı, test adı Türkçe; tanımlayıcılar İngilizce. Saat dilimi her yerde `APP_TIME_ZONE` (`src/lib/time-zone.ts`, `Asia/Famagusta`); `satis/` kendi kopyasını (`satis/src/lib/time-zone.ts`, aynı değer) taşır. `Europe/Istanbul` yazılmaz.
- Yetki yalnızca `can/authorize` (`src/features/auth/policy.ts`); sunucu eylemleri `defineAction` (`src/lib/action.ts`); iş kuralı hatası `DomainError`.
- Para: `numeric(12,2)`, TS'te `string` (`money()` yardımcısı `src/db/schema/columns.ts`). Para birimi etkinlik başına tektir.
- Kapsam dışı (tüm fazlar): iade/iptal, çoklu dil, veri taşıma, gerçek banka entegrasyonu, alıcı hesabı/üyelik, belirli sandalye seçimi, kupon/indirim, fatura, etkinlik görseli yayını, masa başına özel fiyat.
- Taahhüt satırı yazan her yeni yazıcı (tahsis, tutma, bilet) yazmadan önce etkinliği `lockEvent` (`src/features/reservations/internal.ts`, `FOR SHARE`) ile kilitler (mevcut `layout-lock.ts` sözleşmesi).

### 0.1 Dalgalar, dallar, migration numaraları

| Dalga | Fazlar | Temel dal | Migration sırası (temel dalda, sırayla) |
| --- | --- | --- | --- |
| 1 | Faz 4 (tek) | `main` → `faz4/main` | `0018_faz4_masa_satis_tahsis` |
| 2 | Faz 5 ∥ Faz 6 | `temel-w2` (Faz 4 `main`'e birleştikten sonra) | `0019_faz5_finans` (F5-T1), sonra `0020_faz6_bilet` (F6-T1, yeniden üretilir) |
| 3 | Faz 7 ∥ Faz 8 ∥ Faz 9 | `temel-w3` (Dalga 2 `main`'de) | F8-T1, sonra F9-T1 (yeniden üretilir) |

- Ayrılmış numaralar: Faz 7 = `0021` (yalnızca gerekirse), Faz 8 = `0022`, Faz 9 = `0023`. **Bu sözleşmede Faz 7 migration üretmez.** `tests/scripts/migration-journal.test.ts` etiketlerin kesintisiz olmasını zorladığı için boş numara bırakılamaz: Faz 7 üretmezse dosyalar `0021_faz8_checkin_bilet` ve `0022_faz9_arsiv` olur (sıra aynı, numara kayar; koordinasyon belgesindeki "numaralar kaydırılır" kuralı).
- Her fazda migration üreten tek görev T1'dir; T1'ler temel dalda sırayla birleşir, faz dalları (`fazN/main`) temel daldan açılır. Sonraki görevler `drizzle/` klasörüne dokunmaz.
- `ALTER TYPE … ADD VALUE` yalnızca `0018`'de vardır (aşağıda); eklenen değerler hiçbir SQL'de kullanılmaz (README Kural 2). Yeni durum/kategori alanları enum değil `text` + `CHECK`'tir.
- Şeritler (koordinasyon belgesinin tarifi, aynı küme, port 54329): `f4`…`f9`, alt şeritler `f5-a`… Geliştirme portu `3040 + (N−4)·10 + k`; `E2E_PORT`/`E2E_PROD_PORT` = `3400 + (N−4)·20 + 2k` / `+1` (k: faz entegrasyonu 0, alt şerit a=1, b=2…). Veritabanı adları `eventflow_{dev,test,e2e}_f<N>[_<harf>]`. `satis/` yalnızca Faz 7 şeritlerinde: geliştirme `3370 + k`, E2E `3380 + k`.

### 0.2 Faz 4'ün "T0: paylaşılan kayıtlar" görevi (Dalga 1'in ilk görevi)

Sonraki fazların paylaşılan dosyalara dokunmaması için **tüm** eklemeler burada yapılır (tam liste §3, §4.6, §4.7, §6.2). Henüz sayfası olmayan menü öğeleri "hazır bayrağı" ile gizlenir:

- Faz 4 şu dosyaları yaratır; sonra yalnızca sahibi faz değiştirir: `src/features/finance/ready.ts` (`export const FINANCE_READY = false`, sahibi Faz 5), `src/features/ticketing/ready.ts` (`TICKETING_READY`, Faz 6), `src/features/archive/ready.ts` (`ARCHIVE_READY`, Faz 9). Her faz son görevinde kendi bayrağını `true` yapar. Menü (`nav.ts`) ve etkinlik bölüm çubuğu (`sections.ts`) öğeyi bayrak `false` iken göstermez.
- Boş şema dosyaları: `src/db/schema/finance.ts`, `ticketing.ts`, `archive.ts` (`export {}`) yaratılır ve `src/db/schema/index.ts`'e üçü de eklenir; sonraki fazlar `index.ts`'e dokunmaz.

## 1. Fazlar: kapsam, teslimat, kabul davranışları

### Faz 4 — Masa kategorisi, satılabilir sandalye, tahsis, Casino'nun tahsisli masalara bağlanması

**Kapsam:** T0 (yukarıda); `event_tables` kategori/satılabilir/tahsis sütunları; etkinlik satış ayarları ve kategori fiyat tablosu (yalnızca şema + okuma; fiyatı Faz 5 doldurur); isimsiz sandalye yuvaları; Entertainment sınıflandırma ekranı; Casino tahsis ekranı; rezervasyon/walk-in/içe aktarmanın yalnızca `casino` tahsisli masaya izin vermesi; kısa rezervasyon kodu; yerleşim kilidine "Casino tahsisi" kaynağı; `on_sale` önkoşulu.
**Kapsam dışı:** fiyat girişi, bilet/tutma, satış sitesi, `is_vip` bayrağının kaldırılması (F&B editöründe görsel işaret olarak kalır, satışta kullanılmaz), `STAGE_RULES` değişikliği.

**Teslimat (kullanıcı):** Entertainment `/events/[id]/tables` ekranında masaları tek tek/toplu Standart–Premium–VIP yapar, satılabilir sandalyeyi azaltır, kalan masaları satışa açar/kapatır, satış kurallarını (paylaşımlı masa, tek kalan sandalye, loca online, tutma süresi, sipariş başına azami adet, satış başlangıç/bitiş) kaydeder. Casino `/reservations/[eventId]/allocation` ekranında plandan masa ayırır/serbest bırakır. Rezervasyon listesinde ve ayrıntısında kısa kod görünür.

**Kabul davranışları:**
1. Satılabilir sandalye kapasiteyi aşamaz (veritabanı reddeder); `null` = kapasitenin tamamı.
2. `casino` tahsisli olmayan masaya rezervasyon/walk-in yapılamaz: servis "Bu masa Casino'ya ayrılmamış" der; doğrudan SQL ile de eklenemez (FK).
3. Etkin rezervasyonu olan masa serbest bırakılamaz (`conflict`, masa etiketleriyle); rezervasyonsuz masa serbest kalır → `pending`, Entertainment kitlesine `casino_tables_released` bildirimi.
4. `online` yapılan masada `effectiveSellable` kadar yuva oluşur; `online`'dan çıkarılınca yuvalar silinir; `casino` masada yuva olamaz (FK).
5. `locaOnline = false` iken loca `online` yapılamaz.
6. `on_sale` geçişi, `online` tahsisli en az bir masa yoksa "Satışa açık en az bir masa olmalı" ile reddedilir.
7. Satıştayken (`on_sale`/`sales_closed`) Casino'ya ayrılmış masa rezervasyonsuz olsa da taşınamaz/silinemez.
8. F&B kapasiteyi kayıtlı satılabilir sayının altına indirirse satılabilir sayı kapasiteye çekilir ve yuvalar eşitlenir.
9. Tahsis/sınıf değişikliği açık ekranlara `allocation.changed` / `seats.changed` ile yansır.

### Faz 5 — Finans kalemleri, tavsiye fiyat, kesin fiyat

**Kapsam:** gider/gelir kalemleri (tahmini + gerçekleşen), hedef kâr, Casino maliyet payı ayarı, kategori katsayıları, tavsiye fiyat hesabı (saf işlev), kesin fiyat girişi (`event_seat_prices.final_price`), `priced` önkoşulu.
**Kapsam dışı:** muhasebe entegrasyonu, döviz çevrimi, bilet gelirinin elle girilmesi (Faz 6/9 siparişlerden hesaplar), masa başına fiyat.

**Teslimat:** `/events/[id]/finance`: kalem tablosu, özet (toplam tahmini gider/gelir), "Tavsiye fiyatı hesapla" (kategori başına öneri + varsayımlar), kesin fiyat alanları ve "Fiyatları kaydet".

**Kabul davranışları:**
1. Tavsiye = (tahmini gider toplamı + hedef kâr − Casino payı − tahmini diğer gelir) × katsayı / Σ(satılabilir sandalye × katsayı); yalnızca `online` ve `pending` tahsisli, `locaOnline` kuralına uyan masaların `effectiveSellable` toplamı sayılır; sonuç yukarı tam sayıya yuvarlanır; payda 0 ise "Satılabilir sandalye yok" uyarısı, öneri üretilmez.
2. Casino payı: `casino_cost_mode = 'free'` → 0; `'transfer'` → Casino masalarının kapasite toplamı × `casino_transfer_price`.
3. Öneri kesin fiyatı değiştirmez; kesin fiyat elle girilir, > 0 olmalıdır.
4. `priced` geçişi, satılabilir (`online`/`pending`) masası bulunan her kategorinin kesin fiyatı yoksa "Kesin fiyatı girilmemiş kategori var: …" ile reddedilir.
5. Satış başladıktan sonra fiyat değişirse yalnızca yeni tutmalar etkilenir (bilet birim fiyatı anlık görüntüdür).
6. `finance` izni olmayan Entertainment kullanıcısı ekranı göremez; F&B ve Casino hiç göremez.

### Faz 6 — Bilet çekirdeği: sipariş, tutma, PNR, demo POS, e-bilet, satış API'si v1

**Kapsam:** `orders`, `tickets`, `payment_attempts`; tutma (süreli), çifte satış kısıtı, kural denetimleri (tek kalan sandalye, bütün masa, loca), PNR, demo POS sağlayıcısı, e-bilet e-postası, satış API'si v1 (tüm uçlar), iç "Siparişler" ekranı, yerleşim kilidine "bilet" kaynağı, yuva azaltmanın satılanı koruması.
**Kapsam dışı:** `satis/` uygulaması, check-in, iade, gerçek sağlayıcı, davetiye tasarımcısıyla e-bilet şablonu (sabit HTML e-posta kullanılır), süresi dolmuş tutma satırlarını silen temizlik işi.

**Teslimat:** API ile uçtan uca satın alma (tutma → ödeme → PNR + QR); alıcıya tek e-posta (sipariş özeti + kişi başı QR); `/events/[id]/orders` (liste, doluluk "5/8", DEMO rozeti, e-bileti yeniden gönder) ve `/events/[id]/orders/[orderId]`.

**Kabul davranışları:**
1. k boş sandalyeli masaya eşzamanlı N tutma isteğinde satılan/tutulan toplam k'yi aşmaz (veritabanı kısıtı; test `Promise.allSettled`).
2. Süresi dolan tutma yeni tutmayı engellemez; süresi dolmuş sipariş ödenemez (`hold_expired`).
3. `blockSingleLeftover` açıkken masada tam 1 boş sandalye bırakan adet reddedilir (`leaves_single_seat`); masanın tamamını almak serbesttir.
4. `sharedTables = false` ya da loca: yalnızca masanın tüm satılabilir sandalyeleri, masa tamamen boşken alınabilir (`whole_table_required`).
5. Ödeme onayında sipariş `paid`, biletler `issued`, PNR ve her bilete imzalı QR üretilir; aynı ödeme isteği tekrarlanırsa aynı sonuç döner. "Reddet" → `payment_declined`, tutma süresi dolana dek yeniden denenebilir.
6. Demo sağlayıcıyla ödenen sipariş `is_demo = true`; API yanıtı, e-posta ve iç ekran "DEMO - gerçek ödeme alınmadı" taşır. Üretimde `PAYMENT_PROVIDER` verilmezse ödeme ucu `payments_disabled` döner.
7. Kart verisi hiçbir uçta kabul edilmez, hiçbir tabloda yoktur.
8. Paylaşılan sır olmadan/yanlış sırla tüm `/api/sales/v1/*` uçları 401 döner.
9. Satıştayken bileti (tutulan dahil) olan masa taşınamaz; kapasitesi/satılabilir sayısı etkin bilet sayısının altına inemez.
10. E-posta gönderimi başarısız olsa da ödeme geçerlidir; iç ekrandan yeniden gönderilir.

### Faz 7 — Herkese açık satış sitesi (`satis/`) ve canlı masa durumu

**Kapsam:** `satis/` Next.js uygulaması (kendi `package.json`, veritabanı yok), çekirdekle yalnızca satış API'si v1; etkinlik listesi/sayfası, 2B SVG plandan masa + adet seçimi, ödeme adımı (demo), e-bilet sayfası, "biletimi bul"; canlı durum (kısa aralıklı sorgulama); dağıtım (compose servisi), yük betiği.
**Kapsam dışı:** çekirdekte şema/servis değişikliği (eksik bulunursa görev durur), 3B plan, hesap, çoklu dil, hukuki metinlerin içeriği (yer tutucu sayfalar).

**Teslimat:** misafir telefonda etkinliği açar, plandan masaya dokunur, kalan sandalyeyi görür, adet seçer, ödeme sayfasında geri sayımı görür, "Öde" ile PNR'lı e-biletine ulaşır.

**Kabul davranışları:**
1. Başka bir ziyaretçinin tutması/satın alması en geç ~8 sn içinde planda görünür (5 sn sorgulama + 3 sn önbellek).
2. Sır tarayıcıya hiç gitmez (yalnızca sunucu tarafı çağrı); tarayıcı çekirdeğe doğrudan istek atmaz.
3. Çekirdek hata kodları Türkçe mesaja çevrilir (§4.5 tablosu); `seats_unavailable` sonrası plan yenilenir.
4. Ödeme ve e-bilet sayfalarında DEMO ibaresi; sayfalar `noindex`, `Referrer-Policy: no-referrer`.
5. 375 px genişlikte taşma yok; plan sıkıştır-yakınlaştır ile kullanılabilir.
6. Yük betiği (5000 eşzamanlı sorgulayan istemci eşdeğeri + 300 eşzamanlı tutma) sonunda çifte satış 0, çekirdeğe giden `availability` isteği etkinlik başına ≤ 1/2 sn.

### Faz 8 — Check-in genişletmesi ve herkese açık "masamı bul"

**Kapsam:** bilet QR'ı ile giriş, PNR ile sipariş bulma ve tek tek/toplu giriş, rezervasyon kodu ile arama, kapı numarası, istatistiklere bilet; herkese açık `/masam` (kod + soyad → vurgulu plan, 2B varsayılan, 3B isteğe bağlı).
**Kapsam dışı:** kapıda bilet satışı, bilet için walk-in, kapı tanımlama ekranı (kapı sayısı sabit 3), misafire ad/telefon gösterimi.

**Kabul davranışları:**
1. Bilet QR'ı okutulunca yalnızca o bilet girer; ikinci okutma `already_checked_in` (kim, ne zaman) döner; `held`/`expired` bilet reddedilir.
2. PNR araması siparişin tüm biletlerini masa etiketleriyle listeler; seçilenler tek istekte (mevcut toplu uç, bilet başına ayrı `idempotencyKey`) girer.
3. Çevrimdışı kuyruk bilet QR'ı için de çalışır (aynı belirteç biçimi, sunucu çözer).
4. Seçili kapı cihazda hatırlanır ve her giriş kaydına yazılır.
5. `/masam`: doğru kod + soyad → yalnızca etkinlik adı, masa etiket(ler)i ve vurgulu plan; yanlış kombinasyon her durumda aynı mesajı verir ("Kod ya da soyad hatalı"); IP başına 10 dakikada 5 denemeden sonra 429.
6. `/masam` yanıtlarında ad, telefon, e-posta, PNR'ın tamamı, diğer masaların doluluk/rezervasyon bilgisi yer almaz.
7. Etkinlik bitişinden 12 saat sonra `/masam` bağlantısı geçersizdir.

### Faz 9 — Arşiv, sanatçı kaydı, raporlar

**Kapsam:** `artists` kaydı ve etkinliğe bağlanması; etkinlik `completed` olunca metriklerin anlık görüntüsü; arşiv listesi/ayrıntısı; dönem raporu ve sanatçı karşılaştırması; Excel dışa aktarım (mevcut `exceljs`).
**Kapsam dışı:** grafik panoları, PDF, canlı (arşivlenmemiş) etkinlik analitiği, sanatçı sözleşme/ödeme takibi.

**Kabul davranışları:**
1. Etkinlik `completed` olduğunda aynı işlemde arşiv satırı yazılır; sonradan masa/personel/sipariş değişse de arşiv değerleri değişmez.
2. "Arşivi yeniden oluştur" (`archive:edit`) güncel veriden yeniden yazar, `revision` artar.
3. Demo siparişler bilet ve gelir toplamlarında ayrı sütunlarda (`demo_*`) raporlanır; gerçek toplamlar demo içermez.
4. Dönem raporu yalnızca arşivlenmiş etkinlikleri, tarih aralığına (`Asia/Famagusta` gün sınırları, `zonedDayStart`) göre listeler ve Excel'e aktarır.
5. Etkinlik formunda sanatçı kayıttan seçilir; seçilince `events.artist_name` kaydın adıyla doldurulur; kayıtsız serbest metin de geçerlidir.

## 2. Veri modeli

Ortak yardımcılar: `pk()`, `tstz()`, `timestamps()`, `createdOnly()`, `money()`, `currency()` (`src/db/schema/columns.ts`).

### 2.1 Faz 4 — `0018` (dosyalar: `events.ts`, `reservations.ts`, `people.ts`, `system.ts`, yeni `seating.ts`, `index.ts`)

**`event_tables` (mevcut; `events.ts`) yeni sütunlar**

| Sütun | Tür | Not |
| --- | --- | --- |
| `sale_category` | `text not null default 'standard'` | `CHECK event_tables_sale_category_valid`: `IN ('standard','premium','vip')` |
| `sellable_seats` | `integer null` | `null` = kapasite. `CHECK event_tables_sellable_within_capacity`: `sellable_seats IS NULL OR (sellable_seats >= 1 AND sellable_seats <= capacity)` |
| `allocation` | `text not null default 'pending'` | `CHECK event_tables_allocation_valid`: `IN ('pending','casino','online','closed')` |

Yeni kısıt: `unique event_tables_event_id_id_allocation_uq (event_id, id, allocation)` (aşağıdaki bileşik FK'lerin hedefi). Mevcut `event_tables_event_id_id_uq` kalır.

**`reservations` (mevcut; `reservations.ts`) yeni sütunlar**

| Sütun | Tür | Not |
| --- | --- | --- |
| `booking_code` | `text not null` | `unique reservations_booking_code_uq`; Drizzle `$defaultFn(() => randomBookingCode())` (`src/lib/short-code.ts`, göreli içe aktarım) |
| `allocation_lock` | `text` **üretilmiş sütun** (`GENERATED ALWAYS AS … STORED`) | ifade: `CASE WHEN status IN ('pending','confirmed','checked_in') THEN 'casino' END` (enum sabitleriyle; `::text` dönüşümü yok) |

Yeni FK: `reservations_casino_table_fk (event_id, table_id, allocation_lock) → event_tables (event_id, id, allocation)`, `ON DELETE RESTRICT`, `ON UPDATE NO ACTION` (MATCH SIMPLE: `allocation_lock` boşken denetlenmez). Mevcut `reservations_event_table_fk` ve `reservations_active_table_uq` kalır.

**`event_sale_settings` (yeni; `seating.ts`)** — etkinlik başına en çok bir satır; satır yoksa varsayılanlar geçerlidir.

| Sütun | Tür |
| --- | --- |
| `event_id` | `uuid pk → events.id on delete cascade` |
| `shared_tables` | `boolean not null default true` |
| `block_single_leftover` | `boolean not null default true` |
| `loca_online` | `boolean not null default false` |
| `hold_minutes` | `integer not null default 10`, `CHECK event_sale_settings_hold_minutes_range (BETWEEN 5 AND 30)` |
| `max_seats_per_order` | `integer not null default 12`, `CHECK event_sale_settings_max_seats_range (BETWEEN 1 AND 50)` |
| `sale_starts_at`, `sale_ends_at` | `timestamptz null`, `CHECK event_sale_settings_window_valid (sale_ends_at IS NULL OR sale_starts_at IS NULL OR sale_ends_at > sale_starts_at)` |
| `currency` | `char(3) not null default 'TRY'` (`currency()`) |
| `updated_by` | `uuid → users.id on delete set null` |
| `created_at`, `updated_at` | `timestamps()` |

**`event_seat_prices` (yeni; `seating.ts`)** — Faz 5 doldurur, Faz 6 okur.

| Sütun | Tür |
| --- | --- |
| `event_id` | `uuid not null → events.id on delete cascade` |
| `category` | `text not null`, `CHECK event_seat_prices_category_valid (IN ('standard','premium','vip'))` |
| `final_price` | `numeric(12,2) null`, `CHECK event_seat_prices_final_positive (final_price IS NULL OR final_price > 0)` |
| `recommended_price` | `numeric(12,2) null`, `CHECK event_seat_prices_recommended_non_negative` |
| `coefficient` | `numeric(6,3) not null default 1`, `CHECK event_seat_prices_coefficient_positive (> 0)` |
| `final_set_by` | `uuid → users.id on delete set null` |
| `final_set_at` | `timestamptz null` |
| `created_at`, `updated_at` | `timestamps()` |

Birincil anahtar `(event_id, category)`.

**`table_seat_slots` (yeni; `seating.ts`)** — isimsiz sandalye yuvaları; yalnızca `online` masalarda bulunur.

| Sütun | Tür |
| --- | --- |
| `id` | `pk()` |
| `event_id`, `table_id` | `uuid not null` |
| `allocation` | `text not null default 'online'`, `CHECK table_seat_slots_allocation_online (allocation = 'online')` |
| `seat_no` | `integer not null`, `CHECK table_seat_slots_seat_no_positive (>= 1)` |
| `created_at` | `createdOnly()` |

FK `table_seat_slots_online_table_fk (event_id, table_id, allocation) → event_tables (event_id, id, allocation) ON DELETE CASCADE`. `unique table_seat_slots_table_seat_uq (table_id, seat_no)`; `unique table_seat_slots_table_id_id_uq (table_id, id)` (bilet FK hedefi); `index table_seat_slots_event_table_idx (event_id, table_id)`.

**Enum eklemeleri (yalnızca burada):** `permission_module` += `ticketing`, `finance`, `archive`; `notification_type` += `casino_tables_released`. SQL'de değer olarak kullanılmaz.

### 2.2 Faz 5 — `0019` (dosya: `finance.ts`)

**`event_finance_plans`** — `event_id uuid pk → events.id on delete cascade`; `target_profit numeric(12,2) not null default 0` (`CHECK event_finance_plans_target_non_negative`); `casino_cost_mode text not null default 'free'` (`CHECK event_finance_plans_casino_mode_valid IN ('free','transfer')`); `casino_transfer_price numeric(12,2) not null default 0` (`CHECK … >= 0`); `recommended_at timestamptz null`; `updated_by uuid → users.id set null`; `timestamps()`.

**`event_finance_items`** — `id pk()`; `event_id uuid not null → events.id on delete cascade`; `direction text not null` (`CHECK event_finance_items_direction_valid IN ('expense','income')`); `category text not null` (`CHECK event_finance_items_category_valid IN ('artist_fee','production','fnb','staff','marketing','sponsorship','other')`); `label text not null`; `estimated_amount numeric(12,2) not null default 0`; `actual_amount numeric(12,2) null`; `note text null`; `sort_order integer not null default 0`; `created_by uuid → users.id set null`; `timestamps()`. `CHECK event_finance_items_amounts_non_negative`; `index event_finance_items_event_sort_idx (event_id, sort_order)`. Para birimi `event_sale_settings.currency`'dir (ayrı sütun yok).

### 2.3 Faz 6 — `0020` (dosya: `ticketing.ts`)

**`orders`**

| Sütun | Tür / kural |
| --- | --- |
| `id` | `pk()` |
| `event_id` | `uuid not null → events.id on delete restrict` |
| `status` | `text not null default 'pending'`, `CHECK orders_status_valid IN ('pending','paid','expired')` |
| `pnr` | `text null`, `unique orders_pnr_uq` |
| `client_key` | `uuid not null`, `unique orders_client_key_uq` (tutma isteğinin idempotency anahtarı) |
| `hold_expires_at` | `timestamptz not null` |
| `total_amount` | `numeric(12,2) not null`, `CHECK orders_total_non_negative` |
| `currency` | `char(3) not null` |
| `buyer_first_name`, `buyer_last_name`, `buyer_last_name_key`, `buyer_email`, `buyer_phone` | `text null` (ödeme anında yazılır) |
| `terms_accepted_at` | `timestamptz null` |
| `payment_provider` | `text null`; `is_demo boolean not null default false` |
| `paid_at`, `eticket_sent_at` | `timestamptz null` |
| `created_at`, `updated_at` | `timestamps()` |

`CHECK orders_paid_complete`: `status <> 'paid' OR (pnr IS NOT NULL AND paid_at IS NOT NULL AND buyer_last_name_key IS NOT NULL AND buyer_email IS NOT NULL AND terms_accepted_at IS NOT NULL AND payment_provider IS NOT NULL)`. İndeksler: `orders_event_status_idx (event_id, status)`, `orders_pending_expiry_idx (hold_expires_at) WHERE status = 'pending'`.

**`tickets`** — tutma ve bilet aynı satırdır.

| Sütun | Tür / kural |
| --- | --- |
| `id` | `pk()` |
| `order_id` | `uuid not null → orders.id on delete restrict` |
| `event_id`, `table_id` | `uuid not null`; FK `tickets_event_table_fk (event_id, table_id) → event_tables (event_id, id) ON DELETE RESTRICT` |
| `seat_slot_id` | `uuid null`; FK `tickets_seat_slot_fk (table_id, seat_slot_id) → table_seat_slots (table_id, id) ON DELETE RESTRICT` |
| `status` | `text not null default 'held'`, `CHECK tickets_status_valid IN ('held','issued','expired')` |
| `sale_category` | `text not null` (anlık görüntü); `unit_price numeric(12,2) not null` |
| `qr_token` | `text null`, `unique tickets_qr_token_uq` |
| `checked_in_at` | `timestamptz null`; `checked_in_by uuid → users.id set null`; `check_in_gate smallint null` (`CHECK tickets_gate_range BETWEEN 1 AND 9`) |
| `created_at`, `updated_at` | `timestamps()` |

`CHECK tickets_active_has_slot`: `(status IN ('held','issued')) = (seat_slot_id IS NOT NULL)`. `CHECK tickets_issued_has_qr`: `status <> 'issued' OR qr_token IS NOT NULL`. **`uniqueIndex tickets_active_seat_uq (seat_slot_id) WHERE status IN ('held','issued')`**. İndeksler: `tickets_order_id_idx`, `tickets_event_table_status_idx (event_id, table_id, status)`.

**`payment_attempts`** — `id pk()`; `order_id uuid not null → orders.id on delete restrict`; `provider text not null`; `outcome text not null` (`CHECK payment_attempts_outcome_valid IN ('approved','declined','error')`); `amount numeric(12,2) not null`; `currency char(3) not null`; `provider_ref text null`; `is_demo boolean not null`; `createdOnly()`; `index payment_attempts_order_id_idx`.

### 2.4 Faz 8 — (dosya: yalnızca `reservations.ts`)

- `check_in_events` (mevcut): `ticket_id uuid null → tickets.id on delete restrict` (`index check_in_events_ticket_id_idx`), `gate smallint null` (`CHECK check_in_events_gate_range BETWEEN 1 AND 9`), `CHECK check_in_events_single_target (reservation_id IS NULL OR ticket_id IS NULL)`.
- `reservations` (mevcut): `check_in_gate smallint null` (`CHECK reservations_gate_range BETWEEN 1 AND 9`).

### 2.5 Faz 9 — (dosyalar: `archive.ts`, `events.ts`)

**`artists`** — `id pk()`; `name text not null`; `name_key text not null`, `unique artists_name_key_uq` (Türkçe büyük harfe çevrilmiş, boşlukları sadeleştirilmiş); `genre text null`; `notes text null`; `is_active boolean not null default true`; `timestamps()`.

**`events`** (mevcut): `artist_id uuid null → artists.id on delete set null`, `index events_artist_id_idx`. `artist_name` kalır (görünen ad / anlık görüntü).

**`event_archives`** — `event_id uuid pk → events.id on delete restrict`; `revision integer not null default 1`; `archived_at timestamptz not null`; `archived_by uuid → users.id set null`; anlık görüntü sütunları: `event_name text`, `starts_at timestamptz`, `event_type text null`, `artist_id uuid null → artists.id set null`, `artist_name text null`, `artist_fee numeric(12,2) null`, `currency char(3)`, `table_count`, `total_capacity`, `casino_table_count`, `casino_seat_count`, `online_table_count`, `sellable_seat_count`, `tickets_sold`, `demo_tickets_sold`, `tickets_checked_in`, `reservation_count`, `reservations_checked_in`, `reservations_no_show`, `guests_expected`, `guests_checked_in`, `fnb_staff_count` (hepsi `integer not null default 0`), `ticket_revenue`, `demo_ticket_revenue`, `estimated_expense`, `actual_expense`, `estimated_other_income`, `actual_other_income` (`numeric(12,2) not null default 0`), `details jsonb not null default '{}'` (kategori kırılımı, kalem listesi, kapı dağılımı). `index event_archives_starts_at_idx`, `index event_archives_artist_id_idx`. Oranlar (doluluk, katılım, no-show) saklanmaz, okunurken hesaplanır.

### 2.6 Değişmezler: veritabanı mı, servis mi

| Değişmez | Zorlayan |
| --- | --- |
| Bir sandalye yuvasında aynı anda tek tutma/bilet (çifte satış yok) | DB: `tickets_active_seat_uq` |
| Satılabilir ≤ kapasite | DB: `event_tables_sellable_within_capacity` |
| Etkin rezervasyon yalnızca `casino` masada; etkin rezervasyonlu masa `casino`'dan çıkamaz | DB: `reservations_casino_table_fk` + üretilmiş `allocation_lock` |
| Yuva (dolayısıyla bilet) yalnızca `online` masada; yuvası olan masa `online`'dan çıkamaz (önce yuvalar silinmeli; bileti olan yuva silinemez) | DB: `table_seat_slots_online_table_fk` + `tickets_seat_slot_fk` |
| Bir masa aynı anda iki modelde olamaz | DB: yukarıdaki iki FK tek `allocation` sütununa bağlıdır |
| Masada tek etkin rezervasyon | DB: mevcut `reservations_active_table_uq` |
| Etkin bilet yuvaya bağlı; süresi dolan yuvayı bırakır | DB: `tickets_active_has_slot` |
| Ödenmiş sipariş PNR, alıcı ve onay taşır | DB: `orders_paid_complete` |
| Yuva sayısı = `effectiveSellable` | Servis: `syncSeatSlots` (masa satırı `FOR UPDATE` altında); DB yalnızca `(table_id, seat_no)` tekilliğini verir |
| Tutma süresi | Servis: zaman duyarlı okuma (`hold_expires_at > now()`), `createHold` başında aynı işlemde `expireStaleHolds`, `payOrder` sipariş satırı `FOR UPDATE` altında süre denetimi |
| Tek kalan sandalye, bütün masa, loca, sipariş başına azami adet, satış penceresi | Servis: `createHold` (masa satırları kimlik sırasıyla `FOR UPDATE`) |
| Satılabilir/kapasite satılanın altına inemez | Servis (`syncSeatSlots` boş yuvaları siler, yetmezse `conflict`) + satıştayken yerleşim kilidi (`ticketCommitments`) + DB (`tickets_seat_slot_fk` dolu yuvanın silinmesini engeller) |
| Yerleşim kilidi kaynakları | Servis: `COMMITMENT_SOURCES = [reservationCommitments, casinoAllocationCommitments (Faz 4, `seats: 0`), ticketCommitments (Faz 6, `seats` = masadaki `held`+`issued` sayısı)]` |

Kilit sırası (kilitlenme önleme): etkinlik (`FOR SHARE`) → masa satırları (kimlik artan) → sipariş → bilet.

## 3. Yetki

### 3.1 Yeni modüller (T0; `MODULES` sırasının sonuna): `ticketing`, `finance`, `archive`

Eklenecek yerler (hepsi Faz 4 T0): `MODULES` (`src/features/auth/policy.ts`), `permissionModule` (`src/db/schema/people.ts`), `CEILING` (`src/features/auth/departments.ts`), `PERMISSION_MODULES` (`src/features/users/schemas.ts`), `MODULE_LABELS` (`src/features/users/form-model.ts`: `ticketing: "Bilet ve Satış"`, `finance: "Finans"`, `archive: "Arşiv ve Raporlar"`).

Tavan eklemeleri: `entertainment` += `ticketing`, `finance`, `archive` (üçü de `view, create, edit, delete`). `fnb` ve `casino` tavanı değişmez. Kademeler mevcut kuralla işler: Yönetici tavanın tamamı, Yönetici Asistanı `delete` hariç, Kullanıcı izin satırındaki bayraklar; admin her şey.

### 3.2 Eylem → yetki

| Faz | Eylem / ekran | Yetki |
| --- | --- | --- |
| 4 | Masalar ve satış ayarları ekranını görme | `ticketing:view` |
| 4 | Kategori, satılabilir sandalye, satış ayarları, `pending ↔ online ↔ closed` | `ticketing:edit` |
| 4 | Casino tahsis ekranını görme | `reservations:view` |
| 4 | Casino'ya ayır / serbest bırak | `reservations:edit` |
| 4 | Aşama geçişleri | değişmez (`STAGE_RULES`: `events:edit`, `reservations:edit`) |
| 5 | Finans ekranı | `finance:view` |
| 5 | Kalem ekle / düzenle / sil | `finance:create` / `finance:edit` / `finance:delete` |
| 5 | Hedef kâr, Casino payı, katsayı, tavsiyeyi kaydet, kesin fiyat | `finance:edit` |
| 6 | Siparişler listesi/ayrıntısı | `ticketing:view` |
| 6 | E-bileti yeniden gönder | `ticketing:edit` |
| 6 | Satış API'si | oturum yok; paylaşılan sır (§4.4) |
| 8 | Bilet/PNR arama, istatistik | `check_in:view` |
| 8 | Bilet girişi | `check_in:create` |
| 8 | `/masam` | oturum yok; kod + soyad |
| 9 | Arşiv, raporlar, sanatçı listesi | `archive:view` |
| 9 | Sanatçı ekle / düzenle / sil | `archive:create` / `archive:edit` / `archive:delete` |
| 9 | Arşivi yeniden oluştur | `archive:edit` |
| 9 | Etkinlikte sanatçı seçme | `events:edit` (mevcut form) |

Ekran sahipliği: Entertainment → `/events/[id]/tables`, `/finance`, `/orders`, `/archive`, `/artists`, `/reports`; Casino → `/reservations/[eventId]/allocation`; Check-in modülü (departman değil) → `/check-in/**`; herkese açık → `/masam`, `satis/`.

## 4. Fazlar arası arayüzler

### 4.1 Faz 4 üretir

`src/domain/seating.ts` (saf): `SALE_CATEGORIES = ["standard","premium","vip"] as const`, `type SaleCategory`, `SALE_CATEGORY_LABELS` (`Standart`, `Premium`, `VIP`), `TABLE_ALLOCATIONS = ["pending","casino","online","closed"] as const`, `type TableAllocation`, `ALLOCATION_LABELS` (`Beklemede`, `Casino`, `Online satış`, `Kapalı`), `effectiveSellable(t: { capacity: number; sellableSeats: number | null }): number`.

`src/lib/short-code.ts` (saf): `CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"`, `randomCode(length: number): string` (`crypto.randomInt`), `randomBookingCode(): string` (`"R"` + 6 karakter, toplam 7), `normalizeCode(input: string): string` (boşluk/tire atılır, büyük harf, `O→0` yapılmaz; alfabe dışı karakter varsa `""`).

`src/features/seating/`:
- `settings-service.ts`: `type SaleSettings = { eventId: string; sharedTables: boolean; blockSingleLeftover: boolean; locaOnline: boolean; holdMinutes: number; maxSeatsPerOrder: number; saleStartsAt: Date | null; saleEndsAt: Date | null; currency: string }`; `getSaleSettings(ex: Db | Tx, eventId: string): Promise<SaleSettings>` (satır yoksa varsayılanlar); `saveSaleSettings(db: Db, actor: Actor, input: SaleSettingsInput): Promise<SaleSettings>`.
- `prices.ts`: `type SeatPrice = { finalPrice: string | null; recommendedPrice: string | null; coefficient: string }`; `getSeatPrices(ex: Db | Tx, eventId: string): Promise<Record<SaleCategory, SeatPrice>>` (satır yoksa `{ null, null, "1.000" }`).
- `slots.ts`: `syncSeatSlots(tx: Tx, eventId: string, tableIds?: readonly string[]): Promise<void>` — `online` masalarda yuva sayısını `effectiveSellable`'a getirir; fazlayı silemezse `DomainError("conflict", "Satılmış ya da tutulan sandalye sayısının altına inilemez: <etiketler>")`. Faz 6 bu dosyayı bir kez değiştirir (silinecek yuvaları "etkin bileti olmayan" yuvalardan seçmek için).
- `classification-service.ts`: `classifyTables(db: Db, actor: Actor, input: { eventId: string; items: { tableId: string; category?: SaleCategory; sellableSeats?: number | null }[] }): Promise<{ updated: number }>`.
- `allocation-service.ts`: `allocateToCasino(db, actor, input: { eventId: string; tableIds: string[] }): Promise<{ updated: number }>` (yalnızca `pending` → `casino`); `releaseFromCasino(db, actor, input): Promise<{ updated: number; notification: NotificationRow | null }>` (`casino` → `pending`); `setSaleAllocation(db, actor, input: { eventId: string; tableIds: string[]; allocation: "online" | "pending" | "closed" }): Promise<{ updated: number }>` (`casino` masaya dokunamaz). Tamamlanmış/iptal etkinlikte hepsi `conflict`. Aşama kapısı yoktur (tahsis her aşamada yapılabilir).
- `queries.ts`: `type SeatingTable = { id: string; label: string; capacity: number; sellableSeats: number | null; effectiveSellable: number; category: SaleCategory; allocation: TableAllocation; isLoca: boolean; hasActiveReservation: boolean }`; `getSeatingOverview(ex, actor, eventId): Promise<{ eventName: string; stage: PlanningStage; settings: SaleSettings; tables: SeatingTable[]; plan: FloorPlanData }>`.
- `src/features/events/sections.ts`: `EVENT_SECTIONS` (anahtar, etiket, `href(eventId)`, modül, hazır bayrağı): `overview` "Genel" `/events/[id]` (`events`), `tables` "Masalar ve Satış" `/events/[id]/tables` (`ticketing`), `finance` "Finans" `/events/[id]/finance` (`finance`, `FINANCE_READY`), `orders` "Siparişler" `/events/[id]/orders` (`ticketing`, `TICKETING_READY`); bileşen `src/features/events/components/event-section-nav.tsx`.

Mevcut kodda Faz 4 değişiklikleri (davranış sözleşmesi): `availableTables` satıra `allocation: TableAllocation` ekler ve `available` yalnızca `casino` + rezervasyonsuz masada `true`'dur; `createReservation`/`updateReservation` masa `casino` değilse `conflict` "Bu masa Casino'ya ayrılmamış" (`23503` + `reservations_casino_table_fk` aynı mesaja çevrilir); `PlanTable` isteğe bağlı `category?`, `allocation?` kazanır; `writeLayout` güncellemede `sellable_seats = least(sellable_seats, v.capacity)` uygular ve `saveLayout` sonunda `syncSeatSlots` çağırır; `transitionStage` hedef `on_sale`/`sales_closed` iken `sales.changed` yayar; `checkPreconditions` `on_sale` için `PRECONDITION_MESSAGES.noOnlineTables = "Satışa açık en az bir masa olmalı"` ekler.

Test yardımcıları: `tests/helpers/factories.ts` `createTable` varsayılanı `allocation: "casino"` olur (mevcut rezervasyon testleri yeşil kalsın; tek değişiklik). Yeni `tests/helpers/seating.ts`: `setAllocation(ex, tableIds: string[], allocation: TableAllocation): Promise<void>`, `openOnline(tx, eventId: string, tableIds: string[]): Promise<void>` (tahsis + `syncSeatSlots`), `setFinalPrices(ex, eventId: string, prices: Partial<Record<SaleCategory, string>>): Promise<void>`, `setSaleSettings(ex, eventId, patch: Partial<SaleSettings>): Promise<void>`. `e2e/support/ui.ts` += `allocateAllToCasino(page, eventId)`.

### 4.2 Faz 5 üretir (`src/features/finance/`)

- `recommend.ts` (saf): `recommendPrices(input: { estimatedExpense: string; estimatedOtherIncome: string; targetProfit: string; casinoShare: string; seats: Record<SaleCategory, number>; coefficients: Record<SaleCategory, string> }): { prices: Record<SaleCategory, string | null>; base: string; reason: "ok" | "no_seats" }`.
- `price-service.ts`: `saveFinalPrices(db, actor, input: { eventId: string; prices: Partial<Record<SaleCategory, string>> }): Promise<void>` (doğrudan `event_seat_prices`'a yazar).
- `queries.ts`: `type FinanceSummary = { currency: string; estimatedExpense: string; actualExpense: string; estimatedOtherIncome: string; actualOtherIncome: string; artistFee: string | null; targetProfit: string; casinoCostMode: "free" | "transfer"; casinoTransferPrice: string; items: { id: string; direction: "expense" | "income"; category: string; label: string; estimatedAmount: string; actualAmount: string | null }[] }`; `getFinanceSummary(ex: Db | Tx, eventId: string): Promise<FinanceSummary>` (yetki denetimi çağıranın; Faz 9 tüketir). `artistFee` = `artist_fee` kategorili gider kalemlerinin toplamı (gerçekleşen varsa o, yoksa tahmini).
- `checkPreconditions` `priced` için `PRECONDITION_MESSAGES.missingFinalPrice(labels)`.
- `tests/helpers/finance.ts`.

### 4.3 Faz 6 üretir (`src/features/ticketing/`, `src/features/sales-api/`, `src/lib/name-key.ts`)

- `src/lib/name-key.ts` (saf): `nameKey(input: string): string` (kırp, `toLocaleUpperCase("tr")`, `İ→I Ş→S Ğ→G Ü→U Ö→O Ç→C`, harf dışını at); `lastNameKeyOf(fullName: string): string` (son sözcüğün anahtarı).
- `pnr.ts`: `PNR_LENGTH = 8`, `generatePnr(): string` (`randomCode(8)`), `formatPnr(pnr): string` (`XXXX-XXXX`), `parsePnr(input: string): string | null` (`normalizeCode` + uzunluk 8).
- `order-token.ts`: `signOrderToken(orderId: string): string`, `verifyOrderToken(token: string): { orderId: string } | null` — biçim `base64url(orderId) + "." + base64url(HMAC-SHA256(HKDF(BETTER_AUTH_SECRET, "order-token-v1"), orderId))` (`invitations/token.ts` kalıbı).
- `orders-service.ts`:
  - `type HoldItem = { tableId: string; quantity: number }`
  - `createHold(db: Db, input: { eventId: string; items: HoldItem[]; clientKey: string }): Promise<OrderView>` — aynı `clientKey` aynı siparişi döndürür.
  - `payOrder(db: Db, orderId: string, input: { buyer: { firstName: string; lastName: string; email: string; phone?: string }; acceptTerms: true; payment: PaymentRequest }): Promise<OrderView>`
  - `releaseHold(db: Db, orderId: string): Promise<void>` (yalnızca `pending`)
  - `expireStaleHolds(ex: Db | Tx, scope?: { eventId?: string; tableIds?: readonly string[] }): Promise<number>`
  - `getOrderView(ex: Db | Tx, orderId: string): Promise<OrderView | null>`
  - `findOrderByPnr(ex: Db | Tx, input: { pnr: string; lastName: string }): Promise<{ orderId: string; eventId: string } | null>` (yalnızca `paid`; sabit zamanlı karşılaştırma)
  - `class SalesError extends DomainError { readonly salesCode: SalesErrorCode; readonly details?: Record<string, unknown> }`
- `type OrderView = { orderId: string; eventId: string; eventName: string; startsAt: string; status: "pending" | "paid" | "expired"; holdExpiresAt: string; currency: string; total: string; isDemo: boolean; pnr: string | null; items: { tableId: string; tableLabel: string; category: SaleCategory; quantity: number; unitPrice: string }[]; tickets: { ticketId: string; tableId: string; tableLabel: string; qrPayload: string }[] }` (`tickets` yalnızca `paid` iken dolu).
- `occupancy.ts`: `getSeatOccupancy(ex: Db | Tx, eventId: string): Promise<Map<string, { held: number; issued: number }>>` (süresi dolmuş tutmalar sayılmaz).
- `tickets-read.ts` (Faz 8 tüketir): `type TicketLookup = { ticketId: string; orderId: string; eventId: string; tableId: string; tableLabel: string; status: "held" | "issued" | "expired"; buyerName: string | null; pnr: string | null; checkedInAt: Date | null }`; `findTicketByQr(ex, token: string): Promise<TicketLookup | null>` (`verifyQrToken` + `tickets.qr_token` eşleşmesi); `listOrderTickets(ex, orderId: string): Promise<TicketLookup[]>`.
- `stats.ts` (Faz 8, 9 tüketir): `getSalesTotals(ex, eventId: string): Promise<{ issued: number; revenue: string; demoIssued: number; demoRevenue: string; checkedIn: number; byCategory: Record<SaleCategory, { issued: number; revenue: string }> }>` (`issued`/`revenue` demo hariç).
- `payment/provider.ts`: `type PaymentRequest = { provider: "demo"; action: "approve" | "decline" }`; `type PaymentResult = { outcome: "approved" | "declined"; providerRef: string }`; `interface PaymentProvider { readonly id: string; readonly isDemo: boolean; start(input: { orderId: string; amount: string; currency: string; request: PaymentRequest }): Promise<PaymentResult>; verifyCallback?(payload: unknown): Promise<PaymentResult>; refund?(input: { orderId: string; amount: string }): Promise<void> }`; `payment/demo.ts` (`demoProvider`); `payment/registry.ts`: `activeProvider(): PaymentProvider | null` (`env.PAYMENT_PROVIDER`).
- `eticket-mail.ts`: `sendOrderEmail(db: Db, orderId: string, createTransport?: TransportFactory): Promise<{ sentTo: string }>` (`getSmtpConfig` `src/features/settings/smtp.ts`, `createSmtpTransport` ve `formatEventWhen` mevcut; e-posta: özet, PNR, masa etiketleri, kişi başı `cid` QR, `SALES_SITE_URL` varsa `…/bilet/<orderToken>` bağlantısı, demo ibaresi).
- `COMMITMENT_SOURCES`'a `ticketCommitments` (dosya `src/features/planning/layout-lock.ts`).
- `tests/helpers/ticketing.ts`: `createPaidOrder(db, { eventId, items, buyer? }): Promise<OrderView>`, `createPendingHold(db, …)`, `expireOrder(ex, orderId)`.

**QR:** biletler mevcut `signQrToken(ticketId)` / `verifyQrToken` (`src/features/reservations/qr-token.ts`, değiştirilmez) ile imzalanır; QR içeriği yalnızca belirteçtir. Kapıda çözümleme sırası: önce `reservations` (kimlik + `qr_token`), bulunamazsa `tickets`.

### 4.4 Satış API'si v1 (Faz 6; `src/app/api/sales/v1/**`, mantık `src/features/sales-api/{auth,contract,handlers,rate-limits}.ts`)

- **Kimlik:** `Authorization: Bearer <SALES_API_SECRET>`; `timingSafeEqual`. Sır yoksa/yanlışsa `401 unauthorized`; sunucuda `SALES_API_SECRET` tanımsızsa tüm uçlar `503 sales_api_disabled`. Tarayıcıdan çağrılmaz (CORS başlığı yok). `proxy.ts` `PUBLIC_PREFIXES`'e `/api/sales` eklenir (T0).
- **İstemci IP'si:** `satis` her yazma isteğinde `X-Sales-Client-Ip` gönderir (kendi güvenilir başlığından); çekirdek hız sınırı anahtarı olarak yalnızca bu başlığı, yalnızca sır doğrulandıktan sonra kullanır. Başlık yoksa anahtar `"unknown"`.
- **Biçim:** JSON; tüm yanıtlar `Cache-Control: no-store` (aşağıda belirtilenler hariç). Hata gövdesi: `{ "error": { "code": string, "message": string, "details"?: object } }`. Para `string`, zaman ISO 8601 UTC.
- **Sürüm:** kırıcı değişiklik `/v2` ile; `v1`'e yalnızca isteğe bağlı alan eklenir. Sözleşmenin kaynağı `src/features/sales-api/contract.ts` (Zod şemaları + türler + `SALES_ERROR_CODES`); `satis/src/lib/core/contract.ts` birebir kopyadır ve `satis` testinde dosya eşitliği sınanır.

| # | Yöntem ve yol | İstek | Başarı |
| --- | --- | --- | --- |
| 1 | `GET /api/sales/v1/events` | — | `200 { events: EventCard[] }` (önbellek 30 sn) |
| 2 | `GET /api/sales/v1/events/{eventId}` | — | `200 EventDetail` (önbellek 30 sn) |
| 3 | `GET /api/sales/v1/events/{eventId}/availability` | — | `200 Availability` (çekirdekte etkinlik başına 2 sn süreç içi tek uçuşlu önbellek) |
| 4 | `POST /api/sales/v1/orders` | `{ eventId, items: [{ tableId, quantity }], clientKey }` | `201 OrderResponse` (aynı `clientKey` tekrarında `200`) |
| 5 | `GET /api/sales/v1/orders/{orderToken}` | — | `200 OrderResponse` |
| 6 | `POST /api/sales/v1/orders/{orderToken}/pay` | `{ buyer: { firstName, lastName, email, phone? }, acceptTerms: true, payment: { provider: "demo", action: "approve" \| "decline" } }` | `200 OrderResponse` (`status: "paid"`) |
| 7 | `DELETE /api/sales/v1/orders/{orderToken}` | — | `204` |
| 8 | `POST /api/sales/v1/orders/lookup` | `{ pnr, lastName }` | `200 { orderToken }` |

Türler:
- `EventCard = { id, name, startsAt, endsAt: string | null, artistName: string | null, eventType: string | null, currency, minPrice: string | null, saleState: SaleState }`
- `SaleState = "open" | "not_started" | "ended" | "closed"` — `open`: `planning_stage = 'on_sale'` ve `status ∈ {published, active}` ve pencere içinde ve `activeProvider() !== null`. Uç 1 `on_sale` ya da `sales_closed` aşamasındaki `published`/`active` etkinlikleri döndürür; diğerleri uç 2'de `404 event_not_found`.
- `EventDetail = EventCard & { description: string | null; sale: { state: SaleState; opensAt: string | null; closesAt: string | null; holdMinutes: number; maxSeatsPerOrder: number; blockSingleLeftover: boolean; demo: boolean }; prices: { category: SaleCategory; label: string; price: string }[]; plan: { canvas: { width: number; height: number }; tables: PlanTablePublic[]; decor: unknown[]; lines: unknown[] } }`
- `PlanTablePublic = { id, label, x, y, rotation, shape: "round" | "rectangle" | "square", isLoca: boolean, sellable: boolean, category: SaleCategory | null, seats: number | null, wholeOnly: boolean }` — `sellable` yalnızca `online` masada `true`; diğer masalarda `category`/`seats` `null` (tahsis türü sızdırılmaz).
- `Availability = { at: string; tables: { id: string; free: number }[] }` (yalnızca `online` masalar).
- `OrderResponse = OrderView & { orderToken: string; demoNotice: string | null }` (`demoNotice` = `"DEMO - gerçek ödeme alınmadı"`).

Hata kodları (`SALES_ERROR_CODES`):

| HTTP | `code` | Durum |
| --- | --- | --- |
| 400 | `invalid` | Şema hatası (`details.fieldErrors`) |
| 401 | `unauthorized` | Sır yok/yanlış |
| 402 | `payment_declined` | Sağlayıcı reddetti (sipariş `pending` kalır) |
| 404 | `event_not_found`, `order_not_found` | Yok ya da görünür değil; belirteç geçersiz; `lookup` eşleşmedi (tek mesaj) |
| 409 | `sales_closed` | `SaleState !== "open"` (tutma için) |
| 409 | `seats_unavailable` | Yeterli boş yuva yok (`details.tableId`, `details.free`) |
| 409 | `leaves_single_seat` | Tek kalan sandalye kuralı (`details.tableId`) |
| 409 | `whole_table_required` | Bütün masa/loca kuralı (`details.tableId`, `details.seats`) |
| 409 | `table_not_sellable` | Masa `online` değil ya da bu etkinlikte yok |
| 409 | `limit_exceeded` | `maxSeatsPerOrder` aşıldı ya da 5'ten fazla masa |
| 409 | `price_missing` | Kategorinin kesin fiyatı yok |
| 409 | `hold_expired` | Süre doldu ya da sipariş `expired` |
| 409 | `already_paid` | `DELETE` ödenmiş siparişte |
| 429 | `rate_limited` | `Retry-After` başlığıyla |
| 503 | `payments_disabled`, `sales_api_disabled` | Yapılandırma eksik |

Hız sınırları (`public_rate_limits`, `createPgRateLimiter`; Faz 6 `src/lib/rate-limit.ts`'e `onFailure?: "open" | "closed"` seçeneği ekler, varsayılan `"open"` kalır):

| Kapsam (`scope`) | Anahtar | Sınır | Hata kipi |
| --- | --- | --- | --- |
| `sales_hold` | IP | 6 / 10 dk | açık |
| `sales_pay` | IP | 10 / 10 dk | açık |
| `sales_lookup_ip` | IP | 5 / 10 dk | **kapalı** |
| `sales_lookup_pnr` | normalleştirilmiş PNR | 10 / 60 dk | **kapalı** |

Okuma uçları (1–3, 5) IP ile sınırlanmaz; `satis` önbelleği korur (§7).

Ortam değişkenleri (Faz 6, `src/env.ts`): `SALES_API_SECRET` (isteğe bağlı, en az 32 karakter), `PAYMENT_PROVIDER` (`"demo" | "disabled"`; varsayılan geliştirme/testte `demo`, üretimde `disabled`), `SALES_SITE_URL` (isteğe bağlı, üretimde `https://`).

### 4.5 PNR, kodlar, ikinci etken

| Kod | Biçim | Üretim | Arama |
| --- | --- | --- | --- |
| PNR (`orders.pnr`) | 8 karakter, `CODE_ALPHABET`, gösterim `XXXX-XXXX` | ödeme anında, `23505`'te yeniden dene | `parsePnr`; ikinci etken `buyer_last_name_key = nameKey(soyad)` |
| Rezervasyon kodu (`reservations.booking_code`) | `R` + 6 karakter (7) | satır eklenirken | uzunluk 7 ve `R` ile başlar; herkese açık yüzeyde ikinci etken `lastNameKeyOf(coalesce(guest_name, customers.full_name))` |
| Sipariş belirteci | imzalı, tahmin edilemez | `signOrderToken` | tek başına yeterli (e-bilet sayfası, e-posta bağlantısı) |

Kurallar: PNR ve rezervasyon kodu **tek başına hiçbir herkese açık yüzeyde yeterli değildir**. Oturumlu kapı görevlisi (`check_in:view`) kodla ikinci etken olmadan arar. Eşleşmeyen kod, yanlış soyad ve hız sınırı dışındaki tüm başarısızlıklar aynı yanıtı verir. Uzunluk iki kodu ayırır (8 / 7).

### 4.6 Canlı olay türleri (T0; `src/features/realtime/events.ts`, `keys.ts`, `access.ts`)

`REALTIME_EVENT_TYPES` += (hepsi etkinlik kapsamlı, yük `{ type, eventId, id?, at }`):

| Tür | `id` | Yayan | Geçersiz kılınan anahtarlar |
| --- | --- | --- | --- |
| `allocation.changed` | masa | Faz 4 tahsis servisleri | `tables`, `reservations`, `seats` |
| `seats.changed` | masa | Faz 4 (sınıf/yuva), Faz 6 (tutma, süre dolumu, ödeme, bırakma) | `seats`, `tables` |
| `order.paid` | sipariş | Faz 6 | `orders`, `stats`, `seats` |
| `sales.changed` | — | Faz 4 (`transitionStage`, `saveSaleSettings`), Faz 5 (`saveFinalPrices`) | `sales`, `event` |

Bilet girişi mevcut `guest.checked_in` (`id` = bilet kimliği) + `stats.updated` ile yayılır. `realtimeKeys` += `seats(eventId) = ["events", eventId, "seats"]`, `orders(eventId) = ["events", eventId, "orders"]`, `sales(eventId) = ["events", eventId, "sales"]`. `authorizeStream` koşulu: `check_in:view || reservations:view || ticketing:view || venues:view`. Herkese açık SSE akışı **yoktur**.

### 4.7 Bildirim türleri

Tek yeni tür: `casino_tables_released` (Faz 4; kitle `entertainment`, öncelik `medium`, `actionUrl: /events/<id>/tables`, başlık `` `Casino masaları serbest bıraktı: ${event.name}` ``, `metadata: { tableIds, labels }`). Diğer tüm devirler mevcut aşama bildirimleriyle (`planning_stage_advanced`, `sales_opened`, `sales_closed`) yapılır; Faz 5–9 yeni tür eklemez.

### 4.8 Faz 8 üretir / değiştirir

- `checkInInput` (`src/features/check-in/schemas.ts`): `ticketId: uuid` (isteğe bağlı; "tam olarak biri" kuralına dahil), `gate: 1..9` (isteğe bağlı). `walkInInput`'a `gate`.
- `CheckInSuccess` (`internal.ts`): `kind: "reservation" | "ticket"`, `reservationId: string | null`, `ticketId: string | null`, `pnr: string | null`, `gate: number | null`; bilette `guestCount = 1`, `guestName` = alıcı adı soyadı. Saklı eski yanıtlarda `kind` yoksa `"reservation"` sayılır.
- `CHECK_IN_GATE_COUNT = 3` (`src/features/check-in/gates.ts`).
- `searchGuests`: `q` rezervasyon kodu biçimindeyse `booking_code` eşleşmesi de aranır. Yeni `findOrderAtDoor(db, actor, input: { eventId: string; pnr: string }): Promise<{ orderId: string; pnr: string; buyerName: string; tickets: { ticketId: string; tableId: string; tableLabel: string; checkedInAt: string | null }[] } | null>`; eylem `findOrderAtDoorAction`.
- `eventStats`: `EventStats` += `ticketsIssued`, `ticketsCheckedIn` (mevcut alanlar değişmez).
- `src/features/find-table/`: `token.ts` (`signFindTableToken(kind: "order" | "reservation", id: string)`, `verifyFindTableToken`; HKDF etiketi `"find-table-v1"`), `lookup.ts` (`findTableByCode(db, input: { code: string; lastName: string }, ctx: { ip: string }): Promise<{ token: string } | null>`), `public.ts` (`type PublicTableView = { eventName: string; eventDate: string; tables: { id: string; label: string; seats: number }[]; plan: FloorPlanData }`; `getPublicTableView(db, token): Promise<PublicTableView | null>` — plan `getFloorPlan` çıktısından `group` alanı çıkarılarak üretilir), `rate-limit.ts` (kapsamlar `find_table_ip` 5 / 10 dk, `find_table_code` 10 / 60 dk, ikisi de kapalı kip).

### 4.9 Faz 9 üretir (`src/features/archive/`, `artists/`, `reports/`)

`archive/snapshot.ts`: `buildArchiveSnapshot(tx: Tx, eventId: string): Promise<typeof eventArchives.$inferInsert>` (kaynaklar: `getFinanceSummary`, `getSalesTotals`, mevcut tablolar); `archiveEvent(tx: Tx, eventId: string, actorId: string | null): Promise<void>` (upsert, `revision + 1`). `changeEventStatus` (`src/features/events/service.ts`) hedef `completed` iken aynı işlemde `archiveEvent` çağırır. `fnb_staff_count` = etkinlikte `event_staff_assignments` + `event_extra_staff` içindeki tekil kişi sayısı.

## 5. Rotalar ve sayfalar

| Faz | Uygulama | Yol | İçerik |
| --- | --- | --- | --- |
| 4 | web | `/events/[id]/tables` | Sınıflandırma + satılabilir + satış tahsisi + satış ayarları (plan + tablo) |
| 4 | web | `/reservations/[eventId]/allocation` | Casino tahsis planı |
| 4 | web | `/events/[id]` (mevcut) | Üste bölüm çubuğu (`EventSectionNav`) |
| 5 | web | `/events/[id]/finance` | Kalemler, tavsiye, kesin fiyat |
| 6 | web | `/events/[id]/orders`, `/events/[id]/orders/[orderId]` | Siparişler, doluluk, bilet QR'ları |
| 6 | web | `/api/sales/v1/**` | §4.4 (8 uç) |
| 7 | satis | `/` | Satıştaki etkinlikler |
| 7 | satis | `/etkinlik/[eventId]` | Etkinlik + plan + masa/adet seçimi |
| 7 | satis | `/odeme/[orderToken]` | Geri sayım, alıcı formu, demo ödeme (Öde / Reddet) |
| 7 | satis | `/bilet/[orderToken]` | E-bilet (PNR, kişi başı QR, masa) |
| 7 | satis | `/biletimi-bul` | PNR + soyad |
| 7 | satis | `/kvkk`, `/mesafeli-satis` | Hukuki metin yer tutucuları |
| 7 | satis | `GET /api/durum/[eventId]`, `GET /api/health` | Önbellekli doluluk; sağlık |
| 8 | web | `/check-in/[eventId]` (mevcut) | Bilet/PNR/kapı desteği |
| 8 | web | `/masam`, `/masam/[token]`, `/masam/limited` | Kod + soyad formu; vurgulu plan; 429 sayfası |
| 9 | web | `/archive`, `/archive/[eventId]`, `/archive/[eventId]/export` | Arşiv listesi, ayrıntı, Excel |
| 9 | web | `/artists`, `/artists/[id]` | Sanatçı kaydı, karşılaştırma |
| 9 | web | `/reports`, `/reports/export` | Dönem raporu, Excel |

Menü (T0, `NAV_ITEMS`; grup `entertainment`, hazır bayrağı `ARCHIVE_READY`): `/archive` "Arşiv" (`archive`, simge `archive`), `/artists` "Sanatçılar" (`archive`, `music`), `/reports` "Raporlar" (`archive`, `bar-chart`). `NavIconName` += `"archive" | "music"` (`nav-icons.tsx`). `NavItem`'a `ready?: boolean` alanı eklenir. Başlatıcı açıklaması (`dashboard/modules.ts`, Entertainment): "Etkinlik, masa sınıflandırma, satış, finans ve arşiv". Diğer yeni sayfalar menüye eklenmez (etkinlik bölüm çubuğu ve mevcut sayfalardaki bağlantılarla açılır). `PUBLIC_PREFIXES` (T0) += `/api/sales`, `/masam`.

`satis/` iskeleti (Faz 7): `satis/package.json` (Next 16.4.6, React 19, Tailwind 4, Zod, `qrcode`; Vitest, Playwright), `satis/src/app/**`, `satis/src/lib/core/{client,contract,errors}.ts`, `satis/src/lib/{env,time-zone,client-ip}.ts`, `satis/src/features/{plan,checkout,ticket}/**`, `satis/Dockerfile`, `satis/AGENTS.md`. Ortam: `CORE_API_URL`, `SALES_API_SECRET`, `SITE_URL`, `TRUSTED_IP_HEADER`.

## 6. Dosya sahipliği

### 6.1 Faz başına

| Faz | Yaratır | Değiştirebilir |
| --- | --- | --- |
| 4 | `src/domain/seating.ts`, `src/lib/short-code.ts`, `src/features/seating/**`, `src/features/events/sections.ts`, `…/components/event-section-nav.tsx`, `src/features/{finance,ticketing,archive}/ready.ts`, `src/db/schema/{seating,finance,ticketing,archive}.ts`, `src/app/(app)/events/[id]/tables/**`, `src/app/(app)/reservations/[eventId]/allocation/**`, `drizzle/0018*`, `tests/helpers/seating.ts`, `tests/features/seating/**`, `e2e/seating.spec.ts` | §6.2'deki tüm T0 dosyaları; `src/db/schema/{events,reservations,people,system,index}.ts`; `src/features/reservations/**`; `src/features/check-in/{walk-in-service,action-defs}.ts`; `src/features/import/reservations-import.ts`; `src/features/venue/{layout-core,service,plan-types,plan-service}.ts`; `src/features/planning/{layout-lock,preconditions,stage-service}.ts`; `src/app/(app)/events/[id]/page.tsx`; `src/app/(app)/reservations/**`; `tests/helpers/factories.ts`; `e2e/support/ui.ts`; etkilenen mevcut test ve E2E dosyaları |
| 5 | `src/features/finance/**` (`ready.ts` dahil), `src/app/(app)/events/[id]/finance/**`, `drizzle/0019*`, `tests/helpers/finance.ts`, `tests/features/finance/**`, `e2e/finance.spec.ts` | `src/db/schema/finance.ts`; `src/features/planning/preconditions.ts`; `e2e/planning-stages.spec.ts` |
| 6 | `src/features/ticketing/**`, `src/features/sales-api/**`, `src/lib/name-key.ts`, `src/app/api/sales/v1/**`, `src/app/(app)/events/[id]/orders/**`, `drizzle/0020*`, `tests/helpers/ticketing.ts`, `tests/features/{ticketing,sales-api}/**`, `e2e/orders.spec.ts` | `src/db/schema/ticketing.ts`; `src/features/seating/slots.ts`; `src/features/planning/layout-lock.ts`; `src/env.ts`, `.env.example`, `tests/env.test.ts`; `src/lib/rate-limit.ts` (+ testi); `docker-compose*.yml*` ve `DEPLOYMENT.md` (yalnızca web ortam değişkenleri) |
| 7 | `satis/**` | `docker-compose.coolify.yaml`, `docker-compose.yml`, `DEPLOYMENT.md`, `DEPLOYMENT_CHECKLIST.md`, kök `package.json` (yalnızca `satis` betikleri) |
| 8 | `src/features/find-table/**`, `src/features/check-in/gates.ts`, `src/app/masam/**`, migration, `tests/features/find-table/**`, `tests/helpers/door.ts`, `e2e/{ticket-checkin,masam}.spec.ts` | `src/db/schema/reservations.ts`; `src/features/check-in/**`; `src/app/(app)/check-in/**`; `src/app/api/check-in/route.ts`; `public/sw.js`, `public/sw-routing.js` (gerekirse); mevcut check-in testleri |
| 9 | `src/features/{archive,artists,reports}/**` (`archive/ready.ts` dahil), `src/app/(app)/{archive,artists,reports}/**`, migration, `tests/helpers/archive.ts`, `tests/features/{archive,artists,reports}/**`, `e2e/archive.spec.ts` | `src/db/schema/{archive,events}.ts`; `src/features/events/{service,schemas,queries}.ts`, `…/components/{event-form,event-detail-parts}.tsx` |

Listede olmayan dosyaya dokunmak gerekirse görev durur ve entegratöre not bırakır (koordinasyon belgesi kuralı).

### 6.2 Paylaşılan dosyalar ve tek sahipleri

| Dosya | Sahip | Eklenen |
| --- | --- | --- |
| `src/features/auth/policy.ts`, `departments.ts`; `src/features/users/{schemas,form-model}.ts` | Faz 4 T0 | §3.1 |
| `src/features/auth/nav.ts`, `src/components/layout/nav-icons.tsx`, `src/features/dashboard/modules.ts` | Faz 4 T0 | §5 |
| `src/features/realtime/{events,keys,access}.ts` | Faz 4 T0 | §4.6 |
| `src/proxy.ts` | Faz 4 T0 | `/api/sales`, `/masam` |
| `src/db/schema/index.ts`, `people.ts` (`permissionModule`), `system.ts` (`notificationType`) | Faz 4 T1 | §2.1 |
| `tests/helpers/{factories,actors,db}.ts` | Faz 4 (yalnızca `createTable`); sonra donuk | — |
| `e2e/support/**` | Faz 4 (`ui.ts`); sonra donuk (fazlar `e2e/support/<faz>.ts` ekler) | — |
| `src/features/planning/preconditions.ts` | Faz 4 → Faz 5 | `on_sale` / `priced` |
| `src/features/planning/layout-lock.ts` | Faz 4 → Faz 6 | tahsis / bilet kaynağı |
| `src/features/seating/slots.ts` | Faz 4 → Faz 6 | boş yuva seçimi |
| `src/env.ts`, `.env.example`, `src/lib/rate-limit.ts` | Faz 6 | §4.4 |
| `docker-compose*`, `DEPLOYMENT*.md`, kök `package.json` | Faz 6 (Dalga 2) → Faz 7 (Dalga 3) | ortam / `satis` servisi |
| `web/package.json`, `package-lock.json`, `next.config.ts`, `Dockerfile`, `src/lib/csp.ts` | kimse | Yeni bağımlılık/ayar gerekiyorsa görev durur |
| `src/features/notifications/**`, `src/features/invitations/**`, `src/features/customers/**`, `src/features/reservations/qr-token.ts`, `src/domain/planning-stage.ts` | kimse (salt içe aktarım) | — |

### 6.3 Çapraz faz çakışma haritası

| Kaynak | Dalga 2: F5 | Dalga 2: F6 | Dalga 3: F7 | Dalga 3: F8 | Dalga 3: F9 | Kural |
| --- | --- | --- | --- | --- | --- | --- |
| `drizzle/**`, `meta/_journal.json` | T1 | T1 | — | T1 | T1 | Temel dalda sırayla, ikincisi yeniden üretilir |
| Şema dosyaları | `finance.ts` | `ticketing.ts` | — | `reservations.ts` | `archive.ts`, `events.ts` | Ayrık |
| `event_seat_prices` satırları | yazar | okur (`getSeatPrices`) | — | — | — | F6 testleri `setFinalPrices` kullanır |
| `planning/preconditions.ts` | ✔ | ✘ | — | — | — | F6 fiyat eksikliğini `price_missing` ile kendi servisinde ele alır |
| `planning/layout-lock.ts`, `seating/slots.ts` | ✘ | ✔ | — | — | — | — |
| `env.ts`, `rate-limit.ts` | ✘ | ✔ | — | tüketir | — | F8 `onFailure: "closed"` seçeneğini kullanır |
| `features/ticketing/**` | — | sahibi | — | salt okur (`tickets-read`, `stats`) | salt okur (`stats`) | F8 bilet giriş yazımını `check-in/**` içinde, `tickets` tablosuna doğrudan yapar |
| `features/finance/**` | sahibi | — | — | — | salt okur (`getFinanceSummary`) | — |
| `features/check-in/**` | — | — | — | sahibi | — | — |
| `features/events/**` | — | — | — | — | sahibi | F8 etkinlik okumak için `getEventOrThrow` içe aktarır |
| `features/venue/**` | — | — | — | salt okur (`getFloorPlan`, `FloorPlanSwitcher`) | — | F8 3B/2B bileşenlerini değiştirmez; sarmalayıcıyı `find-table/` altında yazar |
| Satış API sözleşmesi | — | sahibi | kopyalar | — | — | F7 değişiklik isterse durur; entegratör `v1`'e isteğe bağlı alan ekletir |
| Dağıtım dosyaları | — | ✔ | ✔ | ✘ | ✘ | Dalga başına tek sahip |
| Etkinlik ayrıntı sayfası, menü | ✘ | ✘ | — | ✘ | ✘ | Bölüm çubuğu ve menü T0'da tam; fazlar yalnızca kendi `ready.ts` dosyasını çevirir |

## 7. Herkese açık yüzeyler: güvenlik, gizlilik, yük

**Yüzeyler:** `satis/` (tamamı), web `/masam/**`, web `/api/sales/v1/**` (sırla korunur), mevcut `/i/[token]`.

1. **Kişisel veri:** satış API'sinin okuma uçları (1–3) hiçbir kişisel veri, rezervasyon bilgisi ya da tahsis türü döndürmez. `OrderResponse` yalnızca belirteç sahibine alıcı bilgisi **içermeden** döner (alıcı adı/e-postası yanıtlarda yoktur). `/masam` yalnızca etkinlik adı, tarih, masa etiketi ve planı gösterir. Canlı olay yükleri yalnızca kimlik taşır (mevcut kural).
2. **PNR yeterli değildir:** §4.5. Sipariş belirteci ve `/masam` belirteci URL'de taşındığı için sayfalar `robots: noindex`, `referrer: no-referrer`, `Cache-Control: no-store`.
3. **Hız sınırı:** yazma ve arama uçları §4.4 / §4.8 tablolarındaki sınırlarla; arama uçları veritabanı hatasında **kapalı** kalır. IP yalnızca güvenilir başlıktan okunur (`env.TRUSTED_IP_HEADER`; `invitationClientKey` kalıbı).
4. **Sır yönetimi:** `SALES_API_SECRET` yalnızca sunucu ortamında; `satis` istemci paketine girmez (`NEXT_PUBLIC_` öneki yasak; `satis` testinde derleme çıktısında sır aranır).
5. **Kart verisi:** yok. Demo ödeme gövdesi yalnızca `action` taşır.
6. **Stok kilitleme kötüye kullanımı:** tutma süresi (5–30 dk), sipariş başına azami adet, sipariş başına en çok 5 masa, IP başına tutma sınırı. CAPTCHA kapsam dışı (risk §8).
7. **Girdi:** tüm gövdeler Zod `strictObject`; kimlikler `uuid`; ad alanları ≤ 100, e-posta ≤ 254 karakter; gövde ≤ 16 KB.
8. **Çekirdeğin yalıtımı:** dağıtımda `/api/sales/*` yalnızca iç ağdan (`satis` konteyneri) erişilebilir olacak şekilde yönlendirilir; sır ikinci katmandır.

**Yük (§4.7):** herkese açık canlı durum için **SSE kullanılmaz; kısa aralıklı sorgulama seçildi.** Gerekçe: dağıtım merkezi (`hub.ts`) süreç belleğinde ve tek konteynerde; binlerce anonim SSE bağlantısı sınanmadı, havuz 20 bağlantı (`src/db/client.ts`). Zincir: tarayıcı `satis`'in `GET /api/durum/[eventId]` ucunu 5 sn ± 1 sn aralıkla sorgular (sekme gizliyken durur) → `satis` yanıtı süreç içinde 3 sn önbelleğe alır ve `Cache-Control: public, max-age=3, stale-while-revalidate=5` + `ETag` ile döner (ters vekil/CDN de önbelleğe alabilir) → çekirdek `availability` ucunu etkinlik başına 2 sn tek uçuşlu önbellekle tek sorguda hesaplar. Böylece çekirdek yükü ziyaretçi sayısından bağımsızdır (etkinlik başına ≤ 1 sorgu / 2 sn). Yazma yolu (tutma) masa başına satır kilidiyle sıralanır, işlem kısadır (dış çağrı yok; e-posta işlem dışında). İç ekranlar mevcut oturumlu SSE'yi kullanmaya devam eder. Faz 7 kabul 6'daki yük betiği zorunludur; kapı gecesi için Faz 8 mevcut toplu check-in ucunu 3 kapı × 50 öğelik eşzamanlı isteklerle sınar.

## 8. Açık riskler ve verilen kararlar

1. Karar: herkese açık canlı durum sorgulama ile, SSE yok — hub tek süreçte ve sınanmamış — yanlışsa: görünürlük gecikmesi ~8 sn kalır; anlık gerekiyorsa `satis`'e ayrı akış katmanı eklenir (API değişmez).
2. Karar: `satis` veritabanısızdır; online alıcı bilgisi çekirdekte `orders` üzerinde tutulur, `customers`'tan tamamen ayrıdır — tek doğruluk kaynağı ve e-bilet/kapı araması çekirdekte gerekli — yanlışsa (rapor §1.1 "alıcı kayıtları satış tarafında" cümlesi harfiyen istenirse): alıcı tablosu `satis`'e taşınır, kapıda ad gösterimi ve soyad doğrulaması API üzerinden yapılır.
3. Karar: tahsis ayrıcalığı bileşik FK + üretilmiş sütunla veritabanında — servis hatası çifte modele yol açamasın — yanlışsa (drizzle-kit üretilmiş sütunlu FK'yi düzgün üretmezse): Faz 4 T1 önce bir DB testiyle doğrular; olmazsa `allocation_lock` düz sütun olur, durum servisi ve yeniden etkinleştirme onu yönetir, kısıt `CHECK (status NOT IN (etkin) OR allocation_lock = 'casino')` ile korunur.
4. Karar: fabrika `createTable` varsayılanı `casino`; şema varsayılanı `pending` — mevcut yüzlerce rezervasyon testi değişmeden geçsin — yanlışsa: servis üzerinden masa yaratan testler ve E2E'ler tahsis adımı ister (Faz 4'ün en büyük işçilik riski; planı buna görev ayırmalı).
5. Karar: tahsis aşamaya bağlı değil (her aşamada ayrılabilir/açılabilir), aşamalar yalnızca devir işareti ve kilit — yalnızca Casino kullanan etkinlikler ve mevcut E2E akışları engellenmesin — yanlışsa: `allocation-service`'e aşama kapısı eklenir (tek dosya).
6. Karar: tutma ve bilet aynı tablo (`tickets`), süresi dolanlar `expired` olarak kalır — tek kısmi tekil indeks, denetim izi — yanlışsa: bot trafiğinde tablo şişer; temizlik işi eklenir.
7. Karar: süre dolumu için zamanlayıcı yok; zaman duyarlı okuma + yeni tutmada süpürme — arka plan işçisi altyapısı yok — yanlışsa: iç ekranlar süresi dolan tutmayı bir sonraki olaya kadar "tutuluyor" gösterebilir; periyodik süpürme eklenir.
8. Karar: fiyat kategori başına sandalye fiyatı; masa başına fiyat yok (§4.3 "masa ya da sandalye" yerine §6.3) — tek kaynak, basit tavsiye — yanlışsa: `event_tables`'a fiyat sütunu ve API'de masa fiyatı gerekir (v1'e eklenebilir).
9. Karar: paylaşımlı masa kuralı etkinlik düzeyinde tek anahtar (kategori bazında değil); loca online satılırsa her zaman bütün — §1.1 "organizasyon bazında" — yanlışsa: kategori başına anahtar için `event_seat_prices`'a sütun eklenir.
10. Karar: tek kalan sandalye kuralı "tam 1 boş bırakan alım reddedilir"; asgari adet yok — raporun tarifi — yanlışsa: 3 kişilik kalanlarda 2'lik alım engellenir; mesaj açıklayıcı olmalı.
11. Karar: satış kapatıldığında geçerli tutmalar süresi dolana dek ödenebilir — ödeme adımındaki misafiri düşürmemek — yanlışsa: `payOrder`'a aşama denetimi eklenir.
12. Karar: satıştayken satılmamış `online` masalar yerleşim kilidine girmez (rapor yalnızca satılmış/rezerve/Casino masaları sayar) — yanlışsa: F&B satıştaki boş masayı taşırsa satış planı değişir; `ticketCommitments` yerine "online tahsis" kaynağı eklenir.
13. Karar: satış başladıktan sonra etkin bileti olan masanın kategorisi değiştirilemez; fiyat değişebilir (yeni tutmalara) — bilet anlık fiyat taşır — yanlışsa: kategori değişimine izin verilir, raporlar bilet anlık görüntüsünü kullanmaya devam eder.
14. Karar: `is_vip` bayrağı F&B editöründe kalır, satış kategorisini etkilemez — editörde 15+ dosyaya dokunmamak — yanlışsa: iki "VIP" kavramı karışır; bayrak Faz 4 sonrası ayrı bir temizlikle kaldırılır.
15. Karar: rezervasyona `source` sütunu eklenmedi (§4.5) — online satış rezervasyon tablosunu kullanmıyor (§6.1), ayrım tablo düzeyinde — yanlışsa: tek sütun ekleme.
16. Karar: e-bilet sabit HTML e-posta + `satis` sayfası; davetiye tasarımcısı kullanılmaz — en küçük teslimat — yanlışsa: tasarım isteği gelirse şablon bağlanır (bilet verisi hazır).
17. Karar: demo ödeme API gövdesinde `action` ile; sağlayıcı arayüzünde `verifyCallback`/`refund` isteğe bağlı ve uygulanmamış — §6.5 basit akış — yanlışsa: gerçek sağlayıcı yönlendirme gerektirir, `v1`'e yeni uçlar ya da `v2` eklenir; sipariş/bilet modeli değişmez.
18. Karar: üretimde `PAYMENT_PROVIDER` varsayılanı `disabled`; demo açıkça seçilmeli ve her yüzeyde işaretli — yanlışlıkla gerçek satış sanılmasın — yanlışsa: demo yine de canlıda açık bırakılabilir; etkinlik bazında "demo satışa izin ver" anahtarı düşünülebilir.
19. Karar: "masamı bul" çekirdekte (`web/`), `satis`'te değil; rezervasyon kodu + soyadı da kabul eder — 3B/2B bileşenler `web/` içinde ve Casino misafirleri de aynı gece salonda — yanlışsa: çekirdek bir herkese açık sayfa daha taşır; `satis`'e taşımak plan bileşenlerinin kopyalanmasını gerektirir. Serbest metin misafir adında soyad eşleşmesi tutmayabilir (misafir davetiye bağlantısını kullanır).
20. Karar: "masamı bul" varsayılanı 2B, 3B düğmeyle — düşük donanımlı telefon — yanlışsa: yalnızca varsayılan değişir.
21. Karar: kapı sayısı sabit 3, numara olarak saklanır — yerleşimde kapı öğesi türü yok (`DECOR_KINDS`) — yanlışsa: başka salonda kapı sayısı farklıysa sabit değişir ya da etkinlik ayarına taşınır.
22. Karar: yeni modüller yalnızca Entertainment tavanında; Casino tahsisi `reservations`, kapı `check_in` ile — yeni yetki kavramı en az — yanlışsa: F&B/Casino'ya arşiv görüntüleme istenirse tavana tek satır eklenir.
23. Karar: `casino_cost_mode` iki seçenek (`free`, `transfer` + sandalye başı tutar) — §4.9'daki iki seçenek — yanlışsa: yüzde bazlı pay için alan eklenir.
24. Karar: arşiv `completed` anında otomatik, sonradan elle yeniden oluşturulabilir — gerçekleşen giderler geç girilir — yanlışsa: "değişmez arşiv" beklentisiyle çelişir; `revision` izi bunu görünür kılar.
25. Karar: satış sitesinde etkinlik görseli yok — yüklemeler oturum arkasında (`/api/uploads`) — yanlışsa: herkese açık görsel ucu ve API alanı (v1'e isteğe bağlı) eklenir.
26. Risk: hukuki metinler (KVKK, mesafeli satış) yazılım dışıdır; sayfalar yer tutucudur ve `terms_accepted_at` yalnızca onay anını saklar. Canlı satıştan önce metinler sağlanmalıdır.
27. Risk: CAPTCHA yok; dağıtık IP'li stok kilitleme saldırısı hız sınırını aşabilir. Azaltma: kısa tutma süresi, adet sınırı; gerekirse `satis`'e doğrulama eklenir.
28. Risk: `booking_code` için `$defaultFn` yalnızca Drizzle eklemelerinde çalışır; ham SQL ile rezervasyon ekleyen yol bugün yok (doğrulandı: yalnızca `reservations/service.ts` ve test fabrikası), ileride eklenirse kodu kendisi üretmelidir.
