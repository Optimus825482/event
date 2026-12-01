import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Sayfa yükleme göstergesi (iskelet yerine): amblemin çevresinde dönen ince halka ve altında kısa etiket.
 * Hızlı yüklemelerde yanıp sönmesin diye 150 ms gecikmeyle belirir. Halka CSS animasyonudur (sayfa
 * yüklenirken de akıcı kalır); azaltılmış hareket tercihinde durur, etiket görünmeye devam eder.
 */
export function PageLoading({ label = "Yükleniyor…", className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex min-h-[50dvh] animate-in flex-col items-center justify-center gap-5 delay-150 duration-300 fill-mode-both fade-in",
        className,
      )}
    >
      <div className="relative size-16">
        <div aria-hidden className="absolute inset-0 rounded-full border-2 border-white/10" />
        <div
          aria-hidden
          className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-blue-400 border-r-purple-400/70 [animation-duration:0.8s]"
        />
        <span className="absolute inset-2.5 flex items-center justify-center overflow-hidden rounded-full bg-white">
          <Image src="/eventflowpro-mark.png" alt="" width={96} height={96} unoptimized className="size-full object-contain" />
        </span>
      </div>
      <p className="text-sm font-medium tracking-wide text-slate-400">{label}</p>
    </div>
  );
}
