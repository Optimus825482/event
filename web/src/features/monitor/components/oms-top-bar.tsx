"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/components/layout/use-sign-out";

/**
 * Üst çubuk: geri (varsa), başlık/altbaşlık, durum rozeti ve çıkış. Çentik/Dynamic Island altına girmemek için
 * üst güvenli alan kadar dolgu alır (`viewport-fit=cover` kök yerleşimde açıktır). Düğmeler dolu yüzeydir.
 */
export function OmsTopBar({
  title,
  subtitle,
  backHref,
  status,
}: {
  title: string;
  subtitle?: string;
  backHref: string | null;
  status?: ReactNode;
}) {
  const { pending, signOut } = useSignOut();
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-background pt-[env(safe-area-inset-top)]">
      <div className="flex min-h-14 items-center gap-2 px-3 lg:px-8">
        {backHref !== null && (
          <Button asChild variant="subtle" size="sm">
            <Link href={backHref}>Geri</Link>
          </Button>
        )}
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate text-base font-semibold leading-tight text-white">{title}</h1>
          {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        {status}
        <Button variant="neutral" size="sm" onClick={() => void signOut()} disabled={pending}>
          Çıkış
        </Button>
      </div>
    </header>
  );
}
