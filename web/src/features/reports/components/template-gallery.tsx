import Link from "next/link";
import { SectionHeading } from "@/components/layout/section-heading";
import { ENTITY_ICONS } from "@/components/ui/icons";
import { SURFACE, SURFACE_INTERACTIVE, SURFACE_PADDING } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import { type ReportDepartment, templatesByDepartment } from "../templates";

const DOT: Record<ReportDepartment, string> = {
  management: "bg-blue-400",
  entertainment: "bg-fuchsia-400",
  ticketing: "bg-emerald-400",
  finance: "bg-amber-400",
  casino: "bg-purple-400",
  fnb: "bg-orange-400",
  reception: "bg-cyan-400",
};

// Seçim kartı: basış/üzerine gelme geri bildirimi `SURFACE_INTERACTIVE`'den gelir.
const CARD = cn(SURFACE_INTERACTIVE, "flex h-full flex-col gap-1 rounded-lg px-3.5 py-3");
const IDLE = "";
const ACTIVE = "border-blue-500/50 bg-blue-500/10 hover:border-blue-500/60";
const TAG = "flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase";
const GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

/** Departmanlara göre hazır rapor formatları; seçim adres çubuğunda (`rapor`) tutulur. Sunucu bileşeni. */
export function TemplateGallery({ from, to, selected }: { from: string; to: string; selected: string | null }) {
  const href = (id: string | null) =>
    `/reports?${new URLSearchParams({ from, to, ...(id ? { rapor: id } : {}) }).toString()}#rapor`;
  return (
    <section aria-labelledby="ready-reports" className={cn(SURFACE, SURFACE_PADDING.md, "space-y-4")}>
      <SectionHeading
        id="ready-reports"
        title="Hazır raporlar"
        icon={<ENTITY_ICONS.template />}
        description="Bir format seçin; tablo ve Excel çıktısı seçili döneme göre hazırlanır."
      />
      {/* Tek ızgara: departman, kartın üstünde renkli noktalı etiket olarak durur (tek kartlı departman satır harcamaz). */}
      <ul className={GRID}>
        <li>
          <Link href={href(null)} aria-current={selected ? undefined : "page"} className={cn(CARD, selected ? IDLE : ACTIVE)}>
            <span className={TAG}>
              <span aria-hidden className="size-1.5 rounded-full bg-slate-400" />
              Genel
            </span>
            <span className="text-sm font-medium text-foreground">Dönem raporu</span>
            <span className="text-xs text-pretty text-muted-foreground">Tüm etkinlikler ve para birimi başına toplamlar.</span>
          </Link>
        </li>
        {templatesByDepartment().flatMap((group) =>
          group.templates.map((template) => {
            const active = template.id === selected;
            return (
              <li key={template.id}>
                <Link href={href(template.id)} aria-current={active ? "page" : undefined} className={cn(CARD, active ? ACTIVE : IDLE)}>
                  <span className={TAG}>
                    <span aria-hidden className={cn("size-1.5 rounded-full", DOT[group.department])} />
                    {group.label}
                  </span>
                  <span className="text-sm font-medium text-foreground">{template.title}</span>
                  <span className="text-xs text-pretty text-muted-foreground">{template.description}</span>
                </Link>
              </li>
            );
          }),
        )}
      </ul>
    </section>
  );
}
