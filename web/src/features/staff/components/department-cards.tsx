import Link from "next/link";
import { SectionHeading } from "@/components/layout/section-heading";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_INTERACTIVE } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import type { DepartmentCard } from "../overview-queries";

/** Bölüm kartları: her kart personel listesini o bölümle süzer. */
export function DepartmentCards({ cards, activeId }: { cards: DepartmentCard[]; activeId: string | undefined }) {
  if (cards.length === 0) return null;
  return (
    <section aria-label="Bölümler" className="mb-6">
      <SectionHeading title="Bölümler" icon={<ENTITY_ICONS.venue />} className="mb-3" />
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {cards.map((card) => {
          const selected = card.id !== null && card.id === activeId;
          const content = (
            <>
              <span
                aria-hidden
                className="flex size-9 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: `${card.color ?? "#64748b"}33`, color: card.color ?? "#94a3b8" }}
              >
                <ENTITY_ICONS.venue className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-white">{card.name}</span>
                <span className="block text-xs text-slate-400">
                  {card.activeCount} aktif · {card.totalCount} toplam
                </span>
              </span>
            </>
          );
          const base = "flex items-center gap-3 p-3";
          return (
            <li key={card.id ?? "none"}>
              {card.id === null ? (
                <div className={cn(SURFACE, base, "opacity-80")}>{content}</div>
              ) : (
                <Link
                  href={selected ? "/staff" : `/staff?departmentId=${card.id}`}
                  aria-current={selected ? "true" : undefined}
                  className={cn(SURFACE_INTERACTIVE, base, selected && "border-blue-500/50 bg-blue-500/10")}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
