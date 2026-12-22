"use client";

import React, { useEffect, useCallback, useMemo, useState, useRef } from "react";
import {
  LiveblocksProvider,
  RoomProvider,
  ClientSideSuspense,
  useMutation,
  useStorage,
  useStatus,
  useLostConnectionListener,
  useErrorListener,
  useSyncStatus,
  useClient,
  useEventListener,
  useSelf,
  useMyPresence,
  useOthers,
  useUndo,
  useRedo,
  useCanUndo,
  useCanRedo,
} from "@liveblocks/react/suspense";
import { useLiveblocksFlow, type LiveblocksEdge } from "@liveblocks/react-flow";
import { LiveObject, LiveMap } from "@liveblocks/client";
import { AccessDenied } from "@/components/editor/access-denied";
import {
  type CanvasEdgeRecord,
  hasLiveblocksEdgeLocalState,
  toLiveblocksInternalEdge,
  updateLiveblocksEdgeLabel,
} from "@/lib/liveblocks-edges";
import {
  areCanvasElementsHydrated,
  type CanvasHydrationTarget,
} from "@/lib/canvas-hydration";

// Inline the shared functions from @liveblocks/react-flow since they're not exported
const NODE_BASE_CONFIG = {
  // Local-only (not synced)
  selected: false,
  dragging: false,
  measured: false,
  resizing: false,
  // Atomic (synced as plain Json)
  position: "atomic",
  sourcePosition: "atomic",
  targetPosition: "atomic",
  extent: "atomic",
  origin: "atomic",
  handles: "atomic",
  // Note: the `data` key is intentionally left out of this base config, as it
  // is expected to be provided by the end user
};

function buildFlowDataConfigCache(base: Record<string, any>, data: Record<string, any> | undefined) {
  if (!data) return () => base;
  const dataFallback = data["*"];
  const fallback = dataFallback ? { ...base, data: dataFallback } : base;
  const cache = new Map<string, any>();
  for (const type in data) {
    if (type === "*") continue;
    const specific = data[type];
    if (!specific) continue;
    const dataConfig = { ...dataFallback, ...specific };
    cache.set(type, { ...base, data: dataConfig });
  }
  return (type: string) => cache.get(type) || fallback;
}

function buildNodeConfigCache(nodeDataConfig: Record<string, any> | undefined) {
  return buildFlowDataConfigCache(NODE_BASE_CONFIG, nodeDataConfig);
}

function toLiveblocksInternalNode(node: any, config: Record<string, any>) {
  return LiveObject.from(node, config) as any;
}
import {
  ReactFlow,
  Background,
  Panel,
  useReactFlow,
  ConnectionMode,
  BackgroundVariant,
  ReactFlowProvider,
  type NodeChange,
  type EdgeChange,
  NodeResizer,
  type NodeProps,
  type EdgeProps,
  BaseEdge,
  Handle,
  Position,
  MarkerType,
  getSmoothStepPath,
  EdgeLabelRenderer,
  useStore,
  useNodes,
  useEdges,
} from "@xyflow/react";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Maximize,
  Redo2,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { OnConnect } from "@xyflow/system";
import "@xyflow/react/dist/style.css";
import "@liveblocks/react-ui/styles.css";
import "@liveblocks/react-flow/styles.css";

import { CanvasNode, CanvasEdge, CanvasNodeData, ShapeDragPayload, NODE_COLORS } from "@/types/canvas";
import { getDefaultColor, generateNodeId } from "@/components/editor/shape-panel";
import { ShapePanel } from "@/components/editor/shape-panel";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import {
  useStarterTemplates,
  type PendingCanvasTemplate,
} from "@/components/editor/starter-templates-modal";
import type { CanvasTemplate } from "@/components/editor/starter-template";
import { decodeRoomId } from "@/lib/room-id";
import { useUser, UserButton } from "@clerk/nextjs";
import { useCanvasAutosave } from "@/hooks/use-canvas-autosave";
import { useCanvasSaveStatus } from "@/components/editor/canvas-save-context";
import { Button } from "@/components/ui/button";
import { AiSidebar } from "@/components/editor/ai-sidebar";
import { useAiSidebarState } from "@/components/editor/ai-sidebar-context";

interface CanvasWrapperProps {
  roomId: string;
  children?: React.ReactNode;
}

// Migration component - runs before useLiveblocksFlow to migrate old storage format
function MigrationWrapper({ children }: { children: React.ReactNode }) {
  // Wait for storage to be ready before running migration
  const storageLoaded = useStorage(() => true);
  const [migrationComplete, setMigrationComplete] = useState(false);

  // Build node config cache for proper LiveObject creation
  const getNodeSyncConfig = buildNodeConfigCache({});

  const migrateStorage = useMutation(
    ({ storage }) => {
      const flow = storage.get("flow");
      if (flow) {
        const edgesMap = flow.get("edges");
        if (edgesMap) {
          for (const edgeId of Array.from(edgesMap.keys())) {
            const edge = edgesMap.get(edgeId);
            if (edge && !hasLiveblocksEdgeLocalState(edge)) {
              edgesMap.set(
                edgeId,
                toLiveblocksInternalEdge(edge as unknown as CanvasEdgeRecord),
              );
            }
          }
        }
        setMigrationComplete(true);
        return;
      }

      // Use type assertion to access old root-level keys
      const storageAny = storage as any;
      const oldNodes = storageAny.get("nodes");
      const oldEdges = storageAny.get("edges");

      // Create the new flow storage, migrating any old data.
      const newFlow = new LiveObject({
        nodes: new LiveMap<string, any>(),
        edges: new LiveMap<string, any>(),
      });

      if (oldNodes) {
        oldNodes.forEach((node: any, key: string) => {
          // Convert old format (positionX/positionY) to new format (position: {x, y})
          const position = node.position
            ? node.position
            : node.positionX !== undefined || node.positionY !== undefined
            ? { x: node.positionX ?? 0, y: node.positionY ?? 0 }
            : { x: 0, y: 0 };

          // Create proper LiveObject with local state support
          const nodeConfig = getNodeSyncConfig(node.type);
          newFlow.get("nodes").set(
            key,
            toLiveblocksInternalNode({
              id: node.id,
              type: node.type,
              position,
              data: node.data,
            }, nodeConfig),
          );
        });
      }

      if (oldEdges) {
        oldEdges.forEach((edge: any, key: string) => {
          newFlow.get("edges").set(
            key,
            toLiveblocksInternalEdge({
              id: edge.id,
              source: edge.source,
              target: edge.target,
              type: edge.type,
              data: edge.data,
            }),
          );
        });
      }

      storage.set("flow", newFlow);

      // Clean up old root-level keys
      if (oldNodes) storageAny.delete("nodes");
      if (oldEdges) storageAny.delete("edges");
      setMigrationComplete(true);
    },
    []
  );

  // Run migration on mount
  useEffect(() => {
    if (storageLoaded && !migrationComplete) {
      migrateStorage();
    }
  }, [migrateStorage, migrationComplete, storageLoaded]);

  if (!storageLoaded || !migrationComplete) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}

