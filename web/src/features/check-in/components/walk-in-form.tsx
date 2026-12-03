"use client";

import { useQuery } from "@tanstack/react-query";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/actions";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Field, SELECT_CLASS } from "@/features/users/components/field";
import { realtimeKeys } from "@/features/realtime/keys";
import { freeTablesAction } from "../actions";
import { walkInInput } from "../schemas";
import { unwrap } from "./use-check-in";
import type { WalkInTarget } from "../offline/queue-core";

/**
 * Kapıda gelen misafir: boş masa seçilir, kayıt ve giriş tek işlemde yapılır. Girdi aynı Zod şemasıyla
 * doğrulanır ve çevrimdışı kuyruğa (check-in ile aynı yol) verilir; sonuç ana ekrandaki bantta görünür.
 */
export function WalkInForm({
  eventId,
  pending,
  onSubmit,
}: {
  eventId: string;
  pending: boolean;
  onSubmit: (walkIn: WalkInTarget) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formKey, setFormKey] = useState(0);
  const [tableId, setTableId] = useState("");
  const [guestCount, setGuestCount] = useState("1");
  const tables = useQuery({
    queryKey: [...realtimeKeys.tables(eventId), "walk-in"],
    queryFn: async () => unwrap(await freeTablesAction({ eventId })),
  });
  /** Sunucu yanıtı beklenirken form korunur; yalnız masa boş listesinden çıkınca (kayıt işlendi) sıfırlanır. */
  const submitted = useRef<{ tableId: string; snapshot: NonNullable<typeof tables.data> } | null>(null);
  const free = tables.data ?? [];
  const maxGuestCount = free.find((t) => t.id === tableId)?.capacity ?? 50;

  useEffect(() => {
    const last = submitted.current;
    if (!last || pending || !tables.data || tables.isFetching) return;
    if (!tables.data.some((t) => t.id === last.tableId)) {
      submitted.current = null;
      setTableId("");
      setGuestCount("1");
      setFormKey((k) => k + 1);
    } else if (tables.data !== last.snapshot) {
      // Liste yenilendi ama masa hâlâ boş: kayıt başarısız, girilenler korunur.
      submitted.current = null;
    }
  }, [pending, tables.data, tables.isFetching]);

  function chooseTable(nextTableId: string) {
    setTableId(nextTableId);
    const capacity = free.find((t) => t.id === nextTableId)?.capacity;
    if (capacity) {
      setGuestCount((prev) => String(Math.min(Math.max(Number(prev) || 1, 1), capacity)));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = walkInInput.safeParse({
      eventId,
      tableId: form.get("tableId"),
      guestName: form.get("guestName"),
      guestCount: form.get("guestCount"),
      guestPhone: form.get("guestPhone"),
    });
    if (!parsed.success) {
      setErrors(parsed.error.flatten().fieldErrors);
      return;
    }
    const { tableId: submittedTableId, guestName, guestCount: count, guestPhone } = parsed.data;
    setErrors({});
    submitted.current = tables.data ? { tableId: submittedTableId, snapshot: tables.data } : null;
    onSubmit({ tableId: submittedTableId, guestName, guestCount: count, ...(guestPhone ? { guestPhone } : {}) });
  }

  return (
    <form
      key={formKey}
      onSubmit={submit}
      className={cn(SURFACE, SURFACE_PADDING.md, "space-y-3")}
      aria-label="Walk-in misafir kaydı"
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
        <ENTITY_ICONS.walkIn className="h-5 w-5 text-emerald-400" aria-hidden="true" />
        Walk-in misafir
      </h2>
      <Field id="walk-in-table" label="Masa" errors={errors.tableId}>
        <select
          id="walk-in-table"
          name="tableId"
          className={`${SELECT_CLASS} border-slate-600 bg-slate-900 text-white`}
          value={tableId}
          onChange={(e) => chooseTable(e.target.value)}
          required
        >
          <option value="" disabled>
            {tables.isLoading ? "Masalar yükleniyor…" : free.length === 0 ? "Boş masa yok" : "Boş masa seçin"}
          </option>
          {free.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label} ({t.capacity} kişilik)
            </option>
          ))}
        </select>
      </Field>
      <Field id="walk-in-name" label="Misafir adı" errors={errors.guestName}>
        <Input id="walk-in-name" name="guestName" required maxLength={100} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="walk-in-count" label="Kişi sayısı" errors={errors.guestCount}>
          <Input
            id="walk-in-count"
            name="guestCount"
            type="number"
            min={1}
            max={maxGuestCount}
            value={guestCount}
            onChange={(e) => setGuestCount(e.target.value)}
            required
          />
        </Field>
        <Field id="walk-in-phone" label="Telefon (isteğe bağlı)" errors={errors.guestPhone}>
          <Input id="walk-in-phone" name="guestPhone" type="tel" autoComplete="off" />
        </Field>
      </div>
      <ActionButton action="save" type="submit" disabled={pending || free.length === 0}>
        {pending ? "Kaydediliyor…" : "Kaydet ve giriş yap"}
      </ActionButton>
    </form>
  );
}
