"use client";

import { Smartphone, Wifi, WifiOff } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ActionButton } from "@/components/ui/actions";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "eventflow-install-dismissed";

function isInstallPromptEvent(event: Event): event is InstallPromptEvent {
  return "prompt" in event && typeof event.prompt === "function";
}

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeDismissed() {
  try {
    window.sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Depolama kapalıysa kapatma yalnızca bu bileşen ömrü boyunca geçerli olur.
  }
}

/** Yükleme istemi (eski `InstallBanner`): tarayıcı `beforeinstallprompt` verirse alttan çıkar. */
export function InstallBanner() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPrompt(event: Event) {
      if (!isInstallPromptEvent(event)) return;
      event.preventDefault();
      if (!readDismissed()) setPromptEvent(event);
    }
    function onInstalled() {
      setPromptEvent(null);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Şeridin yüksekliğini CSS değişkeniyle yayınla: güncelleme istemi bunun üstüne yığılır.
  useEffect(() => {
    const banner = bannerRef.current;
    const root = document.documentElement;
    if (!promptEvent || !banner) {
      root.style.removeProperty("--install-banner-h");
      return;
    }
    const publish = () => root.style.setProperty("--install-banner-h", `${banner.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--install-banner-h");
    };
  }, [promptEvent]);

  if (!promptEvent) return null;

  function dismiss() {
    writeDismissed();
    setPromptEvent(null);
  }

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }

  return (
    <div ref={bannerRef} role="region" aria-label="Uygulamayı yükle" className="fixed inset-x-0 bottom-0 z-[100] border-t border-white/10 bg-popover p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] shadow-overlay">
      <div className="mx-auto max-w-lg">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600">
            <Smartphone className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-white">EventFlow PRO&apos;yu Yükle</h3>
            <p className="mt-1 text-xs text-slate-400">Ana ekranınıza ekleyin, daha hızlı erişin ve çevrimdışı kullanın.</p>
          </div>
          <ActionButton action="close" iconOnly size="icon-sm" className="shrink-0" onClick={dismiss} />
        </div>
        <div className="mt-4 flex gap-3">
          <ActionButton action="cancel" size="sm" onClick={dismiss} className="flex-1">
            Şimdi Değil
          </ActionButton>
          <ActionButton action="download" variant="default" size="sm" onClick={() => void install()} className="flex-1">
            Yükle
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

function subscribeOnline(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/** Bağlantı durumu şeridi (eski `OfflineIndicator`): kopunca amber, dönünce 3 sn yeşil. */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [reconnected, setReconnected] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    const show = window.setTimeout(() => setReconnected(true), 0);
    const hide = window.setTimeout(() => setReconnected(false), 3000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [online]);

  const offline = !online;
  if (!offline && !reconnected) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom,0px))] left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-lg ${
        offline ? "bg-amber-500 text-amber-950" : "bg-green-600 text-white"
      }`}
    >
      {offline ? <WifiOff className="h-4 w-4" aria-hidden="true" /> : <Wifi className="h-4 w-4" aria-hidden="true" />}
      <span>{offline ? "Çevrimdışı - İnternet bağlantınız yok" : "Bağlantı sağlandı"}</span>
    </div>
  );
}
