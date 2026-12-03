import { ActionButton } from "@/components/ui/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type QuickPeriod = { label: string; from: string; to: string };

/** Dönem seçimi: GET formu (sunucu bileşeni; adres paylaşılabilir) + hızlı dönem kısayolları. */
export function PeriodForm({
  from,
  to,
  errorId,
  chips = [],
  template,
}: {
  from: string;
  to: string;
  errorId?: string;
  chips?: readonly QuickPeriod[];
  /** Seçili hazır rapor formatı; dönem değişince korunur. */
  template?: string;
}) {
  const invalid = errorId ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};
  return (
    <div className="space-y-3">
      {chips.length > 0 ? (
        <div role="group" aria-label="Hızlı dönem seçimi" className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => {
            const active = chip.from === from && chip.to === to;
            const query = new URLSearchParams({ from: chip.from, to: chip.to, ...(template ? { rapor: template } : {}) }).toString();
            return (
              <a
                key={chip.label}
                href={`/reports?${query}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150",
                  active
                    ? "border-blue-500/50 bg-blue-500/15 text-blue-300"
                    : "border-border bg-card text-muted-foreground hover:border-slate-500/60 hover:text-foreground",
                )}
              >
                {chip.label}
              </a>
            );
          })}
        </div>
      ) : null}
      <form action="/reports" method="get" className="flex flex-wrap items-end gap-3">
        {template ? <input type="hidden" name="rapor" value={template} /> : null}
        <div className="space-y-1.5">
          <Label htmlFor="period-from">Başlangıç</Label>
          <Input id="period-from" type="date" name="from" defaultValue={from} className="border-slate-500" {...invalid} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="period-to">Bitiş</Label>
          <Input id="period-to" type="date" name="to" defaultValue={to} className="border-slate-500" {...invalid} />
        </div>
        <ActionButton action="search" type="submit">
          Raporu getir
        </ActionButton>
      </form>
    </div>
  );
}
