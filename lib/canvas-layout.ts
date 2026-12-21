import dagre from "@dagrejs/dagre";

import type { CanvasEdge, CanvasNode } from "@/types/canvas";

const DEFAULT_NODE_WIDTH = 140;
const DEFAULT_NODE_HEIGHT = 76;
const HORIZONTAL_RANK_SPACING = 180;
const NODE_SPACING = 100;
const EDGE_SPACING = 60;

interface LayoutNode {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getNodeDimensions(node: CanvasNode) {
  return {
    width: node.data.width ?? DEFAULT_NODE_WIDTH,
    height: node.data.height ?? DEFAULT_NODE_HEIGHT,
  };
}

function getNodeCenter(node: CanvasNode) {
  const dimensions = getNodeDimensions(node);
  return {
    x: node.position.x + dimensions.width / 2,
    y: node.position.y + dimensions.height / 2,
  };
}

function getHandlePair(source: CanvasNode, target: CanvasNode) {
  const sourceCenter = getNodeCenter(source);
  const targetCenter = getNodeCenter(target);
  const deltaX = targetCenter.x - sourceCenter.x;
  const deltaY = targetCenter.y - sourceCenter.y;

  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return deltaX >= 0
      ? { sourceHandle: "right-source", targetHandle: "left-target" }
      : { sourceHandle: "left-source", targetHandle: "right-target" };
  }

  return deltaY >= 0
    ? { sourceHandle: "bottom-source", targetHandle: "top-target" }
    : { sourceHandle: "top-source", targetHandle: "bottom-target" };
}

export function layoutCanvasGraph(
  nodes: Map<string, CanvasNode>,
  edges: Map<string, CanvasEdge>,
) {
  if (nodes.size === 0) return;

  const graph = new dagre.graphlib.Graph({
    directed: true,
    multigraph: true,
  });
  graph.setGraph({
    rankdir: "LR",
    ranksep: HORIZONTAL_RANK_SPACING,
    nodesep: NODE_SPACING,
    edgesep: EDGE_SPACING,
    marginx: 80,
    marginy: 80,
    ranker: "network-simplex",
    acyclicer: "greedy",
  });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const [id, node] of nodes) {
    const dimensions = getNodeDimensions(node);
    graph.setNode(id, dimensions);
  }

  for (const [id, edge] of edges) {
    if (!nodes.has(edge.source) || !nodes.has(edge.target)) continue;
    graph.setEdge(edge.source, edge.target, {}, id);
  }

  dagre.layout(graph);

  for (const id of graph.nodes()) {
    const node = nodes.get(id);
    const layoutNode = graph.node(id) as LayoutNode;
    if (!node || !layoutNode) continue;

    const dimensions = getNodeDimensions(node);
    nodes.set(id, {
      ...node,
      position: {
        x: layoutNode.x - dimensions.width / 2,
        y: layoutNode.y - dimensions.height / 2,
      },
    });
  }

  for (const edge of edges.values()) {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    if (!source || !target) continue;

    const handles = getHandlePair(source, target);
    edges.set(edge.id, {
      ...edge,
      ...handles,
    });
  }
}
