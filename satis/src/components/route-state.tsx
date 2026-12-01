import type { ReactNode } from "react";

/** Bulunamadı ve hata sayfalarının ortak, sakin düzeni: kısa açıklama ve net bir çıkış yolu. */
export function RouteState({
  eyebrow,
  title,
  children,
  actions,
  note,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  note?: ReactNode;
}): React.JSX.Element {
  return (
    <main data-hm="route-state" className="page-gutter mx-auto flex max-w-3xl flex-col items-start gap-5 py-16 sm:py-[96px]">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="text-[clamp(34px,5vw,56px)] text-ivory">{title}</h1>
      <p className="max-w-[60ch] text-base leading-relaxed text-muted">{children}</p>
      <div className="flex flex-wrap gap-3 pt-1">{actions}</div>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </main>
  );
}
