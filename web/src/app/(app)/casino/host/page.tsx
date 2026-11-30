import { CalendarDays, ScanLine, Search, UserCheck, UserX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import { HOST_RESULT_LIMIT, listHostEvents, searchHostGuests, type HostGuestRow } from "@/features/casino/host";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";
import { SeatGuestButton, SeatedBadge } from "@/features/reservations/components/seat-guest-button";
import { ReservationStatusBadge } from "@/features/reservations/components/status-badge";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Karşılama | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const eventDateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIME_ZONE,
});
const timeFormat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

/** Arama girdisi için üst sınır; daha uzun sorgu kırpılır. */
const MAX_QUERY_LENGTH = 80;

function hostHref(eventId: string, q?: string): string {
  const params = new URLSearchParams({ etkinlik: eventId });
  if (q) params.set("q", q);
  return `/casino/host?${params.toString()}`;
}

/** Satırın o anki işlemi: yalnızca giriş yapmış ve masasına ulaştırılmamış misafir masaya ulaştırılabilir. */
function hint(row: HostGuestRow): string | null {
  if (row.seatedAt) return null;
  if (row.status === "pending" || row.status === "confirmed") return "Henüz giriş yapmadı";
  if (row.status === "no_show") return "Gelmedi olarak işaretli";
  if (row.status === "cancelled") return "Rezervasyon iptal edilmiş";
  return null;
}

/**
 * Karşılama (Casino host): kapıda misafiri ad, telefon ya da rezervasyon koduyla bulur, masasını
 * gösterir ve masasına ulaştırır. Sorgu boşken karşılanmayı bekleyenler listelenir.
 */
