import { Skeleton } from "@/components/ui/skeleton";

export default function CasinoHostLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-3xl space-y-5">
      <span className="sr-only">Karşılama yükleniyor…</span>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
