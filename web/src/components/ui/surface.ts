/**
 * Yüzey (panel) dili — uygulamadaki her çerçeveli kutu bu sabitlerden biriyle çizilir.
 *
 * Katmanlar (koyudan açığa): sayfa `bg-background` (slate-950) → çukur alan `SURFACE_INSET` → panel `SURFACE`
 * (`bg-card`, slate-900, `shadow-surface`) → açılır katman `SURFACE_OVERLAY` (`bg-popover`, `shadow-overlay`).
 * Gölgeler `globals.css` `@theme` içindeki yükselti ölçeğidir: koyu, katmanlı ve üst kenarda 1px iç ışık; parlama yok.
 *
 * Kurallar
 * - Yarıçap: panel `rounded-xl`, iç kuyu `rounded-lg`, düğme/rozet kendi bileşeninde.
 * - İç boşluk: `SURFACE_PADDING.sm` (p-3, sıkışık liste/kuyu), `.md` (p-4 sm:p-5, varsayılan kart), `.lg` (p-5 sm:p-6, form).
 *   Tablo panelleri boşluk almaz (`DataTable` kendi iç boşluğunu verir).
 * - Araç grubu (zoom, geri al/yinele): `SURFACE_TOOLBAR` hapı; düğmeler yine dolu, hap yalnızca gruplar.
 * - Panel içinde panel yok: iç içe kutu `SURFACE_INSET` olur (gölgesiz, zeminden koyu).
 * - Tıklanabilir kartın tamamı bir bağlantı/düğmedir ve `SURFACE_INTERACTIVE` alır; içinde ikinci bir tıklanabilir öğe olmaz.
 * - Bu dosya `"use client"` değildir; sabitler ve `Surface` sunucu bileşenlerinde de kullanılır.
 *
 * @example
 *   <section className={cn(SURFACE, SURFACE_PADDING.md)}>…</section>
 *   <Link href="/events/1" className={cn(SURFACE_INTERACTIVE, SURFACE_PADDING.md, "block")}>…</Link>
 *   <div className={cn(SURFACE_INSET, SURFACE_PADDING.sm)}>iç özet</div>
 *   <Surface as="section" padding="lg" aria-labelledby="h">…</Surface>
 */
import { createElement, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Duran panel: kart, form kutusu, liste paneli. */
export const SURFACE = "rounded-xl border border-border bg-card text-card-foreground shadow-surface";

/** Öne çıkan panel (KPI, seçili kart): bir kademe yüksek gölge, biraz daha belirgin kenar. */
export const SURFACE_RAISED = "rounded-xl border border-white/[0.12] bg-card text-card-foreground shadow-raised";

/**
 * Tıklanabilir kart (bağlantı ya da düğme olarak): üzerine gelince gölge yükselir ve kenar açılır, basınca %1 küçülür.
 * Geçiş yalnızca transform/gölge/kenar/zemin rengindedir; azaltılmış harekette ölçek kapanır. `hover:` Tailwind v4'te
 * yalnızca fare olan cihazlarda çalışır (dokunmatikte yapışkan hover olmaz).
 */
export const SURFACE_INTERACTIVE =
  SURFACE +
  " cursor-pointer transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out" +
  " hover:border-white/20 hover:shadow-raised active:scale-[0.99] motion-reduce:active:scale-100" +
  " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Panel içindeki çukur alan (özet satırı, iç liste, kod/ön izleme kutusu): gölgesiz, zeminden koyu. */
export const SURFACE_INSET = "rounded-lg border border-white/[0.06] bg-surface-sunken";

/**
 * Araç grubu (yakınlaştır/uzaklaştır, geri al/yinele, katman sırası): çukur bir hap içinde bitişik DOLU düğmeler;
 * kare düğmeler gevşek dağılmak yerine tek araç olarak okunur. İçine `ActionIconButton` ya da `size="icon-sm"` düğmeler koyun.
 */
export const SURFACE_TOOLBAR = SURFACE_INSET + " inline-flex items-center gap-1 p-1";

/** Açılır katman (diyalog, popover, menü, seçim listesi). Radix içerikleri bunu zaten kullanır. */
export const SURFACE_OVERLAY = "rounded-xl border border-white/10 bg-popover text-popover-foreground shadow-overlay";

/** Standart iç boşluklar. */
export const SURFACE_PADDING = {
  none: "",
  sm: "p-3",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
} as const;

export type SurfaceVariant = "static" | "raised" | "interactive" | "inset" | "overlay";
export type SurfacePadding = keyof typeof SURFACE_PADDING;

const VARIANT_CLASS: Record<SurfaceVariant, string> = {
  static: SURFACE,
  raised: SURFACE_RAISED,
  interactive: SURFACE_INTERACTIVE,
  inset: SURFACE_INSET,
  overlay: SURFACE_OVERLAY,
};

/** Sınıf üretici: `surfaceClass("inset", "sm", "space-y-2")`. */
export function surfaceClass(variant: SurfaceVariant = "static", padding: SurfacePadding = "md", className?: string) {
  return cn(VARIANT_CLASS[variant], SURFACE_PADDING[padding], className);
}

type SurfaceTag = "div" | "section" | "article" | "aside" | "header" | "footer" | "li" | "form" | "fieldset";

export type SurfaceProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  /** Çizilecek etiket; varsayılan `div`. Başlıklı bölüm için `section` + `aria-labelledby`. */
  as?: SurfaceTag;
  variant?: SurfaceVariant;
  padding?: SurfacePadding;
  children?: ReactNode;
};

/** Sunucu bileşenlerinde de çalışan panel. Bağlantı kartı için `SURFACE_INTERACTIVE` sınıfını `<Link>`'e verin. */
export function Surface({ as = "div", variant = "static", padding = "md", className, ...props }: SurfaceProps) {
  return createElement(as, { "data-slot": "surface", className: surfaceClass(variant, padding, className), ...props });
}
