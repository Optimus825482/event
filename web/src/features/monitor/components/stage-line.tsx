import { PLANNING_STAGES, STAGE_LABELS, type PlanningStage } from "@/domain/planning-stage";
import { cn } from "@/lib/utils";

/**
 * Planlama aşaması çizgisi: aşama başına bir nokta, ulaşılanlar dolu. Renk tek başına anlam taşımaz:
 * ulaşılan/ulaşılmayan noktalar dolu/boş çemberdir ve ekran okuyucu "Planlama aşaması 5/8: ..." okur.
 */
export function StageLine({ stage, compact = false }: { stage: PlanningStage; compact?: boolean }) {
  const reached = PLANNING_STAGES.indexOf(stage) + 1;
  const total = PLANNING_STAGES.length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ol role="img" aria-label={`Planlama aşaması ${reached}/${total}: ${STAGE_LABELS[stage]}`} className="flex items-center gap-1.5">
        {PLANNING_STAGES.map((s, i) => {
          const done = i < reached;
          return (
            <li key={s} aria-hidden="true" className="flex min-w-0 flex-1 items-center">
              <span
                data-reached={done}
                className={cn(
                  "block shrink-0 rounded-full border-2",
                  compact ? "size-2.5" : "size-3.5",
                  done ? "border-gold bg-gold" : "border-white/25 bg-transparent",
                )}
              />
              {i < total - 1 && <span className={cn("ml-1.5 h-0.5 min-w-1 flex-1 rounded-full", i < reached - 1 ? "bg-gold" : "bg-white/15")} />}
            </li>
          );
        })}
      </ol>
      {!compact && (
        <p className="min-w-0 break-words text-sm text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground">{STAGE_LABELS[stage]}</span> · {reached}/{total}
        </p>
      )}
    </div>
  );
}
