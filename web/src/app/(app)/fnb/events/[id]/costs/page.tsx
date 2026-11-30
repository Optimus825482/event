import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { db } from "@/db/client";
import { formatMoney } from "@/features/archive/format";
import { requirePolicyActor } from "@/features/auth/permissions";
import { ItemsSection } from "@/features/finance/components/items-section";
import { canManageFnbCosts, getFnbCosts } from "@/features/finance/fnb-costs-service";
import { DomainError } from "@/lib/action";
import { isUuid } from "@/lib/identifiers";
import { APP_TIME_ZONE } from "@/lib/time-zone";

export const metadata: Metadata = { title: "F&B Giderleri | EventFlow" };

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: APP_TIME_ZONE });

/**
 * F&B > Etkinlik > Giderler: F&B yöneticisi menü, içecek ve personel maliyetlerini girer. Kalemler
 * Entertainment'ın finans tablosuna kendiliğinden yansır; F&B finansın geri kalanını görmez.
 */
export default async function FnbEventCostsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePolicyActor();
  // Yetkisiz kullanıcıya sayfanın varlığı sızdırılmaz.
  if (!isUuid(id) || !canManageFnbCosts(actor)) notFound();
  const overview = await getFnbCosts(db, actor, id).catch((error: unknown) => {
    if (error instanceof DomainError && error.code === "not_found") notFound();
    throw error;
  });
  const { people, totals, currency } = overview;
  const tiles = [
    { label: "Beklenen kişi", value: String(people.expected), hint: `${people.sellableSeats} bilet + ${people.casinoCapacity} Casino` },
    { label: "Gelen kişi", value: String(people.attended), hint: "Kapıdan giren ve karşılanan misafir" },
    { label: "Tahmini gider", value: formatMoney(totals.estimated, currency), hint: "Kişi başı kalemler beklenen kişiyle" },
    { label: "Gerçekleşen gider", value: formatMoney(totals.actual, currency), hint: "Girilen ya da gelen kişiyle hesaplanan" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <Link
          href="/fnb/events"
          className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Etkinlikler
        </Link>
        <PageHeader
          title={`Giderler · ${overview.event.name}`}
          description={`${dateFormat.format(new Date(overview.event.startsAt))} · Menü, içecek ve personel maliyetleri. Girdiğiniz kalemler Entertainment finans tablosuna yansır.`}
          className="mb-0"
        />
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="min-w-0 rounded-xl border border-border bg-card p-4 text-card-foreground">
            <dt className="text-sm text-muted-foreground">{tile.label}</dt>
            <dd className="mt-1 text-xl font-semibold break-words tabular-nums">{tile.value}</dd>
            <dd className="mt-1 text-xs break-words text-muted-foreground tabular-nums">{tile.hint}</dd>
          </div>
        ))}
      </dl>

      <ItemsSection
        variant="fnb"
        eventId={overview.event.id}
        currency={currency}
        items={overview.items.map((item) => ({ ...item, direction: "expense" as const, source: "fnb" as const }))}
        expectedPeople={people.expected}
        today={overview.today}
        permissions={{ create: true, edit: true, delete: true }}
        footnote="Kişi başı kalemlerde tahmini tutar beklenen kişi sayısıyla, gerçekleşen tutar kapıdan giren kişi sayısıyla hesaplanır; fatura kesinleşince gerçekleşen tutarı elle girebilirsiniz."
      />
    </div>
  );
}
