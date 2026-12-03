"use client";

import { Loader2 } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { ActionIcon, actionLinkClass } from "@/components/ui/actions";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

type DownloadLinkProps = {
  href: string;
  label: string;
  /** Sunucu dosya adı göndermezse kullanılacak ad. */
  fallbackFileName: string;
};

const ERROR_MESSAGES: Record<number, string> = {
  401: "Bu dosyayı indirmek için giriş yapmalısınız.",
  403: "Bu dosyayı indirme yetkiniz yok.",
  404: "İndirilecek dosya bulunamadı.",
};

function fileNameFrom(header: string | null, fallback: string): string {
  const match = header ? /filename="?([^";]+)"?/i.exec(header) : null;
  return match?.[1] ?? fallback;
}

/** Arşiv dosyasını fetch ile indirir; hata durumunda toast gösterip sayfada kalır. */
export function DownloadLink({ href, label, fallbackFileName }: DownloadLinkProps) {
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function download(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch(href, { credentials: "same-origin" });
      if (!response.ok) {
        toast.error(ERROR_MESSAGES[response.status] ?? "İndirme başarısız oldu.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileNameFrom(response.headers.get("Content-Disposition"), fallbackFileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Ağ hatası nedeniyle dosya indirilemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <a
      href={href}
      onClick={download}
      aria-busy={pending}
      aria-disabled={pending}
      className={cn(
        actionLinkClass("download"),
        pending && "pointer-events-none opacity-60",
      )}
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <ActionIcon action="download" />}
      {pending ? "İndiriliyor…" : label}
    </a>
  );
}