function CanvasContent({ roomId }: { roomId: string }) {
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [syncRetryCount, setSyncRetryCount] = useState(0);
  const [loadResolved, setLoadResolved] = useState(false);
  const [hydrationPending, setHydrationPending] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loadAttemptedRef = useRef(false);
  const hydrationTargetRef = useRef<CanvasHydrationTarget | null>(null);
  const maxRetries = 3;
  const syncStatus = useSyncStatus();
  const { pendingTemplate, clearPendingTemplate } = useStarterTemplates();
  const {
    setStatus: setCanvasSaveStatus,
    setSaveNow: registerCanvasSave,
  } = useCanvasSaveStatus();

  const {
    nodes: liveblocksNodes,
    edges: liveblocksEdges,
    onNodesChange,
    onEdgesChange,
    onConnect,
  } = useLiveblocksFlow<CanvasNode, CanvasEdge>({
    suspense: true,
  });

  // Build node config cache for proper LiveObject creation
  const getNodeSyncConfig = useMemo(() => buildNodeConfigCache({}), []);

  const loadSavedCanvas = useMutation(
    ({ storage }, saved: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
      const flow = storage.get("flow");
      if (!flow) return null;

      const nodesMap = flow.get("nodes");
      const edgesMap = flow.get("edges");
      if (!nodesMap || !edgesMap) return null;

      if (nodesMap.size === 0 && edgesMap.size === 0) {
        for (const node of saved.nodes) {
          if (!node || typeof node !== "object") continue;
          const nodeConfig = getNodeSyncConfig(node.type);
          nodesMap.set(node.id, toLiveblocksInternalNode(node, nodeConfig));
        }
        for (const edge of saved.edges) {
          if (!edge || typeof edge !== "object") continue;
          edgesMap.set(edge.id, toLiveblocksInternalEdge(edge));
        }
      }

      return {
        nodeIds: Array.from(nodesMap.keys()),
        edgeIds: Array.from(edgesMap.keys()),
      };
    },
    [getNodeSyncConfig],
  );

  useEffect(() => {
    if (loadAttemptedRef.current) return;
    if (liveblocksNodes?.length || liveblocksEdges?.length) {
      loadAttemptedRef.current = true;
      setLoadResolved(true);
      return;
    }

    loadAttemptedRef.current = true;
    void (async () => {
      try {
        const response = await fetch(
          `/api/projects/${encodeURIComponent(roomId)}/canvas`,
        );
        if (!response.ok) {
          throw new Error(`Canvas load failed (${response.status})`);
        }
        const saved = await response.json() as {
          nodes?: CanvasNode[];
          edges?: CanvasEdge[];
        };
        if (!Array.isArray(saved.nodes) || !Array.isArray(saved.edges)) {
          throw new Error("Canvas response did not contain nodes and edges");
        }

        const target = loadSavedCanvas({
          nodes: saved.nodes,
          edges: saved.edges,
        });
        if (!target) {
          throw new Error("Canvas storage is unavailable for hydration");
        }

        hydrationTargetRef.current = target;
        setHydrationPending(true);
      } catch (error) {
        console.error("Failed to load the saved canvas.", error);
        hydrationTargetRef.current = null;
        setHydrationPending(false);
        setLoadError(true);
      }
    })();
  }, [roomId, liveblocksNodes?.length, liveblocksEdges?.length, loadSavedCanvas, loadAttempt]);

  useEffect(() => {
    if (!hydrationPending) return;

    const target = hydrationTargetRef.current;
    if (!target) return;

    if (
      !areCanvasElementsHydrated(
        target,
        liveblocksNodes ?? [],
        liveblocksEdges ?? [],
      )
    ) {
      return;
    }

    hydrationTargetRef.current = null;
    setHydrationPending(false);
    setLoadResolved(true);
  }, [hydrationPending, liveblocksNodes, liveblocksEdges]);

  // Every open tab saves its own view of the canvas. A tab that has lost its
  // Liveblocks connection still shows (and lets the user edit) an outdated
  // view, and saving it overwrote newer work from other tabs in the stored
  // canvas, which an empty room is later hydrated from. Saving only while
  // connected means that once the tab reconnects, it saves the merged state.
  const roomStatus = useStatus();
  const { saveNow } = useCanvasAutosave({
    projectId: roomId,
    nodes: liveblocksNodes ?? [],
    edges: liveblocksEdges ?? [],
    enabled: loadResolved && roomStatus === "connected",
    onStatusChange: setCanvasSaveStatus,
  });

  useEffect(() => {
    registerCanvasSave(loadResolved ? saveNow : null);
    return () => registerCanvasSave(null);
  }, [loadResolved, saveNow, registerCanvasSave]);

  // Create mutation to add nodes to Liveblocks storage
  const addNodeToStorage = useMutation(
    ({ storage }, newNode: CanvasNode) => {
      const flow = storage.get("flow");
      if (flow) {
        const nodesMap = flow.get("nodes");
        if (nodesMap) {
          const nodeConfig = getNodeSyncConfig(newNode.type);
          nodesMap.set(newNode.id, toLiveblocksInternalNode(newNode, nodeConfig));
          setHasUnsyncedChanges(true);
        }
      }
    },
    []
  );

  const replaceTemplateInStorage = useMutation(
    ({ storage }, template: CanvasTemplate) => {
      const flow = storage.get("flow");
      if (!flow) return;

      const nodesMap = flow.get("nodes");
      const edgesMap = flow.get("edges");
      if (!nodesMap || !edgesMap) return;

      for (const nodeId of Array.from(nodesMap.keys())) {
        nodesMap.delete(nodeId);
      }
      for (const edgeId of Array.from(edgesMap.keys())) {
        edgesMap.delete(edgeId);
      }

      for (const node of template.nodes) {
        const nodeConfig = getNodeSyncConfig(node.type);
        nodesMap.set(node.id, toLiveblocksInternalNode(node, nodeConfig));
      }

      for (const edge of template.edges) {
        edgesMap.set(edge.id, toLiveblocksInternalEdge(edge));
      }

      setHasUnsyncedChanges(true);
    },
    [getNodeSyncConfig]
  );

  const removeNodesAndEdges = useMutation(
    ({ storage }, nodeIds: string[], edgeIds: string[]) => {
      const flow = storage.get("flow");
      if (!flow) return;

      const nodesMap = flow.get("nodes");
      const edgesMap = flow.get("edges");

      for (const nodeId of nodeIds) {
        nodesMap?.delete(nodeId);
      }
      // A node's edges go with it. They are hidden once their node is gone,
      // but were left in storage (and in the saved canvas and specs) pointing
      // at a node that no longer exists.
      const removedNodeIds = new Set(nodeIds);
      const connectedEdgeIds = removedNodeIds.size
        ? Array.from(edgesMap?.entries() ?? [])
            .filter(([, edge]) => {
              const source = edge?.get("source");
              const target = edge?.get("target");
              return (
                (typeof source === "string" && removedNodeIds.has(source)) ||
                (typeof target === "string" && removedNodeIds.has(target))
              );
            })
            .map(([edgeId]) => edgeId)
        : [];
      for (const edgeId of new Set([...edgeIds, ...connectedEdgeIds])) {
        edgesMap?.delete(edgeId);
      }

      if (nodeIds.length > 0 || edgeIds.length > 0) {
        setHasUnsyncedChanges(true);
      }
    },
    []
  );

  if (loadError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p role="alert" className="max-w-sm text-sm text-state-error">
          We couldn&apos;t load this canvas. Autosave is paused to protect your work.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            loadAttemptedRef.current = false;
            setLoadError(false);
            setLoadAttempt((attempt) => attempt + 1);
          }}
        >
          Retry canvas load
        </Button>
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <ReactFlowInner
        nodes={liveblocksNodes ?? []}
        edges={liveblocksEdges ?? []}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        roomId={roomId}
        addNodeToStorage={addNodeToStorage}
        removeNodesAndEdges={removeNodesAndEdges}
        replaceTemplateInStorage={replaceTemplateInStorage}
        pendingTemplate={pendingTemplate}
        clearPendingTemplate={clearPendingTemplate}
      />
    </ReactFlowProvider>
  );
}

