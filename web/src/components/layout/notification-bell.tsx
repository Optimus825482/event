import Link from "next/link";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** Okunmamış sayısı sunucuda hesaplanır (bkz. `(app)/layout.tsx`); gezinmede tazelenir. */
export function NotificationBell({ unread, className }: { unread: number; className?: string }) {
  const label = unread > 0 ? `Bildirimler, ${unread} okunmamış` : "Bildirimler";
  return (
    <Link
      href="/notifications"
      aria-label={label}
      className={cn(
        "relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white",
        className,
      )}
    >
      <ENTITY_ICONS.notification aria-hidden="true" className="size-5" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
