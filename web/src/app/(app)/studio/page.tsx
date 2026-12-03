import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, notInArray, sql } from "drizzle-orm";
import { PageHeader } from "@/components/layout/page-header";
import { SectionHeading } from "@/components/layout/section-heading";
import { ActionIconButton } from "@/components/ui/actions";
import { Badge } from "@/components/ui/badge";
import { SimpleDataTable } from "@/components/ui/data-table";
import { ENTITY_ICONS, SECTION_ICONS } from "@/components/ui/icons";
import { SURFACE_INTERACTIVE, SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { db } from "@/db/client";
import { events } from "@/db/schema";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { listGeneralMedia } from "@/features/media/service";
import { SectionTabs } from "@/features/staffing/components/section-tabs";
import { PoolGallery } from "@/features/visual-studio/components/pool-gallery";
import { StudioLauncher } from "@/features/visual-studio/components/studio-launcher";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Stüdyo | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });

const TABS = [
  { key: "davetiye", label: "Davetiye", icon: <ENTITY_ICONS.invitation /> },
  { key: "gorsel", label: "Görsel", icon: <ENTITY_ICONS.poster /> },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function parseTab(value: string | undefined): TabKey {
  return TABS.find((tab) => tab.key === value)?.key ?? "davetiye";
}

export default async function StudioPage({ searchParams }: { searchParams: SearchParams }) {
  const [actor, params] = await Promise.all([requirePolicyActor(), searchParams]);
  const canEvents = can(actor, "events", "view");
  const canInvitations = can(actor, "invitations", "view");
  if (!canEvents && !canInvitations) notFound();

  const requested = parseTab(first(params.bolum));
  const tab: TabKey = requested === "gorsel" && !canEvents ? "davetiye" : requested;
  const canEditInvitations = can(actor, "invitations", "edit");
  const canEditEvents = can(actor, "events", "edit");

  const [eventRows, pool] = canEvents
    ? await Promise.all([
        db
          .select({
            id: events.id,
            name: events.name,
            startsAt: events.startsAt,
            artistName: events.artistName,
          })
          .from(events)
          .where(notInArray(events.status, ["cancelled"]))
          .orderBy(sql`case when ${events.startsAt} >= now() then 0 else 1 end`, asc(events.startsAt))
          .limit(50),
        listGeneralMedia(db, actor),
      ])
    : [[], []];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        title="Stüdyo"
        description="Davetiye ve görsel tasarımlarınızı şablonlardan oluşturun ve yönetin."
        icon={<ENTITY_ICONS.poster className="text-blue-400" />}
      />
      <SectionTabs
        label="Stüdyo bölümleri"
        tone="blue"
        className="mb-0"
        tabs={TABS.filter((item) => item.key !== "gorsel" || canEvents).map((item) => ({
          href: `/studio?bolum=${item.key}`,
          label: item.label,
          icon: item.icon,
          active: tab === item.key,
        }))}
      />

      {tab === "davetiye" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Link
              href={canInvitations ? "/templates" : "/studio"}
              aria-disabled={!canInvitations}
              className={cn("group block", SURFACE_INTERACTIVE, SURFACE_PADDING.md)}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25">
                  <SECTION_ICONS.templates aria-hidden className="size-5" />
                </span>
              </div>
              <h2 className="text-lg font-semibold text-foreground">Şablonlar</h2>
              <p className="mt-1 text-sm text-muted-foreground">Sistem ve özel davetiye şablonlarını görüntüleyin, düzenleyin.</p>
            </Link>

            <div className={cn(SURFACE, SURFACE_PADDING.md)}>
              <div className="mb-4 flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
                  <ENTITY_ICONS.invitation aria-hidden className="size-5" />
                </span>
              </div>
              <h2 className="text-lg font-semibold text-foreground">Yeni tasarım</h2>
              <p className="mt-1 text-sm text-muted-foreground">Etkinlik seçin; davetiye stüdyosu o etkinliğin tasarımıyla açılır.</p>
              {!canEditInvitations ? (
                <p className="mt-3 text-xs text-muted-foreground">Davetiye tasarımı için düzenleme yetkisi gerekir.</p>
              ) : null}
            </div>
          </div>

          {canEditInvitations ? (
            <SimpleDataTable
              label="Davetiye tasarımı için etkinlikler"
              minWidth={560}
              stickyFirst
              rows={eventRows}
              rowKey="id"
              actionsLabel="Stüdyo"
              empty={{ title: "Tasarım için etkinlik yok." }}
              actions={(event) => (
                <ActionIconButton
                  action="open"
                  label={`${event.name} davetiye stüdyosunu aç`}
                  href={`/events/${event.id}/invitation/studio`}
                />
              )}
              columns={[
                { key: "name", header: "Etkinlik", cell: (event) => <span className="block max-w-72 truncate">{event.name}</span> },
                { key: "artist", header: "Sanatçı", hideBelow: "md", cell: (event) => event.artistName ?? "—" },
                {
                  key: "date",
                  header: "Tarih",
                  cell: (event) => <span className="whitespace-nowrap tabular-nums">{dateFormat.format(event.startsAt)}</span>,
                },
              ]}
            />
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          <StudioLauncher
            events={eventRows.map((event) => ({
              id: event.id,
              name: event.name,
              startsAt: event.startsAt.toISOString(),
              artistName: event.artistName,
            }))}
          />
          {!canEditEvents && (
            <p className="text-xs text-slate-500">Görsel oluşturmak için etkinlik düzenleme yetkisi gerekir; şu an görüntüleme modundasınız.</p>
          )}

          <section aria-labelledby="pool-heading" className="space-y-3">
            <SectionHeading
              id="pool-heading"
              title="Genel galeri havuzu"
              icon={<ENTITY_ICONS.poster />}
              actions={<Badge variant="secondary" className="tabular-nums">{pool.length}</Badge>}
            />
            <PoolGallery items={pool.map((item) => ({ id: item.id, path: item.path, width: item.width, height: item.height }))} />
          </section>
        </div>
      )}
    </div>
  );
}
