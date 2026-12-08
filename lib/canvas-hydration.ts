interface CanvasElement {
  id: string;
}

export interface CanvasHydrationTarget {
  nodeIds: string[];
  edgeIds: string[];
}

export function areCanvasElementsHydrated(
  target: CanvasHydrationTarget,
  nodes: readonly CanvasElement[],
  edges: readonly CanvasElement[],
) {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edgeIds = new Set(edges.map((edge) => edge.id));

  return (
    target.nodeIds.every((id) => nodeIds.has(id)) &&
    target.edgeIds.every((id) => edgeIds.has(id))
  );
}
