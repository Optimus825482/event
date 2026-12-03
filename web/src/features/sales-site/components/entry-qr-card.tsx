import Image from "next/image";
import { ActionButton } from "@/components/ui/actions";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/** Salon girişine asılacak "Masamı bul" QR'ı; yazdırılabilir/indirilebilir. */
export function EntryQrCard({ qrSrc, url }: { qrSrc: string; url: string }) {
  return (
    <section className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
      <h2 className="text-sm font-medium text-muted-foreground">{"Giriş QR'ı"}</h2>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Image
          src={qrSrc}
          alt="Masamı bul giriş QR kodu"
          width={160}
          height={160}
          unoptimized
          className="rounded-md border bg-white p-2"
        />
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {"Misafirler salon girişindeki bu QR'ı okutup PNR/rezervasyon kodu + soyad ile masalarını bulur."}
          </p>
          <p className="select-all break-all font-mono text-xs text-muted-foreground">{url}</p>
          <ActionButton action="download" size="sm" asChild label="QR'ı indir">
            <a href={qrSrc} download="masami-bul-qr.png" />
          </ActionButton>
        </div>
      </div>
    </section>
  );
}
