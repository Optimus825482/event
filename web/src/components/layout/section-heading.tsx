import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  title: ReactNode;
  /** Lucide simgesi (öğe). 16px'e sabitlenir; rengi verilmezse soluk çizilir. `<ENTITY_ICONS.ticket />` gibi. */
  icon?: ReactNode;
  description?: ReactNode;
  /** Sağda (dar ekranda altta) duran eylemler: `ActionButton size="sm"` vb. */
  actions?: ReactNode;
  /** Başlık düzeyi; varsayılan `h2`. Kart içi alt bölüm için `h3`. */
  as?: "h2" | "h3";
  /** Başlığın `id`'si (`<section aria-labelledby>` için). */
  id?: string;
  className?: string;
};

/**
 * Bölüm başlığı: sayfadaki `<h2>` kalıbı (PageHeader'ın `<h1>`'inin bir alt düzeyi). Simge + başlık + kısa açıklama,
 * eylemler sağda. Sunucu bileşenidir.
 *
 * @example
 *   <section aria-labelledby="tickets-h" className="space-y-3">
 *     <SectionHeading id="tickets-h" title="Biletler" icon={<ENTITY_ICONS.ticket />}
 *       description="Son 30 gün" actions={<ActionButton action="export" size="sm" />} />
 *     <SimpleDataTable … />
 *   </section>
 */
export function SectionHeading({ title, icon, description, actions, as: Tag = "h2", id, className }: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <Tag
          id={id}
          className={cn(
            "flex min-w-0 items-center gap-2 font-semibold tracking-tight text-balance text-foreground",
            Tag === "h2" ? "text-lg" : "text-base",
          )}
        >
          {icon ? (
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center text-muted-foreground [&_svg]:size-4"
            >
              {icon}
            </span>
          ) : null}
          <span className="min-w-0 break-words">{title}</span>
        </Tag>
        {description ? <p className="mt-1 text-sm text-pretty text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
