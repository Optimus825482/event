import { Download } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";

/** Salon girişine asılacak "Masamı bul" QR'ı; yazdırılabilir/indirilebilir. */
export function EntryQrCard({ qrSrc, url }: { qrSrc: string; url: string }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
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
          <Button asChild variant="outline" size="sm">
            <a href={qrSrc} download="masami-bul-qr.png">
              <Download aria-hidden className="size-4" />
              {"QR'ı indir"}
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
