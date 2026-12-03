import { Timer } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/ui/actions";
import { ACTION_ICONS, ENTITY_ICONS, SECTION_ICONS, STATUS_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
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
  type BoardView,
} from "../board";
import { StageBadge } from "@/features/planning/components/stage-badge";
import { DemoEventBadge } from "./demo-event-badge";
import { EventRowActions } from "./event-dialogs";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });
const dayFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", timeZone: APP_TIME_ZONE });
const monthFormat = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: APP_TIME_ZONE });

const ACTIVE_TAB_CLASS: Record<BoardTab, string> = {
  planning: "bg-amber-600 text-white",
  upcoming: "bg-green-600 text-white",
  completed: "bg-slate-600 text-white",
};

const TAB_ICONS = {
  planning: STATUS_ICONS.draft,
  upcoming: SECTION_ICONS.events,
  completed: STATUS_ICONS.completed,
} as const satisfies Record<BoardTab, unknown>;

const READY = "gap-1 border-green-500/30 bg-green-500/20 px-2 text-xs text-green-400 hover:bg-green-500/30";
/** Adım için yetki yoksa kullanıcı yalnızca durumu görür. */
const VIEW = "gap-1 border-border bg-muted px-2 text-xs text-muted-foreground hover:bg-muted/80";
const PENDING = "gap-1 border-amber-500/30 bg-amber-500/20 px-2 text-xs text-amber-400 hover:bg-amber-500/30";

function boardHref(tab: BoardTab, search: string | undefined, view: BoardView): string {
  const params = new URLSearchParams();
  params.set("tab", tab);
  if (search) params.set("search", search);
  if (view !== "list") params.set("gorunum", view);
  return `/events?${params.toString()}`;
}

