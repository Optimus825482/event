import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/**
 * Boş liste durumu: simge kuyusu, cümle ve isteğe bağlı eylem. Kesik kenarlı, zeminden koyu çukur alan
 * (bir panelin içinde de, sayfada tek başına da durur). Tablo içi boş durum için `DataTableEmpty`.
 */
export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center rounded-xl border border-dashed border-white/15 bg-surface-sunken/60 px-6 py-12 text-center", className)}>
      {icon && (
        <div
          aria-hidden="true"
          className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-surface [&_svg]:size-6"
        >
          {icon}
        </div>
      )}
      <p className="text-base font-medium text-foreground">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
