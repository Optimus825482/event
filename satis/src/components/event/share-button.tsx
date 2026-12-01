"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Status = "idle" | "copied" | "failed";

const LABELS: Record<Status, string> = {
  idle: "Etkinliği paylaş",
  copied: "Bağlantı kopyalandı",
  failed: "Bağlantı kopyalanamadı",
};
const FEEDBACK_MS = 2400;

/**
 * Etkinlik sayfasını paylaşır: cihazın paylaşım penceresi varsa onu açar, yoksa bağlantıyı kopyalar.
 * Paylaşılan adres her zaman etkinliğin kendi yoludur (`path`); sorgu dizesi ya da sipariş adresi taşımaz.
 */
export function ShareButton({ path, title }: { path: string; title: string }): React.JSX.Element {
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = (next: Status) => {
    setStatus(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), FEEDBACK_MS);
  };

  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // Ziyaretçi pencereyi kapattıysa sessiz kalınır; başka hatada kopyalamaya düşülür.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash("copied");
    } catch {
      flash("failed");
    }
  };

  return (
    <Button variant="ghost" onClick={() => void share()} className="min-h-10 px-4 text-[13px]">
      <span aria-live="polite">{LABELS[status]}</span>
    </Button>
  );
}
