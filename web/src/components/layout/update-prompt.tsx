"use client";

import { useEffect, useReducer } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ACTION_ICONS } from "@/components/ui/icons";
import { APP_BUILD, buildLabel, normalizeBuild } from "@/lib/app-build";
import { dismissUpdate, initialUpdateState, onControllerChange, onServerBuild, type UpdatePromptState } from "./update-prompt-state";

type Action = { type: "controllerchange" } | { type: "dismiss" } | { type: "server-build"; build: string | null };

function reducer(state: UpdatePromptState, action: Action): UpdatePromptState {
  if (action.type === "controllerchange") return onControllerChange(state);
  if (action.type === "server-build") return onServerBuild(state, APP_BUILD, action.build);
  return dismissUpdate(state);
}

/** Açık sekme sunucuyu bu aralıkla yoklar; ayrıca sekme öne geldiğinde ve bağlantı döndüğünde. */
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

async function fetchServerBuild(signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch("/api/version", { cache: "no-store", signal });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null && "build" in body ? normalizeBuild(body.build) : null;
  } catch {
    // Çevrimdışı, oturum bitmiş ya da dağıtım sürüyor: sonraki yoklamada yeniden denenir.
    return null;
  }
}

/**
 * Sistem güncellendiğinde alt sağda küçük bir istem gösterir. Sayfa asla kendiliğinden yenilenmez:
 * çevrimdışı check-in kuyruğunda bekleyen kayıtlar ya da yarım kalmış bir form olabilir; yalnızca
 * "Yenile" tıklanınca yenilenir.
 */
export function UpdatePrompt() {
  // Açılışta denetleyici yoksa ilk `controllerchange` ilk kurulumdur, güncelleme değil.
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initialUpdateState(typeof navigator !== "undefined" && "serviceWorker" in navigator && navigator.serviceWorker.controller !== null),
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    const onChange = () => dispatch({ type: "controllerchange" });
    container.addEventListener("controllerchange", onChange);
    return () => container.removeEventListener("controllerchange", onChange);
  }, []);

  useEffect(() => {
    // Numarasız derleme (yerel geliştirme): karşılaştıracak bir şey yok, sunucu yoklanmaz.
    if (!APP_BUILD) return;
    const controller = new AbortController();
    const check = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      void fetchServerBuild(controller.signal).then((build) => {
        if (!controller.signal.aborted) dispatch({ type: "server-build", build });
      });
    };
    check();
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);

  if (!state.visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom,0px),calc(var(--install-banner-h,0px)+0.75rem))] z-[100] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border border-white/10 bg-popover px-4 py-3 shadow-overlay"
    >
      <ACTION_ICONS.refresh className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
      <span className="text-sm font-medium text-white">
        Sistem güncellendi
        {state.serverBuild && <span className="ml-1.5 font-normal text-slate-400">{buildLabel(state.serverBuild)}</span>}
      </span>
      <ActionButton action="refresh" variant="default" size="sm" onClick={() => window.location.reload()} />
      <ActionButton action="cancel" size="sm" onClick={() => dispatch({ type: "dismiss" })}>
        Sonra
      </ActionButton>
    </div>
  );
}
