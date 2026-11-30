import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { db } from "@/db/client";
import { can } from "@/features/auth/policy";
import { requirePolicyActor } from "@/features/auth/permissions";
import { CustomerForm } from "@/features/customers/components/customer-form";
import { SearchForm } from "@/features/customers/components/customer-list";
import { CustomerStatsHeader } from "@/features/customers/components/customer-stats";
import { GuestList } from "@/features/customers/components/guest-list";
import { getCustomerStats, searchCustomers } from "@/features/customers/queries";

export const metadata: Metadata = { title: "Misafirler | EventFlow" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Misafirler: Casino'nun kendi kayıtları (`customers` tablosu). İstatistik, arama, liste, yeni kayıt ve
 * "Yeni Not" tek sayfadadır; eski `/customers` listesi buraya yönlenir. Geçmiş notlar ve düzenleme
 * misafir sayfasındadır (`/customers/[id]`).
 */
export default async function GuestsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePolicyActor();
  if (!can(actor, "customers", "view")) notFound();

  const params = await searchParams;
  const q = first(params.q)?.trim() || undefined;
  const parsedPage = Number(first(params.page));
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const [list, stats] = await Promise.all([searchCustomers(db, actor, { q, page }), getCustomerStats(db, actor)]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Misafirler"
        description="Casino misafir kayıtları: iletişim, VIP ve kara liste durumu, rezervasyon geçmişi ve notlar."
        icon={<UserRound className="size-8 text-purple-400" />}
      />
      <CustomerStatsHeader stats={stats} />
      <SearchForm basePath="/guests" q={q} />
      <GuestList list={list} q={q} canAddNote={can(actor, "customers", "edit")} />
      {can(actor, "customers", "create") ? (
        <section aria-labelledby="new-guest" className="space-y-3 rounded-xl border border-slate-700 bg-slate-800/50 p-5">
          <h2 id="new-guest" className="text-lg font-medium">
            Yeni misafir
          </h2>
          <CustomerForm />
        </section>
      ) : null}
    </div>
  );
}
