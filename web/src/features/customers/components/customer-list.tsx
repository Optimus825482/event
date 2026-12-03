import { ACTION_ICONS } from "@/components/ui/icons";
import Link from "next/link";
import { ActionButton, actionLinkClass } from "@/components/ui/actions";
import type { CustomerList } from "../queries";

function pageHref(basePath: string, q: string | undefined, page: number): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Arama formu: düz GET, istemci kodu gerektirmez. */
export function SearchForm({ basePath, q }: { basePath: string; q: string | undefined }) {
  return (
    <form action={basePath} method="get" role="search" className="flex gap-2">
      <div className="relative min-w-0 flex-1 sm:max-w-md">
        <ACTION_ICONS.search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Ad, telefon veya e-posta ara"
          aria-label="Misafir ara"
          className="h-11 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-base md:text-sm text-foreground outline-none placeholder:text-slate-500 focus-visible:border-purple-500/60 focus-visible:ring-2 focus-visible:ring-purple-500/25"
        />
      </div>
      <ActionButton action="search" type="submit" className="h-11" />
    </form>
  );
}

export function Pagination({ list, basePath, q, noun = "misafir" }: { list: CustomerList; basePath: string; q: string | undefined; noun?: string }) {
  return (
    <nav aria-label="Sayfalama" className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">
        {list.total} {noun}, sayfa {list.page}/{list.totalPages}
      </span>
      <span className="flex gap-2">
        {list.page > 1 ? (
          <Link className={actionLinkClass("view", { size: "sm" })} href={pageHref(basePath, q, list.page - 1)}>
            Önceki
          </Link>
        ) : null}
        {list.page < list.totalPages ? (
          <Link className={actionLinkClass("view", { size: "sm" })} href={pageHref(basePath, q, list.page + 1)}>
            Sonraki
          </Link>
        ) : null}
      </span>
    </nav>
  );
}
