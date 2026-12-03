import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ENTITY_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_INSET, SURFACE_INTERACTIVE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { countdownParts } from "../board";

/** Sanatçı satırı: yalnızca sanatçı adı doluysa gösterilir. `href` verilirse ad sanatçı sayfasına bağlanır. */
export function ArtistLine({ artistName, href }: { artistName: string | null | undefined; href?: string }) {
  if (!artistName) return null;
  return (
    <p className="text-sm text-slate-300">
      Sanatçı:{" "}
      {href ? (
        <Link href={href} className="rounded-sm font-medium text-blue-300 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
          {artistName}
        </Link>
      ) : (
        artistName
      )}
    </p>
  );
}

/** Geri sayım şeridi: kalan gün/saat/dakika; başlamış etkinlik için kısa bir durum cümlesi. */
export function CountdownBanner({ startsAt, endsAt, closed, now }: { startsAt: Date; endsAt: Date | null; closed: boolean; now: Date }) {
  const parts = countdownParts(startsAt, now);
  const running = !parts && !closed && (!endsAt || endsAt.getTime() > now.getTime());
  const tone = parts
    ? "border-blue-500/30 from-blue-600/20 to-purple-600/20"
    : running
      ? "border-green-500/30 from-green-600/20 to-emerald-600/20"
      : null;
  return (
    <section aria-label="Geri sayım" className={cn(tone ? cn("rounded-xl border bg-gradient-to-r p-5", tone) : cn(SURFACE, "p-5"))}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ENTITY_ICONS.time className={cn("h-8 w-8", parts ? "text-blue-400" : running ? "text-green-400" : "text-slate-500")} aria-hidden />
          <p className="text-lg font-semibold text-white">
            {parts ? "Etkinliğe kalan süre" : running ? "Etkinlik şu anda devam ediyor" : "Etkinlik tarihi geçti"}
          </p>
        </div>
        {parts ? (
          <dl className="flex gap-3">
            {(
              [
                ["Gün", parts.days],
                ["Saat", parts.hours],
                ["Dakika", parts.minutes],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className={cn(SURFACE_INSET, "min-w-16 px-3 py-2 text-center")}>
                <dd className="text-2xl font-bold text-white">{value}</dd>
                <dt className="text-xs text-slate-400">{label}</dt>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </section>
  );
}

function SummaryCard({
  href,
  icon,
  title,
  value,
  ready,
  readyLabel,
  pendingLabel,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  value: string;
  ready: boolean | null;
  readyLabel?: string;
  pendingLabel?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "group block")}
    >
      <div className="flex items-center justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400">{icon}</span>
        {ready === null ? null : ready ? (
          <Badge variant="success">
            <STATUS_ICONS.success aria-hidden />
            {readyLabel ?? "Hazır"}
          </Badge>
        ) : (
          <Badge variant="warning">
            <STATUS_ICONS.warning aria-hidden />
            {pendingLabel ?? "Eksik"}
          </Badge>
        )}
      </div>
      <p className="mt-3 font-medium text-white group-hover:text-blue-300">{title}</p>
      <p className="text-sm text-slate-400">{value}</p>
    </Link>
  );
}

type SummaryProps = {
  eventId: string;
  tableCount: number;
  assignmentCount: number;
  reservationCount: number;
};

/** Organizasyon alanı ve rezervasyon özet kartları (ilgili alt sayfalara bağlanır) */
export function EventSummaryCards({ eventId, tableCount, assignmentCount, reservationCount }: SummaryProps) {
  return (
    <section aria-label="Etkinlik bölümleri">
      <div className="grid gap-4 sm:grid-cols-2">
        <SummaryCard
          href={`/events/${eventId}/organization`}
          icon={<ENTITY_ICONS.organizationArea className="h-5 w-5" aria-hidden />}
          title="Organizasyon Alanı"
          value="Salon düzeni ve ekip organizasyonu"
          ready={tableCount > 0 && assignmentCount > 0}
          readyLabel="Hazır"
          pendingLabel="Eksik"
        />
        <SummaryCard
          href={`/reservations/${eventId}`}
          icon={<ENTITY_ICONS.reservation className="h-5 w-5" aria-hidden />}
          title="Rezervasyonlar"
          value={`${reservationCount} rezervasyon`}
          ready={null}
        />
      </div>
    </section>
  );
}
