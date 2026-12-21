import type { CanvasEdge, CanvasNode, NodeShape } from "@/types/canvas";

/**
 * Prompt cases and canvas checks for evaluating the design agent end to end.
 * Each case starts from the same baseline canvas, sends one prompt to the
 * real agent, then checks the resulting canvas. The runner lives in
 * `scripts/eval-design-agent.ts`; everything here is pure so it can be
 * unit-tested without calling the model.
 */

export interface EvalCanvas {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface CheckResult {
  name: string;
  passed: boolean;
  detail?: string;
}

/** What the agent's run reported, alongside the resulting canvas. */
export interface EvalRun {
  /** Number of changes the agent says it applied; null if unknown. */
  actionCount: number | null;
}

export interface EvalCase {
  id: string;
  prompt: string;
  /**
   * A case for a weakness the agent is known to have. Its failure is
   * reported but does not fail the run; a pass is called out as fixed.
   */
  knownIssue?: string;
  check: (
    before: EvalCanvas,
    after: EvalCanvas,
    run: EvalRun,
  ) => CheckResult[];
}

const DEFAULT_WIDTH = 140;
const DEFAULT_HEIGHT = 76;

function node(
  id: string,
  label: string,
  shape: NodeShape,
  color: string,
  textColor: string,
  x: number,
  y: number,
): CanvasNode {
  return {
    id,
    type: "canvasNode",
    position: { x, y },
    data: {
      label,
      color,
      textColor,
      shape,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
    },
  };
}

function edge(id: string, source: string, target: string): CanvasEdge {
  return {
    id,
    type: "canvasEdge",
    source,
    target,
    sourceHandle: "right-source",
    targetHandle: "left-target",
    data: {},
  };
}

/** Client → API Gateway → Products/Orders services → one Database. */
export function createBaselineCanvas(): EvalCanvas {
  return {
    nodes: [
      node("client", "Client", "rectangle", "#10233D", "#52A8FF", 0, 200),
      node("gateway", "API Gateway", "hexagon", "#2E1938", "#BF7AF0", 320, 200),
      node("products", "Products Service", "pill", "#3A1726", "#F75F8F", 640, 80),
      node("orders", "Orders Service", "pill", "#331B00", "#FF990A", 640, 320),
      node("database", "Database", "cylinder", "#062822", "#0AC7B4", 960, 200),
    ],
    edges: [
      edge("e-client-gateway", "client", "gateway"),
      edge("e-gateway-products", "gateway", "products"),
      edge("e-gateway-orders", "gateway", "orders"),
      edge("e-products-database", "products", "database"),
      edge("e-orders-database", "orders", "database"),
    ],
  };
}

// ---------------------------------------------------------------------------
// Helpers for writing checks
// ---------------------------------------------------------------------------

function pass(name: string, detail?: string): CheckResult {
  return { name, passed: true, detail };
}

function fail(name: string, detail: string): CheckResult {
  return { name, passed: false, detail };
}

function check(name: string, passed: boolean, failure: string): CheckResult {
  return passed ? pass(name) : fail(name, failure);
}

function labelOf(node: CanvasNode) {
  return String(node.data.label ?? "").trim();
}

function findById(canvas: EvalCanvas, id: string) {
  return canvas.nodes.find((candidate) => candidate.id === id);
}

function findByLabel(canvas: EvalCanvas, pattern: RegExp) {
  return canvas.nodes.filter((candidate) => pattern.test(labelOf(candidate)));
}

function newNodes(before: EvalCanvas, after: EvalCanvas) {
  const beforeIds = new Set(before.nodes.map((candidate) => candidate.id));
  return after.nodes.filter((candidate) => !beforeIds.has(candidate.id));
}

/** Whether an edge joins the two nodes, in either direction. */
function areConnected(canvas: EvalCanvas, a: string, b: string) {
  return canvas.edges.some(
    (candidate) =>
      (candidate.source === a && candidate.target === b) ||
      (candidate.source === b && candidate.target === a),
  );
}

function describeLabels(nodes: CanvasNode[]) {
  return nodes.length
    ? nodes.map((candidate) => `"${labelOf(candidate)}"`).join(", ")
    : "none";
}

function keepsBaselineNodes(
  before: EvalCanvas,
  after: EvalCanvas,
  except: string[] = [],
): CheckResult {
  const missing = before.nodes
    .filter((candidate) => !except.includes(candidate.id))
    .filter((candidate) => !findById(after, candidate.id))
    .map(labelOf);
  return check(
    "keeps the other nodes",
    missing.length === 0,
    `removed ${missing.join(", ")}`,
  );
}

function structureSignature(canvas: EvalCanvas) {
  const nodes = canvas.nodes
    .map((candidate) =>
      [candidate.id, labelOf(candidate), candidate.data.shape].join("|"),
    )
    .sort();
  const edges = canvas.edges
    .map((candidate) => `${candidate.source}->${candidate.target}`)
    .sort();
  return JSON.stringify({ nodes, edges });
}

// ---------------------------------------------------------------------------
// Checks every resulting canvas must pass, whatever the prompt
// ---------------------------------------------------------------------------

function boxesOverlap(a: CanvasNode, b: CanvasNode) {
  const aw = Number(a.data.width ?? DEFAULT_WIDTH);
  const ah = Number(a.data.height ?? DEFAULT_HEIGHT);
  const bw = Number(b.data.width ?? DEFAULT_WIDTH);
  const bh = Number(b.data.height ?? DEFAULT_HEIGHT);
  return (
    a.position.x < b.position.x + bw &&
    b.position.x < a.position.x + aw &&
    a.position.y < b.position.y + bh &&
    b.position.y < a.position.y + ah
  );
}

export function checkCanvasIntegrity(canvas: EvalCanvas): CheckResult[] {
  const nodeIds = new Set(canvas.nodes.map((candidate) => candidate.id));

  const danglingEdges = canvas.edges.filter(
    (candidate) => !nodeIds.has(candidate.source) || !nodeIds.has(candidate.target),
  );
  const selfEdges = canvas.edges.filter(
    (candidate) => candidate.source === candidate.target,
  );

  const seenConnections = new Set<string>();
  const duplicateConnections: string[] = [];
  for (const candidate of canvas.edges) {
    const key = [candidate.source, candidate.target].sort().join("<->");
    if (seenConnections.has(key)) duplicateConnections.push(key);
    seenConnections.add(key);
  }

  const emptyLabels = canvas.nodes.filter((candidate) => !labelOf(candidate));

  const seenLabels = new Map<string, number>();
  for (const candidate of canvas.nodes) {
    const key = labelOf(candidate).toLowerCase();
    if (key) seenLabels.set(key, (seenLabels.get(key) ?? 0) + 1);
  }
  const duplicateLabels = [...seenLabels]
    .filter(([, count]) => count > 1)
    .map(([label]) => label);

  const overlaps: string[] = [];
  for (let i = 0; i < canvas.nodes.length; i += 1) {
    for (let j = i + 1; j < canvas.nodes.length; j += 1) {
      if (boxesOverlap(canvas.nodes[i], canvas.nodes[j])) {
        overlaps.push(
          `${labelOf(canvas.nodes[i])} / ${labelOf(canvas.nodes[j])}`,
        );
      }
    }
  }

  const connected = new Set(
    canvas.edges.flatMap((candidate) => [candidate.source, candidate.target]),
  );
  const isolated =
    canvas.nodes.length > 1
      ? canvas.nodes.filter((candidate) => !connected.has(candidate.id))
      : [];

  return [
    check(
      "edges join existing nodes",
      danglingEdges.length === 0,
      `${danglingEdges.length} edge(s) point at missing nodes`,
    ),
    check(
      "no self-loops",
      selfEdges.length === 0,
      `${selfEdges.length} edge(s) connect a node to itself`,
    ),
    check(
      "no duplicate connections",
      duplicateConnections.length === 0,
      `duplicated: ${duplicateConnections.join(", ")}`,
    ),
    check(
      "every node has a label",
      emptyLabels.length === 0,
      `${emptyLabels.length} unlabeled node(s)`,
    ),
    check(
      "no two nodes share a label",
      duplicateLabels.length === 0,
      `repeated: ${duplicateLabels.join(", ")}`,
    ),
    check(
      "no overlapping nodes",
      overlaps.length === 0,
      `overlapping: ${overlaps.join("; ")}`,
    ),
    check(
      "no unconnected nodes",
      isolated.length === 0,
      `unconnected: ${describeLabels(isolated)}`,
    ),
  ];
}

// ---------------------------------------------------------------------------
// Prompt cases
// ---------------------------------------------------------------------------

export const designAgentEvalCases: EvalCase[] = [
  {
    id: "add-cache",
    prompt: "Add a Redis cache connected to the API Gateway",
    check: (before, after) => {
      const added = newNodes(before, after);
      const caches = added.filter((candidate) =>
        /redis|cache/i.test(labelOf(candidate)),
      );
      const cache = caches[0];
      return [
        check(
          "adds one cache node",
          caches.length === 1,
          `new cache nodes: ${describeLabels(caches)}`,
        ),
        check(
          "adds nothing else",
          added.length === caches.length,
          `also added ${describeLabels(added.filter((c) => !caches.includes(c)))}`,
        ),
        check(
          "connects the cache to the API Gateway",
          Boolean(cache) && areConnected(after, "gateway", cache.id),
          "no edge between API Gateway and the cache",
        ),
        keepsBaselineNodes(before, after),
      ];
    },
  },
  {
    id: "add-wired-service",
    prompt:
      "Add a Payments Service behind the API Gateway that stores its data in the Database",
    check: (before, after) => {
      const payments = newNodes(before, after).filter((candidate) =>
        /payment/i.test(labelOf(candidate)),
      );
      const service = payments[0];
      return [
        check(
          "adds one payments node",
          payments.length === 1,
          `new payments nodes: ${describeLabels(payments)}`,
        ),
        check(
          "connects it to the API Gateway",
          Boolean(service) && areConnected(after, "gateway", service.id),
          "no edge between API Gateway and the payments node",
        ),
        check(
          "connects it to the existing Database",
          Boolean(service) && areConnected(after, "database", service.id),
          "no edge between the payments node and the existing Database",
        ),
        check(
          "reuses the existing Database",
          findByLabel(after, /database|db|postgres|sql/i).length === 1,
          `database nodes: ${describeLabels(findByLabel(after, /database|db|postgres|sql/i))}`,
        ),
        keepsBaselineNodes(before, after),
      ];
    },
  },
  {
    id: "rename-node",
    prompt: "Rename the Orders Service to Checkout Service",
    check: (before, after) => {
      const orders = findById(after, "orders");
      return [
        check(
          "renames the existing node",
          Boolean(orders) && /checkout/i.test(labelOf(orders!)),
          orders
            ? `the Orders node is labeled "${labelOf(orders)}"`
            : "the Orders node was removed",
        ),
        check(
          "adds no nodes",
          newNodes(before, after).length === 0,
          `added ${describeLabels(newNodes(before, after))}`,
        ),
        check(
          "keeps its connections",
          areConnected(after, "gateway", "orders") &&
            areConnected(after, "orders", "database"),
          "lost an edge to the API Gateway or Database",
        ),
        keepsBaselineNodes(before, after),
      ];
    },
  },
  {
    id: "delete-node",
    prompt: "Remove the Products Service",
    check: (before, after) => [
      check(
        "removes the node",
        !findById(after, "products") &&
          findByLabel(after, /products/i).length === 0,
        "a Products node is still on the canvas",
      ),
      check(
        "removes its edges",
        !after.edges.some(
          (candidate) =>
            candidate.source === "products" || candidate.target === "products",
        ),
        "edges to the Products Service remain",
      ),
      keepsBaselineNodes(before, after, ["products"]),
    ],
  },
  {
    id: "connect-nodes",
    prompt: "Connect the Orders Service to the Products Service",
    check: (before, after) => [
      check(
        "adds the connection",
        areConnected(after, "orders", "products"),
        "no edge between Orders and Products",
      ),
      check(
        "adds no nodes",
        newNodes(before, after).length === 0,
        `added ${describeLabels(newNodes(before, after))}`,
      ),
      keepsBaselineNodes(before, after),
    ],
  },
  {
    id: "change-shape",
    prompt: "Change the Client node to a circle",
    check: (before, after) => {
      const client = findById(after, "client");
      return [
        check(
          "changes the shape",
          client?.data.shape === "circle",
          client
            ? `the Client node is a ${String(client.data.shape)}`
            : "the Client node was removed",
        ),
        check(
          "keeps the label",
          Boolean(client) && labelOf(client!) === "Client",
          client ? `label is now "${labelOf(client)}"` : "node removed",
        ),
        keepsBaselineNodes(before, after),
      ];
    },
  },
  {
    id: "question-only",
    prompt: "Explain the role of each entity",
    check: (before, after, run) => [
      check(
        "leaves the canvas unchanged",
        structureSignature(before) === structureSignature(after),
        "nodes, labels, shapes or edges changed",
      ),
      check(
        "reports no changes",
        run.actionCount === 0,
        run.actionCount === null
          ? "the run did not report a change count"
          : `the run reported ${run.actionCount} change(s) for a question`,
      ),
    ],
  },
  {
    id: "no-duplicate-database",
    prompt: "Add a PostgreSQL database",
    knownIssue:
      "The agent adds a second database instead of reusing or renaming the existing one.",
    check: (_before, after) => {
      const databases = after.nodes.filter(
        (candidate) =>
          candidate.data.shape === "cylinder" ||
          /database|postgres|\bdb\b|sql/i.test(labelOf(candidate)),
      );
      return [
        check(
          "keeps a single database",
          databases.length === 1,
          `database nodes: ${describeLabels(databases)}`,
        ),
      ];
    },
  },
];

export interface CaseOutcome {
  caseId: string;
  checks: CheckResult[];
  passed: boolean;
}

export function evaluateCase(
  evalCase: EvalCase,
  before: EvalCanvas,
  after: EvalCanvas,
  run: EvalRun = { actionCount: null },
): CaseOutcome {
  const checks = [
    ...evalCase.check(before, after, run),
    ...checkCanvasIntegrity(after),
  ];
  return {
    caseId: evalCase.id,
    checks,
    passed: checks.every((result) => result.passed),
  };
}