type Props = {
  groups: Record<BoardTab, BoardEvent[]>;
  activeTab: BoardTab;
  search: string | undefined;
  /** Liste satırları ya da kart ızgarası (`gorunum` süzgeci). */
  view: BoardView;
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
  view,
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
      <nav aria-label="Etkinlik durumları" className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 sm:gap-2">
        {BOARD_TABS.map((tab) => {
          const active = tab === activeTab;
          const TabIcon = TAB_ICONS[tab];
          return (
            <Link
              key={tab}
              href={boardHref(tab, search, view)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 sm:gap-2 sm:px-3",
                active ? ACTIVE_TAB_CLASS[tab] : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <TabIcon aria-hidden className="size-4 shrink-0" />
              {BOARD_TAB_CONFIG[tab].label}
              <span className={cn("rounded-full px-2 py-0.5 text-xs", active ? "bg-white/20" : "bg-muted")}>
                {groups[tab].length}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className={cn(SURFACE, "overflow-hidden")}>
        <div className="flex flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3 sm:px-6">
          {activeTab === "planning" && canCreate ? (
            <ActionButton action="create" href="/events/new">
              Yeni Etkinlik
            </ActionButton>
          ) : null}
          <p className="flex-1 text-sm text-muted-foreground">{config.description}</p>
          <div
            role="group"
            aria-label="Görünüm seçimi"
            className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
          >
            {(
              [
                { value: "list", label: "Liste", icon: SECTION_ICONS.list },
                { value: "grid", label: "Kart", icon: SECTION_ICONS.cards },
              ] as const
            ).map(({ value, label, icon: Icon }) => {
              const active = view === value;
              return (
                <Link
                  key={value}
                  href={boardHref(activeTab, search, value)}
                  aria-current={active ? "page" : undefined}
                  title={`${label} görünümü`}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150",
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="h-4 w-4" />
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-12 text-center">
            <ENTITY_ICONS.calendar className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
            <p className="text-muted-foreground">{search ? "Aramanıza uyan etkinlik yok" : config.emptyText}</p>
            {activeTab !== "planning" ? (
              <ActionButton action="open" href={boardHref("planning", search, view)} className="mt-4">
                Planlama Aşamasına Git
              </ActionButton>
            ) : null}
          </div>
        ) : view === "grid" ? (
          <ul className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {rows.map((event) => (
              <BoardCard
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
        ) : (
          <div className="overflow-x-auto">
            <div className="sm:min-w-[72rem]">
              <div className="hidden grid-cols-12 gap-4 border-b border-border px-6 py-4 text-sm font-medium text-muted-foreground sm:grid">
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
              <ul className="divide-y divide-border/60">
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
      {ready ? <STATUS_ICONS.success aria-hidden /> : readOnly ? <ACTION_ICONS.view aria-hidden /> : <ENTITY_ICONS.time aria-hidden />}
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
    <li className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/40 sm:grid sm:grid-cols-12 sm:items-center sm:gap-4 sm:px-6">
      <div className="sm:col-span-2">
        <div className="text-sm font-medium tabular-nums text-foreground">{dateFormat.format(event.startsAt)}</div>
        <div className="mt-1 flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
          <ENTITY_ICONS.time className="h-3 w-3" aria-hidden />
          {timeFormat.format(event.startsAt)}
        </div>
      </div>
      <div className="min-w-0 sm:col-span-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/events/${event.id}`}
            className="line-clamp-2 min-w-0 break-words font-medium text-foreground transition-colors hover:text-blue-400"
          >
            {event.name}
          </Link>
          {event.isDemo ? <DemoEventBadge /> : null}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{event.reservationCount} rezervasyon</p>
        <StageBadge stage={event.planningStage} status={event.status} className="mt-1" />
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:contents">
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
          <span className={cn("text-[10px] font-medium", saleOpen ? "text-emerald-400" : "text-muted-foreground")}>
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
      </div>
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

/** Kart görünümü: tarih bloğu, hazırlık adımları ve işlemlerle kompakt etkinlik kartı. */
function BoardCard({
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
    <li className={cn(SURFACE, SURFACE_PADDING.sm, "flex flex-col p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-lg border border-border bg-muted/60">
            <span className="text-lg font-semibold leading-none text-foreground tabular-nums">
              {dayFormat.format(event.startsAt)}
            </span>
            <span className="mt-0.5 text-[10px] font-medium uppercase text-muted-foreground">
              {monthFormat.format(event.startsAt)}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/events/${event.id}`}
                className="line-clamp-2 min-w-0 break-words font-medium text-foreground transition-colors hover:text-blue-400"
              >
                {event.name}
              </Link>
              {event.isDemo ? <DemoEventBadge /> : null}
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
              <ENTITY_ICONS.time className="h-3 w-3" aria-hidden />
              {dateFormat.format(event.startsAt)} · {timeFormat.format(event.startsAt)}
            </p>
          </div>
        </div>
        <Badge variant="outline" className={type.color}>
          {type.label}
        </Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StageBadge stage={event.planningStage} status={event.status} />
        {tab === "upcoming" ? (
          countdown ? (
            <Badge className="gap-1 border-blue-500/30 bg-blue-500/20 text-blue-400">
              <Timer aria-hidden />
              {countdown}
            </Badge>
          ) : (
            <Badge className="border-green-500/30 bg-green-500/20 text-green-400">Başladı</Badge>
          )
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground">{event.reservationCount} rezervasyon</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-3">
        <div className="flex justify-center">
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
        <div className="flex flex-col items-center gap-1">
          <StepBadge
            eventName={event.name}
            step="satış sitesi"
            ready={salesSiteReady}
            label="Tamam"
            readOnly={!canViewSalesSite}
            href={canViewSalesSite ? `/sales-site/${event.id}` : null}
          />
          <span className={cn("text-[10px] font-medium", saleOpen ? "text-emerald-400" : "text-muted-foreground")}>
            {saleOpen ? "Satışta" : "Kapalı"}
          </span>
        </div>
        <div className="flex justify-center">
          <StepBadge
            eventName={event.name}
            step="davetiye"
            ready={invitationReady}
            label="Tamam"
            readOnly={!canViewInvitation}
            href={canViewInvitation ? `/events/${event.id}/invitation` : null}
          />
        </div>
      </div>

      <div className="mt-auto flex justify-end border-t border-border/60 pt-3">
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
