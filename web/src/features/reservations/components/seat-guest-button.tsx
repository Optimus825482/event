"use client";

import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { useRunAction } from "@/features/customers/components/use-run-action";
import { APP_TIME_ZONE } from "@/lib/time-zone";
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
    <Badge variant="success" className={className}>
      <ENTITY_ICONS.table aria-hidden />
      Masada · {timeFormat.format(date)}
    </Badge>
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
        variant="success"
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
