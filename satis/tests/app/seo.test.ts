import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  buildEventJsonLd,
  buildSitemap,
  clampDescription,
  eventShareImage,
  isoInAppZone,
  jsonLdString,
  offerAvailability,
  ROBOTS_ALLOW,
  ROBOTS_DISALLOW,
  STATIC_PATHS,
  type EventJsonLdInput,
} from "@/app/_lib/seo";
import { CONTACT, copyrightNotice, SITE_NAME } from "@/content/site";

const SITE = "https://bilet.example.com";
const ID = "11111111-1111-4111-8111-111111111111";
const COVER = "event/00000000-0000-4000-8000-0000000000c1.webp";
const VIDEO = "event/00000000-0000-4000-8000-0000000000c3.webm";
const ARTIST = "artist/00000000-0000-4000-8000-0000000000a1.webp";

function event(overrides: Partial<EventJsonLdInput> = {}): EventJsonLdInput {
  return {
    id: ID,
    name: "Yılbaşı Galası",
    startsAt: "2026-12-31T19:00:00.000Z",
    endsAt: "2026-12-31T23:30:00.000Z",
    artistName: "Sibel Can",
    currency: "TRY",
    minPrice: "2500.00",
    description: "Uzun açıklama",
    coverImage: COVER,
    artistImage: ARTIST,
    prices: [
      { category: "vip", label: "VIP", price: "7500.00" },
      { category: "standard", label: "Standart", price: "2500.00" },
    ],
    site: { heroImage: null, summary: "Kısa özet", doorsOpenAt: "2026-12-31T17:30:00.000Z" },
    sale: { state: "open", opensAt: "2026-11-01T07:00:00.000Z" },
    ...overrides,
  };
}

describe("isoInAppZone", () => {
  it("kış saatinde Kıbrıs farkı +02:00'dir", () => {
    expect(isoInAppZone("2026-12-31T19:00:00.000Z")).toBe("2026-12-31T21:00:00+02:00");
  });
  it("yaz saatinde fark kendiliğinden +03:00 olur", () => {
    expect(isoInAppZone("2026-07-15T18:00:00.000Z")).toBe("2026-07-15T21:00:00+03:00");
  });
  it("gün sınırını yerel takvime göre geçer", () => {
    expect(isoInAppZone("2026-12-31T22:30:00Z")).toBe("2027-01-01T00:30:00+02:00");
  });
  it("aynı anı korur (geri çevrilince eşit)", () => {
    const iso = "2026-03-29T00:30:00.000Z";
    expect(new Date(isoInAppZone(iso)!).toISOString()).toBe(iso);
  });
  it("geçersiz girdide null döner", () => {
    expect(isoInAppZone("yarın")).toBeNull();
  });
});

describe("buildSitemap", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("çekirdek erişilemezse yalnızca sabit sayfalar yazılır", () => {
    const urls = buildSitemap(SITE, null, now).map((e) => e.url);
    expect(urls).toEqual(STATIC_PATHS.map((p) => `${SITE}${p}`));
  });

  it("yaklaşan etkinlikler eklenir; bitmiş ve yinelenen etkinlikler eklenmez", () => {
    const urls = buildSitemap(
      `${SITE}/`,
      [
        { id: "a", startsAt: "2026-12-31T19:00:00Z", endsAt: null },
        { id: "a", startsAt: "2026-12-31T19:00:00Z", endsAt: null },
        { id: "gecmis", startsAt: "2026-11-01T19:00:00Z", endsAt: null },
        { id: "suruyor", startsAt: "2026-12-01T10:00:00Z", endsAt: "2026-12-01T14:00:00Z" },
        { id: "bozuk", startsAt: "tarih değil", endsAt: null },
      ],
      now,
    ).map((e) => e.url);
    expect(urls.slice(STATIC_PATHS.length)).toEqual([`${SITE}/etkinlik/a`, `${SITE}/etkinlik/suruyor`]);
  });

  it("sipariş, bilet ve PNR yolları haritada yoktur", () => {
    const urls = buildSitemap(SITE, [], now).map((e) => e.url);
    expect(urls.some((u) => /\/(odeme|bilet|biletimi-bul|api)(\/|$)/.test(u))).toBe(false);
  });
});

describe("robots kuralları", () => {
  it("sipariş, bilet ve API yolları kapalı; görsel rotası açıktır", () => {
    expect(ROBOTS_DISALLOW).toEqual(["/odeme/", "/bilet/", "/api/"]);
    expect(ROBOTS_ALLOW).toContain("/api/gorsel/");
  });
  it("absoluteUrl çift eğik çizgi üretmez", () => {
    expect(absoluteUrl(`${SITE}/`, "/sitemap.xml")).toBe(`${SITE}/sitemap.xml`);
    expect(absoluteUrl(SITE, "takvim")).toBe(`${SITE}/takvim`);
  });
});

