import { describe, expect, it } from "vitest";
import { eventHeroMedia } from "@/components/event/hero-media";

const HERO = "event/11111111-1111-4111-8111-111111111111.webp";
const COVER = "event/22222222-2222-4222-8222-222222222222.webp";
const ARTIST = "artist/33333333-3333-4333-8333-333333333333.webp";
const VIDEO = "event/44444444-4444-4444-8444-444444444444.webm";

const input = (o: { hero?: string | null; cover?: string | null; artist?: string | null }) => ({
  coverImage: o.cover ?? null,
  artistImage: o.artist ?? null,
  site: { heroImage: o.hero ?? null },
});

describe("etkinlik üst görseli", () => {
  it("organizasyon detayında hero alanına yüklenen görsel gösterilir; kapak poster olur", () => {
    expect(eventHeroMedia(input({ hero: HERO, cover: COVER, artist: ARTIST }))).toEqual({
      src: `/api/gorsel/${HERO}`,
      stillSrc: `/api/gorsel/${COVER}`,
    });
  });

  it("hero alanındaki WebM video oynatılır; kapak poster olur", () => {
    expect(eventHeroMedia(input({ hero: VIDEO, cover: COVER, artist: ARTIST }))).toEqual({
      src: `/api/gorsel/${VIDEO}`,
      stillSrc: `/api/gorsel/${COVER}`,
    });
  });

  it("hero yoksa kapak görseli gösterilir", () => {
    expect(eventHeroMedia(input({ cover: COVER, artist: ARTIST }))).toEqual({
      src: `/api/gorsel/${COVER}`,
      stillSrc: null,
    });
  });

  it("hero ve kapak yoksa sanatçı görseli son yedek olarak gösterilir", () => {
    expect(eventHeroMedia(input({ artist: ARTIST }))).toEqual({
      src: `/api/gorsel/${ARTIST}`,
      stillSrc: null,
    });
  });

  it("hero varken kapak yoksa poster boştur", () => {
    expect(eventHeroMedia(input({ hero: HERO, artist: ARTIST }))).toEqual({
      src: `/api/gorsel/${HERO}`,
      stillSrc: null,
    });
  });

  it("kapak ve sanatçı alanındaki WebM sabit görsel sayılmaz", () => {
    expect(eventHeroMedia(input({ cover: VIDEO, artist: VIDEO }))).toEqual({ src: null, stillSrc: null });
  });

  it("geçersiz hero yolu görsel rotasına çevrilmez, kapağa düşülür", () => {
    expect(eventHeroMedia(input({ hero: "../gizli.webp", cover: COVER }))).toEqual({
      src: `/api/gorsel/${COVER}`,
      stillSrc: null,
    });
  });

  it("hiç görsel yoksa ikisi de boştur", () => {
    expect(eventHeroMedia(input({}))).toEqual({ src: null, stillSrc: null });
  });
});
