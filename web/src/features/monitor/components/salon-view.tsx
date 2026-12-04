"use client";

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import type { FloorPlan3DProps } from "@/features/venue/components/floor-plan-3d";
import { FloorPlanView } from "@/features/venue/components/floor-plan-view";
import { FILL_LEGEND, FILL_STEPS, salonPlanProps } from "../salon-colors";
import type { EventMonitor } from "../snapshot";
import { useEventMonitor } from "./monitor-event-provider";
import { CasinoTables, ReservationsSection } from "./salon-reservations";
import { TableSheet } from "./table-sheet";
import { useMonitorReservations } from "./use-monitor-reservations";

/** Kroki yüksekliği (px): 2B ve 3B aynı; telefonda sayfanın geri kalanı kaydırılabilir kalır. */
const PLAN_HEIGHT = 380;

export const CONTEXT_LOST_NOTE = "3B görünüm kapatıldı, 2B krokiye dönüldü.";
export const NO_WEBGL_NOTE = "Bu cihazda 3B görünüm açılamadı, 2B krokiye dönüldü.";
export const LOAD_FAILED_NOTE = "3B görünüm yüklenemedi, 2B krokiye dönüldü.";

const nf = new Intl.NumberFormat("tr-TR");

type Plan3DComponent = ComponentType<FloorPlan3DProps>;
type Mode = "2d" | "loading" | "3d";

