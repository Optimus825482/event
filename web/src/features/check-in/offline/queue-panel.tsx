"use client";

import { usePathname } from "next/navigation";
import { ActionButton } from "@/components/ui/actions";
import { Button } from "@/components/ui/button";
import { SimpleDataTable } from "@/components/ui/data-table";
import type { QueueItem } from "./queue-core";
import type { OfflineQueue } from "./use-offline-queue";
import { APP_TIME_ZONE } from "@/lib/time-zone";

const timeFormat = new Intl.DateTimeFormat("tr-TR", {
  timeStyle: "medium",
  timeZone: APP_TIME_ZONE,
});

function targetLabel(item: QueueItem): string {
  if ("token" in item.target) return "QR kod";
  if ("legacyHash" in item.target) return "Eski QR kod";
  if ("ticketId" in item.target) return "Bilet";
  if ("walkIn" in item.target) return "Walk-in kaydı";
  return "Manuel giriş";
}

function failureText(item: QueueItem): string {
  return item.failure?.message ?? item.lastError ?? "Bilinmeyen hata";
}

/**
 * Kuyruk durumu: bekleyen sayacı (canlı bölge), oturum uyarısı, kalıcı hata alan girişler.
 * Başka kullanıcıya ait girişler gönderilmez, yalnızca sayısı gösterilir. Kalıcı hata alan öğe kendiliğinden silinmez; operatör "Kaldır" ya da (istek hatalarında)
 * "Yeniden dene" der.
 */
export function QueuePanel({
  eventId,
  queue,
}: {
  eventId: string;
  queue: OfflineQueue;
}) {
  const pathname = usePathname();
  const mine = queue.items.filter(
    (i) => i.eventId === eventId && i.status !== "failed",
  );
  const failed = queue.failed.filter((i) => i.eventId === eventId);
  const elsewhere = queue.items.filter(
    (i) => i.eventId !== eventId && i.status !== "failed",
  ).length;

  return (
    <section aria-label="Çevrimdışı kuyruk" className="space-y-3">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span
          className={
            queue.online
              ? "rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
              : "rounded-full bg-amber-100 px-2 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-100"
          }
        >
          {queue.online ? "Çevrimiçi" : "Çevrimdışı"}
        </span>
        <span>
          {mine.length === 0
            ? "Bekleyen giriş yok"
            : `Bekleyen giriş: ${mine.length}${queue.online ? " (gönderiliyor)" : " (bağlantı gelince gönderilecek)"}`}
        </span>
        {elsewhere > 0 ? (
          <span className="text-muted-foreground">
            Başka etkinlikler için {elsewhere} bekleyen giriş var.
          </span>
        ) : null}
        {queue.heldAsideCount > 0 ? (
          <span role="alert" className="text-amber-900 dark:text-amber-100">
            {queue.heldAsideCount} başka kullanıcıya ait bekleyen giriş var;
            sahibi oturum açınca gönderilecek.
          </span>
        ) : null}
        {mine.length > 0 && queue.online && !queue.paused ? (
          <ActionButton
            action="send"
            size="sm"
            onClick={() => void queue.flushNow()}
          >
            Şimdi gönder
          </ActionButton>
        ) : null}
      </div>

      {!queue.durable ? (
        <p role="alert" className="text-sm text-amber-900 dark:text-amber-100">
          Bu tarayıcı kalıcı depolamayı desteklemiyor; sayfa kapanırsa
          kuyruktaki girişler kaybolur.
        </p>
      ) : null}

      {queue.paused ? (
        <div
          role="alert"
          className="space-y-2 rounded-md border-2 border-amber-500 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-100"
        >
          <p className="font-semibold">
            Oturum süresi doldu; kuyruk durduruldu.
          </p>
          <p className="text-sm">
            Bekleyen girişler silinmedi. Yeniden giriş yapın; sonra otomatik
            gönderilir.
          </p>
          <div className="flex gap-2">
            <Button asChild size="sm">
              <a href={`/login?next=${encodeURIComponent(pathname)}`}>
                Yeniden giriş yap
              </a>
            </Button>
            <ActionButton action="retry" size="sm" onClick={() => void queue.resume()}>
              Giriş yaptım, yeniden dene
            </ActionButton>
          </div>
        </div>
      ) : null}

      {mine.some((i) => i.attempts > 0 && i.lastError) ? (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {mine
            .filter((i) => i.attempts > 0 && i.lastError)
            .map((i) => (
              <li key={i.idempotencyKey}>
                {targetLabel(i)} ·{" "}
                {timeFormat.format(new Date(i.clientTimestamp))} · {i.attempts}.
                deneme: {i.lastError}
              </li>
            ))}
        </ul>
      ) : null}

      {failed.length > 0 ? (
        <div
          role="alert"
          className="space-y-2 rounded-md border-2 border-red-500 bg-red-50 p-3 text-red-900 dark:bg-red-950 dark:text-red-100"
        >
          <p className="font-semibold">
            Gönderilemeyen girişler ({failed.length})
          </p>
          <p className="text-sm">
            Bu girişler sunucuda kabul edilmedi. İnceleyip kaldırın; gerekirse
            misafiri manuel arayın.
          </p>
          <SimpleDataTable
            label="Gönderilemeyen girişler"
            embedded
            minWidth={520}
            rows={failed}
            rowKey="idempotencyKey"
            columns={[
              { key: "target", header: "Giriş", cell: (i) => targetLabel(i) },
              {
                key: "time",
                header: "Saat",
                muted: true,
                cell: (i) => timeFormat.format(new Date(i.clientTimestamp)),
              },
              { key: "reason", header: "Neden", cell: (i) => failureText(i) },
            ]}
            actions={(i) => (
              <>
                {i.failure?.kind === "request" ? (
                  <ActionButton
                    action="retry"
                    size="sm"
                    onClick={() => void queue.retry(i)}
                  >
                    Yeniden dene
                  </ActionButton>
                ) : null}
                <ActionButton
                  action="remove"
                  size="sm"
                  onClick={() => void queue.dismiss(i.idempotencyKey)}
                >
                  Kaldır
                </ActionButton>
              </>
            )}
          />
        </div>
      ) : null}
    </section>
  );
}
