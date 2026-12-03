"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { FloorPlan3D } from "./floor-plan-3d";
import { FloorPlanView, type FloorPlanViewProps } from "./floor-plan-view";

const MODES = [
  { id: "2d", label: "2B" },
  { id: "3d", label: "3B" },
] as const;

type Mode = (typeof MODES)[number]["id"];

/** Alan planını 2B (varsayılan) ya da 3B gösterir; aynı özellikleri iki görünüme de geçirir. */
export function FloorPlanSwitcher(props: FloorPlanViewProps) {
  const [mode, setMode] = useState<Mode>("2d");
  const empty = props.plan.tables.length === 0 && props.plan.decor.length === 0;
  return (
    <div className="space-y-2">
      {empty ? null : (
        <div role="group" aria-label="Görünüm" className="flex justify-end gap-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => setMode(m.id)}
              className={cn(
                "min-h-8 rounded-md border px-3 py-1 text-xs font-medium shadow-control outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 max-sm:min-w-11",
                mode === m.id
                  ? "border-cyan-400/40 bg-cyan-700 text-white"
                  : "border-white/[0.13] bg-action-subtle text-slate-100 hover:bg-action-subtle-hover",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      {mode === "3d" && !empty ? <FloorPlan3D {...props} /> : <FloorPlanView {...props} />}
    </div>
  );
}
