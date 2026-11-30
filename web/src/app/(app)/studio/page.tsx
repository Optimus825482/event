import { ArrowRight, ImageIcon, LayoutTemplate, Mail, Palette, PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, notInArray, sql } from "drizzle-orm";
import { ModuleHero } from "@/components/layout/module-hero";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { events } from "@/db/schema";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { listGeneralMedia } from "@/features/media/service";
import { PoolGallery } from "@/features/visual-studio/components/pool-gallery";
import { StudioLauncher } from "@/features/visual-studio/components/studio-launcher";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Stüdyo | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });

const TABS = [
  { key: "davetiye", label: "Davetiye", icon: Mail },
  { key: "gorsel", label: "Görsel", icon: ImageIcon },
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
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <ModuleHero title="STÜDYO" accent="amber" icon={<Palette aria-hidden="true" className="size-6" />} />

      <nav aria-label="Stüdyo bölümleri" className="flex flex-wrap gap-2">
        {TABS.filter((item) => item.key !== "gorsel" || canEvents).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <Link
              key={item.key}
              href={`/studio?bolum=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-2 border-slate-600",
                active && "border-amber-400/60 bg-amber-400/10 text-amber-200 hover:bg-amber-400/15",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {tab === "davetiye" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Link
              href={canInvitations ? "/templates" : "/studio"}
              aria-disabled={!canInvitations}
              className="group rounded-xl border border-slate-700/70 bg-slate-900/60 p-5 transition-colors duration-200 ease-out-quint hover:border-amber-400/40"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25">
                  <LayoutTemplate aria-hidden className="size-5" />
                </span>
                {canInvitations && <ArrowRight aria-hidden className="size-5 text-slate-500 group-hover:text-slate-300" />}
              </div>
              <h2 className="text-lg font-semibold text-white">Şablonlar</h2>
              <p className="mt-1 text-sm text-slate-400">Sistem ve özel davetiye şablonlarını görüntüleyin, düzenleyin.</p>
            </Link>

            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
                  <PenLine aria-hidden className="size-5" />
                </span>
              </div>
              <h2 className="text-lg font-semibold text-white">Yeni tasarım</h2>
              <p className="mt-1 text-sm text-slate-400">Etkinlik seçin; davetiye stüdyosu o etkinliğin tasarımıyla açılır.</p>
              {canEditInvitations ? (
                eventRows.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">Tasarım için etkinlik yok.</p>
                ) : (
                  <ul className="mt-3 max-h-44 space-y-1 overflow-y-auto pr-1">
                    {eventRows.map((event) => (
                      <li key={event.id}>
                        <Link
                          href={`/events/${event.id}/invitation/studio`}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-300 transition-colors duration-150 ease-out-quint hover:bg-slate-800/70 hover:text-white"
                        >
                          <span className="truncate">{event.name}</span>
                          <span className="shrink-0 text-xs text-slate-500 tabular-nums">{dateFormat.format(event.startsAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <p className="mt-3 text-xs text-slate-500">Davetiye tasarımı için düzenleme yetkisi gerekir.</p>
              )}
            </div>
          </div>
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
            <div className="flex items-center justify-between gap-3">
              <h2 id="pool-heading" className="text-sm font-semibold tracking-wide text-slate-200 uppercase">
                Genel galeri havuzu
              </h2>
              <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2.5 py-0.5 text-xs text-slate-300 tabular-nums">
                {pool.length}
              </span>
            </div>
            <PoolGallery items={pool.map((item) => ({ id: item.id, path: item.path, width: item.width, height: item.height }))} />
          </section>
        </div>
      )}
    </div>
  );
}
