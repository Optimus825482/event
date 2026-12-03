"use client";

import { SALE_CATEGORY_LABELS, type SaleCategory } from "@/domain/seating";
import { Loader2, Minus } from "lucide-react";
import { ACTION_ICONS } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SURFACE } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/money-format";
import { cn, formatDate } from "@/lib/utils";
import { requestTransferAction, transferSeatMapAction } from "../actions";
import { lineTotal, sumMoney } from "../money";
import type { TransferSeatMap, TransferSource } from "../transfers";

type Props = {
  source: TransferSource;
  targets: { eventId: string; name: string; startsAt: string }[];
};

type Table = TransferSeatMap["tables"][number];

const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
const chipBase = cn(
  "inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors duration-150 ease-out",
  "disabled:cursor-not-allowed disabled:opacity-40",
  focusClass,
);
const chipOn = "border-blue-400 bg-blue-600 text-white";
const chipOff = "border-slate-500 bg-transparent text-foreground hover:bg-white/[0.06]";

export function TransferForm({ source, targets }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [eventId, setEventId] = useState<string>("");
  const [map, setMap] = useState<TransferSeatMap | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Koltuk modunda masa başına seçilen koltuk numaraları. */
  const [seatSel, setSeatSel] = useState<Record<string, number[]>>({});
  /** Bütün masa ya da adet modunda masa başına seçilen adet. */
  const [countSel, setCountSel] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const requestId = useRef(0);

  const need = source.ticketCount;
  const selectedOf = (t: Table) =>
    map?.saleMode === "seat" && !t.wholeOnly ? (seatSel[t.tableId]?.length ?? 0) : (countSel[t.tableId] ?? 0);
  const picked = (map?.tables ?? []).reduce((sum, t) => sum + selectedOf(t), 0);

  async function loadMap(id: string) {
    const mine = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await transferSeatMapAction({ eventId: id });
      if (mine !== requestId.current) return;
      if (res.ok) setMap(res.data);
      else {
        setMap(null);
        setLoadError(res.message);
      }
    } catch {
      if (mine === requestId.current) {
        setMap(null);
        setLoadError("Koltuk planı yüklenemedi");
      }
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }

  function chooseEvent(id: string) {
    setEventId(id);
    setSeatSel({});
    setCountSel({});
    setMap(null);
    setSubmitError(null);
    void loadMap(id);
  }

  function toggleSeat(t: Table, no: number) {
    setSeatSel((prev) => {
      const cur = prev[t.tableId] ?? [];
      const next = cur.includes(no) ? cur.filter((n) => n !== no) : [...cur, no].sort((a, b) => a - b);
      return { ...prev, [t.tableId]: next };
    });
  }

  function setCount(t: Table, value: number) {
    setCountSel((prev) => ({ ...prev, [t.tableId]: Math.max(0, value) }));
  }

  // Liste tutarı: fiyatı olan masaların seçili adedi x fiyat (bigint/dizge hesabı).
  const priced = (map?.tables ?? []).flatMap((t) => {
    const n = selectedOf(t);
    return n > 0 && t.price !== null ? [{ t, n, price: t.price }] : [];
  });
  const listTotal =
    map && priced.length > 0 && priced.reduce((s, p) => s + p.n, 0) === picked
      ? sumMoney(priced.map((p) => lineTotal(p.price, p.n)))
      : null;

  async function submit() {
    if (!map || picked !== need) return;
    const items = map.tables.flatMap((t) => {
      const n = selectedOf(t);
      if (n === 0) return [];
      if (map.saleMode === "seat" && !t.wholeOnly) {
        return [{ tableId: t.tableId, quantity: n, seatNos: seatSel[t.tableId] ?? [] }];
      }
      return [{ tableId: t.tableId, quantity: n }];
    });
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await requestTransferAction({
        orderId: source.orderId,
        eventId: map.eventId,
        items,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      if (!res.ok) {
        setSubmitError(res.message);
        toast.error(res.message);
        setSeatSel({});
        setCountSel({});
        void loadMap(map.eventId);
        return;
      }
      toast.success("Aktarım talebi Sistem Yöneticisi onayına gönderildi");
      router.push("/open-tickets");
      router.refresh();
    } catch {
      setSubmitError("Beklenmeyen bir hata oluştu");
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section aria-label="Özet" className={cn(SURFACE, "p-4")}>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Açık bilet</dt>
            <dd className="text-lg font-semibold text-foreground tabular-nums">{need}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Ödenmiş tutar</dt>
            <dd className="text-lg font-semibold break-words text-foreground tabular-nums">
              {formatCurrency(source.amount, source.currency)}
            </dd>
          </div>
        </dl>
      </section>

      <section className={cn(SURFACE, "space-y-2 p-4")}>
        <h2 className="text-sm font-semibold text-foreground">1. Hedef etkinlik</h2>
        {targets.length === 0 ? (
          <p className="text-sm text-muted-foreground">Şu anda satışta olan başka etkinlik yok.</p>
        ) : (
          <Select value={eventId} onValueChange={chooseEvent} disabled={submitting}>
            <SelectTrigger aria-label="Hedef etkinlik" className="h-11 w-full sm:max-w-lg">
              <SelectValue placeholder="Etkinlik seçin" />
            </SelectTrigger>
            <SelectContent>
              {targets.map((t) => (
                <SelectItem key={t.eventId} value={t.eventId}>
                  {t.name} · {formatDate(t.startsAt, "short")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </section>

      {eventId ? (
        <section className={cn(SURFACE, "space-y-3 p-4")} aria-busy={loading}>
          <div className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-border bg-card/95 px-4 py-3 backdrop-blur">
            <h2 className="text-sm font-semibold text-foreground">2. Koltuklar</h2>
            <p
              className={cn("text-sm font-medium tabular-nums", picked === need ? "text-emerald-300" : "text-muted-foreground")}
              aria-live="polite"
            >
              Seçilen: {picked} / {need}
            </p>
          </div>

          {loading ? (
            <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 aria-hidden className="size-4 animate-spin [animation-duration:0.8s]" />
              Koltuk planı yükleniyor…
            </p>
          ) : loadError ? (
            <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {loadError}
            </p>
          ) : map && map.tables.length === 0 ? (
            <p className="text-sm text-muted-foreground">Bu etkinlikte aktarıma açık masa yok.</p>
          ) : map ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {map.tables.map((t) => {
                const free = t.freeSeatNos.length;
                const noPrice = t.price === null;
                const unavailable = free === 0 || noPrice;
                const sel = selectedOf(t);
                const wholeFree = free === t.seats && t.seats > 0;
                return (
                  <li
                    key={t.tableId}
                    className={cn("min-w-0 space-y-2 rounded-lg border border-border p-3", unavailable && "opacity-50")}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="min-w-0 font-medium break-words text-foreground">{t.label}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {free}/{t.seats} boş
                      </p>
                    </div>
                    <p className="text-xs break-words text-muted-foreground">
                      {SALE_CATEGORY_LABELS[t.category as SaleCategory] ?? t.category} · {t.price === null ? "Fiyat girilmemiş" : formatCurrency(t.price, map.currency)}
                    </p>

                    {t.wholeOnly ? (
                      <button
                        type="button"
                        aria-pressed={sel > 0}
                        disabled={unavailable || !wholeFree || submitting || (sel === 0 && picked + t.seats > need)}
                        onClick={() => setCount(t, sel > 0 ? 0 : t.seats)}
                        className={cn(chipBase, "w-full", sel > 0 ? chipOn : chipOff)}
                      >
                        Masanın tamamını seç ({t.seats} koltuk)
                      </button>
                    ) : map.saleMode === "seat" ? (
                      <div role="group" aria-label={`${t.label} boş koltuklar`} className="flex flex-wrap gap-2">
                        {t.freeSeatNos.map((no) => {
                          const on = seatSel[t.tableId]?.includes(no) ?? false;
                          return (
                            <button
                              key={no}
                              type="button"
                              aria-pressed={on}
                              aria-label={`Koltuk ${no}`}
                              disabled={noPrice || submitting || (!on && picked >= need)}
                              onClick={() => toggleSeat(t, no)}
                              className={cn(chipBase, on ? chipOn : chipOff)}
                            >
                              {no}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex items-center gap-3" role="group" aria-label={`${t.label} adet`}>
                        <button
                          type="button"
                          aria-label="Azalt"
                          disabled={unavailable || sel === 0 || submitting}
                          onClick={() => setCount(t, sel - 1)}
                          className={cn(chipBase, chipOff)}
                        >
                          <Minus aria-hidden className="size-4" />
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                          {sel}
                        </span>
                        <button
                          type="button"
                          aria-label="Artır"
                          disabled={unavailable || sel >= free || picked >= need || submitting}
                          onClick={() => setCount(t, sel + 1)}
                          className={cn(chipBase, chipOff)}
                        >
                          <ACTION_ICONS.create aria-hidden className="size-4" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      {map ? (
        <section className={cn(SURFACE, "space-y-3 p-4")}>
          <p className="text-sm break-words text-muted-foreground">
            Fiyat farkı aranmaz. Ödenen: {formatCurrency(source.amount, source.currency)} · Hedef koltukların liste tutarı:{" "}
            {listTotal !== null ? formatCurrency(listTotal, map.currency) : "—"}
            {priced.length > 0 ? (
              <span className="block text-xs">
                {priced.map((p) => `${p.t.label}: ${p.n} × ${formatCurrency(p.price, map.currency)}`).join(" · ")}
              </span>
            ) : null}
          </p>
          <div className="space-y-1.5">
            <label htmlFor="transfer-note" className="text-sm font-medium text-foreground">
              Not (isteğe bağlı)
            </label>
            <Textarea
              id="transfer-note"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              disabled={submitting}
            />
          </div>
          {submitError ? (
            <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {submitError}
            </p>
          ) : null}
          <ActionButton
            action="transfer"
            variant="default"
            icon={submitting ? <Loader2 className="size-4 animate-spin" /> : undefined}
            disabled={picked !== need || submitting}
            onClick={() => void submit()}
          >
            Aktarım talebi oluştur
          </ActionButton>
        </section>
      ) : null}
    </div>
  );
}
