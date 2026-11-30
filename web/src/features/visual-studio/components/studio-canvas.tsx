"use client";

import type Konva from "konva";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type RefObject } from "react";
import { Image as KonvaImage, Layer, Rect, Stage, Text as KonvaText, Transformer } from "react-konva";
import {
  MAX_DIMENSION,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  imageSrcUrl,
  type ImageLayer,
  type InvitationLayer as VisualLayer,
  type LineLayer,
  type RectLayer,
  type TextLayer,
  type VisualDesign,
} from "../schema";
import { clamp } from "../ui-state";

export type StudioCanvasHandle = {
  fit: () => void;
  actualSize: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  /** Sahneyi geçici olarak tuval boyutuna alıp seçim tutamaçlarını gizleyerek dışa aktarır. */
  exportImage: (mimeType: string, quality?: number) => string | null;
};

type Props = {
  design: VisualDesign;
  selectedId: string | null;
  canEdit: boolean;
  onSelect: (id: string | null) => void;
  onChange: (id: string, layer: VisualLayer) => void;
  onScaleChange?: (percent: number) => void;
  apiRef: RefObject<StudioCanvasHandle | null>;
};

/** Sığdırma ölçeği 1'in üstüne çıkmaz; "Sığdır" asla büyütmez. */
const MAX_SCALE = 4;
const MIN_SCALE = 0.05;
/** Döndürme tutamaçları sahne dışına taşmasın diye bırakılan güvenli alan (ekran px). */
const SAFE_PAD = 40;
const COORD_MIN = -5000;
const COORD_MAX = 5000;

type Size = { width: number; height: number };
type Geometry = Size & { fitScale: number; canvasWidth: number; canvasHeight: number };

function clampPan(x: number, y: number, scale: number, geometry: Geometry): { x: number; y: number } {
  const limitX = Math.max(0, (geometry.canvasWidth * scale - geometry.width) / 2);
  const limitY = Math.max(0, (geometry.canvasHeight * scale - geometry.height) / 2);
  return { x: clamp(x, -limitX, limitX), y: clamp(y, -limitY, limitY) };
}

/** Form alanlarında boşluk tuşu pan yerine normal yazı olarak kalsın. */
function isFormTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(el.tagName));
}

/** `use-image` paketi kurulu olmadığından yükleme davranışı yerel tutulur; CORS dışa aktarım için açıktır. */
function useLoadedImage(src: string): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => setLoaded({ src, image });
    image.onerror = () => setLoaded(null);
    image.src = src;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.image : null;
}

function transformed(layer: VisualLayer, node: Konva.Node): VisualLayer {
  const sx = node.scaleX();
  const sy = node.scaleY();
  node.scaleX(1);
  node.scaleY(1);
  const x = clamp(Math.round(node.x()), COORD_MIN, COORD_MAX);
  const y = clamp(Math.round(node.y()), COORD_MIN, COORD_MAX);
  const rotation = clamp(Math.round(node.rotation()), -360, 360);
  if (layer.type === "text") {
    return {
      ...layer,
      x,
      y,
      rotation,
      width: clamp(layer.width * sx, 1, MAX_DIMENSION),
      fontSize: clamp(layer.fontSize * sy, MIN_FONT_SIZE, MAX_FONT_SIZE),
    };
  }
  if (layer.type === "line") {
    return {
      ...layer,
      x,
      y,
      rotation,
      width: clamp(layer.width * sx, 1, MAX_DIMENSION),
      strokeWidth: clamp(layer.strokeWidth * sy, 1, 100),
    };
  }
  return {
    ...layer,
    x,
    y,
    rotation,
    width: clamp(layer.width * sx, 1, MAX_DIMENSION),
    height: clamp(layer.height * sy, 1, MAX_DIMENSION),
  };
}

type NodeProps = {
  readOnly: boolean;
  register: (id: string) => (node: Konva.Node | null) => void;
  onSelect: (id: string | null) => void;
  onChange: (id: string, layer: VisualLayer) => void;
};

