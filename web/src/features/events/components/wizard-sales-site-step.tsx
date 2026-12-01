"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import type { SaleMode } from "@/domain/seating";
import { removeSiteImageAction, uploadSiteImageAction } from "@/features/sales-site/actions";
import { SiteContentForm } from "@/features/sales-site/components/site-content-form";
import type { SiteContentView } from "@/features/sales-site/content-service";
import { IMAGE_SLOT_LABELS, isHeroVideoPath, type ImageSlot } from "@/features/sales-site/image-status";

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
/** Yalnızca hero alanı video kabul eder; sunucu videoyu sıkıştırır. */
const HERO_ACCEPT = `${IMAGE_ACCEPT},video/webm,video/mp4,video/quicktime`;
/** Sunucudaki `MAX_VIDEO_INPUT_BYTES` ile aynı; büyük dosya hiç gönderilmeden reddedilir. */
const MAX_VIDEO_INPUT_BYTES = 50 * 1024 * 1024;

type Props = {
  eventId: string;
  canEdit: boolean;
  saleMode: SaleMode;
  onNext: () => void;
};

/**
 * Sihirbaz görsel alanı: yükleme sonucu dönen yolu yerel state'te tutar, böylece kart "Görsel yok"ta kalmaz.
 * (`SiteImageField` yükleme sonucunu geri bildiren bir `onUploaded`/`onChange` sunmadığı için burada kullanılmaz.)
 */
function WizardImageField({ eventId, slot, canEdit }: { eventId: string; slot: ImageSlot; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [path, setPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, startTransition] = useTransition();

  const label = `${IMAGE_SLOT_LABELS[slot]} görseli`;
  const inputId = `wizard-site-image-${slot}`;
  const acceptsVideo = slot === "hero";
  const previewIsVideo = acceptsVideo && isHeroVideoPath(path);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !canEdit) return;
    setError(null);
    if (acceptsVideo && file.type.startsWith("video/") && file.size > MAX_VIDEO_INPUT_BYTES) {
      input.value = "";
      const message = "Video boyutu en fazla 50 MB olabilir";
      setError(message);
      toast.error(message);
      return;
    }
    const data = new FormData();
    data.set("eventId", eventId);
    data.set("slot", slot);
    data.set("file", file);
    startTransition(async () => {
      const result = await uploadSiteImageAction(data);
      input.value = "";
      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      setPath(result.data.path);
      toast.success(`${label} güncellendi`);
      router.refresh();
    });
  }

  function onRemove() {
    if (!canEdit) return;
    setError(null);
    startTransition(async () => {
      const result = await removeSiteImageAction({ eventId, slot });
      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        return;
      }
      setPath(null);
      toast.success(`${label} kaldırıldı`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2 rounded-lg border bg-card p-4">
      <p className="text-sm font-medium">{label}</p>
      {path && previewIsVideo ? (
        <video
          src={`/api/uploads/${path}`}
          aria-label={label}
          className="h-32 w-full rounded border object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
        />
      ) : path ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/uploads/${path}`} alt={label} className="h-32 w-full rounded border object-cover" />
      ) : (
        <p className="text-sm text-muted-foreground">Görsel yok</p>
      )}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={inputId} className="sr-only">
            {label} yükle
          </Label>
          <Input
            id={inputId}
            type="file"
            accept={acceptsVideo ? HERO_ACCEPT : IMAGE_ACCEPT}
            aria-label={`${label} yükle`}
            onChange={onFileChange}
            disabled={pending}
          />
          {path ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmRemove(true)} disabled={pending}>
              Kaldır
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        variant="destructive"
        title="Görsel kaldırılsın mı?"
        description={`${label} kalıcı olarak kaldırılacak. Bu işlem geri alınamaz.`}
        confirmText="Kaldır"
        cancelText="Vazgeç"
        loading={pending}
        onConfirm={() => {
          setConfirmRemove(false);
          onRemove();
        }}
      />
    </div>
  );
}

/** Sihirbazın "Bilet Satış Sitesi" adımı: kapak/hero/sanatçı görselleri ve tanıtım bilgileri. */
export function WizardSalesSiteStep({ eventId, canEdit, saleMode, onNext }: Props) {
  const view: SiteContentView = {
    eventId,
    eventName: "",
    startsAt: "",
    isDemo: false,
    siteState: null,
    saleMode,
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
        <WizardImageField eventId={eventId} slot="cover" canEdit={canEdit} />
        <WizardImageField eventId={eventId} slot="hero" canEdit={canEdit} />
        <WizardImageField eventId={eventId} slot="artist" canEdit={canEdit} />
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
