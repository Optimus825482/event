/**
 * Rozet: durum ve sayı etiketi. Durum rozetleri yumuşak (renkli zemin %15, açık metin) çizilir; metin koyu zeminde
 * ≥ 4.5:1 okunur. Simge çocuğu 12px olur.
 *
 * | variant       | Anlamı                           |
 * | ------------- | -------------------------------- |
 * | `default`     | Birincil/seçili (dolu mavi)      |
 * | `secondary`   | Nötr bilgi, sayı                 |
 * | `success`     | Tamamlandı, yayında, onaylı      |
 * | `warning`     | Bekliyor, dikkat                 |
 * | `info`        | Bilgi, taslak dışı ara durum     |
 * | `destructive` | Hata, iptal, reddedildi          |
 * | `outline`     | Çerçeveli nötr                   |
 *
 * @example
 *   <Badge variant="success"><STATUS_ICONS.published />Yayında</Badge>
 */
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "border-red-400/25 bg-red-500/15 text-red-300 [a&]:hover:bg-red-500/25 focus-visible:ring-destructive/40",
        success: "border-emerald-400/25 bg-emerald-500/15 text-emerald-300 [a&]:hover:bg-emerald-500/25",
        warning: "border-amber-400/25 bg-amber-500/15 text-amber-300 [a&]:hover:bg-amber-500/25",
        info: "border-sky-400/25 bg-sky-500/15 text-sky-300 [a&]:hover:bg-sky-500/25",
        outline:
          "border-white/15 text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
