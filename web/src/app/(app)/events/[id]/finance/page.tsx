import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { PageContainer } from "@/components/ui/PageContainer";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EventSectionNav } from "@/features/events/components/event-section-nav";
import { EVENT_STATUS_LABELS } from "@/features/events/labels";
import { visibleEventSections } from "@/features/events/sections";
import { FinanceView } from "@/features/finance/components/finance-view";
import { loadFinancePage } from "@/features/finance/overview";
import { FINANCE_TAB_PARAM, parseFinanceTab } from "@/features/finance/tabs";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "Finans | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: APP_TIME_ZONE });

export default async function EventFinancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // `loadFinancePage` geçersiz kimlik / olmayan etkinlikte 404, yetkisizlikte 403 üretir.
  const [overview, actor] = await Promise.all([loadFinancePage(id), requirePolicyActor()]);

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <PageHeader
            icon={<ENTITY_ICONS.finance className="text-blue-400" />}
            back={{ href: "/finance", label: "Finans listesi" }}
            title={`Finans · ${overview.event.name}`}
            description={`${dateFormat.format(new Date(overview.event.startsAt))} · ${EVENT_STATUS_LABELS[overview.event.status]} · Gelir–gider tablosu, kalemler, hedef kâr ve bilet fiyatları.`}
            className="mb-0"
          />
        </div>
        <EventSectionNav eventId={id} sections={visibleEventSections(actor)} active="finance" />
        <FinanceView overview={overview} initialTab={parseFinanceTab(query[FINANCE_TAB_PARAM])} />
      </div>
    </PageContainer>
  );
}
