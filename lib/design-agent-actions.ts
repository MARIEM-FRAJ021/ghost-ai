import { NODE_COLORS } from "@/types/canvas";
import type {
  CanvasEdge,
  CanvasEdgeData,
  CanvasNode,
  CanvasNodeData,
  NodeShape,
} from "@/types/canvas";

export const ALLOWED_NODE_SHAPES = [
  "rectangle",
  "circle",
  "diamond",
  "pill",
  "cylinder",
  "hexagon",
] as const;

export const NODE_COLOR_FILLS = NODE_COLORS.map((color) => color.fill);
export const NODE_COLOR_TEXTS = NODE_COLORS.map((color) => color.text);

const ALLOWED_NODE_SHAPE_SET = new Set<string>(ALLOWED_NODE_SHAPES);
const ALLOWED_HANDLE_IDS = new Set([
  "top-source",
  "right-source",
  "bottom-source",
  "left-source",
  "top-target",
  "right-target",
  "bottom-target",
  "left-target",
]);
const NODE_DATA_UPDATE_KEYS = new Set([
  "label",
  "color",
  "textColor",
  "shape",
  "width",
  "height",
]);
const DEFAULT_NODE_WIDTH = 140;
const DEFAULT_NODE_HEIGHT = 76;
const MIN_NODE_WIDTH = 80;
const MIN_NODE_HEIGHT = 60;
const MAX_NODE_DIMENSION = 500;
const MIN_NODE_GAP = 40;

interface Point {
  x: number;
  y: number;
}

export interface NodeDataUpdate {
  label?: string;
  color?: string;
  textColor?: string;
  shape?: NodeShape;
  width?: number;
  height?: number;
}

export interface AddNodeAction {
  type: "add_node";
  node: CanvasNode;
}

export interface MoveNodeAction {
  type: "move_node";
  nodeId: string;
  position: Point;
}

export interface ResizeNodeAction {
  type: "resize_node";
  nodeId: string;
  width: number;
  height: number;
}

export interface UpdateNodeDataAction {
  type: "update_node_data";
  nodeId: string;
  data: NodeDataUpdate;
}

export interface DeleteNodeAction {
  type: "delete_node";
  nodeId: string;
}

export interface AddEdgeAction {
  type: "add_edge";
  edge: CanvasEdge;
}

export interface DeleteEdgeAction {
  type: "delete_edge";
  edgeId: string;
}

export type DesignAction =
  | AddNodeAction
  | MoveNodeAction
  | ResizeNodeAction
  | UpdateNodeDataAction
  | DeleteNodeAction
  | AddEdgeAction
  | DeleteEdgeAction;

export interface DesignActionOutput {
  actions: DesignAction[];
}

export interface ApplyDesignActionsOptions {
  enforceSpacing?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRequiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value;
}

function readOptionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new Error(`${field} must be a string`);
  }
  return value;
}

