"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type StudioEvent = {
  id: string;
  name: string;
  startsAt: string;
  artistName: string | null;
};

type Platform = "instagram" | "facebook" | "site";
type SiteSlot = "hero" | "cover" | "artist";

const PLATFORMS: { value: Platform; label: string; hint: string }[] = [
  { value: "instagram", label: "Instagram", hint: "1080 × 1080 kare gönderi" },
  { value: "facebook", label: "Facebook", hint: "1200 × 630 bağlantı kapağı" },
  { value: "site", label: "Satış Sitesi", hint: "Hero, kapak veya sanatçı alanı" },
];

const SITE_SLOTS: { value: SiteSlot; label: string; hint: string }[] = [
  { value: "hero", label: "Hero", hint: "1920 × 1080" },
  { value: "cover", label: "Kapak", hint: "1200 × 630" },
  { value: "artist", label: "Sanatçı", hint: "1080 × 1350" },
];

const selectClass =
  "h-10 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 text-sm text-white outline-none focus-visible:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-400/40";

/** Görsel stüdyo başlatıcı: platform, satış sitesi alanı, etkinlik ve kayıt hedefi seçimi. */
export function StudioLauncher({ events }: { events: StudioEvent[] }) {
  const router = useRouter();
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [slot, setSlot] = useState<SiteSlot>("hero");
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [target, setTarget] = useState<"event" | "general">("event");

  const kind = platform === "instagram" ? "social" : platform === "facebook" ? "cover" : slot;

  function openStudio() {
    if (!eventId) return;
    router.push(`/events/${eventId}/visual-studio?kind=${kind}&pool=${target}`);
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-700/70 bg-slate-900/60 p-5">
      <fieldset>
        <legend className="mb-2 text-xs font-medium tracking-wide text-slate-400 uppercase">Platform</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PLATFORMS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={platform === item.value}
              onClick={() => setPlatform(item.value)}
              className={cn(
                "min-w-0 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ease-out-quint active:scale-[0.99]",
                platform === item.value
                  ? "border-amber-400/60 bg-amber-400/10"
                  : "border-slate-700 bg-slate-900/40 hover:border-slate-500",
              )}
            >
              <span className={cn("block text-sm font-medium", platform === item.value ? "text-amber-200" : "text-white")}>
                {item.label}
              </span>
              <span className="mt-0.5 block text-xs text-slate-400">{item.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {platform === "site" && (
        <fieldset>
          <legend className="mb-2 text-xs font-medium tracking-wide text-slate-400 uppercase">Satış sitesi alanı</legend>
          <div className="grid grid-cols-3 gap-2">
            {SITE_SLOTS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={slot === item.value}
                onClick={() => setSlot(item.value)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left transition-colors duration-150 ease-out-quint active:scale-[0.99]",
                  slot === item.value
                    ? "border-amber-400/60 bg-amber-400/10 text-amber-200"
                    : "border-slate-700 bg-slate-900/40 text-white hover:border-slate-500",
                )}
              >
                <span className="block text-sm font-medium">{item.label}</span>
                <span className="block text-xs text-slate-400">{item.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium tracking-wide text-slate-400 uppercase">Etkinlik</span>
          <select value={eventId} onChange={(event) => setEventId(event.target.value)} className={selectClass} disabled={events.length === 0}>
            {events.length === 0 ? <option value="">Etkinlik yok</option> : null}
            {events.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.artistName ? ` · ${item.artistName}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1.5">
          <span className="block text-xs font-medium tracking-wide text-slate-400 uppercase">Kayıt hedefi</span>
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value === "general" ? "general" : "event")}
            className={selectClass}
          >
            <option value="event">Etkinlik galerisi</option>
            <option value="general">Genel havuz</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Sanatçı görselleri için sanatçıya ait etkinliği seçin; tasarım o etkinliğin galerisine kaydedilir.
        </p>
        <Button type="button" onClick={openStudio} disabled={!eventId} className="gap-2">
          Stüdyoyu aç
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
