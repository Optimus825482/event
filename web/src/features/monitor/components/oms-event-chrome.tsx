"use client";

import { usePathname } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { OMS_BASE_PATH, OMS_TABS, omsHref, type OmsTab } from "../constants";
import { countdownLabel } from "../summary";
import { LiveIndicator } from "./live-indicator";
import { useEventMonitor } from "./monitor-event-provider";
import { OmsRail } from "./oms-rail";
import { OmsShell } from "./oms-shell";
import { OmsTabBar } from "./oms-tab-bar";
import { OmsTopBar } from "./oms-top-bar";

const DATE = new Intl.DateTimeFormat("tr-TR", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Yol adından etkin sekme: özet dışındaki sekmeler kendi bölümüyle başlar; geri kalanı Özet'tir. */
export function activeTabFor(pathname: string | null, eventId: string): OmsTab {
  if (!pathname) return "ozet";
  const match = OMS_TABS.find((t) => {
    if (t.segment === "") return false;
    const href = omsHref(eventId, t.key);
    return pathname === href || pathname.startsWith(`${href}/`);
  });
  return match?.key ?? "ozet";
}

function subtitleFor(startsAt: string): string {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "";
  const countdown = countdownLabel(startsAt, new Date());
  return countdown ? `${DATE.format(date)} · ${countdown}` : DATE.format(date);
}

/** Etkinlik sekmelerinin ortak çerçevesi: üst çubuk (ad, canlı durum, geri), alt sekme çubuğu ve masaüstü rayı. */
export function OmsEventChrome({ eventId, children }: { eventId: string; children: ReactNode }) {
  const pathname = usePathname();
  const { monitor, status, lastUpdatedAt } = useEventMonitor();
  const active = activeTabFor(pathname, eventId);
  const startsAt = monitor?.event.startsAt;
  // Geri sayım her anlık görüntü güncellemesinde yeniden hesaplanır (gece yarısı geçişi için zamanlayıcı gerekmez).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const subtitle = useMemo(() => (startsAt ? subtitleFor(startsAt) : undefined), [startsAt, lastUpdatedAt]);
  return (
    <OmsShell
      topBar={
        <OmsTopBar
          title={monitor?.event.name ?? "Etkinlik yükleniyor"}
          subtitle={subtitle}
          backHref={OMS_BASE_PATH}
          status={<LiveIndicator status={status} lastUpdatedAt={lastUpdatedAt} />}
        />
      }
      rail={<OmsRail eventId={eventId} active={active} />}
      tabBar={<OmsTabBar eventId={eventId} active={active} />}
    >
      {children}
    </OmsShell>
  );
}
