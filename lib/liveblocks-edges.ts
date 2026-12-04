import { LiveObject } from "@liveblocks/client";
import type { JsonObject } from "@liveblocks/client";
import type { LiveblocksEdge } from "@liveblocks/react-flow";
import type { CanvasEdge, CanvasEdgeData } from "@/types/canvas";

const EDGE_BASE_CONFIG = {
  selected: false,
  markerStart: "atomic",
  markerEnd: "atomic",
  label: "atomic",
  labelBgPadding: "atomic",
} as const;

export interface CanvasEdgeRecord {
  id: string;
  source: string;
  target: string;
  type?: string;
  data?: object;
}

export function hasLiveblocksEdgeLocalState(
  edge: unknown,
): edge is LiveblocksEdge<CanvasEdge> {
  return (
    typeof edge === "object" &&
    edge !== null &&
    "setLocal" in edge &&
    typeof edge.setLocal === "function"
  );
}

export function toLiveblocksInternalEdge(
  edge: CanvasEdgeRecord,
): LiveblocksEdge<CanvasEdge> {
  return LiveObject.from(
    edge as unknown as JsonObject,
    EDGE_BASE_CONFIG,
  ) as LiveblocksEdge<CanvasEdge>;
}

export function updateLiveblocksEdgeLabel(
  edge: LiveblocksEdge<CanvasEdge>,
  label: string,
): void {
  const edgeData = edge.get("data") as unknown;
  if (edgeData instanceof LiveObject) {
    edgeData.set("label", label);
    return;
  }

  const existingData =
    typeof edgeData === "object" && edgeData !== null && !Array.isArray(edgeData)
      ? edgeData as CanvasEdgeData
      : {};
  edge.set("data", new LiveObject({ ...existingData, label }));
}