function ImageNode({ layer, readOnly, register, onSelect, onChange }: NodeProps & { layer: ImageLayer }) {
  const image = useLoadedImage(imageSrcUrl(layer.src));
  const common = {
    ref: register(layer.id),
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: layer.rotation,
    opacity: layer.opacity,
    draggable: !readOnly,
    onClick: () => onSelect(layer.id),
    onTap: () => onSelect(layer.id),
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) =>
      onChange(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) }),
    onTransformEnd: (e: Konva.KonvaEventObject<Event>) => onChange(layer.id, transformed(layer, e.target)),
  };
  return image ? (
    <KonvaImage {...common} image={image} />
  ) : (
    <Rect {...common} fill="#1E293B" stroke="#475569" strokeWidth={2} dash={[8, 6]} />
  );
}

function TextNode({ layer, readOnly, register, onSelect, onChange }: NodeProps & { layer: TextLayer }) {
  return (
    <KonvaText
      ref={register(layer.id)}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      rotation={layer.rotation}
      opacity={layer.opacity}
      text={layer.content}
      fontSize={layer.fontSize}
      fontFamily={layer.fontFamily}
      fill={layer.fill}
      align={layer.align}
      lineHeight={1.25}
      wrap="word"
      draggable={!readOnly}
      onClick={() => onSelect(layer.id)}
      onTap={() => onSelect(layer.id)}
      onDragEnd={(e) => onChange(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange(layer.id, transformed(layer, e.target))}
    />
  );
}

function RectNode({ layer, readOnly, register, onSelect, onChange }: NodeProps & { layer: RectLayer }) {
  return (
    <Rect
      ref={register(layer.id)}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      height={layer.height}
      rotation={layer.rotation}
      opacity={layer.opacity}
      fill={layer.fill}
      stroke={layer.stroke}
      strokeWidth={layer.strokeWidth ?? 0}
      cornerRadius={layer.cornerRadius ?? 0}
      draggable={!readOnly}
      onClick={() => onSelect(layer.id)}
      onTap={() => onSelect(layer.id)}
      onDragEnd={(e) => onChange(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange(layer.id, transformed(layer, e.target))}
    />
  );
}

function LineNode({ layer, readOnly, register, onSelect, onChange }: NodeProps & { layer: LineLayer }) {
  return (
    <Rect
      ref={register(layer.id)}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      height={layer.strokeWidth}
      rotation={layer.rotation}
      opacity={layer.opacity}
      fill={layer.stroke}
      draggable={!readOnly}
      onClick={() => onSelect(layer.id)}
      onTap={() => onSelect(layer.id)}
      onDragEnd={(e) => onChange(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange(layer.id, transformed(layer, e.target))}
    />
  );
}

/** Konva sahnesi: katman çizimi, seçim/tutamaçlar, imleç merkezli zoom, boşluk/orta tuş pan. */
export default function StudioCanvas({ design, selectedId, canEdit, onSelect, onChange, onScaleChange, apiRef }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const content = useRef<Konva.Layer>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const nodes = useRef(new Map<string, Konva.Node>());
  const spaceRef = useRef(false);
  const hoverRef = useRef(false);
  const [size, setSize] = useState<Size>({ width: 960, height: 560 });
  const [view, setView] = useState<{ scale: number | null; x: number; y: number }>({ scale: null, x: 0, y: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const stageWidth = Math.max(1, Math.round(size.width));
  const stageHeight = Math.max(1, Math.round(size.height));
  const pad = canEdit ? SAFE_PAD : 0;
  const fitScale = Math.max(
    MIN_SCALE,
    Math.min(1, (stageWidth - pad * 2) / design.canvas.width, (stageHeight - pad * 2) / design.canvas.height),
  );
  const scale = view.scale ?? fitScale;
  const pan = clampPan(view.x, view.y, scale, {
    width: stageWidth,
    height: stageHeight,
    fitScale,
    canvasWidth: design.canvas.width,
    canvasHeight: design.canvas.height,
  });
  const layerX = ((stageWidth - design.canvas.width * scale) / 2 + pan.x) / scale;
  const layerY = ((stageHeight - design.canvas.height * scale) / 2 + pan.y) / scale;

  const geometry = useRef<Geometry>({ width: stageWidth, height: stageHeight, fitScale, canvasWidth: design.canvas.width, canvasHeight: design.canvas.height });
  useEffect(() => {
    geometry.current = { width: stageWidth, height: stageHeight, fitScale, canvasWidth: design.canvas.width, canvasHeight: design.canvas.height };
  }, [stageWidth, stageHeight, fitScale, design.canvas.width, design.canvas.height]);

  useEffect(() => {
    onScaleChange?.(Math.round(scale * 100));
  }, [scale, onScaleChange]);

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selectedId ? nodes.current.get(selectedId) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, design]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((current) => {
      const g = geometry.current;
      const base = current.scale ?? g.fitScale;
      const next = clamp(base * factor, MIN_SCALE, MAX_SCALE);
      if (Math.abs(next - base) < 0.001) return current;
      const start = clampPan(current.x, current.y, base, g);
      // İmlecin altındaki tuval noktasını sabit tut.
      const pointX = (px - (g.width - g.canvasWidth * base) / 2 - start.x) / base;
      const pointY = (py - (g.height - g.canvasHeight * base) / 2 - start.y) / base;
      const nextX = px - pointX * next - (g.width - g.canvasWidth * next) / 2;
      const nextY = py - pointY * next - (g.height - g.canvasHeight * next) / 2;
      const moved = clampPan(nextX, nextY, next, g);
      return { scale: next, x: moved.x, y: moved.y };
    });
  }, []);

  const panBy = useCallback((dx: number, dy: number) => {
    setView((current) => {
      const g = geometry.current;
      const s = current.scale ?? g.fitScale;
      const moved = clampPan(current.x + dx, current.y + dy, s, g);
      return moved.x === current.x && moved.y === current.y ? current : { ...current, ...moved };
    });
  }, []);

  const fit = useCallback(() => setView({ scale: null, x: 0, y: 0 }), []);
  const actualSize = useCallback(() => setView({ scale: 1, x: 0, y: 0 }), []);
  const zoomIn = useCallback(() => zoomAt(1.2, geometry.current.width / 2, geometry.current.height / 2), [zoomAt]);
  const zoomOut = useCallback(() => zoomAt(1 / 1.2, geometry.current.width / 2, geometry.current.height / 2), [zoomAt]);

  const exportImage = useCallback(
    (mimeType: string, quality?: number) => {
      const stage = stageRef.current;
      const layer = content.current;
      const tr = trRef.current;
      if (!stage || !layer) return null;
      const width = stage.width();
      const height = stage.height();
      const sx = stage.scaleX();
      const sy = stage.scaleY();
      const lx = layer.x();
      const ly = layer.y();
      const trVisible = tr?.visible() ?? false;
      try {
        tr?.visible(false);
        stage.width(design.canvas.width);
        stage.height(design.canvas.height);
        stage.scale({ x: 1, y: 1 });
        layer.position({ x: 0, y: 0 });
        stage.draw();
        return stage.toDataURL({ pixelRatio: 1, mimeType, quality });
      } catch {
        return null;
      } finally {
        tr?.visible(trVisible);
        stage.width(width);
        stage.height(height);
        stage.scale({ x: sx, y: sy });
        layer.position({ x: lx, y: ly });
        stage.draw();
      }
    },
    [design.canvas.width, design.canvas.height],
  );

  useImperativeHandle(apiRef, () => ({ fit, actualSize, zoomIn, zoomOut, exportImage }), [fit, actualSize, zoomIn, zoomOut, exportImage]);

  // Tekerlek/trackpad ile imlece doğru yakınlaştırma; tuval içinde sayfa kaydırmayı engeller.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      zoomAt(Math.exp(-event.deltaY * unit * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Boşluk tuşu yalnızca tuvalin üzerindeyken pan moduna girer.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || !hoverRef.current || isFormTarget(event.target)) return;
      event.preventDefault();
      spaceRef.current = true;
      setSpaceHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      spaceRef.current = false;
      setSpaceHeld(false);
    };
    const onBlur = () => {
      spaceRef.current = false;
      setSpaceHeld(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Boşluk/orta tuş ile pan, iki parmakla pinch zoom.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch: { distance: number; x: number; y: number } | null = null;
    let drag: { pointerId: number; x: number; y: number } | null = null;

    const localPoint = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const onPointerDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, localPoint(event));
      if (pointers.size === 2) {
        const [first, second] = [...pointers.values()];
        if (!first || !second) return;
        pinch = { distance: Math.hypot(first.x - second.x, first.y - second.y), x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        if (drag) {
          drag = null;
          setPanning(false);
        }
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (pointers.size > 2) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.button === 1 || (event.button === 0 && spaceRef.current)) {
        event.preventDefault();
        event.stopPropagation();
        drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        setPanning(true);
        try {
          el.setPointerCapture(event.pointerId);
        } catch {
          /* pointer capture desteklenmiyorsa sürükleme yine çalışır */
        }
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, localPoint(event));
      if (pinch && pointers.size >= 2) {
        const [first, second] = [...pointers.values()];
        if (!first || !second) return;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const x = (first.x + second.x) / 2;
        const y = (first.y + second.y) / 2;
        event.preventDefault();
        event.stopPropagation();
        if (pinch.distance > 0) zoomAt(distance / pinch.distance, x, y);
        if (x !== pinch.x || y !== pinch.y) panBy(x - pinch.x, y - pinch.y);
        pinch = { distance, x, y };
        return;
      }
      if (drag && drag.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();
        panBy(event.clientX - drag.x, event.clientY - drag.y);
        drag.x = event.clientX;
        drag.y = event.clientY;
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pinch && pointers.size < 2) pinch = null;
      if (drag && drag.pointerId === event.pointerId) {
        drag = null;
        setPanning(false);
        try {
          el.releasePointerCapture(event.pointerId);
        } catch {
          /* pointer zaten bırakılmış olabilir */
        }
      }
    };

    el.addEventListener("pointerdown", onPointerDown, true);
    el.addEventListener("pointermove", onPointerMove, true);
    el.addEventListener("pointerup", onPointerUp, true);
    el.addEventListener("pointercancel", onPointerUp, true);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown, true);
      el.removeEventListener("pointermove", onPointerMove, true);
      el.removeEventListener("pointerup", onPointerUp, true);
      el.removeEventListener("pointercancel", onPointerUp, true);
    };
  }, [zoomAt, panBy]);

  const register = (id: string) => (node: Konva.Node | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };

  const nodeProps: NodeProps = { readOnly: !canEdit, register, onSelect, onChange };
  // Tutamaçlar sahne koordinatında çizilir; ekranda sabit boyutta kalsın diye ölçeğe bölünür.
  const anchorSize = (scale < 0.7 ? 18 : 10) / scale;
  const rotateAnchorOffset = (scale < 0.7 ? 36 : 24) / scale;

  return (
    <div
      ref={host}
      onPointerEnter={() => {
        hoverRef.current = true;
      }}
      onPointerLeave={() => {
        hoverRef.current = false;
      }}
      className={`relative h-full min-h-[320px] select-none overflow-hidden rounded-xl border border-slate-700 bg-slate-900/60${panning ? " cursor-grabbing" : spaceHeld ? " cursor-grab" : ""}`}
      style={{ touchAction: "none" }}
    >
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scale}
        scaleY={scale}
        onMouseDown={(event) => {
          if (event.target === event.target.getStage()) onSelect(null);
        }}
        onTouchStart={(event) => {
          if (event.target === event.target.getStage()) onSelect(null);
        }}
        onDblClick={(event) => {
          if (event.target === event.target.getStage()) fit();
        }}
        onDblTap={(event) => {
          if (event.target === event.target.getStage()) fit();
        }}
      >
        <Layer ref={content} x={layerX} y={layerY}>
          <Rect x={0} y={0} width={design.canvas.width} height={design.canvas.height} fill="#FFFFFF" listening={false} />
          {design.layers.map((layer) => {
            if (layer.type === "image") return <ImageNode key={layer.id} layer={layer} {...nodeProps} />;
            if (layer.type === "text") return <TextNode key={layer.id} layer={layer} {...nodeProps} />;
            if (layer.type === "rect") return <RectNode key={layer.id} layer={layer} {...nodeProps} />;
            return <LineNode key={layer.id} layer={layer} {...nodeProps} />;
          })}
          {canEdit ? (
            <Transformer
              ref={trRef}
              rotateEnabled
              borderStroke="#D4AF37"
              borderDash={[4, 4]}
              borderStrokeWidth={1 / scale}
              anchorStroke="#D4AF37"
              anchorFill="#0B1020"
              anchorSize={anchorSize}
              rotateAnchorOffset={rotateAnchorOffset}
              boundBoxFunc={(oldBox, newBox) => (newBox.width < 8 || newBox.height < 8 ? oldBox : newBox)}
            />
          ) : null}
        </Layer>
      </Stage>
    </div>
  );
}
