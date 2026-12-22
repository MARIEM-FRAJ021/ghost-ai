"use client";

import { useCallback } from "react";
import { cn } from "@/lib/utils";
import { ShapeDragPayload, NodeShape, NODE_COLORS } from "@/types/canvas";

export let nodeCounter = 0;

export function generateNodeId(shape: NodeShape): string {
  nodeCounter += 1;
  return `${shape}-${Date.now()}-${nodeCounter}`;
}

export function getDefaultColor(): { color: string; textColor: string } {
  const nodeColor = NODE_COLORS[0];
  return { color: nodeColor.fill, textColor: nodeColor.text };
}

interface ShapeItem {
  shape: NodeShape;
  label: string;
  width: number;
  height: number;
  icon: React.ReactNode;
}

const SHAPES: ShapeItem[] = [
  {
    shape: "rectangle",
    label: "Rectangle",
    width: 180,
    height: 100,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <rect x="3" y="7" width="18" height="10" rx="2" />
      </svg>
    ),
  },
  {
    shape: "diamond",
    label: "Diamond",
    width: 140,
    height: 140,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 3L21 12 12 21 3 12Z" />
      </svg>
    ),
  },
  {
    shape: "circle",
    label: "Circle",
    width: 100,
    height: 100,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="8" />
      </svg>
    ),
  },
  {
    shape: "pill",
    label: "Pill",
    width: 160,
    height: 80,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <rect x="2" y="7" width="20" height="10" rx="5" />
      </svg>
    ),
  },
  {
    shape: "cylinder",
    label: "Cylinder",
    width: 100,
    height: 140,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <ellipse cx="12" cy="5" rx="7" ry="3" />
        <path d="M5 5v14" />
        <path d="M19 5v14" />
        <ellipse cx="12" cy="19" rx="7" ry="3" />
      </svg>
    ),
  },
  {
    shape: "hexagon",
    label: "Hexagon",
    width: 120,
    height: 110,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        {/* Pointy-top, matching the hexagon drawn on the canvas. */}
        <path d="M12 3l7.5 4.5v9L12 21l-7.5-4.5v-9Z" />
      </svg>
    ),
  },
];

interface ShapePanelProps {
  isAiSidebarOpen: boolean;
}

export function ShapePanel({ isAiSidebarOpen }: ShapePanelProps) {
  const createDragPreview = useCallback(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    return canvas;
  }, []);

  const handleDragStart = useCallback(
    (e: React.DragEvent, shapeItem: ShapeItem) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const nativeOffsetX =
        typeof e.nativeEvent.offsetX === "number" && e.nativeEvent.offsetX > 0
          ? e.nativeEvent.offsetX
          : e.clientX - rect.left;
      const nativeOffsetY =
        typeof e.nativeEvent.offsetY === "number" && e.nativeEvent.offsetY > 0
          ? e.nativeEvent.offsetY
          : e.clientY - rect.top;
      const payload: ShapeDragPayload = {
        shape: shapeItem.shape,
        width: shapeItem.width,
        height: shapeItem.height,
        offsetX: nativeOffsetX,
        offsetY: nativeOffsetY,
        dragWidth: rect.width,
        dragHeight: rect.height,
      };
      e.dataTransfer.setData("application/ghost-shape", JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setDragImage(createDragPreview(), 0, 0);
    },
    [createDragPreview]
  );

  return (
    // The positioning layer spans only the visible canvas: left of an open AI
    // sidebar (full width below `md`) and right of an open projects sidebar
    // (`data-project-sidebar` on the editor shell; an overlay below `md`), so
    // the panel is centered there and never sits under either sidebar. When
    // the canvas is too narrow to fit the panel beside the bottom-left zoom
    // bar (~15rem wide), it is raised above the zoom bar instead.
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-20 @container",
        "md:group-data-[project-sidebar=open]/editor:left-80",
        // Below `md` the projects sidebar is an overlay over a blurred
        // backdrop; the panel would otherwise sit on top of that backdrop.
        "max-md:group-data-[project-sidebar=open]/editor:hidden",
        isAiSidebarOpen && "max-md:hidden md:right-80 lg:right-96",
      )}
    >
      <div
        className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2 @max-[48rem]:bottom-20"
        aria-label="Shape panel"
        role="toolbar"
      >
      <div className="shape-panel flex items-center gap-1 rounded-2xl bg-elevated/90 backdrop-blur-md border border-surface-border/50 p-2 shadow-xl">
        {SHAPES.map((shapeItem) => (
          <button
            key={shapeItem.shape}
            type="button"
            draggable
            onDragStart={(e) => handleDragStart(e, shapeItem)}
            onDragEnd={() => {}}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-copy-secondary hover:text-copy-primary hover:bg-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-grab active:cursor-grabbing"
            aria-label={shapeItem.label}
            title={shapeItem.label}
          >
            {shapeItem.icon}
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}