# Bilet satışında Diamond salonu ve masadan sahne görüşü

**28 Kasım 2026 · Yerel uygulama ve kabul belgesi**

## İstenen sonuç

Misafir etkinlikte kişi sayısını seçip **Masa seçimine geç** düğmesine bastığında, MERR bilet prototipindeki Royal Diamond salonunu görmeli. Müsait bir masaya dokunduğunda aynı salonun o masadan görünen sahnesi, masa detayları, seçim ve ödeme işlemleri tek pencerede açılmalı.

Görsel referans `D:\PROJECTS\MERR\merit-bilet.html` dosyasıdır. Salonun mimarisi ve kamerası aynı projedeki `assets/royal-demo/hall.js`, örnek masa yerleşimi ise `assets/royal-demo/plan-data.js` içinde tanımlıdır. Satış uygulamasının giriş yolu `/etkinlik/{eventId}/salon?kisi={adet}` biçimindedir.

## Yerelde uygulanan değişiklikler

| Alan | Uygulama ve beklenen davranış |
| --- | --- |
| Salon geometrisi | Diamond planında balkon dahil 960 × 710 piksellik çizim ile 64 × 42 metrelik ana zemin ayrı hesaplanır. Duvarlar, halı, balkon, sahne arkası ve yan ekranlar, aydınlatma ve sahne önü platformu prototipin ölçü ve konumlarını kullanır. |
| Genel görünüm | İlk kamera salonu prototipteki çapraz açıdan gösterir. Dar ekranda kamera daha yüksekten bakar. Salon döndürülebilir, yakınlaştırılabilir ve üstten incelenebilir. |
| Masa ve loca | Kimlik, konum, kapasite, müsaitlik ve fiyat etkinlik verisinden gelir. Ekranlardaki içerik etkinliğe göre değişir. Loca görüşünde balkonun 4,35 metrelik yüksekliği hesaba katılır. |
| Masa penceresi | Müsait masaya dokununca sahne görünümü, masa numarası, müsait kişi sayısı, etkinlik, sahneye mesafe ve açı gösterilir. Açık satışta seçilen sandalyeler, kişi başı fiyat ve hesaplanabilen toplam tutar aynı pencerededir. |
| Sahne görüşü | Önizleme aynı 3B sahneyi oturan misafirin 1,22 metrelik göz yüksekliğinden çizer. Numaralı seçimde kamera ilk seçili sandalyenin koordinatını kullanır ve sandalye numarası görünür. **Masadan Sahneye Bak** aynı bakışı ana salonda açar. |
| Ödeme | **Ödeme Yap**, seçim ödeme koşullarını karşıladığında etkinleşir. Satış uygulaması seçilen yerleri ayırtır ve başarılı sonuçta ödeme adımını açar. Satış kapalıyken durum bilgisi görünür ve ödeme düğmesi pasiftir. |
| 3B görüntü açılamadığında | Uygulama 2B krokiyi sunar. Masa penceresinde varsa o masaya kayıtlı sahne görseli, yoksa görselin bulunmadığını belirten mesaj gösterilir. |

**Diamond eşleşmesinin kapsamı.** Uygulama Diamond mimarisini tuval ölçüsü ve ana sahnenin plandaki konumu, yönü ve genişliği üzerinden tanır. Özel yerleşimli etkinlikler kendi salon çizimini kullanır. Yönetim panelinde sahne taşınmışsa veya tuval yeniden boyutlandırılmışsa, ilgili etkinliğin hangi görünümü açtığı ayrıca kontrol edilmelidir.

## Kabul adımları

1. Satışı açık bir Diamond etkinliğinde iki kişi seçip salona geçin. Genel bakışı prototiple aynı pencere boyutunda karşılaştırın. T biçimli sahne, iki yan ekran, arka balkon ve sahne çevresindeki masa sıraları aynı konumlarda görünmeli.
2. Planda **M-40** masasına dokunun. Açılan pencerenin başlığı, seçim satırı ve sahne önizlemesi aynı masayı göstermeli. İki kişilik seçimde toplam tutarı kişi başı fiyatla karşılaştırın.
3. **Sandalyeleri değiştir** bölümünde ilk seçili sandalyeyi değiştirin. Önizlemede yazan sandalye numarası ve kamera konumu yeni seçimi izlemeli. **Masadan Sahneye Bak** düğmesi bu açıyı ana görünümde açmalı.
4. Karşı taraftan bir masayı ve balkondan bir locayı açın. Sahneye bakış yönü masanın tarafına, göz yüksekliği locanın katına göre değişmeli.
5. Geçerli seçimle **Ödeme Yap** düğmesine basın. Ayrılan yerler ve tutar ödeme ekranındaki siparişle eşleşmeli. Kapalı satış örneğinde aynı düğme pasif olmalı.
6. Telefon ekranında kişi seçimini, masaya dokunmayı ve modalı kapatmayı deneyin. Önizleme, ödeme ve kapatma düğmeleri erişilebilir olmalı.

## Doğrulama ve kalan işler

- Yerel üretim derlemesi ve TypeScript denetimi geçti. Satış paketinde 617 birim testi geçti.
- Chromium ve sahte satış çekirdeğiyle kişi sayısından salona geçiş, 3B masaya tıklama, 2B seçim, masadan sahne görüşü, masaüstü ve mobil modal düzeni ve ödeme penceresinin açılması kontrol edildi. Bu kontrol ödeme sağlayıcısında tahsilat aşamasına kadar ilerlemedi.
- Yayın öncesinde gerçek etkinlik planında Diamond eşleşmesini, etkinlik afişini ve en az bir masa ile bir locanın görüşünü kontrol edin. Fiziksel telefonda dokunma ve yakınlaştırmayı deneyin.
- Dağıtımdan sonra aynı akışı canlı satış adresinde tekrar kontrol edin. Bu belge yerel uygulamayı kapsar.

## İlgili dosyalar

- [Diamond salon mimarisi](satis/src/features/plan/three/diamond-hall.tsx)
- [Plan koordinatları ve sandalye kamerası](satis/src/features/plan/three/scene-data.ts)
- [Masa penceresi](satis/src/features/plan/table-dialog.tsx)
- [Satış seçimi ve ödeme geçişi](satis/src/features/plan/event-sales.tsx)
- [Salon tarayıcı testleri](satis/e2e/salon-3d.spec.ts)
