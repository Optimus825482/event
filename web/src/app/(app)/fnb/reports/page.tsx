import { CalendarClock, CalendarDays, FileDown, Users, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import type { Actor } from "@/features/auth/session";
import { listDepartmentEvents, type DepartmentEventRow } from "@/features/events/department-list";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { LeaderStat, Panel, SectionTitle, TrendText } from "@/features/reviews/components/leader-ui";
import { getLeaderReport } from "@/features/reviews/leader-queries";
import { fnbReportHref } from "@/features/staffing/components/fnb-event-row";
import { canOpenLeaderSection } from "@/features/staffing/team-sections";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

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
      <PageHeader title="Raporlar" description="Takım göstergeleri ve etkinlik bazında antetli raporlar" />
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
      <h2 id="takim-ozeti" className="text-lg font-semibold text-white">
        Takım özeti
      </h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <LeaderStat label="Toplam Takım" value={report.teamCount} icon={<UsersRound className="size-5" />} />
        <LeaderStat label="Ekip Üyesi" value={report.memberCount} icon={<Users className="size-5" />} />
        <LeaderStat
          label="Yaklaşan Etkinlik"
          value={report.upcomingEventCount}
          icon={<CalendarClock className="size-5" />}
        />
        <LeaderStat label="Atanan Etkinlik" value={report.eventCount} icon={<CalendarDays className="size-5" />} />
      </div>

      {report.teamCount === 0 ? (
        <EmptyState
          title="Rapor için takım yok"
          description="Bir etkinlikte ekip kaptanı, şef ya da kısım sorumlusu olarak atandığınızda takım özeti burada görünür."
        />
      ) : (
        <>
          <Panel>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Takım</TableHead>
                  <TableHead>Etkinlik</TableHead>
                  <TableHead className="text-right">Üye</TableHead>
                  <TableHead className="text-right">Değerlendirilen</TableHead>
                  <TableHead className="text-right">Ortalama puan (0-100)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.map((row) => (
                  <TableRow key={row.teamId}>
                    <TableCell className="font-medium">{row.teamName}</TableCell>
                    <TableCell>{row.eventName ?? "Genel ekip"}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.memberCount}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.reviewedCount}/{row.memberCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.averageScore ?? "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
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
      <div>
        <h2 id="etkinlik-raporlari" className="text-lg font-semibold text-white">
          Etkinlik raporları
        </h2>
        <p className="text-sm text-slate-400">
          Personel, ekip, servis noktası ve değerlendirme özetini içeren antetli PDF.
        </p>
      </div>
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
    <Panel>
      <h3 className="mb-3 font-medium text-white">{title}</h3>
      <ul className="divide-y divide-slate-700/70">
        {list.map((event) => (
          <li key={event.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <p className="min-w-0 truncate font-medium text-white" title={event.name}>{event.name}</p>
                <StageBadge stage={event.planningStage} status={event.status} />
              </div>
              <p className="text-sm text-slate-400">
                {dateFormat.format(event.startsAt)} · {event.tableCount} masa · {event.teamCount} ekip
              </p>
            </div>
            <a
              href={fnbReportHref(event.id)}
              aria-label={`${event.name} raporunu indir`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "shrink-0 self-start border-slate-600 bg-transparent sm:self-auto",
              )}
            >
              <FileDown aria-hidden className="size-4" />
              Rapor indir
            </a>
          </li>
        ))}
      </ul>
      {truncated ? <p className="mt-3 text-sm text-slate-400">İlk {EVENT_LIMIT} etkinlik gösteriliyor.</p> : null}
    </Panel>
  );
}
