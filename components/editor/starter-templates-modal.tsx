"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Download } from "lucide-react";

import { EditorDialog } from "@/components/editor/editor-dialog";
import { CANVAS_TEMPLATE, type CanvasTemplate } from "@/components/editor/starter-template";
import { Button } from "@/components/ui/button";
import type { CanvasNode } from "@/types/canvas";

export interface PendingCanvasTemplate {
  template: CanvasTemplate;
  roomId?: string;
}

interface StarterTemplatesContextValue {
  isOpen: boolean;
  openModal: () => void;
  pendingTemplate: PendingCanvasTemplate | null;
  clearPendingTemplate: () => void;
  importTemplate: (template: CanvasTemplate) => void;
}

const StarterTemplatesContext = createContext<StarterTemplatesContextValue | null>(null);

export function StarterTemplatesProvider({
  children,
  roomId,
}: {
  children: ReactNode;
  roomId?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState<PendingCanvasTemplate | null>(null);

  function importTemplate(template: CanvasTemplate) {
    setPendingTemplate({ template, roomId });
    setIsOpen(false);
  }

  return (
    <StarterTemplatesContext.Provider
      value={{
        isOpen,
        openModal: () => setIsOpen(true),
        pendingTemplate,
        clearPendingTemplate: () => setPendingTemplate(null),
        importTemplate,
      }}
    >
      {children}
      <StarterTemplatesModal
        open={isOpen}
        onOpenChange={setIsOpen}
        onImport={importTemplate}
      />
    </StarterTemplatesContext.Provider>
  );
}

export function useStarterTemplates() {
  const context = useContext(StarterTemplatesContext);
  if (!context) {
    throw new Error("useStarterTemplates must be used within StarterTemplatesProvider");
  }
  return context;
}

interface StarterTemplatesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (template: CanvasTemplate) => void;
}

function getPreviewGeometry(template: CanvasTemplate) {
  const padding = 24;
  const viewportWidth = 460;
  const viewportHeight = 276;
  const nodes = template.nodes;
  const minX = Math.min(...nodes.map((node) => node.position.x));
  const minY = Math.min(...nodes.map((node) => node.position.y));
  const maxX = Math.max(...nodes.map((node) => node.position.x + (node.data.width ?? 140)));
  const maxY = Math.max(...nodes.map((node) => node.position.y + (node.data.height ?? 76)));
  const boundsWidth = Math.max(1, maxX - minX);
  const boundsHeight = Math.max(1, maxY - minY);
  const scale = Math.min(
    (viewportWidth - padding * 2) / boundsWidth,
    (viewportHeight - padding * 2) / boundsHeight,
  );

  function transformX(x: number) {
    return (x - minX) * scale + (viewportWidth - boundsWidth * scale) / 2;
  }

  function transformY(y: number) {
    return (y - minY) * scale + (viewportHeight - boundsHeight * scale) / 2;
  }

  return { viewportWidth, viewportHeight, scale, transformX, transformY };
}

function TemplateNodePreview({ node, geometry }: {
  node: CanvasNode;
  geometry: ReturnType<typeof getPreviewGeometry>;
}) {
  const width = (node.data.width ?? 140) * geometry.scale;
  const height = (node.data.height ?? 76) * geometry.scale;
  const x = geometry.transformX(node.position.x);
  const y = geometry.transformY(node.position.y);

  if (node.data.shape === "circle") {
    return (
      <circle
        cx={x + width / 2}
        cy={y + height / 2}
        r={Math.min(width, height) / 2}
        fill={node.data.color}
        stroke={node.data.textColor}
        strokeWidth="1"
      />
    );
  } else if (node.data.shape === "diamond") {
    const points = `${x + width / 2},${y} ${x + width},${y + height / 2} ${x + width / 2},${y + height} ${x},${y + height / 2}`;
    return <polygon points={points} fill={node.data.color} stroke={node.data.textColor} strokeWidth="1" />;
  } else if (node.data.shape === "hexagon") {
    // Pointy-top, matching the hexagon drawn on the canvas.
    const points = `${x + width / 2},${y} ${x + width},${y + height * 0.25} ${x + width},${y + height * 0.75} ${x + width / 2},${y + height} ${x},${y + height * 0.75} ${x},${y + height * 0.25}`;
    return <polygon points={points} fill={node.data.color} stroke={node.data.textColor} strokeWidth="1" />;
  } else if (node.data.shape === "cylinder") {
    const capHeight = Math.min(height * 0.16, 5);
    return (
      <g>
        <rect x={x} y={y + capHeight / 2} width={width} height={height - capHeight} rx="2" fill={node.data.color} stroke={node.data.textColor} strokeWidth="1" />
        <ellipse cx={x + width / 2} cy={y + capHeight / 2} rx={width / 2} ry={capHeight} fill={node.data.color} stroke={node.data.textColor} strokeWidth="1" />
        <ellipse cx={x + width / 2} cy={y + height - capHeight / 2} rx={width / 2} ry={capHeight} fill={node.data.color} stroke={node.data.textColor} strokeWidth="1" />
      </g>
    );
  }

  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={node.data.shape === "pill" ? height / 2 : 3}
      fill={node.data.color}
      stroke={node.data.textColor}
      strokeWidth="1"
    />
  );
}

