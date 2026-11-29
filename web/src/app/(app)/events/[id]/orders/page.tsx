import { ArrowLeft, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { PageContainer } from "@/components/ui/PageContainer";
import { buttonVariants } from "@/components/ui/button";
import { requirePolicyActor } from "@/features/auth/permissions";
import { EventSectionNav } from "@/features/events/components/event-section-nav";
import { visibleEventSections } from "@/features/events/sections";
import { OrdersLive } from "@/features/ticketing/components/orders-table";
import { loadOrdersOverview } from "@/features/ticketing/loaders";

export const metadata: Metadata = { title: "Siparişler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function EventOrdersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const search = first(sp.q)?.trim() || undefined;
  // Yükleyici yetkisizlikte 403, geçersiz kimlik / olmayan etkinlikte 404 üretir.
  const [overview, actor] = await Promise.all([loadOrdersOverview(id, search), requirePolicyActor()]);

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <Link
            href={`/events/${id}`}
            className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            {overview.eventName}
          </Link>
          <PageHeader
            title="Siparişler"
            description="Online bilet siparişleri, masa doluluğu ve satış toplamları."
            className="mb-0"
            actions={
              <form role="search" className="flex items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    name="q"
                    defaultValue={search ?? ""}
                    placeholder="PNR veya alıcı ara"
                    aria-label="Sipariş ara"
                    className="h-10 w-56 rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
                <button type="submit" className={buttonVariants({ variant: "outline" })}>
                  Ara
                </button>
                {search ? (
                  <Link href={`/events/${id}/orders`} className={buttonVariants({ variant: "ghost" })}>
                    Temizle
                  </Link>
                ) : null}
              </form>
            }
          />
        </div>
        <EventSectionNav eventId={id} sections={visibleEventSections(actor)} active="orders" />
        <OrdersLive initial={overview} search={search} />
      </div>
    </PageContainer>
  );
}
