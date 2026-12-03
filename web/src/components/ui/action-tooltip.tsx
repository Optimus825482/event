"use client";

import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * `ActionIconButton`'ın ipucu katmanı (Radix istemci bileşeni). Doğrudan kullanmayın; `ActionIconButton` sarar.
 * İlk ipucu kısa bir gecikmeyle açılır (yanlışlıkla açılmasın), dokunmatikte açılmaz (Radix yalnızca fare/klavye odakta açar).
 */
export function ActionTooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip delayDuration={350}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent sideOffset={6}>{label}</TooltipContent>
    </Tooltip>
  );
}
