import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PreviewTableKind, TemplatePreviewModel } from "./template-preview-model";

const TABLE_FILL: Record<PreviewTableKind, string> = {
  standard: "#22c55e",
  vip: "#f59e0b",
  loca: "#a855f7",
};

/** 2B planın tuval zemini ve kenarı (`floor-plan-scene`) ile aynı. */
const CANVAS_FILL = "#0f172a";
const CANVAS_STROKE = "#334155";

export const PREVIEW_LEGEND: ReadonlyArray<{ kind: PreviewTableKind; label: string }> = [
  { kind: "standard", label: "Standart" },
  { kind: "vip", label: "VIP" },
  { kind: "loca", label: "Loca" },
];

export function previewColor(kind: PreviewTableKind): string {
  return TABLE_FILL[kind];
}

type Props = {
  model: TemplatePreviewModel;
  /** Masa etiketlerini çizer (büyük önizleme); küçük kartlarda kapalı. */
  showLabels?: boolean;
  className?: string;
  title?: string;
};

/**
 * Şablon yerleşiminin statik SVG çizimi. İstemci durumu yoktur; sunucuda da çizilebilir.
 * Çizgi kalınlıkları ekranda sabit (1px) kalır: yüzlerce masalı küçük kartta da konturlar incedir,
 * üst üste binen masalar (veri çakışıyorsa) yarı saydam dolgu sayesinde okunur kalır.
 */
export function TemplatePreview({ model, showLabels = false, className, title }: Props) {
  const { viewBox, canvas } = model;
  return (
    <svg
      role="img"
      aria-label={title ?? "Şablon yerleşim önizlemesi"}
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
    >
      <rect
        x={0}
        y={0}
        width={canvas.width}
        height={canvas.height}
        rx={4}
        fill={CANVAS_FILL}
        stroke={CANVAS_STROKE}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {model.elements.map((e) => {
        const fill = e.color ?? "#64748b";
        return (
          // Dönüş sol üst köşe çevresindedir (2B planla aynı).
          <g key={e.key} transform={e.rotation ? `rotate(${e.rotation} ${e.x} ${e.y})` : undefined}>
            <rect
              x={e.x}
              y={e.y}
              width={e.width}
              height={e.height}
              rx={e.kind === "wall" ? 0 : 4}
              fill={fill}
              fillOpacity={e.kind === "wall" ? 0.9 : 0.3}
              stroke={fill}
              strokeWidth={1}
              strokeOpacity={0.7}
              vectorEffect="non-scaling-stroke"
            />
            {showLabels && e.label ? (
              <text
                x={e.x + e.width / 2}
                y={e.y + e.height / 2}
                fill="#e2e8f0"
                fontSize={22}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {e.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {model.lines.map((l) => (
        <line
          key={l.id}
          x1={l.x1}
          y1={l.y1}
          x2={l.x2}
          y2={l.y2}
          stroke={l.color}
          strokeWidth={l.width}
          strokeLinecap="round"
        />
      ))}
      {model.tables.map((t) => {
        const color = TABLE_FILL[t.kind];
        return (
          <g key={t.key}>
            {t.kind === "loca" ? (
              <rect
                x={t.cx - t.rx}
                y={t.cy - t.ry}
                width={t.rx * 2}
                height={t.ry * 2}
                rx={4}
                transform={t.rotation ? `rotate(${t.rotation} ${t.cx} ${t.cy})` : undefined}
                fill={color}
                fillOpacity={0.55}
                stroke={color}
                strokeOpacity={0.95}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ) : (
              <circle
                cx={t.cx}
                cy={t.cy}
                r={t.rx}
                fill={color}
                fillOpacity={0.55}
                stroke={color}
                strokeOpacity={0.95}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {showLabels ? (
              <text
                x={t.cx}
                y={t.cy}
                fill="#ffffff"
                fontSize={Math.min(18, t.ry * 0.7)}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {t.label}
              </text>
            ) : null}
          </g>
        );
      })}
      {model.empty ? (
        <text
          x={viewBox.x + viewBox.width / 2}
          y={viewBox.y + viewBox.height / 2}
          fill="#94a3b8"
          fontSize={Math.max(24, viewBox.width / 20)}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          Boş şablon
        </text>
      ) : null}
    </svg>
  );
}

/**
 * Önizlemenin sahnesi: tek koyu çukur yüzey (`SURFACE_INSET` zemini), sabit en-boy oranı, plan ortada ve
 * her yanda eşit boşlukla. Plan oranı ne olursa olsun kenarlarda farklı renkli bant kalmaz.
 */
export function TemplatePreviewStage({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative aspect-[4/3] w-full bg-surface-sunken", className)}>
      <div className="absolute inset-3">{children}</div>
    </div>
  );
}