function CanvasNodeView({ id, data, selected }: NodeProps<CanvasNode>) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(data.label);
  const [hoveredColor, setHoveredColor] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const updateNodeInStorage = useMutation(
    ({ storage }, nodeId: string, patch: { label?: string; color?: string; textColor?: string; width?: number; height?: number; position?: { x: number; y: number } }) => {
      const flow = storage.get("flow");
      if (!flow) return;

      const nodesMap = flow.get("nodes");
      const node = nodesMap?.get(nodeId);
      if (!node) return;
      const liveNode = node as unknown as {
        get: (key: "position" | "data") => unknown;
        set: (key: "position" | "data", value: unknown) => void;
      };

      if (patch.position) {
        liveNode.set("position", patch.position);
      }

      if (
        patch.label !== undefined ||
        patch.color !== undefined ||
        patch.textColor !== undefined ||
        patch.width !== undefined ||
        patch.height !== undefined
      ) {
        const storedNodeData = liveNode.get("data");
        const nodeData = storedNodeData instanceof LiveObject
          ? storedNodeData.toJSON() as Partial<CanvasNodeData>
          : storedNodeData && typeof storedNodeData === "object" && !Array.isArray(storedNodeData)
            ? storedNodeData as Partial<CanvasNodeData>
            : {};
        liveNode.set("data", {
          ...nodeData,
          label: nodeData?.label ?? data.label,
          color: nodeData?.color ?? data.color,
          textColor: nodeData?.textColor ?? data.textColor,
          shape: nodeData?.shape ?? data.shape,
          width: nodeData?.width ?? data.width,
          height: nodeData?.height ?? data.height,
          ...(patch.label !== undefined ? { label: patch.label } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(patch.textColor !== undefined ? { textColor: patch.textColor } : {}),
          ...(patch.width !== undefined ? { width: patch.width } : {}),
          ...(patch.height !== undefined ? { height: patch.height } : {}),
        });
      }
    },
    []
  );

  useEffect(() => {
    if (isEditing) {
      textareaRef.current?.focus();
      textareaRef.current?.select();
    }
  }, [isEditing]);

  const closeEditing = useCallback(() => {
    setIsEditing(false);
  }, []);

  const width = data.width || 180;
  const height = data.height || 100;
  const shape = data.shape;
  const nodeColor = data.color || "#1F1F1F";
  const textColor = data.textColor || "#EDEDED";

  const style: React.CSSProperties = {
    width,
    height,
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: nodeColor,
    color: textColor,
    fontWeight: 500,
    fontSize: 14,
    border: "none",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.3)",
  };

  switch (shape) {
    case "circle":
      style.borderRadius = "9999px";
      break;
    case "diamond":
      // Drawn by a clipped layer below (like the hexagon) instead of rotating
      // the node, so the label, handles and color toolbar stay upright and the
      // handles sit on the diamond's points.
      style.background = "transparent";
      style.boxShadow = "none";
      break;
    case "pill":
      style.borderRadius = "9999px";
      break;
    case "cylinder":
      style.background = "transparent";
      style.borderRadius = "0";
      style.boxShadow = "none";
      break;
    case "hexagon":
      style.background = "transparent";
      style.boxShadow = "none";
      break;
    default:
      style.borderRadius = "8px";
  }

  return (
    <div
      style={style}
      onDoubleClick={(event) => {
        event.stopPropagation();
        setDraftLabel(data.label);
        setIsEditing(true);
      }}
    >
      {(shape === "hexagon" || shape === "diamond") && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: nodeColor,
            clipPath:
              shape === "hexagon"
                ? "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)"
                : "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
            filter: "drop-shadow(0 2px 8px rgba(0, 0, 0, 0.3))",
          }}
        />
      )}
      {shape === "cylinder" && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`cylinder-${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={nodeColor} stopOpacity="0.72" />
              <stop offset="38%" stopColor={nodeColor} />
              <stop offset="72%" stopColor={nodeColor} />
              <stop offset="100%" stopColor={nodeColor} stopOpacity="0.72" />
            </linearGradient>
          </defs>
          <rect
            x="2"
            y={Math.max(10, height * 0.12)}
            width={Math.max(0, width - 4)}
            height={Math.max(0, height - Math.max(10, height * 0.12) * 2)}
            fill={`url(#cylinder-${id})`}
            stroke="var(--border-subtle)"
            strokeWidth="1.5"
          />
          <ellipse
            cx={width / 2}
            cy={Math.max(10, height * 0.12)}
            rx={Math.max(0, width / 2 - 2)}
            ry={Math.max(8, height * 0.12)}
            fill={nodeColor}
            stroke="var(--border-subtle)"
            strokeWidth="1.5"
          />
          <ellipse
            cx={width / 2}
            cy={height - Math.max(10, height * 0.12)}
            rx={Math.max(0, width / 2 - 2)}
            ry={Math.max(8, height * 0.12)}
            fill={nodeColor}
            stroke="var(--border-subtle)"
            strokeWidth="1.5"
          />
          <path
            d={`M ${width / 2 - Math.max(0, width / 2 - 2)} ${Math.max(10, height * 0.12)} V ${height - Math.max(10, height * 0.12)} M ${width / 2 + Math.max(0, width / 2 - 2)} ${Math.max(10, height * 0.12)} V ${height - Math.max(10, height * 0.12)}`}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="1.5"
          />
        </svg>
      )}
      {([Position.Top, Position.Right, Position.Bottom, Position.Left] as const).map(
        (handlePosition) => (
          <React.Fragment key={handlePosition}>
            <Handle
              id={`${handlePosition}-target`}
              type="target"
              position={handlePosition}
              className="canvas-node-handle nodrag nopan"
              isConnectableStart={false}
              style={HANDLE_STYLE}
            />
            <Handle
              id={`${handlePosition}-source`}
              type="source"
              position={handlePosition}
              className="canvas-node-handle nodrag nopan"
              style={HANDLE_STYLE}
            />
          </React.Fragment>
        )
      )}
      <NodeResizer
        isVisible={selected}
        minWidth={80}
        minHeight={60}
        handleClassName="nodrag nopan"
        lineClassName="nodrag nopan"
        color="var(--border-subtle)"
        handleStyle={{
          width: 8,
          height: 8,
          borderRadius: 2,
          border: "1px solid var(--accent-primary)",
          background: "var(--bg-elevated)",
        }}
        lineStyle={{ borderColor: "var(--border-subtle)" }}
        onResize={(_, params) => {
          updateNodeInStorage(id, {
            width: params.width,
            height: params.height,
            position: { x: params.x, y: params.y },
          });
        }}
      />
      {selected && (
        <div
          role="toolbar"
          aria-label="Node color"
          className="nodrag nopan absolute left-1/2 z-30 flex items-center gap-1 rounded-xl border border-surface-border/70 bg-elevated/95 p-1.5 shadow-xl backdrop-blur-md"
          style={{
            top: -46,
            transform: "translateX(-50%)",
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onDragStart={(event) => event.preventDefault()}
        >
          {NODE_COLORS.map((nodeColor) => {
            const isActive =
              nodeColor.fill === (data.color || "#1F1F1F") &&
              nodeColor.text === (data.textColor || "#EDEDED");
            const isHovered = hoveredColor === nodeColor.fill;

            return (
              <button
                key={nodeColor.fill}
                type="button"
                aria-label={`Set node color ${nodeColor.fill}`}
                aria-pressed={isActive}
                title={`Node color ${nodeColor.fill}`}
                className="nodrag nopan h-6 w-6 shrink-0 rounded-lg border transition-[transform,box-shadow,border-color] duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                style={{
                  background: nodeColor.fill,
                  borderColor: isActive
                    ? nodeColor.text
                    : "var(--border-subtle)",
                  boxShadow: isHovered
                    ? `0 0 8px 1px ${nodeColor.text}`
                    : isActive
                      ? `0 0 0 2px ${nodeColor.fill}, 0 0 0 3px ${nodeColor.text}`
                      : "none",
                }}
                onMouseEnter={() => setHoveredColor(nodeColor.fill)}
                onMouseLeave={() => setHoveredColor(null)}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  updateNodeInStorage(id, {
                    color: nodeColor.fill,
                    textColor: nodeColor.text,
                  });
                }}
              />
            );
          })}
        </div>
      )}
      {isEditing ? (
        <div
          className="nodrag nopan absolute inset-0 flex items-center justify-center overflow-hidden"
          style={{
            borderRadius: style.borderRadius,
            clipPath: style.clipPath,
          }}
        >
          <textarea
            ref={textareaRef}
            value={draftLabel}
            placeholder="Label"
            onChange={(event) => {
              const nextLabel = event.target.value;
              setDraftLabel(nextLabel);
              updateNodeInStorage(id, { label: nextLabel });
            }}
            onBlur={closeEditing}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") {
                event.preventDefault();
                closeEditing();
              }
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            className="nodrag nopan m-0 h-10 w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-center text-[15px] font-semibold leading-10 outline-none placeholder:text-copy-muted"
            style={{
              color: textColor,
              caretColor: "var(--accent-primary)",
              textAlign: "center",
            }}
            aria-label="Node label"
          />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center text-[15px] font-semibold leading-snug break-words">
          {data.label || <span className="font-medium text-copy-secondary/80">Label</span>}
        </div>
      )}
    </div>
  );
}

