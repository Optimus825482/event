"use client";

import { ActionButton } from "@/components/ui/actions";
import { STATUS_ICONS } from "@/components/ui/icons";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <div className="flex size-20 items-center justify-center rounded-full bg-red-500/20">
        <STATUS_ICONS.warning className="size-10 text-red-400" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold text-white">Bir şeyler ters gitti</h1>
      <p className="max-w-md text-sm text-slate-400">
        Beklenmeyen bir hata oluştu.
        {error.digest ? ` (Başvuru kodu: ${error.digest})` : null}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <ActionButton action="refresh" variant="default" onClick={() => retry()}>
          Tekrar dene
        </ActionButton>
        <ActionButton action="back" href="/">
          Ana sayfa
        </ActionButton>
      </div>
    </main>
  );
}