export default async function CasinoHostPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  authorize(actor, "reservations", "view");
  const sp = await searchParams;
  const q = first(sp.q)?.trim().slice(0, MAX_QUERY_LENGTH) || undefined;

  const events = await listHostEvents(db, actor);
  // Varsayılan: bugünün / en yakın etkinlik. Listede olmayan kimlik yok sayılır.
  const event = events.find((item) => item.id === first(sp.etkinlik)) ?? events[0];

  if (!event) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title="Karşılama"
          description="Misafiri bulun, masasını görün, masasına ulaştırın."
          icon={<ScanLine className="size-8 text-purple-400" />}
        />
        <EmptyState
          icon={<CalendarDays aria-hidden />}
          title="Karşılanacak etkinlik yok"
          description="Bugün ya da ileri tarihli bir etkinlik olduğunda karşılama ekranı burada açılır."
          action={
            <Link href="/reservations" className={buttonVariants({ variant: "outline", className: "h-11" })}>
              Rezervasyonlara git
            </Link>
          }
        />
      </div>
    );
  }

  const result = await searchHostGuests(db, actor, { eventId: event.id, q });
  const canSeat = can(actor, "reservations", "edit");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AutoRefresh eventId={event.id} />
      <PageHeader
        className="mb-0"
        title="Karşılama"
        description={`${event.name} · ${eventDateFormat.format(event.startsAt)}`}
        icon={<ScanLine className="size-8 text-purple-400" />}
      />

      {events.length > 1 ? (
        <nav aria-label="Etkinlik seçimi" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
          {events.map((item) => {
            const active = item.id === event.id;
            return (
              <Link
                key={item.id}
                href={hostHref(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 max-w-56 shrink-0 flex-col justify-center rounded-lg border px-3 py-1.5 text-left transition-colors duration-200 ease-out-quint focus-visible:ring-2 focus-visible:ring-purple-400/60 focus-visible:outline-none",
                  active
                    ? "border-purple-400/60 bg-purple-500/20 text-white"
                    : "border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-500",
                )}
              >
                <span className="truncate text-sm font-medium" title={item.name}>{item.name}</span>
                <span className="text-xs text-slate-400">{eventDateFormat.format(item.startsAt)}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      <form action="/casino/host" method="get" role="search" className="flex gap-2">
        <input type="hidden" name="etkinlik" value={event.id} />
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" />
          <input
            // Kapıda ekran açılır açılmaz yazılabilsin; sonuç geldikten sonra da bir sonraki misafir için hazır.
            autoFocus
            type="search"
            name="q"
            defaultValue={q ?? ""}
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="Ad, telefon ya da kod"
            aria-label="Misafir ara: ad, telefon ya da rezervasyon kodu"
            className="h-14 w-full rounded-xl border border-slate-700 bg-slate-800/60 pr-4 pl-12 text-lg text-white placeholder:text-slate-500 focus:border-purple-500/60 focus:ring-2 focus:ring-purple-500/30 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className={buttonVariants({ className: "h-14 bg-purple-600 px-6 text-base text-white hover:bg-purple-500" })}
        >
          Ara
        </button>
      </form>

      <section aria-labelledby="host-results" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="host-results" className="text-sm font-semibold tracking-wide text-slate-200 uppercase">
            {result.mode === "search" ? `"${q}" için sonuçlar` : "Karşılanmayı bekleyenler"}
            <span className="ml-2 font-normal text-slate-400 tabular-nums">
              {result.truncated ? `${result.rows.length}+` : result.rows.length}
            </span>
          </h2>
          {q ? (
            <Link href={hostHref(event.id)} className={buttonVariants({ variant: "ghost", size: "sm", className: "min-h-11" })}>
              Aramayı temizle
            </Link>
          ) : null}
        </div>

        {result.rows.length === 0 ? (
          result.mode === "search" ? (
            <EmptyState
              icon={<UserX aria-hidden />}
              title="Eşleşen rezervasyon bulunamadı"
              description={`Bu etkinlikte "${q}" ile eşleşen misafir yok. Adı, telefonun son hanelerini ya da rezervasyon kodunu (R ile başlar) deneyin; etkinlik seçimini kontrol edin.`}
            />
          ) : (
            <EmptyState
              icon={<UserCheck aria-hidden />}
              title="Bekleyen misafir yok"
              description="Giriş yapan misafirler masasına ulaştırılana kadar burada listelenir. Bir misafiri bulmak için yukarıdan arayın."
            />
          )
        ) : (
          <ul className="space-y-2">
            {result.rows.map((row) => {
              const name = row.guestName ?? "Misafir";
              const seatable = row.status === "checked_in" && !row.seatedAt;
              const note = hint(row);
              return (
                <li
                  key={row.reservationId}
                  className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-3 sm:p-4"
                >
                  <div className="flex min-w-0 flex-1 basis-64 items-center gap-3 sm:gap-4">
                    <div
                      className={cn(
                        "flex min-h-16 w-24 shrink-0 flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center ring-1",
                        seatable ? "bg-purple-500/20 ring-purple-400/40" : "bg-slate-800/70 ring-slate-600/50",
                      )}
                    >
                      <span className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">Masa</span>
                      <span className="max-w-full text-2xl leading-tight font-bold break-words text-white tabular-nums">
                        {row.tableLabel}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-lg leading-snug font-semibold break-words text-white">{name}</p>
                      <p className="text-sm text-slate-400">
                        <span className="tabular-nums">{row.guestCount}</span> kişi ·{" "}
                        <span className="font-mono tracking-wide text-slate-300">{row.bookingCode}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.seatedAt ? <SeatedBadge seatedAt={row.seatedAt} /> : <ReservationStatusBadge status={row.status} />}
                        {row.checkedInAt ? (
                          <span className="text-xs text-slate-400 tabular-nums">Giriş {timeFormat.format(new Date(row.checkedInAt))}</span>
                        ) : null}
                        {note ? <span className="text-xs text-slate-500">{note}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {seatable && canSeat ? (
                      <SeatGuestButton
                        eventId={event.id}
                        reservationId={row.reservationId}
                        ariaLabel={`${name} masaya ulaştır`}
                        className="h-11 border-purple-400/50 bg-purple-600 px-5 text-white hover:bg-purple-500 hover:text-white dark:bg-purple-600 dark:hover:bg-purple-500"
                      />
                    ) : null}
                    <Link
                      href={`/reservations/${event.id}/${row.reservationId}`}
                      aria-label={`${name} rezervasyon detayı`}
                      className={buttonVariants({ variant: "outline", className: "h-11 border-slate-600 bg-transparent" })}
                    >
                      Detay
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {result.truncated ? (
          <p role="status" className="text-sm text-slate-400">
            İlk {HOST_RESULT_LIMIT} kayıt gösteriliyor. {result.mode === "search" ? "Aramayı daraltın." : "Belirli bir misafir için arayın."}
          </p>
        ) : null}
      </section>
    </div>
  );
}
