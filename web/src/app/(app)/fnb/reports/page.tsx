import { CalendarClock, FileDown, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
  DataTableToolbar,
  SimpleDataTable,
} from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { listDepartmentEvents, type DepartmentEventRow } from "@/features/events/department-list";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { LeaderStat, Panel, SectionTitle, TrendText } from "@/features/reviews/components/leader-ui";
import { getLeaderReport } from "@/features/reviews/leader-queries";
import { FnbReportButton } from "@/features/staffing/components/fnb-event-row";
import { canOpenLeaderSection } from "@/features/staffing/team-sections";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Raporlar | Food & Beverage | EventFlow" };

/** Her dönem (yaklaşan / geçmiş) için listelenen etkinlik sayısı. */
const EVENT_LIMIT = 50;

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: APP_TIME_ZONE });

/** F&B raporları: takım özeti (değerlendirme yetkisi) ve etkinlik bazında antetli PDF (`staff:view`). */
export default async function FnbReportsPage() {
  const actor = await requirePolicyActor();
  const canSummary = canOpenLeaderSection(actor);
  // PDF uç noktası `staff:view` ister; etkinlik listesi için ayrıca `events:view` gerekir.
  const canPdf = can(actor, "staff", "view") && can(actor, "events", "view");
  if (!canSummary && !canPdf) notFound();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Raporlar"
        description="Takım göstergeleri ve etkinlik bazında antetli raporlar"
        icon={<ENTITY_ICONS.report className="text-cyan-400" />}
      />
      <div className="space-y-8">
        {canSummary ? <TeamSummary actor={actor} /> : null}
        {canPdf ? <EventReports actor={actor} /> : null}
      </div>
    </div>
  );
}

