"use client";

import React, { useEffect, useCallback, useState } from "react";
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
} from "@liveblocks/react/suspense";
import { useLiveblocksFlow, Cursors } from "@liveblocks/react-flow";
import { LiveObject, LiveMap } from "@liveblocks/client";
import { AccessDenied } from "@/components/editor/access-denied";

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
  MiniMap,
  Controls,
  useReactFlow,
  ConnectionMode,
  BackgroundVariant,
  ReactFlowProvider,
  type NodeChange,
  type EdgeChange,
} from "@xyflow/react";
import type { OnConnect } from "@xyflow/system";
import "@xyflow/react/dist/style.css";
import "@liveblocks/react-ui/styles.css";
import "@liveblocks/react-flow/styles.css";

import { CanvasNode, CanvasEdge, CanvasNodeData, ShapeDragPayload, NodeShape } from "@/types/canvas";
import { getDefaultColor, generateNodeId } from "@/components/editor/shape-panel";
import { ShapePanel } from "@/components/editor/shape-panel";

interface CanvasWrapperProps {
  roomId: string;
  children?: React.ReactNode;
}

function FitViewOnMount({ nodes, edges }: { nodes: CanvasNode[]; edges: CanvasEdge[] }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    fitView({ duration: 0 });
  }, [nodes, edges, fitView]);

  return null;
}

// Migration component - runs before useLiveblocksFlow to migrate old storage format
function MigrationWrapper({ children }: { children: React.ReactNode }) {
  // Wait for storage to be ready before running migration
  const storageLoaded = useStorage(() => true);

  // Build node config cache for proper LiveObject creation
  const getNodeSyncConfig = buildNodeConfigCache({});

  const migrateStorage = useMutation(
    ({ storage }) => {
      const flow = storage.get("flow");
      // If flow already exists, no migration needed
      if (flow) return;

      // Use type assertion to access old root-level keys
      const storageAny = storage as any;
      const oldNodes = storageAny.get("nodes");
      const oldEdges = storageAny.get("edges");

      // If old data exists, migrate it
      if (oldNodes || oldEdges) {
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
            newFlow.get("nodes").set(key, toLiveblocksInternalNode({
              id: node.id,
              type: node.type,
              position,
              data: node.data,
            }, nodeConfig));
          });
        }

        if (oldEdges) {
          oldEdges.forEach((edge: any, key: string) => {
            newFlow.get("edges").set(key, {
              id: edge.id,
              source: edge.source,
              target: edge.target,
              type: edge.type,
              data: edge.data,
            });
          });
        }

        storage.set("flow", newFlow);

        // Clean up old root-level keys
        if (oldNodes) storageAny.delete("nodes");
        if (oldEdges) storageAny.delete("edges");
      }
    },
    []
  );

  // Run migration on mount
  useEffect(() => {
    if (storageLoaded) {
      migrateStorage();
    }
  }, [migrateStorage, storageLoaded]);

  if (!storageLoaded) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}

function CanvasContent() {
  const [hasUnsyncedChanges, setHasUnsyncedChanges] = useState(false);
  const [syncRetryCount, setSyncRetryCount] = useState(0);
  const maxRetries = 3;
  const syncStatus = useSyncStatus();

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
  const getNodeSyncConfig = buildNodeConfigCache({});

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

  return (
    <ReactFlowProvider>
      <ReactFlowInner
        nodes={liveblocksNodes ?? []}
        edges={liveblocksEdges ?? []}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        addNodeToStorage={addNodeToStorage}
      />
    </ReactFlowProvider>
  );
}

function ReactFlowInner({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  addNodeToStorage,
}: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onNodesChange: (changes: NodeChange<CanvasNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<CanvasEdge>[]) => void;
  onConnect: OnConnect;
  addNodeToStorage: (newNode: CanvasNode) => void;
}) {
  const reactFlowInstance = useReactFlow<CanvasNode, CanvasEdge>();

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      if (!reactFlowInstance || !addNodeToStorage) return;

      const payloadStr = event.dataTransfer.getData("application/ghost-shape");
      if (!payloadStr) return;

      try {
        const payload: ShapeDragPayload = JSON.parse(payloadStr);

        const { color, textColor } = getDefaultColor();

        const position = reactFlowInstance.screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });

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
      onPaneClick={() => onNodesChange(nodes.map((n) => ({ type: 'select' as const, id: n.id, selected: false })))}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      nodeTypes={{
        canvasNode: ({ data }: { data: CanvasNodeData }) => {
          const width = (data.width as number) || 180;
          const height = (data.height as number) || 100;
          const shape = data.shape as NodeShape;

          const defaultColor = "#1F1F1F";
          const defaultTextColor = "#EDEDED";
          const nodeColor = data.color || defaultColor;
          const textColor = data.textColor || defaultTextColor;

          const style: React.CSSProperties = {
            width,
            height,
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
              style.borderRadius = "0";
              style.transform = "rotate(45deg)";
              style.width = width;
              style.height = height;
              break;
            case "pill":
              style.borderRadius = "9999px";
              break;
            case "cylinder":
              style.borderRadius = "8px 8px 0 0";
              break;
            case "hexagon":
              style.clipPath = "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)";
              break;
            default:
              style.borderRadius = "8px";
          }

          return (
            <div style={style}>
              {data.label}
            </div>
          );
        },
      }}
      edgeTypes={{
        canvasEdge: () => (
          <path
            stroke="currentColor"
            strokeWidth={1.5}
            fill="none"
            style={{ pointerEvents: "none" }}
          />
        ),
      }}
      connectionMode={ConnectionMode.Loose}
    >
      <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="var(--accent-primary)"
      />
      <Controls className="react-flow__controls" />
      <MiniMap
        className="react-flow__minimap"
        nodeColor={(node) => (node.data as CanvasNodeData).color || "#1F1F1F"}
        nodeBorderRadius={4}
        nodeStrokeWidth={0}
      />
      <Cursors />
      <FitViewOnMount nodes={nodes} edges={edges} />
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
        id={roomId}
        initialPresence={{ cursor: null as { x: number; y: number } | null, isThinking: false }}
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
            <CanvasContent />
          </MigrationWrapper>
          <ShapePanel />
        </ClientSideSuspense>
        {children}
      </RoomProvider>
    </LiveblocksProvider>
  );
}