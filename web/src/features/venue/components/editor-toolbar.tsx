"use client";

import { Box, Grid3x3, Hand, Layers, Maximize2, Minimize2, LayoutTemplate, Magnet, MousePointer2, Presentation, RectangleHorizontal, RectangleVertical, Slash, Sofa, Square, Type, Wine } from "lucide-react";
import type { ReactNode } from "react";
import { ActionButton } from "@/components/ui/actions";
import { Button } from "@/components/ui/button";
import { ACTION_ICONS } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { ArrangeMenu } from "./arrange-menu";
import { runDelete, type Notify } from "./editor-commands";
import { useEditor, useEditorLock, useEditorStore } from "./editor-context";
import { FLOOR_OPTIONS } from "./table-visual";

type Props = {
  readOnly: boolean;
  saving: boolean;
  show3d: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggle3d: () => void;
  onSave: () => void;
  onOpenTemplates: () => void;
  notify: Notify;
  onOpenAdd: (kind: "table" | "loca") => void;
  onOpenSpacing: () => void;
};

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("gap-1.5", active && "ring-1 ring-ring")}
    >
      {children}
    </Button>
  );
}

const Divider = () => <span className="mx-1 h-6 w-px bg-border" aria-hidden />;

export function EditorToolbar(props: Props) {
  const { readOnly, saving, show3d, fullscreen, onToggleFullscreen, onToggle3d, onSave, onOpenTemplates } = props;
  const lock = useEditorLock();
  const store = useEditorStore();
  const tool = useEditor((s) => s.tool);
  const snapEnabled = useEditor((s) => s.snapEnabled);
  const showGrid = useEditor((s) => s.showGrid);
  const activeFloor = useEditor((s) => s.activeFloor);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const hasSelection = useEditor((s) => s.selection.length > 0);
  const dirty = useEditor((s) => s.dirty);
  const s = () => store.getState();

  return (
    <div className="flex flex-nowrap items-center gap-1 overflow-x-auto [&>*]:shrink-0 border-b border-border bg-background px-2 py-1.5" role="toolbar">
      <ToolButton label="Seç (sürükleyerek çoklu seçim)" active={tool === "select"} onClick={() => s().setTool("select")}>
        <MousePointer2 className="size-4" />
      </ToolButton>
      <ToolButton label="Kaydır" active={tool === "pan"} onClick={() => s().setTool("pan")}>
        <Hand className="size-4" />
      </ToolButton>
      <ToolButton label="Izgaraya hizala" active={snapEnabled} onClick={() => s().setSnap(!snapEnabled)}>
        <Magnet className="size-4" />
      </ToolButton>
      <ToolButton label="Izgarayı göster" active={showGrid} onClick={() => s().setShowGrid(!showGrid)}>
        <Grid3x3 className="size-4" />
      </ToolButton>
      <label className="flex items-center gap-1 text-xs text-muted-foreground" title="Çalışılan kat: diğer katlar soluk görünür ve seçilemez">
        <Layers className="size-4" aria-hidden />
        <select
          aria-label="Çalışılan kat"
          className={cn(
            "h-11 rounded-md border border-input bg-background px-2 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm",
            activeFloor !== null && "border-sky-500",
          )}
          value={activeFloor ?? "all"}
          onChange={(e) => s().setActiveFloor(e.currentTarget.value === "all" ? null : Number(e.currentTarget.value))}
        >
          <option value="all">Tüm katlar</option>
          {FLOOR_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {readOnly ? null : (
        <>
          <Divider />
          <ToolButton label="Masa ekle" onClick={() => s().addTable()}>
            <ACTION_ICONS.add className="size-4" />
            <span className="hidden sm:inline">Masa</span>
          </ToolButton>
          <ToolButton label="Loca ekle" onClick={() => s().addTable({ isLoca: true, capacity: 12 })}>
            <Sofa className="size-4" />
            <span className="hidden sm:inline">Loca</span>
          </ToolButton>
          <ToolButton label="Sahne ekle" onClick={() => s().addDecor("stage")}>
            <Presentation className="size-4" />
          </ToolButton>
          <ToolButton label="Catwalk (podyum) ekle" onClick={() => s().addDecor("catwalk")}>
            <RectangleVertical className="size-4" />
          </ToolButton>
          <ToolButton label="Alan ekle" onClick={() => s().addDecor("area")}>
            <Square className="size-4" />
          </ToolButton>
          <ToolButton label="Bar / hizmet noktası ekle" onClick={() => s().addDecor("bar")}>
            <Wine className="size-4" />
          </ToolButton>
          <ToolButton label="Duvar ekle" onClick={() => s().addDecor("wall")}>
            <RectangleHorizontal className="size-4" />
          </ToolButton>
          <ToolButton label="Metin ekle" onClick={() => s().addDecor("label")}>
            <Type className="size-4" />
          </ToolButton>
          <ToolButton label="Çizgi" active={tool === "line"} onClick={() => s().setTool(tool === "line" ? "select" : "line")}>
            <Slash className="size-4" />
          </ToolButton>
          <ArrangeMenu notify={props.notify} onOpenAdd={props.onOpenAdd} onOpenSpacing={props.onOpenSpacing} />
          <Divider />
          <ToolButton label="Geri al (Ctrl+Z)" disabled={!canUndo} onClick={() => s().undo()}>
            <ACTION_ICONS.undo className="size-4" />
          </ToolButton>
          <ToolButton label="Yinele (Ctrl+Y)" disabled={!canRedo} onClick={() => s().redo()}>
            <ACTION_ICONS.redo className="size-4" />
          </ToolButton>
          <ToolButton label="Çoğalt (Ctrl+D)" disabled={!hasSelection} onClick={() => s().duplicateSelection()}>
            <ACTION_ICONS.copy className="size-4" />
          </ToolButton>
          <ToolButton
            label="Seçileni sil (Delete)"
            disabled={!hasSelection}
            onClick={() => runDelete(store, props.notify, lock)}
          >
            <ACTION_ICONS.delete className="size-4" />
          </ToolButton>
        </>
      )}
      <Divider />
      <ToolButton label="3B önizleme" active={show3d} onClick={onToggle3d}>
        <Box className="size-4" />
        <span className="hidden sm:inline">3B</span>
      </ToolButton>
      <ToolButton label={fullscreen ? "Tam ekrandan çık" : "Tam ekran"} active={fullscreen} onClick={onToggleFullscreen}>
        {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
      </ToolButton>
      <ToolButton label="Şablonlar" onClick={onOpenTemplates}>
        <LayoutTemplate className="size-4" />
        <span className="hidden sm:inline">Şablonlar</span>
      </ToolButton>
      {readOnly ? null : (
        <ActionButton action="save" size="sm" className="sticky right-0 ml-auto shadow-[-8px_0_8px_-4px_rgba(0,0,0,0.5)]" disabled={saving || !dirty} onClick={onSave}>
          {saving ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
        </ActionButton>
      )}
    </div>
  );
}