describe("buildEventJsonLd", () => {
  it("etkinliği saat dilimi farkı, mekân, sanatçı ve fiyat aralığıyla yazar", () => {
    const data = buildEventJsonLd(event(), { siteUrl: SITE });
    expect(data).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Event",
      name: "Yılbaşı Galası",
      startDate: "2026-12-31T21:00:00+02:00",
      endDate: "2027-01-01T01:30:00+02:00",
      doorTime: "2026-12-31T19:30:00+02:00",
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: CONTACT.venue, address: CONTACT.address },
      image: [`${SITE}/api/gorsel/${COVER}`],
      description: "Kısa özet",
      performer: { "@type": "PerformingGroup", name: "Sibel Can" },
      organizer: { "@type": "Organization", name: SITE_NAME, url: `${SITE}/` },
      url: `${SITE}/etkinlik/${ID}`,
      offers: {
        "@type": "AggregateOffer",
        lowPrice: "2500.00",
        highPrice: "7500.00",
        offerCount: 2,
        priceCurrency: "TRY",
        availability: "https://schema.org/InStock",
        url: `${SITE}/etkinlik/${ID}`,
        validFrom: "2026-11-01T09:00:00+02:00",
      },
    });
  });

  it("tek fiyatta Offer, yalnızca başlangıç fiyatı varsa lowPrice yazar", () => {
    const single = buildEventJsonLd(event({ prices: [{ category: "standard", label: "Standart", price: "900" }] }), { siteUrl: SITE });
    expect(single.offers).toMatchObject({ "@type": "Offer", price: "900" });
    const onlyMin = buildEventJsonLd(event({ prices: [], minPrice: "1200.50" }), { siteUrl: SITE });
    expect(onlyMin.offers).toMatchObject({ "@type": "AggregateOffer", lowPrice: "1200.50" });
    expect(onlyMin.offers).not.toHaveProperty("highPrice");
  });

  it("bilinmeyen alanlar uydurulmaz", () => {
    const data = buildEventJsonLd(
      event({
        endsAt: null,
        artistName: null,
        description: null,
        coverImage: null,
        artistImage: null,
        prices: [],
        minPrice: null,
        site: { heroImage: VIDEO, summary: null, doorsOpenAt: null },
        sale: { state: "not_started", opensAt: null },
      }),
      { siteUrl: SITE },
    );
    for (const key of ["endDate", "doorTime", "performer", "description", "image", "offers"]) {
      expect(data).not.toHaveProperty(key);
    }
  });

  it("satış durumu schema.org karşılığına çevrilir", () => {
    expect(offerAvailability("open", false)).toBe("https://schema.org/InStock");
    expect(offerAvailability("open", true)).toBe("https://schema.org/SoldOut");
    expect(offerAvailability("not_started", false)).toBe("https://schema.org/PreOrder");
    expect(offerAvailability("ended", false)).toBe("https://schema.org/OutOfStock");
    expect(offerAvailability("closed", true)).toBe("https://schema.org/OutOfStock");
    const soldOut = buildEventJsonLd(event(), { siteUrl: SITE, soldOut: true });
    expect(soldOut.offers).toMatchObject({ availability: "https://schema.org/SoldOut" });
  });

  it("paylaşım görseli video olamaz; kapak yoksa sanatçı görseline düşer", () => {
    expect(eventShareImage({ coverImage: null, artistImage: ARTIST, site: { heroImage: VIDEO } })).toBe(`/api/gorsel/${ARTIST}`);
    expect(eventShareImage({ coverImage: null, artistImage: null, site: { heroImage: VIDEO } })).toBeNull();
  });
});

describe("jsonLdString ve açıklama", () => {
  it("küçüktür işareti kaçırılır (betik etiketi kapatılamaz)", () => {
    const text = jsonLdString({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
  it("açıklama tek satıra iner ve sözcük sınırında kısalır", () => {
    expect(clampDescription("  kısa \n metin ")).toBe("kısa metin");
    const long = clampDescription("sözcük ".repeat(60));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith("sözcük…")).toBe(true);
  });
});

describe("telif satırı", () => {
  it("yıl sabit yazılmaz", () => {
    expect(copyrightNotice(2031)).toBe(`© 2031 ${SITE_NAME}. Tüm hakları saklıdır.`);
  });
});
