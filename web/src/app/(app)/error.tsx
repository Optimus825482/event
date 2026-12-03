"use client";

import { ActionButton } from "@/components/ui/actions";
import { STATUS_ICONS } from "@/components/ui/icons";

/** Uygulama kabuğu içindeki hata ekranı: kenar çubuğu ve üst çubuk yerinde kalır. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-red-500/20">
        <STATUS_ICONS.warning className="size-8 text-red-400" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-white">Bu sayfa yüklenemedi</h1>
      <p className="max-w-md text-sm text-slate-400">
        Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse yöneticinize haber verin.
        {error.digest ? ` (Başvuru kodu: ${error.digest})` : null}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <ActionButton action="refresh" variant="default" onClick={() => retry()}>
          Tekrar dene
        </ActionButton>
        <ActionButton action="back" href="/">
          Panele dön
        </ActionButton>
      </div>
    </div>
  );
}
