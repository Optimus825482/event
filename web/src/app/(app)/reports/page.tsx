import { Archive, BarChart3, Calendar, Coins, FileDown, Ticket, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { SummaryTile } from "@/components/layout/summary-tile";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { formatMoney } from "@/features/archive/format";
import { PeriodForm } from "@/features/reports/components/period-form";
import { PeriodTable } from "@/features/reports/components/period-table";
import { TemplateGallery } from "@/features/reports/components/template-gallery";
import { TemplateTable } from "@/features/reports/components/template-table";
import { defaultPeriod, periodSchema, quickPeriods } from "@/features/reports/period";
import { assertCanViewReports, getPeriodReport } from "@/features/reports/service";
import { buildTemplateReport, DEPARTMENT_LABELS, findTemplate } from "@/features/reports/templates";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Raporlar | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  assertCanViewReports(actor);
  const params = await searchParams;
  const now = new Date();
  const fallback = defaultPeriod(now);
  const rawFrom = first(params.from)?.trim();
  const rawTo = first(params.to)?.trim();
  const input = { from: rawFrom || fallback.from, to: rawTo || fallback.to };
  const usedDefault = !rawFrom || !rawTo;
  const parsed = periodSchema.safeParse(input);
  const report = parsed.success ? await getPeriodReport(db, actor, parsed.data) : null;
  const errors = parsed.success ? [] : [...new Set(parsed.error.issues.map((i) => i.message))];
  // Bilinmeyen `rapor` değeri sessizce standart dönem raporuna düşer.
  const template = findTemplate(first(params.rapor)?.trim());
  const built = report && template ? buildTemplateReport(template, report.rows) : null;
  const exportHref = `/reports/export?${new URLSearchParams({
    from: input.from,
    to: input.to,
    ...(template ? { rapor: template.id } : {}),
  }).toString()}`;
  const chips = quickPeriods(now);

  const tiles: { label: string; value: string; tone: "blue" | "emerald" | "amber" | "purple"; icon: React.ReactNode }[] = report
    ? [
        {
          label: "Etkinlik",
          value: String(report.totals.reduce((sum, t) => sum + t.eventCount, 0)),
          tone: "blue",
          icon: <Calendar aria-hidden className="size-5" />,
        },
        ...report.totals.slice(0, 3).flatMap((t) => [
          {
            label: `Satılan bilet (${t.currency})`,
            value: String(t.ticketsSold),
            tone: "emerald" as const,
            icon: <Ticket aria-hidden className="size-5" />,
          },
          {
            label: `Bilet geliri (${t.currency})`,
            value: formatMoney(t.ticketRevenue, t.currency),
            tone: "purple" as const,
            icon: <Coins aria-hidden className="size-5" />,
          },
          {
            label: `Net gerçekleşen (${t.currency})`,
            value: formatMoney(t.netActual, t.currency),
            tone: "amber" as const,
            icon: <TrendingUp aria-hidden className="size-5" />,
          },
        ]),
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <section role="region" aria-labelledby="reports-heading" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/15 text-blue-300">
            <BarChart3 aria-hidden className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 id="reports-heading" className="text-lg font-semibold text-foreground">
              Raporlar
            </h1>
            <p className="text-sm text-muted-foreground">Dönem raporu (etkinlik tarihine göre)</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Arşiv de `archive:view` ister; bu sayfaya ulaşan kullanıcı onu da görür. */}
          <Link className={cn(buttonVariants({ variant: "outline" }), "gap-2")} href="/archive">
            <Archive aria-hidden className="size-4" />
            Arşiv
          </Link>
          {report ? (
            <a className={cn(buttonVariants({ variant: "secondary" }), "gap-2")} href={exportHref}>
              <FileDown aria-hidden className="size-4" />
              Excel&apos;e aktar
            </a>
          ) : null}
        </div>
      </section>

      <section aria-label="Dönem seçimi" className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <PeriodForm from={input.from} to={input.to} chips={chips} template={template?.id} errorId={errors.length > 0 ? "period-error" : undefined} />
        {usedDefault ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {!rawFrom && !rawTo ? "Tarih seçilmedi" : "Eksik tarih tamamlandı"}; varsayılan dönem kullanıldı ({input.from} – {input.to}).
          </p>
        ) : null}
        {errors.length > 0 ? (
          <div
            id="period-error"
            role="alert"
            className="mt-3 rounded-lg border border-red-700 p-3 text-sm text-red-800 dark:border-red-300 dark:text-red-200"
          >
            {errors.join(" ")}
          </div>
        ) : null}
      </section>

      {report && tiles.length > 0 ? (
        <section aria-label="Dönem özeti" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <SummaryTile key={tile.label} label={tile.label} value={tile.value} tone={tile.tone} icon={tile.icon} />
          ))}
        </section>
      ) : null}

      <TemplateGallery from={input.from} to={input.to} selected={template?.id ?? null} />

      <div id="rapor" className="scroll-mt-4 space-y-3">
        {built && template ? (
          <>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {DEPARTMENT_LABELS[template.department]}
              </p>
              <h2 className="text-lg font-medium text-foreground">{template.title}</h2>
              <p className="text-sm text-muted-foreground">{template.description}</p>
            </div>
            <TemplateTable report={built} />
          </>
        ) : report ? (
          <PeriodTable report={report} />
        ) : null}
      </div>
    </div>
  );
}