function readOptionalNumber(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${field} must be a finite number`);
  }
  return value;
}

function parsePosition(value: unknown): Point {
  if (!isRecord(value)) throw new Error("position must be an object");
  const x = readOptionalNumber(value.x, "position.x");
  const y = readOptionalNumber(value.y, "position.y");
  if (x === undefined || y === undefined) {
    throw new Error("position.x and position.y are required");
  }
  return { x, y };
}

function parseDimension(
  value: unknown,
  field: string,
  minimum: number,
  repairOutOfRange = false,
): number {
  const dimension = readOptionalNumber(value, field);
  if (dimension === undefined) {
    throw new Error(
      `${field} must be between ${minimum} and ${MAX_NODE_DIMENSION}`,
    );
  }
  if (dimension < minimum || dimension > MAX_NODE_DIMENSION) {
    if (!repairOutOfRange) {
      throw new Error(
        `${field} must be between ${minimum} and ${MAX_NODE_DIMENSION}`,
      );
    }
    return Math.min(MAX_NODE_DIMENSION, Math.max(minimum, dimension));
  }
  return dimension;
}

function parseNodeShape(value: unknown): NodeShape {
  if (typeof value !== "string" || !ALLOWED_NODE_SHAPE_SET.has(value)) {
    throw new Error("node shape is not supported");
  }
  return value as NodeShape;
}

function parseNodeData(
  value: unknown,
  requireLabel: boolean,
  repairDimensions = false,
): CanvasNodeData {
  if (!isRecord(value)) throw new Error("node data must be an object");

  const label = readOptionalString(value.label, "node data.label");
  if (label === undefined || (requireLabel && label.trim().length === 0)) {
    throw new Error("node data.label is required");
  }

  const color = readRequiredString(value.color, "node data.color");
  const textColor = readRequiredString(
    value.textColor,
    "node data.textColor",
  );
  const shape = parseNodeShape(value.shape);
  const width = readOptionalNumber(value.width, "node data.width");
  const height = readOptionalNumber(value.height, "node data.height");

  if (
    !NODE_COLORS.some(
      (pair) => pair.fill === color && pair.text === textColor,
    )
  ) {
    throw new Error("node color pair is not supported");
  }

  const parsedWidth =
    width === undefined
      ? undefined
      : parseDimension(
          width,
          "node data.width",
          MIN_NODE_WIDTH,
          repairDimensions,
        );
  const parsedHeight =
    height === undefined
      ? undefined
      : parseDimension(
          height,
          "node data.height",
          MIN_NODE_HEIGHT,
          repairDimensions,
        );

  return {
    ...value,
    label,
    color,
    textColor,
    shape,
    ...(parsedWidth === undefined ? {} : { width: parsedWidth }),
    ...(parsedHeight === undefined ? {} : { height: parsedHeight }),
  };
}

function parseEdgeData(value: unknown): CanvasEdgeData {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new Error("edge data must be an object");
  const label = readOptionalString(value.label, "edge data.label");
  if (label !== undefined && label.length > 100) {
    throw new Error("edge label must be 100 characters or fewer");
  }
  return {
    ...value,
    ...(label === undefined ? {} : { label }),
  };
}

export function parseCanvasNode(
  value: unknown,
  requireLabel = false,
  repairDimensions = false,
): CanvasNode {
  if (!isRecord(value)) throw new Error("node must be an object");
  const id = readRequiredString(value.id, "node.id");
  if (value.type !== "canvasNode") {
    throw new Error("node.type must be canvasNode");
  }

  return {
    ...value,
    id,
    type: "canvasNode",
    position: parsePosition(value.position),
    data: parseNodeData(value.data, requireLabel, repairDimensions),
  } as CanvasNode;
}

export function parseCanvasEdge(value: unknown): CanvasEdge {
  if (!isRecord(value)) throw new Error("edge must be an object");
  const id = readRequiredString(value.id, "edge.id");
  const source = readRequiredString(value.source, "edge.source");
  const target = readRequiredString(value.target, "edge.target");
  if (value.type !== "canvasEdge") {
    throw new Error("edge.type must be canvasEdge");
  }

  const sourceHandle = readOptionalString(
    value.sourceHandle,
    "edge.sourceHandle",
  );
  const targetHandle = readOptionalString(
    value.targetHandle,
    "edge.targetHandle",
  );
  if (
    sourceHandle !== undefined &&
    !ALLOWED_HANDLE_IDS.has(sourceHandle)
  ) {
    throw new Error("edge source handle is not supported");
  }
  if (
    targetHandle !== undefined &&
    !ALLOWED_HANDLE_IDS.has(targetHandle)
  ) {
    throw new Error("edge target handle is not supported");
  }

  return {
    ...value,
    id,
    type: "canvasEdge",
    source,
    target,
    data: parseEdgeData(value.data),
    ...(sourceHandle === undefined ? {} : { sourceHandle }),
    ...(targetHandle === undefined ? {} : { targetHandle }),
  } as CanvasEdge;
}

function parseNodeDataUpdate(
  value: unknown,
  repairDimensions = false,
): NodeDataUpdate {
  if (!isRecord(value)) throw new Error("node update data must be an object");
  const keys = Object.keys(value);
  if (
    keys.length === 0 ||
    keys.some((key) => !NODE_DATA_UPDATE_KEYS.has(key))
  ) {
    throw new Error("node update data contains unsupported fields");
  }

  const label = readOptionalString(value.label, "node update.label");
  const color = readOptionalString(value.color, "node update.color");
  const textColor = readOptionalString(
    value.textColor,
    "node update.textColor",
  );
  const shape =
    value.shape === undefined ? undefined : parseNodeShape(value.shape);
  const width = readOptionalNumber(value.width, "node update.width");
  const height = readOptionalNumber(value.height, "node update.height");

  if (label !== undefined && label.length > 100) {
    throw new Error("node label must be 100 characters or fewer");
  }
  if (color !== undefined && !NODE_COLOR_FILLS.includes(color)) {
    throw new Error("node update color is not supported");
  }
  if (
    textColor !== undefined &&
    !NODE_COLOR_TEXTS.includes(textColor)
  ) {
    throw new Error("node update text color is not supported");
  }
  const parsedWidth =
    width === undefined
      ? undefined
      : parseDimension(
          width,
          "node update.width",
          MIN_NODE_WIDTH,
          repairDimensions,
        );
  const parsedHeight =
    height === undefined
      ? undefined
      : parseDimension(
          height,
          "node update.height",
          MIN_NODE_HEIGHT,
          repairDimensions,
        );

  return {
    ...(label === undefined ? {} : { label }),
    ...(color === undefined ? {} : { color }),
    ...(textColor === undefined ? {} : { textColor }),
    ...(shape === undefined ? {} : { shape }),
    ...(parsedWidth === undefined ? {} : { width: parsedWidth }),
    ...(parsedHeight === undefined ? {} : { height: parsedHeight }),
  };
}

function parseDesignAction(
  value: unknown,
  repairDimensions = false,
): DesignAction {
  if (!isRecord(value)) throw new Error("design action must be an object");
  const type = readRequiredString(value.type, "design action.type");

  switch (type) {
    case "add_node":
      return {
        type,
        node: parseCanvasNode(value.node, true, repairDimensions),
      };
    case "move_node":
      return {
        type,
        nodeId: readRequiredString(value.nodeId, "design action.nodeId"),
        position: parsePosition(value.position),
      };
    case "resize_node":
      return {
        type,
        nodeId: readRequiredString(value.nodeId, "design action.nodeId"),
        width: parseDimension(
          value.width,
          "design action.width",
          MIN_NODE_WIDTH,
          repairDimensions,
        ),
        height: parseDimension(
          value.height,
          "design action.height",
          MIN_NODE_HEIGHT,
          repairDimensions,
        ),
      };
    case "update_node_data":
      return {
        type,
        nodeId: readRequiredString(value.nodeId, "design action.nodeId"),
        data: parseNodeDataUpdate(value.data, repairDimensions),
      };
    case "delete_node":
      return {
        type,
        nodeId: readRequiredString(value.nodeId, "design action.nodeId"),
      };
    case "add_edge":
      return {
        type,
        edge: parseCanvasEdge(value.edge),
      };
    case "delete_edge":
      return {
        type,
        edgeId: readRequiredString(value.edgeId, "design action.edgeId"),
      };
    default:
      throw new Error("design action type is not supported");
  }
}

export function parseDesignActionOutput(value: unknown): DesignAction[] {
  const normalized =
    isRecord(value) &&
    value.type === "object" &&
    isRecord(value.properties)
      ? value.properties
      : value;

  if (!isRecord(normalized) || !Array.isArray(normalized.actions)) {
    throw new Error("design agent output must contain an actions array");
  }
  return normalized.actions.map((action) =>
    parseDesignAction(action, true),
  );
}

function getNodeDimensions(node: CanvasNode) {
  return {
    width: node.data.width ?? DEFAULT_NODE_WIDTH,
    height: node.data.height ?? DEFAULT_NODE_HEIGHT,
  };
}

function nodesConflict(first: CanvasNode, second: CanvasNode): boolean {
  const firstSize = getNodeDimensions(first);
  const secondSize = getNodeDimensions(second);
  const firstRight = first.position.x + firstSize.width;
  const secondRight = second.position.x + secondSize.width;
  const firstBottom = first.position.y + firstSize.height;
  const secondBottom = second.position.y + secondSize.height;

  const separatedHorizontally =
    firstRight + MIN_NODE_GAP <= second.position.x ||
    secondRight + MIN_NODE_GAP <= first.position.x;
  const separatedVertically =
    firstBottom + MIN_NODE_GAP <= second.position.y ||
    secondBottom + MIN_NODE_GAP <= first.position.y;

  return !(separatedHorizontally || separatedVertically);
}

function ensureNodeSpacing(
  nodes: Map<string, CanvasNode>,
  nodeId: string,
) {
  const target = nodes.get(nodeId);
  if (!target) throw new Error(`Node ${nodeId} does not exist`);

  for (const [otherId, other] of nodes) {
    if (otherId !== nodeId && nodesConflict(target, other)) {
      throw new Error(
        `Node ${nodeId} conflicts with ${otherId}; keep at least ${MIN_NODE_GAP}px spacing`,
      );
    }
  }
}

function mergeNodeData(
  existing: CanvasNodeData,
  update: NodeDataUpdate,
): CanvasNodeData {
  const merged = {
    ...existing,
    ...update,
  };

  if (update.color !== undefined || update.textColor !== undefined) {
    const pair = NODE_COLORS.find((candidate) =>
      update.color !== undefined && update.textColor !== undefined
        ? candidate.fill === update.color &&
          candidate.text === update.textColor
        : update.color !== undefined
          ? candidate.fill === update.color
          : candidate.text === update.textColor,
    );
    if (!pair) throw new Error("node color update is not supported");
    merged.color = pair.fill;
    merged.textColor = pair.text;
  }

  return parseNodeData(merged, false);
}

function createUniqueId(baseId: string, takenIds: Set<string>) {
  let suffix = 2;
  let candidate = `${baseId}-${suffix}`;
  while (takenIds.has(candidate)) {
    suffix += 1;
    candidate = `${baseId}-${suffix}`;
  }
  return candidate;
}

/**
 * The model invents ids for the nodes and edges it adds, and on a canvas whose
 * ids follow a pattern (such as `e1`…`e10`) it often reuses one that is taken.
 * This gives every colliding new node or edge a fresh id, points later actions
 * in the same list at the renamed node, and drops edges that duplicate an
 * existing connection, so the actions apply cleanly to the given canvas.
 */
export function resolveDesignActionIds(
  nodes: ReadonlyMap<string, CanvasNode>,
  edges: ReadonlyMap<string, CanvasEdge>,
  actions: DesignAction[],
): DesignAction[] {
  const nodeIds = new Set(nodes.keys());
  const edgeConnections = new Map<string, string>();
  for (const [edgeId, edge] of edges) {
    edgeConnections.set(edgeId, `${edge.source}\u0000${edge.target}`);
  }
  const takenIds = new Set([...nodeIds, ...edgeConnections.keys()]);
  const renamedNodeIds = new Map<string, string>();
  const resolveNodeId = (nodeId: string) =>
    renamedNodeIds.get(nodeId) ?? nodeId;
  const resolved: DesignAction[] = [];

  for (const action of actions) {
    switch (action.type) {
      case "add_node": {
        let nodeId = action.node.id;
        renamedNodeIds.delete(nodeId);
        if (takenIds.has(nodeId)) {
          const uniqueId = createUniqueId(nodeId, takenIds);
          renamedNodeIds.set(nodeId, uniqueId);
          nodeId = uniqueId;
        }
        nodeIds.add(nodeId);
        takenIds.add(nodeId);
        resolved.push({ ...action, node: { ...action.node, id: nodeId } });
        break;
      }
      case "move_node":
      case "resize_node":
      case "update_node_data":
        resolved.push({ ...action, nodeId: resolveNodeId(action.nodeId) });
        break;
      case "delete_node": {
        const nodeId = resolveNodeId(action.nodeId);
        nodeIds.delete(nodeId);
        for (const [edgeId, connection] of edgeConnections) {
          const [source, target] = connection.split("\u0000");
          if (source === nodeId || target === nodeId) {
            edgeConnections.delete(edgeId);
          }
        }
        resolved.push({ ...action, nodeId });
        break;
      }
      case "add_edge": {
        const source = resolveNodeId(action.edge.source);
        const target = resolveNodeId(action.edge.target);
        const connection = `${source}\u0000${target}`;
        if ([...edgeConnections.values()].includes(connection)) break;

        let edgeId = action.edge.id;
        if (takenIds.has(edgeId)) edgeId = createUniqueId(edgeId, takenIds);
        takenIds.add(edgeId);
        edgeConnections.set(edgeId, connection);
        resolved.push({
          ...action,
          edge: { ...action.edge, id: edgeId, source, target },
        });
        break;
      }
      case "delete_edge":
        edgeConnections.delete(action.edgeId);
        resolved.push(action);
        break;
    }
  }

  return resolved;
}

function sameNodeData(a: CanvasNode["data"], b: CanvasNode["data"]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Applies the actions in order and returns how many of them changed the
 * diagram. Moves are not counted, because the layout pass that follows
 * recomputes every node's position, and updates that leave a node's data as
 * it was (such as renaming a node to its current label) are not counted.
 */
export function applyDesignActions(
  nodes: Map<string, CanvasNode>,
  edges: Map<string, CanvasEdge>,
  actions: DesignAction[],
  options: ApplyDesignActionsOptions = {},
): number {
  const enforceSpacing = options.enforceSpacing ?? true;
  let changeCount = 0;
  for (const action of actions) {
    switch (action.type) {
      case "add_node": {
        if (nodes.has(action.node.id)) {
          throw new Error(`Node ${action.node.id} already exists`);
        }
        const node: CanvasNode = {
          ...action.node,
          data: {
            ...action.node.data,
            width: action.node.data.width ?? DEFAULT_NODE_WIDTH,
            height: action.node.data.height ?? DEFAULT_NODE_HEIGHT,
          },
        };
        nodes.set(node.id, node);
        changeCount += 1;
        if (enforceSpacing) ensureNodeSpacing(nodes, node.id);
        break;
      }
      case "move_node": {
        const node = nodes.get(action.nodeId);
        if (!node) throw new Error(`Node ${action.nodeId} does not exist`);
        nodes.set(action.nodeId, {
          ...node,
          position: action.position,
        });
        if (enforceSpacing) ensureNodeSpacing(nodes, action.nodeId);
        break;
      }
      case "resize_node": {
        const node = nodes.get(action.nodeId);
        if (!node) throw new Error(`Node ${action.nodeId} does not exist`);
        const data = {
          ...node.data,
          width: action.width,
          height: action.height,
        };
        if (!sameNodeData(node.data, data)) changeCount += 1;
        nodes.set(action.nodeId, { ...node, data });
        if (enforceSpacing) ensureNodeSpacing(nodes, action.nodeId);
        break;
      }
      case "update_node_data": {
        const node = nodes.get(action.nodeId);
        if (!node) throw new Error(`Node ${action.nodeId} does not exist`);
        const data = mergeNodeData(node.data, action.data);
        if (!sameNodeData(node.data, data)) changeCount += 1;
        nodes.set(action.nodeId, { ...node, data });
        if (enforceSpacing) ensureNodeSpacing(nodes, action.nodeId);
        break;
      }
      case "delete_node": {
        if (nodes.delete(action.nodeId)) changeCount += 1;
        for (const [edgeId, edge] of edges) {
          if (edge.source === action.nodeId || edge.target === action.nodeId) {
            edges.delete(edgeId);
          }
        }
        break;
      }
      case "add_edge": {
        if (edges.has(action.edge.id)) {
          throw new Error(`Edge ${action.edge.id} already exists`);
        }
        if (
          !nodes.has(action.edge.source) ||
          !nodes.has(action.edge.target)
        ) {
          throw new Error("Edge source and target nodes must exist");
        }
        if (action.edge.source === action.edge.target) {
          throw new Error("Self-referencing edges are not supported");
        }
        edges.set(action.edge.id, {
          ...action.edge,
          sourceHandle:
            action.edge.sourceHandle ?? "right-source",
          targetHandle:
            action.edge.targetHandle ?? "left-target",
          data: action.edge.data ?? {},
        });
        changeCount += 1;
        break;
      }
      case "delete_edge":
        if (edges.delete(action.edgeId)) changeCount += 1;
        break;
    }
  }
  return changeCount;
}

export function getCanvasCursor(nodes: CanvasNode[]): Point {
  if (nodes.length === 0) return { x: 0, y: 0 };

  const center = nodes.reduce(
    (sum, node) => {
      const dimensions = getNodeDimensions(node);
      return {
        x: sum.x + node.position.x + dimensions.width / 2,
        y: sum.y + node.position.y + dimensions.height / 2,
      };
    },
    { x: 0, y: 0 },
  );

  return {
    x: center.x / nodes.length,
    y: center.y / nodes.length,
  };
}