/** WebGL (2 ya da 1) var mı? Deneme bağlamı hemen bırakılır (iOS'ta eşzamanlı bağlam sayısı sınırlı). */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** 3B sahnenin çizimi ya da tembel parçası hata verirse 2B'ye dönülür; sayfa çökmez. */
class Plan3DBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Summary({ monitor }: { monitor: EventMonitor }) {
  const o = monitor.occupancy;
  const items: Array<{ key: string; label: string; value: number }> = [
    { key: "capacity", label: "Toplam koltuk", value: o.capacity },
    { key: "sold", label: "Satılan", value: o.sold },
    { key: "held", label: "Tutulan", value: o.held },
    { key: "casino", label: "Casino misafiri", value: o.casinoGuests },
    { key: "free", label: "Boş koltuk", value: o.free },
  ];
  if (monitor.event.isLive) items.push({ key: "checkedIn", label: "Giren", value: o.checkedIn });
  return (
    <dl data-testid="salon-summary" aria-label="Salon özeti" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {items.map((item) => (
        <div key={item.key} data-summary={item.key} className="flex min-w-0 flex-col gap-1 rounded-xl bg-card px-3 py-2.5 ring-1 ring-white/10">
          <dt className="truncate text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-xl font-semibold leading-none tabular-nums">{nf.format(item.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Legend() {
  return (
    <ul aria-label="Salon açıklaması" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {FILL_LEGEND.map((step) => (
        <li key={step.label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-sm ring-1 ring-white/15" style={{ backgroundColor: step.color }} />
          {step.label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-sm border-2 border-white" style={{ backgroundColor: FILL_STEPS[2] }} />
        Casino (çerçeveli)
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-sm opacity-35" style={{ backgroundColor: FILL_STEPS[2] }} />
        Kapalı (soluk)
      </li>
    </ul>
  );
}

function Loading() {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-12">
      <p role="status" className="sr-only">
        Salon yükleniyor
      </p>
      <div aria-hidden="true" className="contents">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
        <Skeleton className="rounded-xl" style={{ height: PLAN_HEIGHT }} />
      </div>
    </div>
  );
}

function Salon({ monitor }: { monitor: EventMonitor }) {
  const { lastUpdatedAt } = useEventMonitor();
  const reservations = useMonitorReservations(monitor.event.id, lastUpdatedAt);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("2d");
  const [Plan3D, setPlan3D] = useState<Plan3DComponent | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** Otomatik açılışta 3B yüklenirken kullanıcı hâlâ 2B krokiyi görür (yer tutucu yok). */
  const [autoLoading, setAutoLoading] = useState(false);
  /** Kullanıcı bilerek 2B'yi seçtiyse otomatik 3B bir daha denenmez (oturum boyunca, bileşen durumunda). */
  const chose2D = useRef(false);
  const autoTried = useRef(false);
  /** 3B kendiliğinden açıldıysa (kullanıcı 3B düğmesine hiç basmadı) hata ve bağlam kaybı sessizce 2B'ye döner; ilk elle geçişte kalkar. */
  const autoOpened = useRef(false);
  /** Her 3B isteği numaralanır: geç gelen yükleme, bu arada 2B'ye dönülmüşse 3B'yi açmaz. */
  const request = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const planProps = useMemo(() => salonPlanProps(monitor.tables), [monitor.tables]);
  const selected = selectedId ? (monitor.tables.find((t) => t.id === selectedId) ?? null) : null;
  const allClosed = monitor.tables.length > 0 && planProps.disabledIds.length === monitor.tables.length;

  /** 3B sahne açıkken true; bilinçli 2B dönüşünde önce kapanır, sökülürken gelen geç olaylar not göstermez. */
  const live3D = useRef(false);
  const backTo2D = useCallback((message: string | null) => {
    request.current += 1;
    live3D.current = false;
    setAutoLoading(false);
    setMode("2d");
    setNote(message);
  }, []);
  const onContextLost = useCallback(() => {
    if (live3D.current) backTo2D(autoOpened.current ? null : CONTEXT_LOST_NOTE);
  }, [backTo2D]);
  const onRenderError = useCallback(() => {
    if (live3D.current) backTo2D(autoOpened.current ? null : LOAD_FAILED_NOTE);
  }, [backTo2D]);

  // Seçili masa görüntüden kalkarsa seçim bırakılır (çizim sırasında durum ayarı): masa geri gelince sayfa
  // kendiliğinden yeniden açılmaz.
  if (selectedId !== null && selected === null) setSelectedId(null);

  /** `auto`: açılışta kendiliğinden denenir; başarısızlıkta not gösterilmez, 2B kalır. */
  const open3D = (auto = false) => {
    autoOpened.current = auto;
    setNote(null);
    setSelectedId(null);
    if (!hasWebGL()) {
      backTo2D(auto ? null : NO_WEBGL_NOTE);
      return;
    }
    const id = ++request.current;
    setAutoLoading(auto);
    setMode("loading");
    // three.js parçası yalnızca bu dokunuşta indirilir; ilk boyamada yüklenmez.
    import("@/features/venue/components/floor-plan-3d").then(
      (mod) => {
        if (!mounted.current || id !== request.current) return;
        live3D.current = true;
        setAutoLoading(false);
        setPlan3D(() => mod.FloorPlan3D);
        setMode("3d");
      },
      () => {
        if (!mounted.current || id !== request.current) return;
        backTo2D(auto ? null : LOAD_FAILED_NOTE);
      },
    );
  };

  // Salon varsayılan olarak 3B açılır (bir kez); masa yoksa denenmez, kullanıcı 2B'yi seçtiyse yeniden denenmez.
  const hasTables = monitor.tables.length > 0;
  useEffect(() => {
    if (!hasTables || autoTried.current || chose2D.current) return;
    autoTried.current = true;
    open3D(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- açılışta bir kez; open3D her çizimde yeniden kurulur
  }, [hasTables]);

  if (monitor.tables.length === 0) {
    return (
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-12">
        <Summary monitor={monitor} />
        <EmptyState
          icon={<ENTITY_ICONS.table />}
          title="Bu etkinlikte henüz masa yok"
          description="Masalar yerleştirildiğinde doluluk krokisi burada görünür."
        />
      </div>
    );
  }

  // Başlık ve düğme ekrandakini anlatır: otomatik yükleme sürerken 2B kroki görünür.
  const in3D = mode === "3d" || (mode === "loading" && !autoLoading);

  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-12">
      <Summary monitor={monitor} />

      <section aria-labelledby="salon-plan-title" className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-white/10 sm:p-4">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <h2 id="salon-plan-title" className="min-w-0 truncate text-sm font-medium text-muted-foreground">
            {in3D ? "3B görünüm" : "Doluluk krokisi"}
          </h2>
          <Button variant="info" className="min-h-11 shrink-0" onClick={
              in3D
                ? () => {
                    chose2D.current = true;
                    autoOpened.current = false;
                    backTo2D(null);
                  }
                : () => open3D()
            }>
            {in3D ? "2B kroki" : "3B görünüm"}
          </Button>
        </div>

        {/* Canlı bölge hep yerinde durur (gizli bölgeye eklenen metin okunmayabilir); not yalnızca varsa görünür. */}
        <div role="status">
          {note ? <p className="rounded-lg bg-white/5 px-3 py-2 text-sm text-foreground">{note}</p> : null}
        </div>

        {/* Kroki içindeki sürükleme/yakınlaştırma sayfayı kaydırmaz; kroki görünüm genişliğine sığar. */}
        <div data-testid="salon-plan" className="w-full min-w-0 overflow-hidden overscroll-contain [&_canvas]:touch-none">
          {mode === "3d" && Plan3D ? (
            <Plan3DBoundary onError={onRenderError}>
              <Plan3D
                plan={monitor.plan}
                {...planProps}
                height={PLAN_HEIGHT}
                ariaLabel="Salon"
                lowPower
                onContextLost={onContextLost}
              />
            </Plan3DBoundary>
          ) : mode === "loading" && !autoLoading ? (
            <div
              aria-busy="true"
              className="flex items-center justify-center rounded-lg bg-slate-900 text-sm text-slate-400"
              style={{ height: PLAN_HEIGHT }}
            >
              3B görünüm yükleniyor…
            </div>
          ) : (
            <FloorPlanView
              plan={monitor.plan}
              {...planProps}
              selectedId={selectedId}
              onSelect={setSelectedId}
              height={PLAN_HEIGHT}
              ariaLabel="Salon doluluk krokisi"
            />
          )}
        </div>

        <Legend />
        {allClosed ? <p className="text-sm text-muted-foreground">Tüm masalar kapalı.</p> : null}
      </section>

      <CasinoTables query={reservations} onSelect={setSelectedId} />
      <ReservationsSection query={reservations} />

      <TableSheet table={selected} onClose={() => setSelectedId(null)} reservations={reservations.data?.reservations} reservationsLoading={reservations.isPending} />
    </div>
  );
}

/** Salon ekranı: "salon nerede boş?" — özet, doluluk krokisi (2B varsayılan, isteğe bağlı güvenli 3B) ve masa ayrıntısı. */
export function SalonView() {
  const { monitor, isError, refresh } = useEventMonitor();
  if (!monitor) {
    if (isError) {
      return (
        <div className="lg:col-span-12">
          <EmptyState
            title="Salon bilgisi alınamadı"
            description="Bağlantı kurulunca yeniden denenir."
            action={
              <Button variant="neutral" className="min-h-11" onClick={refresh}>
                Yeniden dene
              </Button>
            }
          />
        </div>
      );
    }
    return <Loading />;
  }
  return <Salon monitor={monitor} />;
}
