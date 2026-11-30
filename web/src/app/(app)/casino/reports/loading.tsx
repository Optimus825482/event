import { Skeleton } from "@/components/ui/skeleton";

export default function CasinoReportsLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-5xl space-y-4">
      <span className="sr-only">Raporlar yükleniyor…</span>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
