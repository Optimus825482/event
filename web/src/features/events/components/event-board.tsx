import { Calendar, CheckCircle2, Clock, Eye, Plus, Timer } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  BOARD_TABS,
  BOARD_TAB_CONFIG,
  countdownLabel,
  eventTypeBadge,
  hasInvitation,
  hasSalesSite,
  hasVenue,
  type BoardEvent,
  type BoardTab,
} from "../board";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { DemoEventBadge } from "./demo-event-badge";
import { EventRowActions } from "./event-dialogs";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

const ACTIVE_TAB_CLASS: Record<BoardTab, string> = {
  planning: "bg-amber-600 text-white",
  upcoming: "bg-green-600 text-white",
  completed: "bg-slate-600 text-white",
};

const READY = "gap-1 border-green-500/30 bg-green-500/20 px-2 text-[11px] text-green-400 hover:bg-green-500/30";
/** Adım için yetki yoksa kullanıcı yalnızca durumu görür. */
const VIEW = "gap-1 border-slate-500/30 bg-slate-500/20 px-2 text-[11px] text-slate-300 hover:bg-slate-500/30";
const PENDING = "gap-1 border-amber-500/30 bg-amber-500/20 px-2 text-[11px] text-amber-400 hover:bg-amber-500/30";

function tabHref(tab: BoardTab, search: string | undefined): string {
  const params = new URLSearchParams();
  params.set("tab", tab);
  if (search) params.set("search", search);
  return `/events?${params.toString()}`;
}

type Props = {
  groups: Record<BoardTab, BoardEvent[]>;
  activeTab: BoardTab;
  search: string | undefined;
  now: Date;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /** Alan düzeni ve ekip ataması F&B'nin işidir; diğer departmanlar yalnızca hazırlık durumunu görür. */
  canEditVenue: boolean;
  /** Satış sitesi yalnızca entertainment (ve admin) tarafından görüntülenebilir. */
  canViewSalesSite: boolean;
  canViewInvitation: boolean;
};

