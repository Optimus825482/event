import { ClipboardCheck, FileDown, FileSpreadsheet, Layout, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { DepartmentEventRow } from "@/features/events/department-list";
import { fnbMissingSteps } from "@/features/events/fnb-list";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

const actionClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");
const stepLinkClass =
  "rounded-sm whitespace-nowrap transition-colors duration-200 ease-out-quint hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";
const missingClass =
  "rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300";

/** F&B antetli organizasyon raporu (PDF). Yetki sunucuda `staff:view` ile denetlenir. */
export function fnbReportHref(eventId: string): string {
  return `/api/reports/organization/${eventId}/pdf?departman=fnb`;
}

export type FnbEventAccess = {
  /** F&B gider kalemleri sayfası (F&B yöneticisi/asistanı). */
  canCosts?: boolean;
  /** Salon yerleşimi sayfası (`events:view` + `venues:view`). */
  canLayout: boolean;
  /** Ekip organizasyonu sayfası (`staff:view` + `events:view`). */
  canTeams: boolean;
  /** Excel içe aktarma sayfası (`staff:edit`). */
  canImport: boolean;
  /** Antetli PDF (`staff:view`). */
  canReport: boolean;
  /** Aktörün değerlendirme yapabildiği etkinlikler; diğerlerinde "Değerlendir" gösterilmez. */
  reviewableEventIds: ReadonlySet<string>;
};

/**
 * F&B etkinlik satırı (pano ve etkinlik listesi): ad, tarih, aşama, masa/ekip sayısı, eksik adım
 * vurgusu ve akış kısayolları. `showSteps` ekip organizasyonunun adım bağlantılarını ekler.
 */
export function FnbEventRow({
  event,
  access,
  showSteps = false,
}: {
  event: DepartmentEventRow;
  access: FnbEventAccess;
  showSteps?: boolean;
}) {
  const missing = fnbMissingSteps(event);
  const teamHref = `/events/${event.id}/team-organization`;
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-800/50 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="min-w-0 truncate font-medium text-white" title={event.name}>{event.name}</h3>
          <StageBadge stage={event.planningStage} status={event.status} />
        </div>
        <p className="text-sm text-slate-400">{dateFormat.format(event.startsAt)}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          {missing.includes("layout") ? (
            <span className={missingClass}>Yerleşim yok</span>
          ) : (
            <span>{event.tableCount} masa</span>
          )}
          {missing.includes("team") ? (
            <span className={missingClass}>Ekip yok</span>
          ) : (
            <span>{event.teamCount} ekip</span>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 lg:items-end">
        <div className="flex flex-wrap gap-2 lg:justify-end">
          {access.canLayout ? (
            <Link href={`/events/${event.id}/venue`} className={actionClass}>
              <Layout aria-hidden className="size-4" />
              Salon yerleşimi
            </Link>
          ) : null}
          {access.canTeams ? (
            <Link href={teamHref} className={actionClass}>
              <Users aria-hidden className="size-4" />
              Ekip organizasyonu
            </Link>
          ) : null}
          {access.canCosts ? (
            <Link href={`/fnb/events/${event.id}/costs`} className={actionClass}>
              <Wallet aria-hidden className="size-4" />
              Giderler
            </Link>
          ) : null}
          {access.canImport ? (
            <Link href={`/import/assignments/${event.id}`} className={actionClass}>
              <FileSpreadsheet aria-hidden className="size-4" />
              Excel içe aktar
            </Link>
          ) : null}
          {access.reviewableEventIds.has(event.id) ? (
            <Link href={REVIEW_ROUTES.reviewBoard(event.id)} className={actionClass}>
              <ClipboardCheck aria-hidden className="size-4" />
              Değerlendir
            </Link>
          ) : null}
          {access.canReport ? (
            <a href={fnbReportHref(event.id)} className={actionClass}>
              <FileDown aria-hidden className="size-4" />
              Rapor indir
            </a>
          ) : null}
        </div>
        {showSteps && access.canTeams ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <Link href={`${teamHref}?adim=ekipler`} className={stepLinkClass}>
              Hizmet hiyerarşisi
            </Link>
            <Link href={`${teamHref}?adim=atamalar`} className={stepLinkClass}>
              Servis noktaları
            </Link>
            <Link href={`${teamHref}?adim=localar`} className={stepLinkClass}>
              Localar
            </Link>
          </div>
        ) : null}
      </div>
    </li>
  );
}
