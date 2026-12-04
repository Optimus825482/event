import type { ReactNode } from "react";

/**
 * OMS kabuğu. Telefon: üst çubuk + içerik + alt sekme çubuğu (içerik, çubuğun ve güvenli alanın altında kalmasın
 * diye alttan dolgulu). Masaüstü (lg): solda dar ray, sağda 12 kolon ızgara; sayfalar kendi `lg:col-span-*`
 * değerini verir. Kökte dokunma vurgusu kapalı, yatay taşma kırpılır.
 */
export function OmsShell({
  topBar,
  tabBar,
  rail,
  children,
}: {
  topBar: ReactNode;
  tabBar?: ReactNode;
  rail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh overflow-x-clip bg-background text-foreground [-webkit-tap-highlight-color:transparent] lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)]">
      {rail}
      <div className="flex min-h-svh min-w-0 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        {topBar}
        <main className="mx-auto w-full max-w-screen-2xl flex-1 px-3 py-4 lg:grid lg:grid-cols-12 lg:content-start lg:gap-6 lg:px-8 lg:py-6">
          {children}
        </main>
      </div>
      {tabBar}
    </div>
  );
}
