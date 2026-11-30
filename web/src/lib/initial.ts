const segmenter = new Intl.Segmenter("tr", { granularity: "grapheme" });

/**
 * Adın ilk harfi (Türkçe büyük harfle). `charAt(0)` emoji ya da birleşik karakterle başlayan adı
 * ortasından böler ("🦊" → "�") ve sunucu ile istemci çıktısı farklılaşır; burada ilk yazıbirim alınır.
 */
export function nameInitial(name: string): string {
  const first = segmenter.segment(name.trim())[Symbol.iterator]().next().value?.segment ?? "";
  return first.toLocaleUpperCase("tr-TR");
}
