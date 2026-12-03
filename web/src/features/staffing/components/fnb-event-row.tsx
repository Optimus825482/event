import Link from "next/link";
import type { ReactNode } from "react";
import { ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  DataTableActions,
  DataTableActionsHead,
  DataTableBody,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import type { DepartmentEventRow } from "@/features/events/department-list";
import { fnbMissingSteps } from "@/features/events/fnb-list";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { REVIEW_ROUTES } from "@/features/reviews/routes";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});

const stepLinkClass =
  "rounded-sm whitespace-nowrap transition-colors duration-200 ease-out-quint hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400";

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

/** Rapor (PDF) satır eylemi: düz `<a>` (Next bağlantısı değil, uç nokta dosya döner). */
export function FnbReportButton({ eventName, eventId }: { eventName: string; eventId: string }) {
  return (
    <ActionIconButton action="download" label={`${eventName} raporunu indir`} asChild>
      <a href={fnbReportHref(eventId)} />
    </ActionIconButton>
  );
}

function Readiness({ ok, count, unit, missing }: { ok: boolean; count: number; unit: string; missing: string }) {
  return ok ? (
    <span className="whitespace-nowrap">
      {count} {unit}
    </span>
  ) : (
    <Badge variant="warning">{missing}</Badge>
  );
}

/**
 * F&B etkinlik tablosu (pano ve etkinlik listesi): ad, tarih, aşama, masa/ekip sayısı (eksik adım vurgusu) ve satır
 * eylemleri (yerleşim, ekip, gider, içe aktarma, değerlendirme, rapor). `showSteps` ekip organizasyonunun adım
 * bağlantılarını sütun olarak ekler.
 */
export function FnbEventsTable({
  events,
  access,
  label,
  title,
  icon,
  showSteps = false,
  toolbarExtra,
  footer,
}: {
  events: readonly DepartmentEventRow[];
  access: FnbEventAccess;
  /** Erişilebilir tablo adı. */
  label: string;
  /** Araç çubuğu başlığı; verilmezse araç çubuğu çizilmez (sayfada ayrı bölüm başlığı varsa). */
  title?: ReactNode;
  icon?: ReactNode;
  showSteps?: boolean;
  /** Araç çubuğunun sağı (ör. "Tümü" bağlantısı). */
  toolbarExtra?: ReactNode;
  footer?: ReactNode;
}) {
  const stepColumn = showSteps && access.canTeams;
  const colSpan = stepColumn ? 6 : 5;
  return (
    <DataTable
      label={label}
      minWidth={stepColumn ? 980 : 760}
      stickyFirst
      footer={footer}
      toolbar={
        title ? (
          <DataTableToolbar title={title} icon={icon ?? <ENTITY_ICONS.event />} count={events.length}>
            {toolbarExtra}
          </DataTableToolbar>
        ) : undefined
      }
    >
      <DataTableHeader>
        <DataTableRow>
          <DataTableHead>Etkinlik</DataTableHead>
          <DataTableHead>Tarih</DataTableHead>
          <DataTableHead>Aşama</DataTableHead>
          <DataTableHead>Hazırlık</DataTableHead>
          {stepColumn ? <DataTableHead>Ekip adımları</DataTableHead> : null}
          <DataTableActionsHead />
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {events.length === 0 ? <DataTableEmpty colSpan={colSpan} title="Etkinlik yok" /> : null}
        {events.map((event) => {
          const missing = fnbMissingSteps(event);
          const teamHref = `/events/${event.id}/team-organization`;
          return (
            <DataTableRow key={event.id}>
              <DataTableCell primary className="max-w-64">
                <span className="block truncate" title={event.name}>
                  {event.name}
                </span>
              </DataTableCell>
              <DataTableCell muted className="whitespace-nowrap">
                {dateFormat.format(event.startsAt)}
              </DataTableCell>
              <DataTableCell>
                <StageBadge stage={event.planningStage} status={event.status} />
              </DataTableCell>
              <DataTableCell muted>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Readiness ok={!missing.includes("layout")} count={event.tableCount} unit="masa" missing="Yerleşim yok" />
                  <Readiness ok={!missing.includes("team")} count={event.teamCount} unit="ekip" missing="Ekip yok" />
                </div>
              </DataTableCell>
              {stepColumn ? (
                <DataTableCell muted>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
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
                </DataTableCell>
              ) : null}
              <DataTableActions>
                {access.canLayout ? (
                  <ActionIconButton action="open" variant="accent" icon={<ENTITY_ICONS.venue />} label={`${event.name} salon yerleşimi`} href={`/events/${event.id}/venue`} />
                ) : null}
                {access.canTeams ? (
                  <ActionIconButton action="open" variant="accent" icon={<ENTITY_ICONS.team />} label={`${event.name} ekip organizasyonu`} href={teamHref} />
                ) : null}
                {access.canCosts ? (
                  <ActionIconButton action="open" variant="accent" icon={<ENTITY_ICONS.expense />} label={`${event.name} giderleri`} href={`/fnb/events/${event.id}/costs`} />
                ) : null}
                {access.canImport ? (
                  <ActionIconButton action="upload" label={`${event.name} Excel içe aktar`} href={`/import/assignments/${event.id}`} />
                ) : null}
                {access.reviewableEventIds.has(event.id) ? (
                  <ActionIconButton action="approve" icon={<SECTION_ICONS.reviews />} label={`${event.name} değerlendir`} href={REVIEW_ROUTES.reviewBoard(event.id)} />
                ) : null}
                {access.canReport ? (
                  <FnbReportButton eventName={event.name} eventId={event.id} />
                ) : null}
              </DataTableActions>
            </DataTableRow>
          );
        })}
      </DataTableBody>
    </DataTable>
  );
}
