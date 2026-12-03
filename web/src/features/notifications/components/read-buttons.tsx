"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionIconButton, ActionButton } from "@/components/ui/actions";
import { useToast } from "@/components/ui/toast";
import { markAllNotificationsReadAction, markNotificationReadAction } from "../actions";

export function MarkReadButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    try {
      const res = await markNotificationReadAction({ id });
      if (!res.ok) {
        setError(res.message);
        toast.error(res.message);
      } else {
        toast.success("Bildirim okundu olarak işaretlendi");
        router.refresh();
      }
    } catch {
      setError("Beklenmeyen bir hata oluştu");
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <ActionIconButton action="markRead" label={`${title} okundu işaretle`} disabled={pending} onClick={() => void run()} />
      {error ? (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setPending(true);
    setError(null);
    try {
      const res = await markAllNotificationsReadAction({});
      if (!res.ok) {
        setError(res.message);
        toast.error(res.message);
      } else {
        toast.success("Tüm bildirimler okundu olarak işaretlendi");
        router.refresh();
      }
    } catch {
      setError("Beklenmeyen bir hata oluştu");
      toast.error("Beklenmeyen bir hata oluştu");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-1">
      <ActionButton action="markRead" disabled={disabled || pending} onClick={() => void run()}>
        Tümünü okundu işaretle
      </ActionButton>
      {error ? (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
