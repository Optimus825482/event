import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { ACTION_ICONS, ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_INSET } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { loadCheckInPlan } from "@/features/check-in/plan-queries";
import { RESERVATION_STATUS_LABELS } from "@/features/reservations/labels";
import { FloorPlanSwitcher } from "@/features/venue/components/floor-plan-switcher";

export const metadata: Metadata = { title: "Alan planı | EventFlow" };

type Params = Promise<{ eventId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CheckInPlanPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const masa = first(sp.masa);
  const { plan, statuses, focus } = await loadCheckInPlan(eventId, masa);

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href={`/check-in/${eventId}`}
        className="mb-3 inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
      >
        <ACTION_ICONS.back className="h-4 w-4" aria-hidden="true" />
        Kapı girişine dön
      </Link>
      <PageHeader
        title="Alan planı"
        description={plan.eventName}
        icon={<ENTITY_ICONS.organizationArea className="text-emerald-400" />}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <FloorPlanSwitcher
          plan={plan}
          statuses={statuses}
          selectedId={focus?.table.id ?? null}
          height={520}
          ariaLabel={`${plan.eventName} alan planı`}
        />
        <aside aria-label="Masa ayrıntısı" className="space-y-3">
          {focus ? (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <p className="flex items-center gap-2 text-sm text-emerald-300">
                <ENTITY_ICONS.location className="h-4 w-4" aria-hidden="true" />
                Seçili masa
              </p>
              <p className="text-3xl font-bold text-white">Masa {focus.table.label}</p>
              <p className="flex items-center gap-2 text-sm text-slate-300">
                <ENTITY_ICONS.team className="h-4 w-4" aria-hidden="true" />
                {focus.table.capacity} kişilik{focus.table.isLoca ? " · Loca" : ""}
              </p>
              {focus.guests.length === 0 ? (
                <p className="text-sm text-slate-400">Bu masada rezervasyon yok.</p>
              ) : (
                <ul className="space-y-2">
                  {focus.guests.map((g) => (
                    <li key={g.reservationId} className={cn(SURFACE_INSET, "p-2 text-sm")}>
                      <p className="font-medium text-white">{g.guestName}</p>
                      <p className="text-slate-400">
                        {g.guestCount} kişi · {RESERVATION_STATUS_LABELS[g.status]}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className={cn(SURFACE, "p-4 text-sm text-slate-400")}>
              {masa ? `"${masa}" masası bu planda bulunamadı.` : "Masa aramak için plandaki arama kutusunu kullanın."}
            </div>
          )}
          <p className="text-xs text-slate-500">
            Renkler: gri boş, amber beklemede, yeşil onaylı, mavi giriş yapıldı. Kırmızı yalnızca iptal/engel
            durumunu gösterir.
          </p>
        </aside>
      </div>
    </div>
  );
}
