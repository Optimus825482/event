"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ALLOCATION_LABELS, SALE_CATEGORY_LABELS } from "@/domain/seating";
import type { MonitorReservation } from "../reservations-model";
import type { MonitorTable } from "../snapshot";
import { TableReservations } from "./salon-reservations";

/** Bu kadar aşağı sürüklenince ya da hızlı fırlatılınca kapanır (px, px/ms). */
const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 0.11;
/** Bırakılınca yerine dönüş: sayfanın sheet geçişiyle aynı eğri. */
const SNAP_BACK = "transform 200ms var(--ease-out-quint)";

const nf = new Intl.NumberFormat("tr-TR");

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg bg-white/5 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{nf.format(value)}</dd>
    </div>
  );
}

/**
 * Masa ayrıntısı: alttan açılan tek seviyeli sayfa (içinde ikinci bir sayfa açılmaz). Kapanış: tutamaçtan aşağı
 * sürükleme, arka plana dokunma, Kapat düğmesi ya da Esc. Odak sayfada tutulur ve kapanınca önceki öğeye döner (Radix).
 */
export function TableSheet({
  table,
  onClose,
  reservations,
  reservationsLoading = false,
}: {
  table: MonitorTable | null;
  onClose: () => void;
  reservations?: readonly MonitorReservation[] | undefined;
  reservationsLoading?: boolean;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<{ pointerId: number; startY: number; startTime: number; dy: number } | null>(null);

  const setOffset = (dy: number, transition: string) => {
    const el = contentRef.current;
    if (!el) return;
    el.style.transition = transition;
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Çoklu dokunmada ikinci parmak sürüklemeyi devralmaz.
    if (drag.current) return;
    drag.current = { pointerId: e.pointerId, startY: e.clientY, startTime: e.timeStamp, dy: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const raw = e.clientY - d.startY;
    // Yukarı çekişte sert duvar yerine sürtünme.
    d.dy = raw >= 0 ? raw : -Math.sqrt(-raw);
    setOffset(Math.max(0, d.dy), "none");
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    const elapsed = Math.max(1, e.timeStamp - d.startTime);
    const velocity = d.dy / elapsed;
    if (d.dy >= DISMISS_DISTANCE || (d.dy > 0 && velocity > DISMISS_VELOCITY)) {
      // Kapanış animasyonu sürüklenen konumdan aşağı devam eder.
      onClose();
      return;
    }
    setOffset(0, prefersReducedMotion() ? "none" : SNAP_BACK);
  };

  // Kapanış animasyonu sürerken son masa görünmeye devam eder (içerik boşalıp sıçramaz).
  const [shown, setShown] = useState<MonitorTable | null>(table);
  if (table !== null && table !== shown) setShown(table);
  const free = shown ? Math.max(0, shown.capacity - shown.sold - shown.held - shown.casinoGuests) : 0;

  return (
    <Sheet
      open={table !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        ref={contentRef}
        side="bottom"
        data-testid="table-sheet"
        className="mx-auto max-h-[85svh] w-full max-w-lg gap-0 overflow-y-auto overscroll-contain rounded-t-2xl border-white/10 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
        onOpenAutoFocus={() => {
          // Tetikleyici yok (masa krokide seçilir): kapanınca odağın döneceği öğe açılış anında saklanır.
          const active = document.activeElement;
          returnFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
        }}
        onCloseAutoFocus={(event) => {
          // Bir sonraki açılış sürüklenmiş konumdan başlamasın.
          if (contentRef.current) contentRef.current.style.transform = "";
          const target = returnFocus.current;
          returnFocus.current = null;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        {shown ? (
          <>
            <div
              data-testid="table-sheet-handle"
              className="flex cursor-grab touch-none select-none flex-col gap-2 px-4 pb-3 pt-2 pr-14"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
            >
              <span aria-hidden="true" className="mx-auto mb-1 block h-1.5 w-10 shrink-0 rounded-full bg-white/25" />
              <SheetTitle className="min-w-0 break-words text-lg leading-snug [overflow-wrap:anywhere]">{shown.label}</SheetTitle>
              <SheetDescription className="flex flex-wrap gap-x-3 gap-y-1">
                <span>{SALE_CATEGORY_LABELS[shown.category]}</span>
                <span>{ALLOCATION_LABELS[shown.allocation]}</span>
                {shown.isLoca ? <span>Loca</span> : null}
              </SheetDescription>
            </div>
            <dl className="grid grid-cols-2 gap-2 px-4 sm:grid-cols-3">
              <Stat label="Kapasite" value={shown.capacity} />
              <Stat label="Satılan" value={shown.sold} />
              <Stat label="Tutulan" value={shown.held} />
              <Stat label="Casino misafiri" value={shown.casinoGuests} />
              <Stat label="Giren" value={shown.checkedIn} />
              <Stat label="Boş koltuk" value={free} />
            </dl>
            {reservations ? (
              <TableReservations reservations={reservations.filter((r) => r.tableId === shown.id)} />
            ) : reservationsLoading ? (
              <p role="status" data-testid="table-reservations-loading" className="px-4 pt-3 text-sm text-muted-foreground">
                Rezervasyonlar yükleniyor…
              </p>
            ) : null}
          </>
        ) : (
          <SheetTitle className="sr-only">Masa</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  );
}
