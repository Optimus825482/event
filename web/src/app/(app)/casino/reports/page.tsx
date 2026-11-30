import { BarChart3, CalendarDays, FileText, History, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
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

const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-600 bg-transparent");
const SECTION_TITLE = "flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-200 uppercase";

const SUMMARY_FIELDS: { key: keyof CasinoReportSummary; label: string; tone?: string }[] = [
  { key: "casinoTableCount", label: "Ayrılan masa" },
  { key: "reservedCount", label: "Rezerve" },
  { key: "checkedInCount", label: "Giriş yapan", tone: "text-emerald-300" },
  { key: "pendingCount", label: "Bekleyen", tone: "text-amber-300" },
  { key: "noShowCount", label: "Gelmedi" },
  { key: "cancelledCount", label: "İptal" },
];

function EventRow({ event, summary, canReservations }: { event: DepartmentEventRow; summary: CasinoReportSummary | undefined; canReservations: boolean }) {
  return (
    <li className="min-w-0 space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 px-4 py-3 transition-colors duration-200 ease-out-quint hover:border-slate-500/70">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="truncate text-sm font-semibold text-white" title={event.name}>{event.name}</h3>
          <p className="truncate text-xs text-slate-400">
            {dateFormat.format(event.startsAt)} · {EVENT_STATUS_LABELS[event.status]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canReservations ? (
            <Link href={`/reservations/${event.id}`} aria-label={`${event.name} rezervasyonları`} className={linkClass}>
              <Users aria-hidden className="size-4" />
              Rezervasyonlar
            </Link>
          ) : null}
          <a
            href={`/api/reports/organization/${event.id}/pdf?departman=casino`}
            aria-label={`${event.name} Casino raporu (PDF)`}
            className={buttonVariants({ size: "sm", className: "bg-purple-600 text-white hover:bg-purple-500" })}
          >
            <FileText aria-hidden className="size-4" />
            PDF indir
          </a>
        </div>
      </div>
      {summary ? (
        <dl aria-label={`${event.name} rapor özeti`} className="grid grid-cols-3 gap-x-4 gap-y-2 border-t border-slate-700/60 pt-3 sm:grid-cols-6">
          {SUMMARY_FIELDS.map((field) => (
            <div key={field.key} className="flex min-w-0 flex-col-reverse">
              <dt className="truncate text-xs text-slate-400">{field.label}</dt>
              <dd className={cn("text-lg leading-tight font-semibold text-white tabular-nums", summary[field.key] > 0 && field.tone)}>
                {summary[field.key]}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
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
      icon={<BarChart3 className="size-8 text-purple-400" />}
    />
  );

  if (!can(actor, "events", "view")) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <EmptyState
          icon={<CalendarDays aria-hidden />}
          title="Etkinlik listesi görüntülenemiyor"
          description="Rapor listesi etkinlik görüntüleme yetkisi ister. Yöneticinizden yetki isteyin; rapor, etkinliğin rezervasyon sayfasındaki Rapor indir bağlantısından da alınabilir."
          action={
            <Link href="/reservations" className={buttonVariants({ variant: "outline" })}>
              Rezervasyonlara git
            </Link>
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
        <h2 id="reports-upcoming" className={SECTION_TITLE}>
          <CalendarDays aria-hidden className="size-4 text-purple-400" />
          Yaklaşan Etkinlikler
          <span className="font-normal text-slate-400 tabular-nums">{upcoming.rows.length}</span>
        </h2>
        {upcoming.rows.length === 0 ? (
          <EmptyState
            icon={<CalendarDays aria-hidden />}
            title="Yaklaşan etkinlik yok"
            description="Planlanan etkinlikler burada listelenir; raporu etkinlikten önce de indirebilirsiniz."
          />
        ) : (
          <ul className="space-y-2">
            {upcoming.rows.map((event) => (
              <EventRow key={event.id} event={event} summary={summaries.get(event.id)} canReservations={canReservations} />
            ))}
          </ul>
        )}
        {upcoming.truncated ? <p className="text-xs text-slate-500">İlk {upcoming.rows.length} etkinlik gösteriliyor.</p> : null}
      </section>

      <section aria-labelledby="reports-past" className="space-y-3">
        <h2 id="reports-past" className={SECTION_TITLE}>
          <History aria-hidden className="size-4 text-slate-400" />
          Geçmiş Etkinlikler
          <span className="font-normal text-slate-400 tabular-nums">
            {past.truncated ? `${past.rows.length}+` : past.rows.length}
          </span>
        </h2>
        {past.rows.length === 0 ? (
          <EmptyState
            icon={<History aria-hidden />}
            title="Geçmiş etkinlik yok"
            description="Tarihi geçen etkinlikler burada kalır; Casino raporu her zaman yeniden indirilebilir."
          />
        ) : (
          <ul className="space-y-2">
            {past.rows.map((event) => (
              <EventRow key={event.id} event={event} summary={pastSummaries.get(event.id)} canReservations={canReservations} />
            ))}
          </ul>
        )}
        {past.truncated ? (
          showAllPast ? (
            <p className="text-xs text-slate-500">En yeni {past.rows.length} geçmiş etkinlik gösteriliyor.</p>
          ) : (
            <Link href="/casino/reports?gecmis=tum" scroll={false} className={linkClass}>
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
