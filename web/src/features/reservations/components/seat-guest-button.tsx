"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useRunAction } from "@/features/customers/components/use-run-action";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { markReservationSeatedAction } from "../actions";

const timeFormat = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIME_ZONE,
});

/** "Masada" rozeti: misafir masasına ulaştırıldıysa saatini gösterir. */
export function SeatedBadge({ seatedAt, className }: { seatedAt: Date | string; className?: string }) {
  const date = seatedAt instanceof Date ? seatedAt : new Date(seatedAt);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-400",
        className,
      )}
    >
      Masada · {timeFormat.format(date)}
    </span>
  );
}

type Props = {
  eventId: string;
  reservationId: string;
  size?: "sm" | "default";
  /** Misafir adı gibi ek bağlam için erişilebilir ad. */
  ariaLabel?: string;
  /** Düğmeye ek sınıf (ör. kapı ekranında daha büyük dokunma hedefi). */
  className?: string;
};

/** Check-in yapılmış misafiri masasına ulaştırır; başarıda sayfa yenilenir ve bildirim gösterilir. */
export function SeatGuestButton({ eventId, reservationId, size = "default", ariaLabel, className }: Props) {
  const router = useRouter();
  const { pending, failure, run } = useRunAction();

  return (
    <div className="space-y-1">
      <Button
        size={size}
        variant="outline"
        aria-label={ariaLabel}
        className={className}
        disabled={pending}
        onClick={() =>
          run(
            markReservationSeatedAction,
            { eventId, reservationId },
            () => router.refresh(),
            "Misafir masaya ulaştırıldı",
          )
        }
      >
        Masaya ulaştır
      </Button>
      {failure ? (
        <p role="alert" className="text-xs text-destructive">
          {failure.message}
        </p>
      ) : null}
    </div>
  );
}
