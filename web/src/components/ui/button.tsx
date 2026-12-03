/**
 * Düğme — renk, düğmenin işlevini söyler (işlev hiyerarşisi). Etiket + simge için çoğu yerde `ActionButton`
 * (`@/components/ui/actions`) kullanın; `Button` serbest içerikli düğmeler içindir.
 *
 * Her düğme (metinli ya da yalnızca simge) DOLU bir yüzeydir: sayfa zemininden (slate-950) ve karttan (slate-900)
 * durağan hâlde ayrışır. Saydam/çıplak simge düğmesi yoktur. Dolgular `globals.css` `--color-action-*` jetonlarıdır.
 *
 * | variant       | Anlamı                                       | Dolgu (beyaz etiket kontrastı) | Örnek eylemler                     |
 * | ------------- | -------------------------------------------- | ------------------------------ | ---------------------------------- |
 * | `default`     | Ana eylem                                    | blue-600 (5.2:1)               | Kaydet, Güncelle, Gönder, Yayınla  |
 * | `success`     | Oluştur / onayla                             | emerald-700 (5.5:1)            | Yeni, Ekle, Oluştur, Onayla        |
 * | `destructive` | Yıkıcı                                       | red-700 (6.5:1)                | Sil, Kaldır, Reddet                |
 * | `warning`     | Riskli ama geri alınabilir                   | amber-700 (5.0:1)              | Arşivle                            |
 * | `info`        | Bakmak / açmak                               | sky-700 (5.9:1)                | İncele, Aç                         |
 * | `accent`      | Düzenlemeye geçmek                           | violet-700 (7.1:1)             | Düzenle                            |
 * | `neutral`     | Araç (anlamca nötr)                          | slate-600 (7.6:1)              | Ara, Filtrele, İndir, Yazdır, Yenile |
 * | `subtle`      | Geri çekilen (bir kademe sakin, yine dolu)   | slate-700 (10.4:1)             | Vazgeç, Kapat, Geri, Temizle       |
 * | `outline`     | = `neutral` (eski ad, geriye uyum)           |                                |                                    |
 * | `secondary`   | = `neutral` (eski ad, geriye uyum)           |                                |                                    |
 * | `ghost`       | = `subtle` (eski ad, geriye uyum)            |                                |                                    |
 * | `link`        | Metin bağlantısı (yüzeysiz tek istisna)      | blue-400 metin                 | "Tümünü gör"                       |
 *
 * Hepsi `shadow-control` (üstte 1px ışık + ince gölge) ve 1px açık kenar taşır; hover dolguyu bir tık açar
 * (kontrast yine ≥ 4.5:1). Bir sayfada tek `default` hedeflenir. Renkleri `className` ile ezmeyin (`variant` verin).
 * Boyutlar: `default` h-9, `sm` h-8, `lg` h-10, `icon*` kare; dar ekranda tüm boyutlar en az 44px.
 * Basınca %2 küçülür (azaltılmış harekette kapalı); geçiş yalnızca zemin/kenar rengi, gölge ve dönüşümdedir.
 * Pasif: soluk ve doygunluğu düşük ama yüzeyi hâlâ görünür.
 *
 * @example
 *   <Button type="submit">Kaydet</Button>
 *   <Button variant="neutral" size="sm"><Printer />Yazdır</Button>
 *   <Link href="/x" className={buttonVariants({ variant: "info" })}>İncele</Link>
 */
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/** Renkli dolgular: beyaz etiket, hafif açık kenar, kabarık gölge. */
const SOLID = "border border-white/[0.12] text-white shadow-control hover:border-white/20"
/** Araç dolgusu (slate-600): karttan belirgin açık, görünür kenar. */
const NEUTRAL =
  "border border-white/[0.16] bg-action-neutral text-white shadow-control hover:border-white/25 hover:bg-action-neutral-hover"
/** Geri çekilen dolgu (slate-700): araçtan bir kademe sakin, asla saydam değil. */
const SUBTLE =
  "border border-white/[0.13] bg-action-subtle text-slate-100 shadow-control hover:border-white/20 hover:bg-action-subtle-hover hover:text-white"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-55 disabled:saturate-[0.6] aria-disabled:pointer-events-none aria-disabled:opacity-55 aria-disabled:saturate-[0.6] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 max-sm:min-h-11 outline-none focus-visible:ring-ring/70 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: `bg-action-primary ${SOLID} hover:bg-action-primary-hover`,
        success: `bg-action-success ${SOLID} hover:bg-action-success-hover`,
        destructive: `bg-action-danger ${SOLID} hover:bg-action-danger-hover focus-visible:ring-red-400/60`,
        warning: `bg-action-warning ${SOLID} hover:bg-action-warning-hover focus-visible:ring-amber-400/60`,
        info: `bg-action-info ${SOLID} hover:bg-action-info-hover focus-visible:ring-sky-400/60`,
        accent: `bg-action-accent ${SOLID} hover:bg-action-accent-hover focus-visible:ring-violet-400/60`,
        neutral: NEUTRAL,
        subtle: SUBTLE,
        outline: NEUTRAL,
        secondary: NEUTRAL,
        ghost: SUBTLE,
        link: "text-blue-400 underline-offset-4 hover:text-blue-300 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9 max-sm:min-w-11",
        "icon-sm": "size-8 max-sm:min-w-11",
        "icon-lg": "size-10 max-sm:min-w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>
type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants, type ButtonVariant, type ButtonSize }
