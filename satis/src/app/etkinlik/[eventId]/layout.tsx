import { notFound } from "next/navigation";
import { loadEvent } from "./event-data";

/**
 * Etkinlik varlık denetimi. Bu segmentin `loading.tsx` dosyaları yanıtı akışla başlatır; akış başladıktan
 * sonra `notFound()` durum kodunu değiştiremez (200 kalır). Düzen yükleme sınırının dışında olduğu için
 * denetim burada yapılır: bilinmeyen etkinlik (detay ve salon) gerçek 404 döner. Okuma önbelleklidir;
 * sayfa aynı veriyi yeniden istemez. Çekirdek hatasını sayfa kendi iletisine çevirir.
 */
export default async function EventLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const loaded = await loadEvent(eventId);
  if (loaded.ok && loaded.event === null) notFound();
  return children;
}
