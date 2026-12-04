import type { ReactNode } from "react";

/**
 * OMS kabuğu. Her genişlikte: üst çubuk + içerik + alt sekme çubuğu (içerik, çubuğun ve güvenli alanın altında
 * kalmasın diye alttan dolgulu). Sol ray kullanıcı isteğiyle kaldırıldı; `rail` yuvası geriye dönük uyum için durur
 * ama çizilmez. Masaüstünde (lg) içerik 12 kolon ızgaradır ve her sayfa kökü tüm kolonlara yayılır; iç yerleşimi
 * sayfa kendi ızgarasıyla kurar. Kökte dokunma vurgusu kapalı, yatay taşma kırpılır.
 */
export function OmsShell({
  topBar,
  tabBar,
  children,
}: {
  topBar: ReactNode;
  tabBar?: ReactNode;
  rail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh overflow-x-clip bg-background text-foreground [-webkit-tap-highlight-color:transparent] ">
      <div className="flex min-h-svh min-w-0 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
        {topBar}
        <main className="mx-auto w-full max-w-screen-2xl flex-1 px-3 py-4 lg:grid lg:grid-cols-12 lg:content-start lg:gap-6 lg:[&>*]:col-span-12 lg:px-8 lg:py-6">
          {children}
        </main>
      </div>
      {tabBar}
    </div>
  );
}
