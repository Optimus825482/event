"use client";

import { Ban, CheckCircle2, Clock, DoorOpen, UserX, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RESERVATION_STATUSES, type ReservationStatus } from "@/domain/reservation-status";
import { SALE_CATEGORY_LABELS } from "@/domain/seating";
import { RESERVATION_STATUS_LABELS } from "@/features/reservations/labels";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { filterReservations, pageSlice, type MonitorReservation, type MonitorReservations } from "../reservations-model";
import type { ReservationsQuery } from "./use-monitor-reservations";

const nf = new Intl.NumberFormat("tr-TR");
const moment = new Intl.DateTimeFormat("tr-TR", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const formatMoment = (iso: string) => moment.format(new Date(iso));

/** Durum = metin etiketi + şekil (simge); renk yalnızca pekiştirir. */
export const STATUS_ICONS: Record<ReservationStatus, LucideIcon> = {
  pending: Clock,
  confirmed: CheckCircle2,
  checked_in: DoorOpen,
  cancelled: Ban,
  no_show: UserX,
};
const STATUS_TONES: Record<ReservationStatus, string> = {
  pending: "text-amber-300",
  confirmed: "text-emerald-300",
  checked_in: "text-sky-300",
  cancelled: "text-red-300",
  no_show: "text-slate-300",
};

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium", STATUS_TONES[status])}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {RESERVATION_STATUS_LABELS[status]}
    </span>
  );
}

const SECTION = "flex min-w-0 flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-white/10 sm:p-4";