function TemplatePreview({ template }: { template: CanvasTemplate }) {
  const geometry = getPreviewGeometry(template);
  const nodeById = new Map(template.nodes.map((node) => [node.id, node]));

  return (
    <svg
      viewBox={`0 0 ${geometry.viewportWidth} ${geometry.viewportHeight}`}
      className="block aspect-[5/3] w-full bg-base"
      aria-label={`${template.name} preview`}
      role="img"
    >
      {template.edges.map((edge) => {
        const source = nodeById.get(edge.source);
        const target = nodeById.get(edge.target);
        if (!source || !target) return null;
        const sourceWidth = (source.data.width ?? 140) * geometry.scale;
        const sourceHeight = (source.data.height ?? 76) * geometry.scale;
        const targetWidth = (target.data.width ?? 140) * geometry.scale;
        const targetHeight = (target.data.height ?? 76) * geometry.scale;
        const x1 = geometry.transformX(source.position.x) + sourceWidth / 2;
        const y1 = geometry.transformY(source.position.y) + sourceHeight / 2;
        const x2 = geometry.transformX(target.position.x) + targetWidth / 2;
        const y2 = geometry.transformY(target.position.y) + targetHeight / 2;

        return (
          <line
            key={edge.id}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--text-faint)"
            strokeWidth="1"
          />
        );
      })}
      {template.nodes.map((node) => (
        <TemplateNodePreview key={node.id} node={node} geometry={geometry} />
      ))}
    </svg>
  );
}

export function StarterTemplatesModal({ open, onOpenChange, onImport }: StarterTemplatesModalProps) {
  return (
    <EditorDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import Template"
      description="Choose a starter template to pre-populate your canvas. Any existing nodes will be replaced — use Undo (Ctrl+Z or ⌘Z) to restore them."
      className="max-w-6xl rounded-xl sm:max-w-6xl [&>div:first-child]:-mx-6 [&>div:first-child]:-mt-6 [&>div:first-child]:border-b [&>div:first-child]:border-surface-border [&>div:first-child]:px-8 [&>div:first-child]:py-5 [&>div:first-child]:pr-12 [&_[data-slot=dialog-title]]:text-base [&_[data-slot=dialog-title]]:!text-copy-primary [&_[data-slot=dialog-description]]:text-xs"
    >
      <div className="max-h-[min(78vh,560px)] overflow-y-auto px-2 pt-2">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CANVAS_TEMPLATE.map((template) => (
            <article
              key={template.id}
              className="flex min-h-[342px] min-w-0 flex-col overflow-hidden rounded-2xl border border-surface-border bg-elevated"
            >
              <TemplatePreview template={template} />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <h3 className="text-xs font-semibold leading-4 text-copy-primary">{template.name}</h3>
                <p className="text-[10px] leading-[1.65] text-copy-muted">{template.description}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="mt-auto h-5 w-full rounded-md border border-surface-border bg-base px-2 text-[10px] text-copy-primary hover:bg-subtle"
                  onClick={() => onImport(template)}
                >
                  <Download className="h-3 w-3" />
                  Import
                </Button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </EditorDialog>
  );
}
