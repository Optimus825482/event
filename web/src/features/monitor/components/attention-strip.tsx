import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "../attention";
import { omsHref } from "../constants";

const LEVEL = {
  critical: { Icon: CircleAlert, label: "Kritik", className: "bg-destructive/15 text-foreground ring-destructive/50" },
  warning: { Icon: TriangleAlert, label: "Uyarı", className: "bg-warning/15 text-foreground ring-warning/50" },
} as const;

/**
 * Dikkat şeridi: kritik maddeler önde. Her madde ilgili sekmeye bağlanır; ikon + metin taşır (renk tek başına değil).
 * Madde yoksa sakin bir "Her şey yolunda" gösterilir.
 */
export function AttentionStrip({ items, eventId }: { items: AttentionItem[]; eventId: string }) {
  if (items.length === 0) {
    return (
      <section aria-label="Dikkat" className="flex min-h-14 items-center gap-3 rounded-xl bg-success/15 px-4 py-3 ring-1 ring-success/40">
        <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-success" />
        <p className="text-base font-semibold text-foreground">Her şey yolunda</p>
      </section>
    );
  }
  const sorted = [...items].sort((a, b) => Number(b.level === "critical") - Number(a.level === "critical"));
  return (
    <section aria-label="Dikkat" className="flex min-w-0 flex-col gap-2">
      <h2 className="text-sm font-semibold text-muted-foreground">Dikkat · {items.length}</h2>
      <ul className="flex flex-col gap-2">
        {sorted.map((item, index) => {
          const { Icon, label, className } = LEVEL[item.level];
          return (
            <li key={`${item.code}-${item.tab}-${item.message}-${index}`}>
              <Link
                href={omsHref(eventId, item.tab)}
                className={cn(
                  "flex min-h-12 touch-manipulation select-none items-start gap-3 rounded-xl px-3.5 py-3 outline-none ring-1 transition-transform duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-gold/70 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
                  className,
                )}
              >
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                <span className="min-w-0 flex-1 break-words text-sm leading-snug">
                  <span className="font-semibold">{label}: </span>
                  {item.message}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
