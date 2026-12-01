import type { Metadata } from "next";
import { RouteState } from "@/components/route-state";
import { ButtonLink } from "@/components/ui/button";
import { SITE_NAME } from "@/content/site";

export const metadata: Metadata = { title: "Sayfa bulunamadı", robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <RouteState
      eyebrow={SITE_NAME}
      title="Sayfa bulunamadı"
      actions={
        <>
          <ButtonLink href="/etkinlikler" variant="gold">
            Yaklaşan etkinlikler
          </ButtonLink>
          <ButtonLink href="/" variant="glass">
            Ana sayfa
          </ButtonLink>
          <ButtonLink href="/biletimi-bul" variant="glass">
            Biletim (PNR)
          </ButtonLink>
        </>
      }
    >
      Aradığınız sayfa taşınmış ya da kaldırılmış olabilir. Adresi kontrol edebilir ya da aşağıdaki bağlantılardan
      devam edebilirsiniz.
    </RouteState>
  );
}