function Loading({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p aria-live="polite" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function ErrorBlock({ query, what }: { query: ReservationsQuery; what: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-6">
      <p role="alert" className="text-center text-sm text-destructive">
        {what} yüklenemedi.
      </p>
      <Button type="button" variant="neutral" className="min-h-11" disabled={query.isFetching} onClick={query.retry}>
        Yeniden dene
      </Button>
    </div>
  );
}

/** Veri varken son yenileme başarısızsa eski veri kalır; kısa uyarı ve "Yeniden dene" gösterilir. */
function StaleNote({ query }: { query: ReservationsQuery }) {
  if (!query.isError || !query.data) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-xs text-destructive">
        Güncellenemedi, son başarılı veri gösteriliyor.
      </p>
      <Button type="button" variant="neutral" className="min-h-11" disabled={query.isFetching} onClick={query.retry}>
        Yeniden dene
      </Button>
    </div>
  );
}

/** "Casino'ya ayrılan masalar": her satır masanın mevcut ayrıntı sayfasını açar. */
export function CasinoTables({ query, onSelect }: { query: ReservationsQuery; onSelect: (tableId: string) => void }) {
  const { data } = query;
  return (
    <section aria-labelledby="salon-casino-title" data-testid="casino-tables" className={SECTION}>
      <h2 id="salon-casino-title" className="text-sm font-medium text-muted-foreground">
        Casino&apos;ya ayrılan masalar
      </h2>
      {!data ? (
        query.isError ? (
          <ErrorBlock query={query} what="Casino masaları" />
        ) : (
          <Loading label="Casino masaları yükleniyor" />
        )
      ) : data.casinoTables.length === 0 ? (
        <p className="text-sm text-muted-foreground">Casino&apos;ya ayrılmış masa yok.</p>
      ) : (
        <>
          <StaleNote query={query} />
          <ul className="flex flex-col gap-2">
            {data.casinoTables.map((t) => (
              <li key={t.tableId}>
                <Button
                  type="button"
                  variant="neutral"
                  data-casino-table={t.tableId}
                  className="h-auto min-h-11 w-full min-w-0 flex-wrap justify-between gap-x-4 gap-y-1 whitespace-normal px-3 py-2 text-left"
                  onClick={() => onSelect(t.tableId)}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{t.tableName}</span>
                    <span className="text-xs font-normal text-slate-200">{SALE_CATEGORY_LABELS[t.category]}</span>
                  </span>
                  <span className="flex shrink-0 gap-4 text-xs font-normal tabular-nums">
                    <span>Kapasite: {nf.format(t.capacity)}</span>
                    <span>Ayrılan: {nf.format(t.reservedGuests)}</span>
                    <span>Gelen: {nf.format(t.checkedInGuests)}</span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function StatusChips({ data, active, onChange }: { data: MonitorReservations; active: ReservationStatus | null; onChange: (s: ReservationStatus | null) => void }) {
  const total = RESERVATION_STATUSES.reduce((n, s) => n + data.summary.byStatus[s].reservations, 0);
  const totalGuests = RESERVATION_STATUSES.reduce((n, s) => n + data.summary.byStatus[s].guests, 0);
  const chip = (key: string, label: string, count: number, guests: number, pressed: boolean, onClick: () => void, Icon?: LucideIcon) => (
    <li key={key}>
      <Button
        type="button"
        variant={pressed ? "default" : "neutral"}
        aria-pressed={pressed}
        data-status-chip={key}
        className="h-auto min-h-11 flex-col items-start gap-0.5 whitespace-normal px-3 py-1.5 text-left"
        onClick={onClick}
      >
        <span className="flex items-center gap-1.5 font-semibold">
          {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
          {label}
        </span>
        <span className="text-xs font-normal tabular-nums">
          {nf.format(count)} rezervasyon · {nf.format(guests)} kişi
        </span>
      </Button>
    </li>
  );
  return (
    <ul aria-label="Durum süzgeci" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {chip("all", "Tümü", total, totalGuests, active === null, () => onChange(null))}
      {RESERVATION_STATUSES.map((s) =>
        chip(s, RESERVATION_STATUS_LABELS[s], data.summary.byStatus[s].reservations, data.summary.byStatus[s].guests, active === s, () => onChange(active === s ? null : s), STATUS_ICONS[s]),
      )}
    </ul>
  );
}

function ReservationTable({ items }: { items: MonitorReservation[] }) {
  return (
    <table data-testid="reservation-list" className="w-full min-w-0 border-separate border-spacing-0 text-sm max-sm:block">
      <thead className="max-sm:sr-only">
        <tr className="text-left text-xs text-muted-foreground">
          <th scope="col" className="px-3 py-2 font-medium">Masa</th>
          <th scope="col" className="px-3 py-2 font-medium">Rezervasyon sahibi</th>
          <th scope="col" className="px-3 py-2 text-right font-medium">Kişi</th>
          <th scope="col" className="px-3 py-2 font-medium">Durum</th>
          <th scope="col" className="px-3 py-2 font-medium">Oluşturuldu</th>
        </tr>
      </thead>
      <tbody className="max-sm:flex max-sm:flex-col max-sm:gap-2">
        {items.map((r) => (
          <tr
            key={r.id}
            data-reservation={r.id}
            className="max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:rounded-lg max-sm:bg-white/5 max-sm:p-3 sm:[&>td]:border-t sm:[&>td]:border-white/10"
          >
            <td className="min-w-0 px-3 py-2 font-semibold [overflow-wrap:anywhere] max-sm:p-0 max-sm:text-base">{r.tableName}</td>
            <td className="min-w-0 px-3 py-2 [overflow-wrap:anywhere] max-sm:p-0 max-sm:text-muted-foreground">{r.holderName ?? <span className="text-muted-foreground">—</span>}</td>
            <td className="px-3 py-2 tabular-nums sm:text-right max-sm:p-0">
              <span className="sm:hidden text-muted-foreground">Kişi: </span>
              {nf.format(r.guestCount)}
            </td>
            <td className="px-3 py-2 max-sm:p-0">
              <StatusBadge status={r.status} />
            </td>
            <td className="px-3 py-2 tabular-nums text-muted-foreground max-sm:p-0 max-sm:text-xs">{formatMoment(r.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "Rezervasyonlar": durum özeti (süzgeç), sonra masa adına göre sıralı liste; 50'şer artarak açılır. */
export function ReservationsSection({ query }: { query: ReservationsQuery }) {
  const { data } = query;
  const [status, setStatus] = useState<ReservationStatus | null>(null);
  const [steps, setSteps] = useState(1);

  let body;
  if (!data) {
    body = query.isError ? <ErrorBlock query={query} what="Rezervasyonlar" /> : <Loading label="Rezervasyonlar yükleniyor" />;
  } else if (data.reservations.length === 0) {
    body = <EmptyState title="Bu etkinlikte rezervasyon yok" />;
  } else {
    const filtered = filterReservations(data.reservations, status);
    const { items, remaining } = pageSlice(filtered, steps);
    body = (
      <>
        <StaleNote query={query} />
        <StatusChips
          data={data}
          active={status}
          onChange={(s) => {
            setStatus(s);
            setSteps(1);
          }}
        />
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu durumda rezervasyon yok.</p>
        ) : (
          <>
            <p aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
              {nf.format(filtered.length)} rezervasyondan {nf.format(items.length)} tanesi gösteriliyor
            </p>
            <ReservationTable items={items} />
            {remaining > 0 ? (
              <Button type="button" variant="neutral" className="min-h-11 self-center" onClick={() => setSteps((n) => n + 1)}>
                Daha fazla göster ({nf.format(Math.min(remaining, 50))})
              </Button>
            ) : null}
          </>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby="salon-reservations-title" data-testid="salon-reservations" className={SECTION}>
      <h2 id="salon-reservations-title" className="text-sm font-medium text-muted-foreground">
        Rezervasyonlar
      </h2>
      {body}
    </section>
  );
}

/** Masa sayfasındaki "Rezervasyonlar" bloğu: yalnızca durum ve kişi sayısı. */
export function TableReservations({ reservations }: { reservations: readonly MonitorReservation[] }) {
  return (
    <section aria-labelledby="table-reservations-title" data-testid="table-reservations" className="flex flex-col gap-2 px-4 pt-3">
      <h3 id="table-reservations-title" className="text-sm font-medium text-muted-foreground">
        Rezervasyonlar
      </h3>
      {reservations.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bu masada rezervasyon yok.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {reservations.map((r) => (
            <li key={r.id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
              <StatusBadge status={r.status} />
              <span className="shrink-0 text-sm tabular-nums">{nf.format(r.guestCount)} kişi</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