/** Eski etkinlik listesi: üç durum sekmesi, 12 sütunlu satırlar, hazırlık ve geri sayım rozetleri. */
export function EventBoard({
  groups,
  activeTab,
  search,
  now,
  canCreate,
  canEdit,
  canDelete,
  canEditVenue,
  canViewSalesSite,
  canViewInvitation,
}: Props) {
  const rows = groups[activeTab];
  const config = BOARD_TAB_CONFIG[activeTab];
  const hasCountdown = activeTab === "upcoming";
  return (
    <div className="space-y-6">
      <nav aria-label="Etkinlik durumları" className="flex gap-2 rounded-lg border border-slate-700 bg-slate-800/50 p-1">
        {BOARD_TABS.map((tab) => {
          const active = tab === activeTab;
          return (
            <Link
              key={tab}
              href={tabHref(tab, search)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-all",
                active ? ACTIVE_TAB_CLASS[tab] : "text-slate-400 hover:bg-slate-700/50 hover:text-white",
              )}
            >
              {BOARD_TAB_CONFIG[tab].label}
              <span className={cn("rounded-full px-2 py-0.5 text-xs", active ? "bg-white/20" : "bg-slate-700")}>
                {groups[tab].length}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800/50">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-700/50 px-6 py-3">
          {activeTab === "planning" && canCreate ? (
            <Link
              href="/events/new"
              className={cn(buttonVariants(), "bg-emerald-600 text-white hover:bg-emerald-700")}
            >
              <Plus aria-hidden className="h-4 w-4" />
              Yeni Etkinlik
            </Link>
          ) : null}
          <p className="flex-1 text-center text-sm text-slate-500">{config.description}</p>
        </div>

        {rows.length === 0 ? (
          <div className="py-12 text-center">
            <Calendar className="mx-auto mb-4 h-12 w-12 text-slate-600" aria-hidden />
            <p className="text-slate-400">{search ? "Aramanıza uyan etkinlik yok" : config.emptyText}</p>
            {activeTab !== "planning" ? (
              <Link
                href={tabHref("planning", search)}
                className={cn(buttonVariants({ variant: "outline" }), "mt-4 border-slate-600 bg-transparent")}
              >
                Planlama Aşamasına Git
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[72rem]">
              <div className="grid grid-cols-12 gap-4 border-b border-slate-700 px-6 py-4 text-sm font-medium text-slate-400">
                <div className="col-span-2">Tarih & Saat</div>
                <div className="col-span-3">Etkinlik</div>
                <div className="col-span-1 text-center">Tür</div>
                <div className="col-span-1 text-center">Temel</div>
                <div className="col-span-1 text-center">Salon</div>
                <div className="col-span-1 text-center" title="Satış Sitesi">
                  Satış
                </div>
                <div className="col-span-1 text-center">Davetiye</div>
                {hasCountdown ? <div className="col-span-1 text-center">Geri Sayım</div> : null}
                <div className={cn("text-center", hasCountdown ? "col-span-1" : "col-span-2")}>İşlem</div>
              </div>
              <ul className="divide-y divide-slate-700/50">
                {rows.map((event) => (
                  <BoardRow
                    key={event.id}
                    event={event}
                    tab={activeTab}
                    now={now}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    canEditVenue={canEditVenue}
                    canViewSalesSite={canViewSalesSite}
                    canViewInvitation={canViewInvitation}
                  />
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Adım rozeti: tamamsa yeşil onay, değilse amber "eksik"; link yoksa yalnızca durum gösterilir. */
function StepBadge({
  eventName,
  step,
  ready,
  label,
  pendingLabel,
  readOnly,
  href,
}: {
  eventName: string;
  step: string;
  ready: boolean;
  label: string;
  pendingLabel?: string;
  readOnly?: boolean;
  href: string | null;
}) {
  const text = ready ? label : (pendingLabel ?? (readOnly ? "Bekliyor" : "Eksik"));
  const title = `${eventName} ${step}: ${ready ? "tamam" : readOnly ? "hazır değil" : "eksik"}`;
  const badge = (
    <Badge className={ready ? READY : readOnly ? VIEW : PENDING}>
      {ready ? <CheckCircle2 aria-hidden /> : readOnly ? <Eye aria-hidden /> : <Clock aria-hidden />}
      {text}
    </Badge>
  );
  if (!href) {
    return (
      <span title={title} aria-label={title}>
        {badge}
      </span>
    );
  }
  return (
    <Link href={href} title={title} aria-label={title}>
      {badge}
    </Link>
  );
}

function BoardRow({
  event,
  tab,
  now,
  canEdit,
  canDelete,
  canEditVenue,
  canViewSalesSite,
  canViewInvitation,
}: {
  event: BoardEvent;
  tab: BoardTab;
  now: Date;
  canEdit: boolean;
  canDelete: boolean;
  canEditVenue: boolean;
  canViewSalesSite: boolean;
  canViewInvitation: boolean;
}) {
  const type = eventTypeBadge(event.eventType);
  const countdown = countdownLabel(event.startsAt, now);
  const venueReady = hasVenue(event);
  const salesSiteReady = hasSalesSite(event);
  const invitationReady = hasInvitation(event);
  const readOnly = event.status === "completed" || event.status === "cancelled";
  const saleOpen = event.planningStage === "on_sale";
  const venueHref = `/events/${event.id}/${venueReady || readOnly || !canEditVenue ? "organization" : "venue"}`;
  return (
    <li className="grid grid-cols-12 items-center gap-4 px-6 py-4 transition-colors hover:bg-slate-800/50">
      <div className="col-span-2">
        <div className="text-sm font-medium text-white">{dateFormat.format(event.startsAt)}</div>
        <div className="mt-1 flex items-center gap-1 text-xs text-slate-400">
          <Clock className="h-3 w-3" aria-hidden />
          {timeFormat.format(event.startsAt)}
        </div>
      </div>
      <div className="col-span-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/events/${event.id}`} className="font-medium text-white transition-colors hover:text-blue-400">
            {event.name}
          </Link>
          {event.isDemo ? <DemoEventBadge /> : null}
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{event.reservationCount} rezervasyon</p>
        <StageBadge stage={event.planningStage} status={event.status} className="mt-1" />
      </div>
      <div className="col-span-1 flex justify-center">
        <Badge variant="outline" className={type.color}>
          {type.label}
        </Badge>
      </div>
      <div className="col-span-1 flex justify-center">
        <StepBadge
          eventName={event.name}
          step="temel bilgileri"
          ready
          label="Tamam"
          href={`/events/${event.id}`}
        />
      </div>
      <div className="col-span-1 flex justify-center">
        <StepBadge
          eventName={event.name}
          step="salon düzeni"
          ready={venueReady}
          label="Tamam"
          pendingLabel={readOnly || !canEditVenue ? "Bekliyor" : "Eksik"}
          readOnly={readOnly || !canEditVenue}
          href={venueHref}
        />
      </div>
      <div className="col-span-1 flex flex-col items-center gap-1">
        <StepBadge
          eventName={event.name}
          step="satış sitesi"
          ready={salesSiteReady}
          label="Tamam"
          readOnly={!canViewSalesSite}
          href={canViewSalesSite ? `/sales-site/${event.id}` : null}
        />
        <span className={cn("text-[10px] font-medium", saleOpen ? "text-emerald-400" : "text-slate-500")}>
          {saleOpen ? "Satışta" : "Kapalı"}
        </span>
      </div>
      <div className="col-span-1 flex justify-center">
        <StepBadge
          eventName={event.name}
          step="davetiye"
          ready={invitationReady}
          label="Tamam"
          readOnly={!canViewInvitation}
          href={canViewInvitation ? `/events/${event.id}/invitation` : null}
        />
      </div>
      {tab === "upcoming" ? (
        <div className="col-span-1 flex justify-center">
          {countdown ? (
            <Badge className="gap-1 border-blue-500/30 bg-blue-500/20 text-blue-400">
              <Timer aria-hidden />
              {countdown}
            </Badge>
          ) : (
            <Badge className="border-green-500/30 bg-green-500/20 text-green-400">Başladı</Badge>
          )}
        </div>
      ) : null}
      <div className={tab === "upcoming" ? "col-span-1" : "col-span-2"}>
        <EventRowActions
          event={{
            id: event.id,
            name: event.name,
            description: event.description,
            startsAt: event.startsAt.toISOString(),
            endsAt: event.endsAt ? event.endsAt.toISOString() : null,
            eventType: event.eventType,
            artistName: event.artistName,
            reservationEnabled: event.reservationEnabled,
          }}
          canEdit={canEdit}
          canDelete={canDelete}
          deletable={event.status === "draft" && event.reservationCount === 0}
          editable={event.status !== "completed" && event.status !== "cancelled"}
        />
      </div>
    </li>
  );
}
