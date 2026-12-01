"use client";

import { Button, buttonClass } from "@/components/ui/button";

/**
 * Bilet sayfası eylemleri: takvim dosyası (.ics, kendi sunucumuzda üretilir) ve yazdırma. Tarayıcının
 * yazdırma penceresinde "PDF olarak kaydet" seçilebilir; baskıda bu düğmeler görünmez.
 */
export function TicketActions({ calendarHref }: { calendarHref: string }): React.JSX.Element {
  return (
    <div data-hm="ticket-actions" className="no-print flex flex-wrap gap-3">
      <a href={calendarHref} download className={buttonClass("glass")}>
        Takvime ekle
      </a>
      <Button variant="glass" onClick={() => window.print()}>
        Yazdır / PDF olarak kaydet
      </Button>
    </div>
  );
}
