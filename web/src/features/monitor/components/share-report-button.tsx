"use client";

import { Loader2, Share2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { loginUrlFor, OmsAuthError } from "../client-fetch";
import { fetchReportPdfFile, sharePdf } from "../share-report";

type Phase = "preparing" | "ready" | "failed";

/**
 * "PDF paylaş". Yaklaşım: PDF sayfa açılınca (ve `version` değişince) arka planda getirilip `File` olarak hazır tutulur;
 * dokunuşta `navigator.share` doğrudan, ağ beklemeden çağrılır. iOS, kullanıcı jestinden sonra ağ beklemiş bir
 * `share` çağrısını reddedebilir; bu yüzden önce-getir, dokununca-paylaş seçildi. Hazır olana dek düğme kapalıdır.
 */
export function ShareReportButton({ eventId, fileName, title, version }: { eventId: string; fileName: string; title?: string; version?: string }) {
  const [phase, setPhase] = useState<Phase>("preparing");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const file = useRef<File | null>(null);

  const prepare = useCallback(
    (signal?: AbortSignal) => {
      setPhase("preparing");
      setMessage(null);
      fetchReportPdfFile(eventId, fileName, signal)
        .then((f) => {
          file.current = f;
          setPhase("ready");
        })
        .catch((error: unknown) => {
          if (signal?.aborted) return;
          if (error instanceof OmsAuthError) {
            window.location.assign(loginUrlFor(window.location.pathname));
            return;
          }
          file.current = null;
          setPhase("failed");
          setMessage("PDF hazırlanamadı. Yeniden deneyin.");
        });
    },
    [eventId, fileName],
  );

  useEffect(() => {
    const controller = new AbortController();
    // Dışarıdaki (ağ) sistemle eşitleme: yeni sürümde PDF yeniden hazırlanır, düğme yeniden "hazırlanıyor" olur.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    prepare(controller.signal);
    return () => controller.abort();
  }, [prepare, version]);

  const onClick = async () => {
    if (phase === "failed") return prepare();
    const current = file.current;
    if (!current) return;
    setBusy(true);
    setMessage(null);
    try {
      await sharePdf(current, title ?? fileName);
    } catch {
      setMessage("PDF paylaşılamadı. Yeniden deneyin.");
    } finally {
      setBusy(false);
    }
  };

  const preparing = phase === "preparing" || busy;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Button type="button" onClick={onClick} disabled={preparing} aria-busy={preparing} className="touch-manipulation select-none">
        {preparing ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Share2 aria-hidden="true" />}
        {phase === "preparing" ? "PDF hazırlanıyor…" : phase === "failed" ? "Yeniden dene" : "PDF paylaş"}
      </Button>
      {message ? (
        <p role="alert" className="text-xs text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
