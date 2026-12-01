"use client"; // Hata sınırları istemci bileşeni olmak zorundadır.

import { RouteState } from "@/components/route-state";
import { Button, ButtonLink } from "@/components/ui/button";
import { SITE_NAME } from "@/content/site";

/** Sunucu hatalarında `digest`, destek ekibinin kaydı bulabilmesi için gösterilir; hata iletisi gösterilmez. */
function digestOf(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("digest" in error)) return null;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && /^[\w-]{1,64}$/.test(digest) ? digest : null;
}

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);
  return (
    <RouteState
      eyebrow={SITE_NAME}
      title="Bir sorun oluştu"
      actions={
        <>
          <Button variant="gold" onClick={() => retry()}>
            Yeniden dene
          </Button>
          <ButtonLink href="/" variant="glass">
            Ana sayfa
          </ButtonLink>
        </>
      }
      note={digest ? `Hata kodu: ${digest}` : undefined}
    >
      Sayfa şu anda yüklenemedi. Yeniden deneyebilir ya da ana sayfaya dönebilirsiniz.
    </RouteState>
  );
}
