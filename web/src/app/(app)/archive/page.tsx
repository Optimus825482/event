import { Archive, BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db/client";
import { ArchiveTable } from "@/features/archive/components/archive-table";
import { listArchives } from "@/features/archive/read";
import { requirePolicyActor } from "@/features/auth/permissions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Arşiv | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const MAX_PAGE = 1_000_000;

function pageHref(q: string | undefined, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/archive?${qs}` : "/archive";
}

export default async function ArchivePage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  const params = await searchParams;
  const q = first(params.q)?.trim() || undefined;
  const parsedPage = Number(first(params.page));
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= MAX_PAGE ? parsedPage : 1;
  let list = await listArchives(db, actor, { search: q, page });
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  // Aralık dışı sayfa yanıltıcı "kayıt yok" göstermesin: son sayfaya çekilip yeniden okunur.
  if (page > totalPages && list.total > 0) {
    list = await listArchives(db, actor, { search: q, page: totalPages });
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Arşiv"
        description="Tamamlanan etkinliklerin anlık görüntüsü"
        icon={<Archive className="size-8 text-blue-400" aria-hidden />}
        actions={
          // Dönem raporları da `archive:view` ister; bu sayfaya ulaşan kullanıcı onu da görür.
          <Link href="/reports" className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
            <BarChart3 aria-hidden className="size-4" />
            Dönem raporları
          </Link>
        }
      />
      <form action="/archive" method="get" role="search" className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Etkinlik veya sanatçı ara"
          aria-label="Arşivde ara"
          className="h-10 w-full max-w-md rounded-lg border border-slate-500 bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500/40"
        />
        <button type="submit" className={buttonVariants({ variant: "secondary" })}>
          Ara
        </button>
      </form>
      {list.items.length === 0 ? (
        <EmptyState
          icon={<Archive aria-hidden />}
          title={q ? "Aramayla eşleşen arşiv kaydı yok" : list.total > 0 ? "Bu sayfada kayıt yok" : "Henüz arşivlenmiş etkinlik yok"}
          description={
            q
              ? "Etkinlik ya da sanatçı adını kontrol edip yeniden deneyin."
              : "Etkinlik tamamlandığında anlık görüntüsü ve raporu burada görünür."
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ArchiveTable items={list.items} caption="Arşivlenmiş etkinlikler" pdfDepartment="entertainment" />
          </div>
          <nav aria-label="Sayfalama" className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {list.total} kayıt, sayfa {list.page}/{totalPages}
            </span>
            <span className="flex gap-2">
              {list.page > 1 ? (
                <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={pageHref(q, list.page - 1)}>
                  Önceki
                </Link>
              ) : null}
              {list.page < totalPages ? (
                <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={pageHref(q, list.page + 1)}>
                  Sonraki
                </Link>
              ) : null}
            </span>
          </nav>
        </>
      )}
    </div>
  );
}
