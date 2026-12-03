import type { Metadata } from "next";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { SectionHeading } from "@/components/layout/section-heading";
import { cn } from "@/lib/utils";
import { db } from "@/db/client";
import { requirePolicyActor } from "@/features/auth/permissions";
import { can } from "@/features/auth/policy";
import { listArtistComparison } from "@/features/artists/comparison";
import { ArtistForm } from "@/features/artists/components/artist-form";
import { ArtistTable } from "@/features/artists/components/artist-table";

export const metadata: Metadata = { title: "Sanatçılar | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ArtistsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const q = first(params.q)?.trim() || undefined;
  const includeInactive = first(params.inactive) === "1";
  const rows = await listArtistComparison(db, actor, { search: q, includeInactive });
  const canCreate = can(actor, "archive", "create");

  const searchForm = (
      <form action="/artists" method="get" role="search" className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Sanatçı ara"
          aria-label="Sanatçı ara"
          className="h-10 w-full max-w-md rounded-lg border border-slate-500 bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" name="inactive" value="1" defaultChecked={includeInactive} className="size-4 accent-blue-600" />
          Pasifleri göster
        </label>
        <ActionButton action="search" type="submit" />
      </form>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Sanatçılar" description="Sanatçıların geçmiş etkinliklerdeki satış ve katılım karşılaştırması" icon={<ENTITY_ICONS.artist className="size-8 text-blue-400" aria-hidden />} />
      {rows.length === 0 ? (
        <>
          {searchForm}
        <EmptyState
          icon={<ENTITY_ICONS.artist aria-hidden />}
          title={q ? "Aramayla eşleşen sanatçı yok" : "Henüz sanatçı yok"}
          description={
            q
              ? "Adı kontrol edin ya da pasif sanatçıları da gösterin."
              : canCreate
                ? "Aşağıdaki formdan sanatçı ekleyin ya da etkinlik tanımlarken sanatçı adını yazın."
                : "Etkinliklere sanatçı tanımlandığında burada listelenir."
          }
          action={
            q ? (
              <ActionButton action="clear" href="/artists" size="sm">
                Aramayı temizle
              </ActionButton>
            ) : undefined
          }
        />
        </>
      ) : (
        <ArtistTable rows={rows} toolbarActions={searchForm} />
      )}
      {canCreate ? (
        <section aria-labelledby="new-artist" className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}>
          <SectionHeading id="new-artist" title="Yeni sanatçı" icon={<ENTITY_ICONS.artist />} />
          <ArtistForm />
        </section>
      ) : null}
    </div>
  );
}
