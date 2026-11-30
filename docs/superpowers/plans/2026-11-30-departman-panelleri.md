# Departman Panelleri (Entertainment · F&B · Casino) Uygulama Planı

**Hedef:** `docs/merit-is-akisi.html` ve `docs/merit-tanitim.html` içindeki iş akışının her adımı, ilgili
departmanın panosundan ve menüsünden ulaşılabilir olsun.

**Yaklaşım:** İşlevlerin çoğu yazılmış durumda; eksik olan erişimdir. Menü tek kaynaktan (`web/src/features/auth/nav.ts`)
yeniden düzenlenir, eksik sayfalar eklenir, panolar akış adımlarını gösterecek şekilde yenilenir.

**Kaynak:** `docs/merit-is-akisi.html`, `docs/merit-tanitim.html`

## Kararlar (kullanıcı onaylı)

- **Müşteri ≠ Misafir.** Müşteri: satış sitesinden bilet alan kişi (Entertainment → `/buyers`).
  Misafir: Casino'nun kendi kaydı (Casino → `/guests`). İki kayıt birleştirilmez.
- **F&B Şablonlar** tek başlıktır: Yerleşim Şablonları ve Ekip Şablonları sekmeleri.
- **Masa tipleri** F&B menüsünde değildir. Tanımları Sistem Yönetimi → Tanımlamalar yapar; sınıflandırmayı
  etkinlik planlanırken Entertainment seçer.
- **F&B Ekip** tek başlıktır: Personel, Ekipler, Ekibim (kaptan görünümü) ve Değerlendirmeler sekmeleri.
- **Bilet Satış** tek başlıktır (`/ticket-sales`): Müşteriler, Satış Sitesi ve Görsel Tasarım Stüdyosu sekmeleri.
- Ayrı departman giriş (login) sayfası yoktur; tek giriş, kullanıcıyı kendi panosuna yönlendirir.

## Menü

| Departman | Öğeler |
|---|---|
| Entertainment | Pano · Etkinlikler · Sanatçılar · Finans · Bilet Satış (Müşteriler / Satış Sitesi / Görsel Tasarım Stüdyosu) · Arşiv · Raporlar |
| Food & Beverage | Pano · Etkinlikler · Şablonlar · Ekip · Raporlar |
| Casino | Pano · Rezervasyonlar · Karşılama · Misafirler · Raporlar |
| Sistem Yönetimi | Yönetim Paneli · Kullanıcılar · Tanımlamalar · Sistem Ayarları |

## Genel kısıtlar

- Arayüz dili Türkçe; saat dilimi `APP_TIME_ZONE` (Asia/Famagusta).
- Yeni bağımlılık eklenmez. Veritabanı şeması değişmez.
- Çalışma ağacındaki commit edilmemiş değişiklikler korunur.
- İptal/iade ve gerçek sanal POS kapsam dışıdır.
- Commit ve push kullanıcı talimatı olmadan yapılmaz.

## Aşama 0 — Ortak temel (sıralı) ✅

- `web/src/features/auth/nav.ts`: yeni menü, `activePrefixes`, `*` jokerli `extraPrefixes`.
- `web/src/components/layout/active-module.ts`, `shell-nav.ts`: joker eşleşme, sekme yollarında etkin öğe.
- `web/src/features/events/department-list.ts`: `listDepartmentEvents(db, actor, { scope: "upcoming" | "past", limit? })`
  → `{ rows: DepartmentEventRow[], truncated }`. Hazırlık durumuna göre süzmez.
- `web/src/features/dashboard/modules.ts`: modül kartı açıklamaları.

## Aşama 1 — Paralel (üç ajan, ayrık dosyalar)

### Entertainment
- `/dashboard`: akış adımları (Tanımla → Sınıfla → Fiyatla → Sat → Arşivle), yaklaşan ve tamamlanan etkinlikler,
  etkinlik başına Masalar, Finans, Siparişler, Satış Sitesi kısayolları. Ekip ataması koşulu yok.
- `/buyers`: bilet alıcıları (siparişlerden); arama, etkinlik ve sipariş bağlantısı.
- Elle "Başlat" düğmesi (`event-actions.tsx`).
- `/reports` ↔ `/archive` çapraz bağlantı; arşiv satırından antetli PDF.

