"use client";

import { useRef, useState, type FormEvent } from "react";
import { ActionButton } from "@/components/ui/actions";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_PADDING } from "@/components/ui/surface";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * QR girişi. Tek giriş noktası `onScan(token)`: el okuyucusu (klavye gibi yazıp Enter basar),
 * yapıştırılan içerik ya da ileride kamera okuyucusu (Task 18) aynı işlevi çağırır.
 */
export function ScanPanel({ onScan, pending }: { onScan: (token: string) => void; pending: boolean }) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = value.trim();
    if (!token) return;
    onScan(token);
    setValue("");
    inputRef.current?.focus();
  }

  return (
    <form
      onSubmit={submit}
      className={cn(SURFACE, SURFACE_PADDING.md, "space-y-2")}
      aria-label="QR kod ile giriş"
    >
      <div className="flex items-center gap-2">
        <ENTITY_ICONS.qrCode className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        <Label htmlFor="check-in-code" className="text-slate-200">
          QR kod
        </Label>
      </div>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id="check-in-code"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="QR kodu okutun ya da yapıştırın"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus
          className="h-12 border-slate-600 bg-slate-900 text-base text-white placeholder:text-slate-500"
        />
        <ActionButton
          action="approve"
          type="submit"
          size="lg"
          className="h-12"
          disabled={pending || value.trim() === ""}
        >
          {pending ? "Gönderiliyor…" : "Giriş yap"}
        </ActionButton>
      </div>
    </form>
  );
}
