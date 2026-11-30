"use client";

import type Konva from "konva";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import {
  MAX_DIMENSION,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  imageSrcUrl,
  type ImageLayer,
  type InvitationDesign,
  type InvitationLayer,
  type LineLayer,
  type RectLayer,
  type TextLayer,
} from "./schema";

type Props = {
  design: InvitationDesign;
  /** Verilmezse salt-okunur çizim (herkese açık davetiye). */
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (id: string, layer: InvitationLayer) => void;
  stageRef?: RefObject<Konva.Stage | null>;
  /** Yükleme yolunu adrese çevirir; herkese açık sayfa imzalı rotayı geçirir. */
  imageSrc?: (src: string) => string;
  /** `false`: tuval doğal boyutta çizilir (dıştaki FitToWidth ölçekler). */
  fit?: boolean;
  readOnly?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));
const clampFloat = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Sığdırma ölçeği geniş ekranda bu değerin üstüne çıkmaz. */
const MAX_FIT_SCALE = 1.2;
/** Döndürme tutamacı ve kenar tutamaçları sahne dışına taşmasın diye bırakılan güvenli alan (ekran px). */
const SAFE_PAD = 48;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;

/** Form alanlarında boşluk tuşu pan yerine normal yazı olarak kalsın. */
function isFormTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(el.tagName));
}

function useHtmlImage(src: string | null): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src) return;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setLoaded({ src, image: img });
    img.onerror = () => setLoaded(null);
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);
  return loaded && loaded.src === src ? loaded.image : null;
}

function transformed(layer: InvitationLayer, node: Konva.Node): InvitationLayer {
  const sx = node.scaleX();
  const sy = node.scaleY();
  node.scaleX(1);
  node.scaleY(1);
  const x = Math.round(node.x());
  const y = Math.round(node.y());
  const rotation = Math.round(node.rotation());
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
  layer: InvitationLayer;
  readOnly: boolean;
  register: (id: string) => (node: Konva.Node | null) => void;
  onSelect?: (id: string | null) => void;
  onChange?: (id: string, layer: InvitationLayer) => void;
  imageSrc: (src: string) => string;
};

function ImageNode({ layer, readOnly, register, onSelect, onChange, imageSrc }: NodeProps & { layer: ImageLayer }) {
  const image = useHtmlImage(imageSrc(layer.src));
  const common = {
    ref: register(layer.id),
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: layer.rotation,
    opacity: layer.opacity,
    draggable: !readOnly,
    onClick: () => onSelect?.(layer.id),
    onTap: () => onSelect?.(layer.id),
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) =>
      onChange?.(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) }),
    onTransformEnd: (e: Konva.KonvaEventObject<Event>) => onChange?.(layer.id, transformed(layer, e.target)),
  };
  return image ? (
    <KonvaImage {...common} image={image} />
  ) : (
    <Rect {...common} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={2} dash={[8, 6]} />
  );
}

