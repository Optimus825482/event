// SAHİBİ: gerçek hukuki metin gerekli (sözleşme §8 risk 26).
export const LEGAL_PLACEHOLDER_NOTICE =
  "Bu metin yer tutucudur. Yayına almadan önce işletmenin onayladığı hukuki metinle değiştirilmelidir.";

export const LEGAL_PAGES = {
  kvkk: { title: "KVKK Aydınlatma Metni" },
  mesafeliSatis: { title: "Mesafeli Satış Sözleşmesi" },
} as const;

/** Sitede gerçekten yapılan ölçümün düz anlatımı; hukuki değerlendirme içermez. */
export const VISIT_MEASUREMENT = {
  title: "Anonim Ziyaret Ölçümü",
  paragraphs: [
    "Bu sitede hangi sayfaların ve etkinliklerin ne kadar ilgi gördüğünü anlamak için anonim ziyaret ölçümü yapılır. Ölçülen bilgiler; ziyaret edilen sayfa, cihaz türü (telefon, tablet ya da bilgisayar), siteye yönlendiren sitenin alan adı ve salon planını açma, koltuk seçme, ödemeye geçme adımlarıdır.",
    "Ölçüm için IP adresiniz ve kişisel verileriniz saklanmaz. Ziyaretleri birbirinden ayırt edebilmek için tarayıcınızda rastgele üretilmiş bir kimlik tutulur; bu kimlik adınız, e-posta adresiniz ya da siparişinizle ilişkilendirilmez.",
    "Tarayıcınızın “Do Not Track” (izlenmeme) tercihi dikkate alınır: bu tercih ya da “Global Privacy Control” açıkken ölçüm yapılmaz.",
  ],
} as const;
