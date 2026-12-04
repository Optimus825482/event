"use client";

import { Loader2, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { loginUrlFor, OmsAuthError } from "../client-fetch";
import { formatMoment } from "../report-format";
import { fetchReportPdfFile, sharePdf } from "../share-report";

/** Tutulan PDF en çok bu sıklıkta arka planda tazelenir. */
export const PDF_REFRESH_MS = 5 * 60_000;

type Held = { file: File; version: string };

/**
 * "PDF paylaş". Yaklaşım: PDF sayfa açılınca bir kez getirilip `File` olarak hazır tutulur; dokunuşta `navigator.share`
 * doğrudan, ağ beklemeden çağrılır (iOS, jestten sonra ağ beklemiş `share`'i reddedebilir). Rapor sürümü değişince
 * YENİDEN GETİRİLMEZ (canlı etkinlikte her ~2 sn'de sunucuda PDF üretmek olurdu): tutulan dosya bayatsa en çok 5 dakikada
 * bir arka planda tazelenir. Hazır dosya varken düğme "hazırlanıyor"a düşmez; yalnızca küçük bir "güncelleniyor" ipucu çıkar.
 * Her getirme önceki getirmeyi iptal eder; iptal edilen/yarışta geçersiz kalan sonuç yok sayılır.
 */
export function ShareReportButton({
  eventId,
  fileName,
  title,
  version,
  generatedAt,
}: {
  eventId: string;
  fileName: string;
  title?: string;
  /** Güncel rapor sürümü (üretim anı); tutulan dosyanın sürümüyle karşılaştırılır. */
  version?: string;
  /** Rapor üretim anı: PDF'in ne kadar taze olduğu düğmenin yanında yazılır. */
  generatedAt?: string;
}) {
  const stamp = version ?? generatedAt ?? "";
  const [held, setHeld] = useState<Held | null>(null);
  const [fetching, setFetching] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const heldRef = useRef<Held | null>(null);
  const stampRef = useRef(stamp);
  useEffect(() => {
    stampRef.current = stamp;
  }, [stamp]);

  const prepare = useCallback(() => {
    controller.current?.abort();
    const mine = new AbortController();
    controller.current = mine;
    const forVersion = stampRef.current;
    setFetching(true);
    fetchReportPdfFile(eventId, fileName, mine.signal)
      .then((file) => {
        if (mine.signal.aborted) return;
        const next = { file, version: forVersion };
        heldRef.current = next;
        setHeld(next);
        setMessage(null);
      })
      .catch((error: unknown) => {
        if (mine.signal.aborted) return;
        if (error instanceof OmsAuthError) {
          window.location.assign(loginUrlFor(window.location.pathname));
          return;
        }
        // Hazır dosya varsa o kalır (sessiz); yoksa kullanıcıya hata ve yeniden deneme.
        if (heldRef.current === null) setMessage("PDF hazırlanamadı. Yeniden deneyin.");
      })
      .finally(() => {
        if (!mine.signal.aborted) setFetching(false);
      });
  }, [eventId, fileName]);

  useEffect(() => {
    // İlk açılışta bir kez getirilir (dış sistemle eşitleme); sürüm değişince değil.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    prepare();
    const timer = setInterval(() => {
      const current = heldRef.current;
      if (current === null || current.version !== stampRef.current) prepare();
    }, PDF_REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.current?.abort();
    };
  }, [prepare]);

  const failed = held === null && !fetching;
  const onClick = async () => {
    if (failed) return prepare();
    const current = heldRef.current;
    if (!current) return;
    setBusy(true);
    setMessage(null);
    try {
      await sharePdf(current.file, title ?? fileName);
    } catch {
      setMessage("PDF paylaşılamadı. Yeniden deneyin.");
    } finally {
      setBusy(false);
    }
  };

  const preparing = held === null && fetching;
  const stale = held !== null && held.version !== stamp;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Button type="button" onClick={onClick} disabled={preparing || busy} aria-busy={preparing || busy} className="touch-manipulation select-none">
          {preparing || busy ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Share2 aria-hidden="true" />}
          {preparing ? "PDF hazırlanıyor…" : failed ? "Yeniden dene" : "PDF paylaş"}
        </Button>
        {held ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            PDF: {formatMoment(held.version || generatedAt || "")}
            {stale && fetching ? " · güncelleniyor" : stale ? " · eski sürüm" : ""}
          </p>
        ) : null}
      </div>
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
