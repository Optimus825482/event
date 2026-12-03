import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionButton, ActionIconButton, actionLinkClass } from "@/components/ui/actions";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize, can } from "@/features/auth/policy";
import { CASINO_SUMMARY_LIMIT, getCasinoReportSummaries, type CasinoReportSummary } from "@/features/casino/reports";
import { DEPARTMENT_LIST_LIMIT, listDepartmentEvents, type DepartmentEventRow } from "@/features/events/department-list";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Casino Raporları | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: APP_TIME_ZONE });

/** Geçmiş etkinliklerde ilk açılışta gösterilen satır sayısı; "Daha fazla" ile üst sınıra çıkar. */
const PAST_PAGE_SIZE = 20;


const SUMMARY_FIELDS: { key: keyof CasinoReportSummary; label: string; tone?: string }[] = [
  { key: "casinoTableCount", label: "Ayrılan masa" },
  { key: "reservedCount", label: "Rezerve" },
  { key: "checkedInCount", label: "Giriş yapan", tone: "text-emerald-300" },
  { key: "pendingCount", label: "Bekleyen", tone: "text-amber-300" },
  { key: "noShowCount", label: "Gelmedi" },
  { key: "cancelledCount", label: "İptal" },
];

/** Etkinlik satırları: ad/tarih, rapor özeti sayıları, rezervasyon bağlantısı ve PDF indirme. */
function ReportTable({
  label,
  events,
  summaries,
  canReservations,
}: {
  label: string;
  events: DepartmentEventRow[];
  summaries: Map<string, CasinoReportSummary>;
  canReservations: boolean;
}) {
  return (
    <SimpleDataTable
      label={label}
      minWidth={760}
      stickyFirst
      rows={events}
      rowKey="id"
      columns={[
        {
          key: "event",
          header: "Etkinlik",
          cell: (event) => (
            <div className="min-w-0">
              <p className="max-w-64 truncate" title={event.name}>
                {event.name}
              </p>
              <p className="text-xs font-normal text-muted-foreground">
                {dateFormat.format(event.startsAt)} · {EVENT_STATUS_LABELS[event.status]}
              </p>
            </div>
          ),
        },
        ...SUMMARY_FIELDS.map((field, index) => ({
          key: field.key,
          header: field.label,
          numeric: true,
          hideBelow: index >= 4 ? ("lg" as const) : undefined,
          cell: (event: DepartmentEventRow) => {
            const summary = summaries.get(event.id);
            if (!summary) return "—";
            const value = summary[field.key];
            return <span className={cn(value > 0 && field.tone)}>{value}</span>;
          },
        })),
      ]}
      actionsLabel="Rapor"
      actions={(event) => (
        <>
          {canReservations ? (
            <ActionIconButton action="open" icon={<ENTITY_ICONS.reservation />} label={`${event.name} rezervasyonları`} href={`/reservations/${event.id}`} />
          ) : null}
          <ActionButton action="download" size="sm" label="PDF indir" asChild>
            <a
              href={`/api/reports/organization/${event.id}/pdf?departman=casino`}
              aria-label={`${event.name} Casino raporu (PDF)`}
            />
          </ActionButton>
        </>
      )}
    />
  );
}

/** Casino raporları: yaklaşan ve geçmiş etkinlikler için antetli Casino PDF'i; ilk etkinliklerde rapor özeti. */
export default async function CasinoReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  authorize(actor, "reservations", "view");
  const sp = await searchParams;
  const showAllPast = first(sp.gecmis) === "tum";

  const header = (
    <PageHeader
      title="Raporlar"
      description="Etkinlik bazında antetli Casino raporu: ayrılan masa, rezervasyon durumu ve misafir girişi."
      icon={<ENTITY_ICONS.report className="text-purple-400" />}
    />
  );

  if (!can(actor, "events", "view")) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <EmptyState
          icon={<ENTITY_ICONS.event aria-hidden />}
          title="Etkinlik listesi görüntülenemiyor"
          description="Rapor listesi etkinlik görüntüleme yetkisi ister. Yöneticinizden yetki isteyin; rapor, etkinliğin rezervasyon sayfasındaki Rapor indir bağlantısından da alınabilir."
          action={
            <ActionButton action="open" href="/reservations">
              Rezervasyonlara git
            </ActionButton>
          }
        />
      </div>
    );
  }

  const [upcoming, past] = await Promise.all([
    listDepartmentEvents(db, actor, { scope: "upcoming" }),
    listDepartmentEvents(db, actor, { scope: "past", limit: showAllPast ? DEPARTMENT_LIST_LIMIT : PAST_PAGE_SIZE }),
  ]);
  // Özet, PDF ile aynı hesaplamayı kullanır ve etkinlik başına birkaç sorgu çalıştırır; ilk satırlarla sınırlıdır.
  const summaries = await getCasinoReportSummaries(
    db,
    actor,
    upcoming.rows.map((event) => event.id),
  );
  const pastSummaries = await getCasinoReportSummaries(
    db,
    actor,
    past.rows.map((event) => event.id),
  );
  const canReservations = can(actor, "reservations", "view");
  const summarized = upcoming.rows.length > CASINO_SUMMARY_LIMIT || past.rows.length > CASINO_SUMMARY_LIMIT;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {header}

      <section aria-labelledby="reports-upcoming" className="space-y-3">
        <SectionHeading
          id="reports-upcoming"
          icon={<ENTITY_ICONS.event className="text-purple-400" />}
          title={
            <>
              Yaklaşan Etkinlikler
              <span className="font-normal text-slate-400 tabular-nums">{upcoming.rows.length}</span>
            </>
          }
        />
        {upcoming.rows.length === 0 ? (
          <EmptyState
            icon={<ENTITY_ICONS.event aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Planlanan etkinlikler burada listelenir; raporu etkinlikten önce de indirebilirsiniz."
          />
        ) : (
          <ReportTable label="Yaklaşan etkinlikler" events={upcoming.rows} summaries={summaries} canReservations={canReservations} />
        )}
        {upcoming.truncated ? <p className="text-xs text-slate-500">İlk {upcoming.rows.length} etkinlik gösteriliyor.</p> : null}
      </section>

      <section aria-labelledby="reports-past" className="space-y-3">
        <SectionHeading
          id="reports-past"
          icon={<ENTITY_ICONS.history />}
          title={
            <>
              Geçmiş Etkinlikler
              <span className="font-normal text-slate-400 tabular-nums">
                {past.truncated ? `${past.rows.length}+` : past.rows.length}
              </span>
            </>
          }
        />
        {past.rows.length === 0 ? (
          <EmptyState
            icon={<ENTITY_ICONS.history aria-hidden />}
            title="Geçmiş etkinlik yok"
            description="Tarihi geçen etkinlikler burada kalır; Casino raporu her zaman yeniden indirilebilir."
          />
        ) : (
          <ReportTable label="Geçmiş etkinlikler" events={past.rows} summaries={pastSummaries} canReservations={canReservations} />
        )}
        {past.truncated ? (
          showAllPast ? (
            <p className="text-xs text-slate-500">En yeni {past.rows.length} geçmiş etkinlik gösteriliyor.</p>
          ) : (
            <Link href="/casino/reports?gecmis=tum" scroll={false} className={actionLinkClass("open", { size: "sm" })}>
              Daha fazla göster
            </Link>
          )
        ) : null}
      </section>

      {summarized ? (
        <p className="text-xs text-slate-500">
          Özet sayılar her listede ilk {CASINO_SUMMARY_LIMIT} etkinlik için gösterilir; tüm ayrıntı PDF raporundadır.
        </p>
      ) : null}
    </div>
  );
}
