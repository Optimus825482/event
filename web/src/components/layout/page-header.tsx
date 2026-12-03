import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: ReactNode;
  /** Lucide simgesi; kendi rengini taşır (`text-purple-400` gibi), boyutu burada sabitlenir. */
  icon?: ReactNode;
  /** Sağda (mobilde altta) duran eylem düğmeleri. */
  actions?: ReactNode;
  /** Üst sayfaya dönüş bağlantısı; başlığın üstünde küçük bir satır olarak görünür. */
  back?: { href: string; label: string };
  /** Başlığın yanında duran rozet (durum, sayı vb.). */
  badge?: ReactNode;
  className?: string;
};

/**
 * Sayfa başlığı: uygulamadaki tek `<h1>` kalıbı. Simge çerçeveli bir kutuda durur, başlık ve açıklama
 * tek tipografiyle yazılır, eylemler sağa yaslanır. Sayfalar kendi `<h1>`'ini yazmaz.
 */
export function PageHeader({ title, description, icon, actions, back, badge, className }: PageHeaderProps) {
  return (
    <header className={cn("mb-6 space-y-3", className)}>
      {back ? (
        <Link
          href={back.href}
          className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-sm text-slate-400 transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <ChevronLeft aria-hidden className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          {icon ? (
            <div
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card shadow-surface [&_svg]:size-5!"
            >
              {icon}
            </div>
          ) : null}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-balance break-words text-white sm:text-2xl">
                {title}
              </h1>
              {badge}
            </div>
            {description ? <p className="mt-0.5 text-sm text-pretty text-slate-400">{description}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
