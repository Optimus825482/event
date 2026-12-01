import { Skeleton } from "@/components/ui/skeleton";

export default function SalesSiteInsightsLoading() {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6" aria-busy="true">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-11 w-64 max-w-full" />
        <Skeleton className="h-11 w-80 max-w-full" />
      </div>
      <Skeleton className="h-11 w-full max-w-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 10 }, (_, index) => (
          <Skeleton key={index} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-64" />
      <Skeleton className="h-48" />
    </div>
  );
}
