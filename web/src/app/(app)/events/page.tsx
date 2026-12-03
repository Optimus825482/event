import type { Metadata } from "next";
import { PageContainer } from "@/components/ui/PageContainer";
import { ActionButton } from "@/components/ui/actions";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { PageHeader } from "@/components/layout/page-header";
import { groupBoard, parseBoardTab, parseBoardView } from "@/features/events/board";
import { EventBoard } from "@/features/events/components/event-board";
import { loadEventBoard } from "@/features/events/queries";
import { AutoRefresh } from "@/features/realtime/components/auto-refresh";

export const metadata: Metadata = { title: "Etkinlikler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const tab = parseBoardTab(first(sp.tab));
  const search = first(sp.search)?.trim() || undefined;
  const view = parseBoardView(first(sp.gorunum));
  const board = await loadEventBoard(search);
  const now = new Date();
  const groups = groupBoard(board.items, now);

  return (
    <PageContainer>
      <AutoRefresh />
      <PageHeader
        title="Etkinlikler"
        description="Etkinliklerinizi planlayın, hazırlık durumunu izleyin"
        icon={<ENTITY_ICONS.event className="text-blue-400" />}
        actions={
          <form role="search" className="flex items-center gap-2">
            <input type="hidden" name="tab" value={tab} />
            <input type="hidden" name="gorunum" value={view} />
            <div className="relative">
              <ACTION_ICONS.search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
              <input
                name="search"
                defaultValue={search ?? ""}
                placeholder="Etkinlik ara"
                aria-label="Etkinlik ara"
                className="w-56 rounded-md border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-base text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 md:text-sm"
              />
            </div>
            <ActionButton action="search" type="submit" />
          </form>
        }
      />
      <EventBoard
        groups={groups}
        activeTab={tab}
        search={search}
        view={view}
        now={now}
        canCreate={board.canCreate}
        canEdit={board.canEdit}
        canDelete={board.canDelete}
        canEditVenue={board.canEditVenue}
        canViewSalesSite={board.canViewSalesSite}
        canViewInvitation={board.canViewInvitation}
      />
    </PageContainer>
  );
}