### Food & Beverage
- `/fnb`: akış adımları (Yerleşim → Ekip → Değerlendirme → Rapor), yaklaşan etkinlikler, bekleyen değerlendirmeler.
- `/fnb/events`: yaklaşan ve geçmiş sekmeli etkinlik listesi; satırdan yerleşim, ekip, içe aktarma, rapor.
- `/fnb/templates` + `/fnb/templates/team`: Şablonlar sekmeleri; `/venues` aynı sekme çubuğunu gösterir.
- Ekip sekme çubuğu: `/fnb/team/*` ve `/staff`. Personel izni olan ama kaptan olmayan kullanıcı `/staff`a yönlenir.
- `/fnb/reports`: takım özeti + etkinlik bazında PDF; puan ölçeği PDF ile aynı.
- `/admin/definitions`: Masa Tipleri ve Kuruluş Katalogları.
- Yerleşim ve ekip organizasyonu sayfalarında F&B'ye dönen geri bağlantı.

### Casino
- `/casino`: akış adımları (Ayır → Rezerve et → Karşıla → Raporla), etkinlik bazında sayılar. Ekip ataması koşulu yok.
- `/casino/host`: ad, telefon ya da rezervasyon koduyla arama; masa ve "masaya ulaştır".
- `/guests`: tek Misafirler sayfası (istatistik, yeni kayıt, not); `/customers` buraya yönlenir.
- `/casino/reports`: yaklaşan ve geçmiş etkinlikler için Casino PDF raporu.
- `/reservations`: geçmiş etkinlikler sekmesi; aramada rezervasyon kodu.

## Aşama 2 — Birleştirme

- `npx tsc --noEmit`, `npx eslint`, tam `vitest` paketi.
- Tarayıcıda üç panel: menü, pano, yeni sayfalar; dar ekran ve klavye erişimi.

## Ek — Satış sitesi ziyaretçi ve ilgi ölçümü

Bu ek, "Veritabanı şeması değişmez" kısıtının tek istisnasıdır: `site_analytics_events` tablosu eklenir.

- **Satış sitesi (`satis/src/features/olcum/`)**: arka planda sayfa görüntüleme ve ilgi adımlarını toplar
  (`page_view`, `event_view`, `plan_open`, `seat_select`, `checkout_start`); `/api/olcum` üzerinden çekirdeğe iletir.
- **Çekirdek**: `POST /api/sales/v1/analytics` kaydı yazar; `getSiteLiveSummary` (canlı) ve
  `getSiteInsights` (1/7/30 gün) okur.
- **Gösterim**: Entertainment panosunda canlı kart (10 sn'de bir yenilenir), ayrıntılar
  Bilet Satış → Satış Sitesi → `/sales-site/insights`.
- **Gizlilik**: IP, tarayıcı kimliği ve kişisel veri saklanmaz; ziyaretçi ve oturum kimlikleri özetlenir;
  "izleme" (DNT/GPC) tercihi olan ziyaretçi ölçülmez; yollar kimliksiz kalıba indirgenir (`/etkinlik/:id`).

## Ek — Türkçe karakter duyarsız arama ve "Başlat" kararı

- `0039_unaccent_extension` migration'ı `unaccent` eklentisini kurar; ad aramaları `foldedLike`
  (`web/src/db/folded-like.ts`) ile yapılır: "isik" → "Işık", "Şükrü" → "Sukru".
  Telefon, e-posta, PNR ve rezervasyon kodu aramaları değişmedi.
- Elle "Başlat" düğmesi yoktur (kullanıcı kararı): başlatma yalnızca zamanlanmış geçiştir.

## Gözden geçirme odağı

- Yalnızca tek modül izni olan kullanıcı menüde gördüğü her öğeye girebilmeli (404/403 olmamalı).
- Kaptan (yalnızca `reviews`, kendi ekibi) Ekip başlığından kendi paneline inmeli.
- Etkinliği olmayan boş sistemde her pano anlamlı boş durum göstermeli.
- Geçmiş etkinliğin departman raporu indirilebilmeli.
- Karşılama araması boş sorguda ve eşleşmesiz sorguda düzgün davranmalı.