// The NodeResizer's edge lines are rendered after the handles and run right
// through them; raising the handles keeps a drag from a handle starting a
// connection (instead of a resize) while the node is selected.
const HANDLE_STYLE: React.CSSProperties = { width: 10, height: 10, zIndex: 10 };

const CANVAS_NODE_TYPES = {
  canvasNode: CanvasNodeView,
};

function getEdgeLabelOffset(edgeId: string) {
  let hash = 0;
  for (const character of edgeId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  const offsets = [-24, -12, 0, 12, 24];
  return offsets[hash % offsets.length];
}

function CanvasEdgeView({
  id,
  data,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  selected,
}: EdgeProps<CanvasEdge>) {
  const [isHovered, setIsHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(data?.label ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 10,
    offset: 28,
    stepPosition: 0.5,
  });

  const updateEdgeLabel = useMutation(
    ({ storage }, edgeId: string, label: string) => {
      const flow = storage.get("flow");
      if (!flow) return;

      const edgesMap = flow.get("edges");
      const edge = edgesMap?.get(edgeId);
      if (!edge) return;

      updateLiveblocksEdgeLabel(edge as LiveblocksEdge<CanvasEdge>, label);
    },
    []
  );

  useEffect(() => {
    if (!isEditing) {
      setDraftLabel(data?.label ?? "");
    }
  }, [data?.label, isEditing]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const saveLabel = useCallback(() => {
    updateEdgeLabel(id, draftLabel);
    setIsEditing(false);
  }, [draftLabel, id, updateEdgeLabel]);

  const openEditor = useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    setDraftLabel(data?.label ?? "");
    setIsEditing(true);
  }, [data?.label]);

  const isActive = selected || isHovered;
  const label = data?.label?.trim() ?? "";
  const labelWidth = Math.min(180, Math.max(56, (draftLabel.length || 5) * 8.5 + 24));
  const labelOffset = getEdgeLabelOffset(id);
  const isHorizontal =
    sourcePosition === Position.Left ||
    sourcePosition === Position.Right;
  const routedLabelX = labelX + (isHorizontal ? 0 : labelOffset);
  const routedLabelY = labelY + (isHorizontal ? labelOffset : 0);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd ?? MarkerType.ArrowClosed}
        // BaseEdge's own wide hit path sits on top of the visible path and has
        // no handlers, so hover and double-click never reached the edge. The
        // hit path below replaces it and carries the handlers.
        interactionWidth={0}
        style={{
          stroke: selected
            ? "var(--accent-primary)"
            : isHovered
              ? "var(--text-primary)"
              : "var(--text-secondary)",
          strokeWidth: 1.5,
          strokeOpacity: selected || isHovered ? 1 : 0.55,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        }}
      />
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={24}
        className="react-flow__edge-interaction"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onDoubleClick={openEditor}
      />
      <EdgeLabelRenderer>
        {(label || isActive || isEditing) && (
          <div
            className="nodrag nopan absolute"
            style={{
              transform: `translate(-50%, -50%) translate(${routedLabelX}px, ${routedLabelY}px)`,
              pointerEvents: "all",
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={openEditor}
          >
            {isEditing ? (
              <input
                ref={inputRef}
                value={draftLabel}
                placeholder="Label"
                aria-label="Edge label"
                className="nodrag nopan h-8 rounded-full border border-surface-border-subtle bg-elevated px-3 text-center text-[15px] font-semibold text-copy-primary outline-none ring-brand focus:ring-1"
                style={{ width: labelWidth }}
                onChange={(event) => setDraftLabel(event.target.value)}
                onBlur={saveLabel}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter" || event.key === "Escape") {
                    event.preventDefault();
                    saveLabel();
                  }
                }}
              />
            ) : label ? (
              <button
                type="button"
                className="nodrag nopan max-w-[180px] truncate rounded-full border border-surface-border-subtle bg-elevated/95 px-3 py-1 text-[15px] font-semibold text-copy-primary shadow-md"
                onDoubleClick={openEditor}
              >
                {label}
              </button>
            ) : (
              <span className="nodrag nopan select-none whitespace-nowrap rounded-full border border-dashed border-surface-border-subtle/60 bg-elevated/80 px-2 py-1 text-[11px] text-copy-faint">
                Add label
              </span>
            )}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

const CANVAS_EDGE_TYPES = {
  canvasEdge: CanvasEdgeView,
};

function initialsForName(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  return initials || "?";
}

function PresenceAvatars({ currentUserId }: { currentUserId: string | undefined }) {
  const others = useOthers();
  const collaborators = Array.from(
    new Map(
      others
        .filter((other) => other.id !== currentUserId)
        .map((other) => [other.id, other]),
    ).values(),
  );
  const visibleCollaborators = collaborators.slice(0, 5);
  const overflowCount = collaborators.length - visibleCollaborators.length;

  return (
    <Panel position="top-right" className="!m-4">
      <div className="flex h-10 items-center rounded-2xl border border-surface-border/50 bg-elevated/90 px-1.5 shadow-xl backdrop-blur-md">
        {visibleCollaborators.length > 0 ? (
          <div className="flex items-center -space-x-2 px-1" aria-label={`${collaborators.length} collaborators present`}>
            {visibleCollaborators.map((collaborator) => {
              const name = collaborator.info?.name || "Collaborator";
              const avatar = collaborator.info?.avatar;

              return (
                <div
                  key={collaborator.id}
                  title={name}
                  className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border-2 border-elevated bg-subtle text-[10px] font-semibold text-copy-primary ring-1 ring-surface-border"
                >
                  {avatar ? (
                    // Profile image URLs are supplied by the authenticated Liveblocks user metadata.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatar} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-label={name}>{initialsForName(name)}</span>
                  )}
                </div>
              );
            })}
            {overflowCount > 0 ? (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-elevated bg-subtle text-[10px] font-semibold text-copy-secondary ring-1 ring-surface-border">
                +{overflowCount}
              </div>
            ) : null}
          </div>
        ) : null}

        {collaborators.length > 0 ? (
          <div className="mx-1.5 h-6 w-px bg-surface-border" aria-hidden="true" />
        ) : null}

        <div className="h-8 w-8 overflow-hidden rounded-full ring-1 ring-surface-border">
          <UserButton
            appearance={{
              elements: {
                avatarBox: "h-8 w-8",
                userButtonTrigger: "h-8 w-8",
              },
            }}
          />
        </div>
      </div>
    </Panel>
  );
}

function AiStatusFeed() {
  const status = useStorage(
    (root) => root.statusFeed?.status ?? null,
  );
  const message = useStorage(
    (root) => root.statusFeed?.message ?? null,
  );

  if (!status || !message) return null;

  const icon =
    status === "processing" ? (
      <LoaderCircle className="h-4 w-4 animate-spin" />
    ) : status === "complete" ? (
      <CheckCircle2 className="h-4 w-4" />
    ) : status === "error" ? (
      <AlertCircle className="h-4 w-4" />
    ) : (
      <Sparkles className="h-4 w-4" />
    );

  return (
    <Panel position="top-left" className="!m-4">
      <div
        role="status"
        aria-live="polite"
        className="flex max-w-72 items-center gap-2 rounded-2xl border border-accent-ai/30 bg-elevated/90 px-3 py-2 text-xs text-copy-secondary shadow-xl backdrop-blur-md"
      >
        <span
          className={
            status === "error"
              ? "text-state-error"
              : status === "complete"
                ? "text-state-success"
                : "text-accent-ai-text"
          }
        >
          {icon}
        </span>
        <span>{message}</span>
      </div>
    </Panel>
  );
}

function LiveCollaboratorCursors({ currentUserId }: { currentUserId: string | undefined }) {
  const others = useOthers();
  const [transformX, transformY, zoom] = useStore((state) => [
    state.transform[0],
    state.transform[1],
    state.transform[2],
  ]);

  return (
    <>
      {others
        .filter((other) => other.id !== currentUserId)
        .map((other) =>
          other.presence.cursor ? (
            <div
              key={other.id}
              className="pointer-events-none absolute left-0 top-0 z-[1000]"
              style={{
                transform: `translate(${other.presence.cursor.x * zoom + transformX}px, ${other.presence.cursor.y * zoom + transformY}px)`,
              }}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-5 w-5 drop-shadow-md"
                fill={other.info?.color || "var(--accent-primary)"}
                stroke="var(--bg-base)"
                strokeWidth="1"
              >
                <path d="M5 3l14 9-6 2-3 6z" />
              </svg>
              <span
                className="absolute left-4 top-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-medium text-copy-primary shadow-md"
                style={{ backgroundColor: other.info?.color || "var(--accent-primary)" }}
              >
                <span>{other.info?.name || "Collaborator"}</span>
                {other.presence.thinking ? (
                  <LoaderCircle
                    className="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
              </span>
            </div>
          ) : null,
        )}
    </>
  );
}

// Large generated diagrams need to zoom out further than React Flow's 0.5 default.
const CANVAS_MIN_ZOOM = 0.2;
// Space kept clear around fitted nodes: top for the status panel, bottom for
// the zoom bar and shape panel (including its raised position on narrow canvases).
const FIT_VIEW_INSET_PX = { top: 72, bottom: 160, side: 48 } as const;

function ReactFlowInner({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  roomId,
  addNodeToStorage,
  removeNodesAndEdges,
  replaceTemplateInStorage,
  pendingTemplate,
  clearPendingTemplate,
}: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onNodesChange: (changes: NodeChange<CanvasNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<CanvasEdge>[]) => void;
  onConnect: OnConnect;
  roomId: string;
  addNodeToStorage: (newNode: CanvasNode) => void;
  removeNodesAndEdges: (nodeIds: string[], edgeIds: string[]) => void;
  replaceTemplateInStorage: (template: CanvasTemplate) => void;
  pendingTemplate: PendingCanvasTemplate | null;
  clearPendingTemplate: () => void;
}) {
  const reactFlowInstance = useReactFlow<CanvasNode, CanvasEdge>();
  const { user } = useUser();
  const { isOpen: isAiSidebarOpen } = useAiSidebarState();

  // Frames every node inside the part of the canvas that is not covered by
  // the floating chrome (status panel, zoom bar, shape panel, AI sidebar).
  const fitCanvasView = useCallback(() => {
    const sidebarWidth = isAiSidebarOpen
      ? document.getElementById("ai-sidebar")?.getBoundingClientRect().width ?? 0
      : 0;
    void reactFlowInstance.fitView({
      duration: 200,
      minZoom: CANVAS_MIN_ZOOM,
      padding: {
        top: `${FIT_VIEW_INSET_PX.top}px`,
        bottom: `${FIT_VIEW_INSET_PX.bottom}px`,
        left: `${FIT_VIEW_INSET_PX.side}px`,
        right: `${sidebarWidth + FIT_VIEW_INSET_PX.side}px`,
      },
    });
  }, [isAiSidebarOpen, reactFlowInstance]);
  const [, updateMyPresence] = useMyPresence();
  const undo = useUndo();
  const redo = useRedo();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const selectedNodes = useNodes<CanvasNode>().filter((node) => node.selected);
  const selectedEdges = useEdges<CanvasEdge>().filter((edge) => edge.selected);

  useKeyboardShortcuts({
    reactFlowInstance,
    undo,
    redo,
  });

  useEffect(() => {
    const handleCanvasKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target.closest("input, textarea, [contenteditable='true'], [contenteditable='']"))
      ) {
        return;
      }

      const nodeIds = selectedNodes.map((node) => node.id);
      const edgeIds = selectedEdges.map((edge) => edge.id);
      if (nodeIds.length === 0 && edgeIds.length === 0) return;

      event.preventDefault();
      removeNodesAndEdges(nodeIds, edgeIds);
    };

    window.addEventListener("keydown", handleCanvasKeyDown);
    return () => window.removeEventListener("keydown", handleCanvasKeyDown);
  }, [selectedNodes, selectedEdges, removeNodesAndEdges]);

  const templateFitTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (templateFitTimerRef.current !== null) {
      window.clearTimeout(templateFitTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (!pendingTemplate) return;

    if (pendingTemplate.roomId !== roomId) {
      clearPendingTemplate();
      return;
    }

    replaceTemplateInStorage(pendingTemplate.template);
    clearPendingTemplate();

    // The fit is kept in a ref instead of being cancelled by this effect's
    // cleanup: clearPendingTemplate() above re-runs the effect right away,
    // and that cleanup cancelled the fit every time, so an imported template
    // was never framed.
    if (templateFitTimerRef.current !== null) {
      window.clearTimeout(templateFitTimerRef.current);
    }
    templateFitTimerRef.current = window.setTimeout(() => {
      templateFitTimerRef.current = null;
      fitCanvasView();
    }, 100);
  }, [
    pendingTemplate,
    roomId,
    clearPendingTemplate,
    replaceTemplateInStorage,
    fitCanvasView,
  ]);

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent) => {
      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      updateMyPresence({ cursor: position });
    },
    [reactFlowInstance, updateMyPresence],
  );

  const handleMouseLeave = useCallback(() => {
    updateMyPresence({ cursor: null });
  }, [updateMyPresence]);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      if (!reactFlowInstance || !addNodeToStorage) return;

      const payloadStr = event.dataTransfer.getData("application/ghost-shape");
      if (!payloadStr) return;

      try {
        const payload: ShapeDragPayload = JSON.parse(payloadStr);

        const { color, textColor } = getDefaultColor();
        const canvasRect = event.currentTarget.getBoundingClientRect();
        const cursorScreenX = Math.max(
          canvasRect.left,
          Math.min(event.clientX, canvasRect.right),
        );
        const cursorScreenY = Math.max(
          canvasRect.top,
          Math.min(event.clientY, canvasRect.bottom),
        );
        const cursorInCanvas = reactFlowInstance.screenToFlowPosition({
          x: cursorScreenX,
          y: cursorScreenY,
        });
        const position = {
          x: cursorInCanvas.x - payload.width / 2,
          y: cursorInCanvas.y - payload.height / 2,
        };

        const newNode: CanvasNode = {
          id: generateNodeId(payload.shape),
          type: "canvasNode",
          position,
          data: {
            label: "",
            color,
            textColor,
            shape: payload.shape,
            width: payload.width,
            height: payload.height,
          },
        };

        // Persist the new node to Liveblocks storage for real-time synchronization
        addNodeToStorage(newNode);
      } catch {
        // Invalid payload, ignore
      }
    },
    [reactFlowInstance, addNodeToStorage]
  );

  return (
    <ReactFlow<CanvasNode, CanvasEdge>
      className="dark"
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      deleteKeyCode={[]}
      onPaneClick={() => onNodesChange(nodes.map((n) => ({ type: 'select' as const, id: n.id, selected: false })))}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      nodeTypes={CANVAS_NODE_TYPES}
      edgeTypes={CANVAS_EDGE_TYPES}
      defaultEdgeOptions={{
        type: "canvasEdge",
        markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      }}
      connectionMode={ConnectionMode.Loose}
      minZoom={CANVAS_MIN_ZOOM}
    >
      <PresenceAvatars currentUserId={user?.id} />
      <LiveCollaboratorCursors currentUserId={user?.id} />
      <AiStatusFeed />
      <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="var(--accent-primary)"
      />
      <Panel
        position="bottom-left"
        className="!m-4 flex items-center rounded-2xl border border-surface-border/50 bg-elevated/90 p-1.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center gap-1" role="toolbar" aria-label="Zoom controls">
          <button
            type="button"
            onClick={() => void reactFlowInstance.zoomOut({ duration: 200 })}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-copy-secondary transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={fitCanvasView}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-copy-secondary transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            aria-label="Fit view"
            title="Fit view"
          >
            <Maximize className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void reactFlowInstance.zoomIn({ duration: 200 })}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-copy-secondary transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
        <div className="mx-1.5 h-6 w-px bg-surface-border" aria-hidden="true" />
        <div className="flex items-center gap-1" role="toolbar" aria-label="History controls">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-copy-secondary transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="Undo"
            title="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-copy-secondary transition-colors hover:bg-subtle hover:text-copy-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="Redo"
            title="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>
      </Panel>
    </ReactFlow>
  );
}

