import { LiveObject } from "@liveblocks/client";
import type { JsonObject } from "@liveblocks/client";
import type { LiveblocksEdge } from "@liveblocks/react-flow";
import type { CanvasEdge } from "@/types/canvas";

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
