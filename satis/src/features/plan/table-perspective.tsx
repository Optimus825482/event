"use client";

import { useMemo } from "react";
import type { PlanModel } from "./model";
import Scene3D from "./three/scene";
import { buildScene, tableViewPose } from "./three/scene-data";

export default function TablePerspective({ model, tableId, seatNo, label, artworkUrl, title, onFail }: {
  model: PlanModel;
  tableId: string;
  seatNo?: number;
  label: string;
  artworkUrl: string | null;
  title: string;
  onFail(): void;
}) {
  const scene = useMemo(() => buildScene({ model, activeTableId: null, picks: [] }), [model]);
  const table = scene.tables.find((item) => item.key === tableId);
  if (!table) return null;
  const pose = tableViewPose(scene, table, seatNo);
  return (
    <Scene3D scene={scene} canvas={model.canvas} activeTableId={null} title={title}
      artworkUrl={artworkUrl} stillView={{ pose, label }} onContextLost={onFail} />
  );
}