export // Connection status component - must be inside RoomProvider
function ConnectionStatusBanner() {
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [showOfflineBanner, setShowOfflineBanner] = useState(false);
  const [config, setConfig] = useState<{
    lostConnectionTimeout: number;
    preventUnsavedChanges: boolean;
    showOfflineBanner: boolean;
    customErrorMessages: {
      connectionLost: string;
      authError: string;
      roomFull: string;
      roomChanged: string;
    };
  } | null>(null);

  const connectionStatus = useStatus();
  const syncStatus = useSyncStatus();

  // Load config once
  useEffect(() => {
    try {
      const { getConnectionConfig } = require('@/config/connection-settings');
      const loadedConfig = getConnectionConfig();
      setConfig({
        lostConnectionTimeout: loadedConfig.lostConnectionTimeout,
        preventUnsavedChanges: loadedConfig.enablePreventUnsavedChanges,
        showOfflineBanner: loadedConfig.showOfflineBanner,
        customErrorMessages: loadedConfig.customErrorMessages,
      });
    } catch {
      setConfig({
        lostConnectionTimeout: 5000,
        preventUnsavedChanges: true,
        showOfflineBanner: true,
        customErrorMessages: {
          connectionLost: "Unable to reconnect to Liveblocks. Please check your connection and try again.",
          authError: "Authentication error. Please check your credentials.",
          roomFull: "The room is full. Please try again later.",
          roomChanged: "The room has changed. Please refresh the page.",
        },
      });
    }
  }, []);

  useLostConnectionListener((event) => {
    if (!config) return;
    switch (event) {
      case "lost":
        if (config.showOfflineBanner) {
          setShowOfflineBanner(true);
        }
        break;
      case "restored":
        setShowOfflineBanner(false);
        break;
      case "failed":
        setConnectionError(config.customErrorMessages.connectionLost);
        if (config.showOfflineBanner) {
          setShowOfflineBanner(true);
        }
        break;
    }
  });

  useErrorListener((error) => {
    if (!config) return;
    if (error.context.type === "ROOM_CONNECTION_ERROR") {
      const { code } = error.context;
      // Handle authentication errors separately
      if (code === -1) {
        setConnectionError(config.customErrorMessages.authError);
      } else if (code === 4001) {
        setConnectionError(config.customErrorMessages.roomFull);
      } else if (code === 4006) {
        setConnectionError(config.customErrorMessages.roomChanged);
      } else {
        setConnectionError(config.customErrorMessages.connectionLost);
      }
    } else {
      setConnectionError(error.message);
    }
  });

  if (!config || !showOfflineBanner) {
    return null;
  }

  return (
    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 rounded-2xl border bg-[var(--bg-subtle)] px-4 py-2.5 shadow-xl backdrop-blur-md" style={{borderColor: "var(--border-subtle)"}}>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full animate-pulse ${connectionStatus === "reconnecting" ? "bg-[var(--state-warning)]" : connectionStatus === "disconnected" ? "bg-[var(--state-error)]" : "bg-[var(--state-success)]"}`} />
          <span className="text-xs font-medium text-[var(--text-primary)]">
            {connectionStatus === "reconnecting" ? "Reconnecting..." :
             connectionStatus === "disconnected" ? "Offline" :
             connectionStatus === "connected" ? "Connected" :
             "Connection lost"}
          </span>
        </div>
        {connectionError && (
          <span className="text-xs text-[var(--state-error)] border-l pl-3" style={{borderColor: "var(--border-subtle)"}}>{connectionError}</span>
        )}
      </div>
    </div>
  );
}

