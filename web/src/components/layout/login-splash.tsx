"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { SPLASH_COOKIE } from "./splash-cookie";

const TOTAL_MS = 3000;
const FADE_MS = 500;

type Phase = "shown" | "leaving" | "done";

function clearSplashCookie() {
  document.cookie = `${SPLASH_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/**
 * Girişten sonra bir kez görünen açılış ekranı: logo, ürün adı ve girilen departman; 3 sn içinde belirir ve
 * kaybolur, ardından panel açılır. Tıklama ya da herhangi bir tuş ekranı hemen geçer. Giriş `opacity` + küçük
 * bir kayma, çıkış yalnızca `opacity`; azaltılmış hareket tercihinde giriş animasyonsuzdur (globals.css).
 */
export function LoginSplash({ department, logoSrc, brand }: { department: string; logoSrc: string | null; brand: string }) {
  const [phase, setPhase] = useState<Phase>("shown");

  useEffect(() => {
    const finish = () => {
      clearSplashCookie();
      setPhase("done");
    };
    const leave = window.setTimeout(() => setPhase((p) => (p === "done" ? p : "leaving")), TOTAL_MS - FADE_MS);
    const done = window.setTimeout(finish, TOTAL_MS);
    window.addEventListener("keydown", finish);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(done);
      window.removeEventListener("keydown", finish);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-label={`EventFlow PRO, ${department} paneli açılıyor`}
      onClick={() => {
        clearSplashCookie();
        setPhase("done");
      }}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={cn(
        "fixed inset-0 z-[200] flex items-center justify-center bg-slate-950 px-6 transition-opacity ease-out-quint",
        phase === "leaving" ? "opacity-0" : "opacity-100",
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_40%,rgba(96,165,250,0.12),transparent_70%)]"
      />
      <div
        // Giriş CSS animasyonudur: sunucudan gelen HTML'de, JS yüklenmeden de oynar.
        className="relative flex animate-in flex-col items-center text-center duration-700 ease-out-quint fill-mode-both fade-in slide-in-from-bottom-2"
      >
        {logoSrc ? (
          // Yüklenen firma logosunun boyutu bilinmez; bu yüzden düz <img>.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoSrc} alt={brand} className="max-h-24 w-auto max-w-[16rem] object-contain" />
        ) : (
          <p className="font-[family-name:var(--font-cinzel)] text-3xl font-semibold tracking-[0.2em] text-amber-200 sm:text-4xl">
            {brand}
          </p>
        )}
        <div aria-hidden className="my-6 h-px w-40 bg-linear-to-r from-transparent via-white/25 to-transparent" />
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center overflow-hidden rounded-lg bg-white">
            <Image src="/eventflowpro-mark.png" alt="" width={72} height={72} unoptimized className="size-full object-contain" />
          </span>
          <p className="bg-linear-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-2xl font-bold text-transparent">
            EventFlow PRO
          </p>
        </div>
        <p className="mt-2 text-xs font-medium tracking-[0.3em] text-slate-400 uppercase">Etkinlik Operasyon Sistemi</p>
        <p className="mt-8 rounded-full border border-white/10 bg-white/5 px-5 py-1.5 text-sm font-medium tracking-wide text-white">
          {department}
        </p>
      </div>
    </div>
  );
}
