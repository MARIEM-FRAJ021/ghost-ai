import type { CanvasEdge, CanvasNode, NodeShape } from "@/types/canvas";
import { DEFAULT_NODE_COLOR, NODE_COLORS } from "@/types/canvas";

export interface CanvasTemplate {
  id: string;
  name: string;
  description: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

interface TemplateNodeOptions {
  label: string;
  position: { x: number; y: number };
  shape: NodeShape;
  colorIndex?: number;
  width?: number;
  height?: number;
}

function templateNode(
  id: string,
  options: TemplateNodeOptions,
): CanvasNode {
  const color = NODE_COLORS[options.colorIndex ?? 0] ?? DEFAULT_NODE_COLOR;

  return {
    id,
    type: "canvasNode",
    position: options.position,
    data: {
      label: options.label,
      color: color.fill,
      textColor: color.text,
      shape: options.shape,
      width: options.width ?? 140,
      height: options.height ?? 76,
    },
  };
}

function templateEdge(
  id: string,
  source: string,
  target: string,
): CanvasEdge {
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

export const CANVAS_TEMPLATE: CanvasTemplate[] = [
  {
    id: "microservices",
    name: "Microservices",
    description: "A gateway-led microservices architecture with independent services and storage.",
    nodes: [
      templateNode("micro-client", {
        label: "Client",
        position: { x: 40, y: 170 },
        shape: "rectangle",
        colorIndex: 1,
      }),
      templateNode("micro-gateway", {
        label: "API Gateway",
        position: { x: 230, y: 170 },
        shape: "hexagon",
        colorIndex: 2,
        width: 150,
      }),
      templateNode("micro-users", {
        label: "Users Service",
        position: { x: 440, y: 70 },
        shape: "pill",
        colorIndex: 6,
      }),
      templateNode("micro-orders", {
        label: "Orders Service",
        position: { x: 440, y: 270 },
        shape: "pill",
        colorIndex: 3,
      }),
      templateNode("micro-db", {
        label: "Database",
        position: { x: 650, y: 170 },
        shape: "cylinder",
        colorIndex: 7,
      }),
    ],
    edges: [
      templateEdge("micro-e1", "micro-client", "micro-gateway"),
      templateEdge("micro-e2", "micro-gateway", "micro-users"),
      templateEdge("micro-e3", "micro-gateway", "micro-orders"),
      templateEdge("micro-e4", "micro-users", "micro-db"),
      templateEdge("micro-e5", "micro-orders", "micro-db"),
    ],
  },
  {
    id: "cicd-pipeline",
    name: "CI/CD Pipeline",
    description: "A delivery pipeline from source control through build, test, and deployment.",
    nodes: [
      templateNode("cicd-source", {
        label: "Source",
        position: { x: 30, y: 170 },
        shape: "circle",
        colorIndex: 1,
        width: 110,
        height: 110,
      }),
      templateNode("cicd-build", {
        label: "Build",
        position: { x: 210, y: 185 },
        shape: "rectangle",
        colorIndex: 2,
      }),
      templateNode("cicd-test", {
        label: "Test",
        position: { x: 410, y: 185 },
        shape: "diamond",
        colorIndex: 3,
        width: 120,
        height: 120,
      }),
      templateNode("cicd-deploy", {
        label: "Deploy",
        position: { x: 610, y: 185 },
        shape: "hexagon",
        colorIndex: 6,
      }),
    ],
    edges: [
      templateEdge("cicd-e1", "cicd-source", "cicd-build"),
      templateEdge("cicd-e2", "cicd-build", "cicd-test"),
      templateEdge("cicd-e3", "cicd-test", "cicd-deploy"),
    ],
  },
  {
    id: "event-driven",
    name: "Event-Driven System",
    description: "An event-backed flow with producers, a broker, consumers, and storage.",
    nodes: [
      templateNode("event-producer", {
        label: "Producer",
        position: { x: 40, y: 185 },
        shape: "rectangle",
        colorIndex: 1,
      }),
      templateNode("event-broker", {
        label: "Event Broker",
        position: { x: 250, y: 185 },
        shape: "pill",
        colorIndex: 2,
        width: 160,
      }),
      templateNode("event-worker", {
        label: "Worker",
        position: { x: 480, y: 80 },
        shape: "rectangle",
        colorIndex: 6,
      }),
      templateNode("event-notifier", {
        label: "Notifier",
        position: { x: 480, y: 290 },
        shape: "rectangle",
        colorIndex: 3,
      }),
      templateNode("event-store", {
        label: "Event Store",
        position: { x: 680, y: 185 },
        shape: "cylinder",
        colorIndex: 7,
      }),
    ],
    edges: [
      templateEdge("event-e1", "event-producer", "event-broker"),
      templateEdge("event-e2", "event-broker", "event-worker"),
      templateEdge("event-e3", "event-broker", "event-notifier"),
      templateEdge("event-e4", "event-worker", "event-store"),
    ],
  },
];