function TextNode({ layer, readOnly, register, onSelect, onChange }: NodeProps & { layer: TextLayer }) {
  return (
    <Text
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
      onClick={() => onSelect?.(layer.id)}
      onTap={() => onSelect?.(layer.id)}
      onDragEnd={(e) => onChange?.(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange?.(layer.id, transformed(layer, e.target))}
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
      onClick={() => onSelect?.(layer.id)}
      onTap={() => onSelect?.(layer.id)}
      onDragEnd={(e) => onChange?.(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange?.(layer.id, transformed(layer, e.target))}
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
      onClick={() => onSelect?.(layer.id)}
      onTap={() => onSelect?.(layer.id)}
      onDragEnd={(e) => onChange?.(layer.id, { ...layer, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => onChange?.(layer.id, transformed(layer, e.target))}
    />
  );
}

/** Konva sahnesi. Stüdyoda düzenlenebilir, herkese açık davetiyede salt-okunur kullanılır. */
export default function StudioCanvas({
  design,
  selectedId = null,
  onSelect,
  onChange,
  stageRef,
  imageSrc = imageSrcUrl,
  fit = true,
  readOnly = false,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [hostWidth, setHostWidth] = useState(design.canvas.width);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const nodes = useRef(new Map<string, Konva.Node>());
  const trRef = useRef<Konva.Transformer>(null);
  const spaceRef = useRef(false);
  const hoverRef = useRef(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const update = () => setHostWidth(el.clientWidth || design.canvas.width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [design.canvas.width]);

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selectedId ? nodes.current.get(selectedId) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selectedId, design]);

  const editable = !readOnly && !!onChange;
  const pad = fit && editable ? SAFE_PAD : 0;
  // Sığdırma ölçeği: dar ekranda küçültür, geniş ekranda en fazla MAX_FIT_SCALE'e kadar büyütür.
  const fitScale = fit
    ? Math.min(MAX_FIT_SCALE, Math.max(0.05, (hostWidth - pad * 2) / design.canvas.width))
    : 1;
  const scale = fit ? fitScale * view.zoom : 1;

  const stageWidth = fit ? Math.max(1, hostWidth) : design.canvas.width;
  const stageHeight = fit
    ? Math.max(1, Math.round(design.canvas.height * fitScale + pad * 2))
    : design.canvas.height;

  const panLimitX = Math.max(0, (design.canvas.width * scale - (stageWidth - pad * 2)) / 2);
  const panLimitY = Math.max(0, (design.canvas.height * scale - (stageHeight - pad * 2)) / 2);
  const panX = clampFloat(view.x, -panLimitX, panLimitX);
  const panY = clampFloat(view.y, -panLimitY, panLimitY);
  const layerX = Math.round(((stageWidth - design.canvas.width * scale) / 2 + panX) / scale);
  const layerY = Math.round(((stageHeight - design.canvas.height * scale) / 2 + panY) / scale);

  const geometry = useRef({ fitScale, stageWidth, stageHeight, pad, canvasWidth: design.canvas.width, canvasHeight: design.canvas.height });
  useEffect(() => {
    geometry.current = { fitScale, stageWidth, stageHeight, pad, canvasWidth: design.canvas.width, canvasHeight: design.canvas.height };
  }, [fitScale, stageWidth, stageHeight, pad, design.canvas.width, design.canvas.height]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((current) => {
      const g = geometry.current;
      const nextZoom = clampFloat(current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      if (Math.abs(nextZoom - current.zoom) < 0.001) return current;
      const currentScale = g.fitScale * current.zoom;
      const nextScale = g.fitScale * nextZoom;
      const currentLimitX = Math.max(0, (g.canvasWidth * currentScale - (g.stageWidth - g.pad * 2)) / 2);
      const currentLimitY = Math.max(0, (g.canvasHeight * currentScale - (g.stageHeight - g.pad * 2)) / 2);
      const currentX = clampFloat(current.x, -currentLimitX, currentLimitX);
      const currentY = clampFloat(current.y, -currentLimitY, currentLimitY);
      // İmlecin/pinch merkezinin altındaki sahne noktasını sabit tut.
      const pointX = (px - ((g.stageWidth - g.canvasWidth * currentScale) / 2 + currentX)) / currentScale;
      const pointY = (py - ((g.stageHeight - g.canvasHeight * currentScale) / 2 + currentY)) / currentScale;
      const limitX = Math.max(0, (g.canvasWidth * nextScale - (g.stageWidth - g.pad * 2)) / 2);
      const limitY = Math.max(0, (g.canvasHeight * nextScale - (g.stageHeight - g.pad * 2)) / 2);
      return {
        zoom: nextZoom,
        x: clampFloat(px - pointX * nextScale - (g.stageWidth - g.canvasWidth * nextScale) / 2, -limitX, limitX),
        y: clampFloat(py - pointY * nextScale - (g.stageHeight - g.canvasHeight * nextScale) / 2, -limitY, limitY),
      };
    });
  }, []);

  const panBy = useCallback((dx: number, dy: number) => {
    setView((current) => {
      const g = geometry.current;
      const s = g.fitScale * current.zoom;
      const limitX = Math.max(0, (g.canvasWidth * s - (g.stageWidth - g.pad * 2)) / 2);
      const limitY = Math.max(0, (g.canvasHeight * s - (g.stageHeight - g.pad * 2)) / 2);
      const x = clampFloat(current.x + dx, -limitX, limitX);
      const y = clampFloat(current.y + dy, -limitY, limitY);
      return x === current.x && y === current.y ? current : { ...current, x, y };
    });
  }, []);

  const resetView = useCallback(() => setView({ zoom: 1, x: 0, y: 0 }), []);

  // Tekerlek/trackpad ile imlece doğru yakınlaştırma; tuval içinde sayfa kaydırmayı engeller.
  useEffect(() => {
    if (!fit) return;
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
  }, [fit, zoomAt]);

  // Boşluk tuşunu yalnızca tuvalin üzerindeyken pan moduna çevir.
  useEffect(() => {
    if (!fit) return;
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
  }, [fit]);

  // İki parmak pinch zoom + boşluk/orta tuş ile pan.
  useEffect(() => {
    if (!fit) return;
    const el = host.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch: { distance: number; x: number; y: number } | null = null;
    let pan: { pointerId: number; x: number; y: number } | null = null;

    const localPoint = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const onPointerDown = (event: PointerEvent) => {
      pointers.set(event.pointerId, localPoint(event));
      if (pointers.size === 2) {
        const points = [...pointers.values()];
        const first = points[0];
        const second = points[1];
        if (!first || !second) return;
        pinch = { distance: Math.hypot(first.x - second.x, first.y - second.y), x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        if (pan) {
          try {
            el.releasePointerCapture(pan.pointerId);
          } catch {
            /* pointer zaten bırakılmış olabilir */
          }
          pan = null;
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
        pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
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
        const points = [...pointers.values()];
        const first = points[0];
        const second = points[1];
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
      if (pan && pan.pointerId === event.pointerId) {
        event.preventDefault();
        event.stopPropagation();
        panBy(event.clientX - pan.x, event.clientY - pan.y);
        pan.x = event.clientX;
        pan.y = event.clientY;
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pinch && pointers.size < 2) pinch = null;
      if (pan && pan.pointerId === event.pointerId) {
        pan = null;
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
  }, [fit, zoomAt, panBy]);

  const register = (id: string) => (node: Konva.Node | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  };

  const nodeProps: Omit<NodeProps, "layer"> = {
    readOnly: readOnly || !onChange,
    register,
    ...(onSelect ? { onSelect } : {}),
    ...(onChange ? { onChange } : {}),
    imageSrc,
  };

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
      className={
        fit
          ? `min-w-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/60${panning ? " cursor-grabbing" : spaceHeld ? " cursor-grab" : ""}`
          : "min-w-0 overflow-hidden"
      }
      style={fit ? { touchAction: "none" } : undefined}
    >
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        scaleX={scale}
        scaleY={scale}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) onSelect?.(null);
        }}
        onTouchStart={(e) => {
          if (e.target === e.target.getStage()) onSelect?.(null);
        }}
        onDblClick={(e) => {
          if (fit && e.target === e.target.getStage()) resetView();
        }}
        onDblTap={(e) => {
          if (fit && e.target === e.target.getStage()) resetView();
        }}
      >
        <Layer x={layerX} y={layerY}>
          <Rect x={0} y={0} width={design.canvas.width} height={design.canvas.height} fill="#FFFFFF" listening={false} />
          {design.layers.map((layer) => {
            if (layer.type === "image") return <ImageNode key={layer.id} layer={layer} {...nodeProps} />;
            if (layer.type === "text") return <TextNode key={layer.id} layer={layer} {...nodeProps} />;
            if (layer.type === "rect") return <RectNode key={layer.id} layer={layer} {...nodeProps} />;
            return <LineNode key={layer.id} layer={layer} {...nodeProps} />;
          })}
          {!nodeProps.readOnly ? (
            <Transformer
              ref={trRef}
              rotateEnabled
              borderStroke="#2563EB"
              borderDash={[4, 4]}
              borderStrokeWidth={1 / scale}
              anchorStroke="#2563EB"
              anchorFill="#FFFFFF"
              anchorSize={anchorSize}
              rotateAnchorOffset={rotateAnchorOffset}
              boundBoxFunc={(oldBox, newBox) => (newBox.width < 10 ? oldBox : newBox)}
            />
          ) : null}
        </Layer>
      </Stage>
    </div>
  );
}
