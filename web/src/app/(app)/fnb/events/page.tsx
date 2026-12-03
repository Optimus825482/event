import type { Metadata } from "next";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { authorize } from "@/features/auth/policy";
import { DEPARTMENT_LIST_LIMIT, listDepartmentEvents } from "@/features/events/department-list";
import { FnbEventsTable } from "@/features/staffing/components/fnb-event-row";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { loadFnbEventAccess } from "@/features/staffing/fnb-event-access";

export const metadata: Metadata = { title: "Etkinlikler | Food & Beverage | EventFlow" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** F&B etkinlik listesi: yaklaşan ve geçmiş etkinlikler; satırdan yerleşim, ekip, içe aktarma, değerlendirme ve rapor. */
export default async function FnbEventsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePolicyActor();
  authorize(actor, "venues", "view");
  authorize(actor, "events", "view");
  const past = first((await searchParams).tab) === "past";

  const [{ rows, truncated }, { access }] = await Promise.all([
    listDepartmentEvents(db, actor, { scope: past ? "past" : "upcoming" }),
    loadFnbEventAccess(db, actor),
  ]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Etkinlikler"
        description="Salon yerleşimi, ekip organizasyonu, değerlendirme ve rapor adımları."
        icon={<ENTITY_ICONS.event className="text-cyan-400" />}
      />
      <SectionTabs
        label="Etkinlik dönemi"
        tabs={[
          { href: "/fnb/events", label: "Yaklaşan", active: !past, icon: <SECTION_ICONS.events /> },
          { href: "/fnb/events?tab=past", label: "Geçmiş", active: past, icon: <ENTITY_ICONS.archive /> },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={<ENTITY_ICONS.event aria-hidden />}
          title={past ? "Geçmiş etkinlik yok" : "Yaklaşan etkinlik yok"}
          description={
            past
              ? "Tamamlanan etkinlikler burada listelenir; raporlarını buradan indirebilirsiniz."
              : "Entertainment yeni bir etkinlik tanımladığında burada listelenir."
          }
        />
      ) : (
        <FnbEventsTable
          events={rows}
          access={access}
          label={past ? "Geçmiş etkinlikler" : "Yaklaşan etkinlikler"}
          title={past ? "Geçmiş etkinlikler" : "Yaklaşan etkinlikler"}
          showSteps={!past}
        />
      )}
      {truncated ? (
        <p className="mt-3 text-sm text-slate-400">
          {past ? "En yeni" : "En yakın"} {DEPARTMENT_LIST_LIMIT} etkinlik gösteriliyor.
        </p>
      ) : null}
    </div>
  );
}