async function TeamSummary({ actor }: { actor: Actor }) {
  const report = await getLeaderReport(db, actor);
  return (
    <section aria-labelledby="takim-ozeti" className="space-y-6">
      <SectionHeading id="takim-ozeti" title="Takım özeti" icon={<ENTITY_ICONS.team />} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LeaderStat label="Toplam Takım" value={report.teamCount} icon={<UsersRound className="size-5" />} />
        <LeaderStat label="Ekip Üyesi" value={report.memberCount} icon={<ENTITY_ICONS.team className="size-5" />} />
        <LeaderStat
          label="Yaklaşan Etkinlik"
          value={report.upcomingEventCount}
          icon={<CalendarClock className="size-5" />}
        />
        <LeaderStat label="Atanan Etkinlik" value={report.eventCount} icon={<ENTITY_ICONS.event className="size-5" />} />
      </div>

      {report.teamCount === 0 ? (
        <EmptyState
          title="Rapor için takım yok"
          description="Bir etkinlikte ekip kaptanı, şef ya da kısım sorumlusu olarak atandığınızda takım özeti burada görünür."
        />
      ) : (
        <>
          <DataTable
            label="Takım özeti"
            minWidth={640}
            stickyFirst
            toolbar={<DataTableToolbar title="Takımlar" icon={<ENTITY_ICONS.team />} count={report.rows.length} />}
          >
            <DataTableHeader>
              <DataTableRow>
                <DataTableHead>Takım</DataTableHead>
                <DataTableHead>Etkinlik</DataTableHead>
                <DataTableHead numeric>Üye</DataTableHead>
                <DataTableHead numeric>Değerlendirilen</DataTableHead>
                <DataTableHead numeric>Ortalama puan (0-100)</DataTableHead>
              </DataTableRow>
            </DataTableHeader>
            <DataTableBody>
              {report.rows.map((row) => (
                <DataTableRow key={row.teamId}>
                  <DataTableCell primary>{row.teamName}</DataTableCell>
                  <DataTableCell>{row.eventName ?? "Genel ekip"}</DataTableCell>
                  <DataTableCell numeric>{row.memberCount}</DataTableCell>
                  <DataTableCell numeric>
                    {row.reviewedCount}/{row.memberCount}
                  </DataTableCell>
                  <DataTableCell numeric>{row.averageScore ?? "-"}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>
          <div className="grid gap-4 sm:grid-cols-3">
            <LeaderStat label="Ortalama Puan (0-100)" value={report.averageScore ?? "-"} />
            <LeaderStat label="Tamamlanan Değerlendirme" value={report.reviewCount} />
            <LeaderStat label="Trend" value={<TrendText trend={report.trend} />} />
          </div>
          <Panel>
            <SectionTitle>Puanlar hakkında</SectionTitle>
            <p className="text-sm text-slate-400">
              Göstergeler yalnızca yönettiğiniz takımları ve tamamladığınız değerlendirmeleri kapsar. Bu sayfadaki
              puan, kategori puanlarından ağırlıklı hesaplanan 0-100 aralığındaki genel puandır; trend, eski ve yeni
              değerlendirmelerin ortalamasının karşılaştırmasıdır. Antetli PDF raporundaki &quot;Ortalama puan / 5&quot;
              ise değerlendirmelerde verilen genel yıldız notunun (1-5) ortalamasıdır; iki değer farklı ölçektedir.
            </p>
          </Panel>
        </>
      )}
    </section>
  );
}

async function EventReports({ actor }: { actor: Actor }) {
  const [upcoming, past] = await Promise.all([
    listDepartmentEvents(db, actor, { scope: "upcoming", limit: EVENT_LIMIT }),
    listDepartmentEvents(db, actor, { scope: "past", limit: EVENT_LIMIT }),
  ]);
  const empty = upcoming.rows.length === 0 && past.rows.length === 0;

  return (
    <section aria-labelledby="etkinlik-raporlari" className="space-y-4">
      <SectionHeading
        id="etkinlik-raporlari"
        title="Etkinlik raporları"
        icon={<SECTION_ICONS.list />}
        description="Personel, ekip, servis noktası ve değerlendirme özetini içeren antetli PDF."
      />
      {empty ? (
        <EmptyState
          icon={<FileDown aria-hidden />}
          title="Rapor alınacak etkinlik yok"
          description="Bir etkinlik tanımlandığında F&B organizasyon raporu buradan indirilebilir."
        />
      ) : (
        <>
          <EventReportList title="Geçmiş etkinlikler" list={past.rows} truncated={past.truncated} />
          <EventReportList title="Yaklaşan etkinlikler" list={upcoming.rows} truncated={upcoming.truncated} />
        </>
      )}
    </section>
  );
}

function EventReportList({
  title,
  list,
  truncated,
}: {
  title: string;
  list: DepartmentEventRow[];
  truncated: boolean;
}) {
  if (list.length === 0) return null;
  return (
    <SimpleDataTable
      label={title}
      toolbar={<DataTableToolbar title={title} icon={<ENTITY_ICONS.event />} count={list.length} />}
      minWidth={680}
      stickyFirst
      footer={truncated ? `İlk ${EVENT_LIMIT} etkinlik gösteriliyor.` : undefined}
      rows={list}
      rowKey="id"
      columns={[
        {
          key: "name",
          header: "Etkinlik",
          cell: (event) => (
            <span className="block max-w-64 truncate" title={event.name}>
              {event.name}
            </span>
          ),
        },
        { key: "date", header: "Tarih", muted: true, cell: (event) => dateFormat.format(event.startsAt) },
        {
          key: "stage",
          header: "Aşama",
          cell: (event) => <StageBadge stage={event.planningStage} status={event.status} />,
        },
        { key: "tables", header: "Masa", numeric: true, hideBelow: "sm", cell: (event) => event.tableCount },
        { key: "teams", header: "Ekip", numeric: true, hideBelow: "sm", cell: (event) => event.teamCount },
      ]}
      actions={(event) => (
        <FnbReportButton eventName={event.name} eventId={event.id} />
      )}
    />
  );
}
