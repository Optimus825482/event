"use client";

import type Konva from "konva";
import { useEffect, useRef, useState, type RefObject } from "react";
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
  const nodes = useRef(new Map<string, Konva.Node>());
  const trRef = useRef<Konva.Transformer>(null);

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

  const scale = fit ? Math.min(1, hostWidth / design.canvas.width) : 1;
  const width = design.canvas.width * scale;
  const height = design.canvas.height * scale;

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

  return (
    <div
      ref={host}
      className={
        fit
          ? "min-w-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-900/60"
          : "min-w-0 overflow-hidden"
      }
    >
      <Stage
        ref={stageRef}
        width={width}
        height={height}
        scaleX={scale}
        scaleY={scale}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) onSelect?.(null);
        }}
        onTouchStart={(e) => {
          if (e.target === e.target.getStage()) onSelect?.(null);
        }}
      >
        <Layer>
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
              anchorStroke="#2563EB"
              anchorFill="#FFFFFF"
              anchorSize={9}
              rotateAnchorOffset={24}
              boundBoxFunc={(oldBox, newBox) => (newBox.width < 10 ? oldBox : newBox)}
            />
          ) : null}
        </Layer>
      </Stage>
    </div>
  );
}
