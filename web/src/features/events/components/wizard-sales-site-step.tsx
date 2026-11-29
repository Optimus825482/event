"use client";

import { Button } from "@/components/ui/button";
import type { SiteContentView } from "@/features/sales-site/content-service";
import { SiteContentForm } from "@/features/sales-site/components/site-content-form";
import { SiteImageField } from "@/features/sales-site/components/site-image-field";

type Props = {
  eventId: string;
  canEdit: boolean;
  onNext: () => void;
};

/** Sihirbazın "Bilet Satış Sitesi" adımı: kapak/hero/sanatçı görselleri ve tanıtım bilgileri. */
export function WizardSalesSiteStep({ eventId, canEdit, onNext }: Props) {
  const view: SiteContentView = {
    eventId,
    eventName: "",
    startsAt: "",
    isDemo: false,
    siteState: null,
    saleMode: "seat",
    coverImage: null,
    heroImage: null,
    artist: null,
    summary: null,
    doorsOpenAt: null,
    ageLimit: null,
    sightlineSet: null,
    images: { status: "missing", missing: ["cover", "hero"] },
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-400">
        Bilet satış sitesinde görünecek kapak, hero ve sanatçı görsellerini yükleyin; tanıtım metni ve etkinlik
        bilgilerini girin. Bu adımı atlayıp sonra Satış Sitesi sayfasından da düzenleyebilirsiniz.
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        <SiteImageField eventId={eventId} slot="cover" path={null} canEdit={canEdit} />
        <SiteImageField eventId={eventId} slot="hero" path={null} canEdit={canEdit} />
        <SiteImageField eventId={eventId} slot="artist" path={null} canEdit={canEdit} />
      </div>

      <SiteContentForm view={view} canEdit={canEdit} />

      <div className="flex justify-end">
        <Button onClick={onNext} className="bg-blue-600 text-white hover:bg-blue-700">
          Devam
        </Button>
      </div>
    </div>
  );
}
