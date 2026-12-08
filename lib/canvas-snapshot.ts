import type { CanvasEdge, CanvasNode } from "@/types/canvas";

function serializeNode(node: CanvasNode) {
  const persistedNode = { ...node };
  delete persistedNode.selected;
  delete persistedNode.dragging;
  delete persistedNode.measured;
  delete persistedNode.resizing;
  return persistedNode;
}

function serializeEdge(edge: CanvasEdge) {
  const persistedEdge = { ...edge };
  delete persistedEdge.selected;
  return persistedEdge;
}

export function serializeCanvasSnapshot(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
) {
  return JSON.stringify({
    nodes: nodes.map(serializeNode),
    edges: edges.map(serializeEdge),
  });
}