function AccessRevocationListener({
  onAccessRevoked,
}: {
  onAccessRevoked: () => void;
}) {
  const client = useClient();
  const self = useSelf();

  useEventListener(({ event, user, connectionId }) => {
    if (
      user === null &&
      connectionId === -1 &&
      event.type === "ACCESS_REVOKED" &&
      event.userId === self?.id
    ) {
      client.logout();
      onAccessRevoked();
    }
  });

  return null;
}

export function CanvasWrapper({ roomId, children }: CanvasWrapperProps) {
  const [lostConnectionTimeout, setLostConnectionTimeout] = useState(5000);
  const [preventUnsavedChanges, setPreventUnsavedChanges] = useState(true);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const aiSidebarState = useAiSidebarState();

  // Load config for LiveblocksProvider props
  useEffect(() => {
    try {
      const { getConnectionConfig } = require('@/config/connection-settings');
      const config = getConnectionConfig();
      setLostConnectionTimeout(config.lostConnectionTimeout);
      setPreventUnsavedChanges(config.enablePreventUnsavedChanges);
    } catch {
      setLostConnectionTimeout(5000);
      setPreventUnsavedChanges(true);
    }
  }, []);

  if (accessRevoked) {
    return <AccessDenied />;
  }

  return (
    <LiveblocksProvider
      authEndpoint={async (room) => {
        const response = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room }),
        });

        if (response.status === 401 || response.status === 403) {
          return {
            error: "forbidden",
            reason: "You no longer have access to this room.",
          };
        }
        if (!response.ok) {
          throw new Error(`Liveblocks authentication failed (${response.status})`);
        }
        return response.json();
      }}
      lostConnectionTimeout={lostConnectionTimeout}
      preventUnsavedChanges={preventUnsavedChanges}
    >
      <RoomProvider
        key={roomId}
        id={roomId}
        initialPresence={{ cursor: null as { x: number; y: number } | null, thinking: false }}
        initialStorage={{
          flow: new LiveObject({
            nodes: new LiveMap<string, any>(),
            edges: new LiveMap<string, any>(),
          }),
        }}
      >
        <ClientSideSuspense
          fallback={
            <div className="flex h-full w-full items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
            </div>
          }
        >
          <AccessRevocationListener onAccessRevoked={() => setAccessRevoked(true)} />
          <ConnectionStatusBanner />
          <MigrationWrapper>
            <CanvasContent roomId={decodeRoomId(roomId)} />
          </MigrationWrapper>
          <ShapePanel isAiSidebarOpen={aiSidebarState.isOpen} />
        </ClientSideSuspense>
        {children}
        <AiSidebar {...aiSidebarState} />
      </RoomProvider>
    </LiveblocksProvider>
  );
}