"use client";

import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

/** Uygulama kabuğu içindeki hata ekranı: kenar çubuğu ve üst çubuk yerinde kalır. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-red-500/20">
        <AlertTriangle className="size-8 text-red-400" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-white">Bu sayfa yüklenemedi</h1>
      <p className="max-w-md text-sm text-slate-400">
        Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse yöneticinize haber verin.
        {error.digest ? ` (Başvuru kodu: ${error.digest})` : null}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => retry()} className="bg-blue-600 text-white hover:bg-blue-700">
          <RefreshCw aria-hidden="true" />
          Tekrar dene
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "border-slate-600 text-slate-300 hover:bg-slate-700" })}>
          <Home aria-hidden="true" />
          Panele dön
        </Link>
      </div>
    </div>
  );
}
