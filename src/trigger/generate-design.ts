import { logger, metadata, task } from "@trigger.dev/sdk";
import { LiveMap, LiveObject, type JsonObject } from "@liveblocks/node";

import { liveblocks } from "@/lib/liveblocks";
import type { CanvasEdge, CanvasNode } from "@/types/canvas";

export interface GenerateDesignPayload {
  projectId: string;
  prompt: string;
  projectName?: string;
  currentCanvas?: {
    nodes: CanvasNode[];
    edges: CanvasEdge[];
  };
}

interface GeneratedDesign {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

function fallbackDesign(payload: GenerateDesignPayload): GeneratedDesign {
  const subject = payload.prompt.trim() || "System";
  const shortSubject = subject.length > 36 ? `${subject.slice(0, 36)}...` : subject;
  const nodes: CanvasNode[] = [
    {
      id: "client",
      type: "canvasNode",
      position: { x: 40, y: 180 },
      data: { label: "Client", color: "#10233D", textColor: "#52A8FF", shape: "rectangle" },
    },
    {
      id: "api",
      type: "canvasNode",
      position: { x: 300, y: 180 },
      data: { label: "API Gateway", color: "#2E1938", textColor: "#BF7AF0", shape: "pill" },
    },
    {
      id: "service",
      type: "canvasNode",
      position: { x: 560, y: 180 },
      data: { label: shortSubject, color: "#331B00", textColor: "#FF990A", shape: "hexagon" },
    },
    {
      id: "database",
      type: "canvasNode",
      position: { x: 820, y: 180 },
      data: { label: "Primary Database", color: "#062822", textColor: "#0AC7B4", shape: "cylinder" },
    },
  ];

  return {
    nodes,
    edges: [
      { id: "client-api", type: "canvasEdge", source: "client", target: "api", data: { label: "Requests" } },
      { id: "api-service", type: "canvasEdge", source: "api", target: "service", data: { label: "Routes" } },
      { id: "service-database", type: "canvasEdge", source: "service", target: "database", data: { label: "Reads/Writes" } },
    ],
  };
}

async function generateDesignWithAi(payload: GenerateDesignPayload): Promise<GeneratedDesign> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return fallbackDesign(payload);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Return JSON with exactly {\"nodes\":[],\"edges\":[]} for a React Flow system architecture. Nodes use id, type='canvasNode', position={x,y}, data={label,color,textColor,shape,width?,height?}. Edges use id,type='canvasEdge',source,target,data?.",
        },
        {
          role: "user",
          content: `Project: ${payload.projectName ?? payload.projectId}\nPrompt: ${payload.prompt}\nCurrent canvas: ${JSON.stringify(payload.currentCanvas ?? null)}`,
        },
      ],
    }),
  });

  if (!response.ok) throw new Error(`AI design provider returned ${response.status}`);
  const result = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = result.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI design provider returned no content");

  const parsed = JSON.parse(content) as Partial<GeneratedDesign>;
  if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
    throw new Error("AI design provider returned an invalid canvas");
  }
  return { nodes: parsed.nodes as CanvasNode[], edges: parsed.edges as CanvasEdge[] };
}

export const generateDesign = task({
  id: "generate-design",
  maxDuration: 900,
  retry: { maxAttempts: 3, minTimeoutInMs: 1000, maxTimeoutInMs: 30000, factor: 2, randomize: true },
  run: async (payload: GenerateDesignPayload) => {
    if (!payload.projectId || !payload.prompt.trim()) {
      throw new Error("projectId and prompt are required");
    }

    metadata.set("status", "generating").set("projectId", payload.projectId);
    const design = await generateDesignWithAi(payload);

    await liveblocks.mutateStorage(payload.projectId, ({ root }) => {
      const looseRoot = root as unknown as {
        get: (key: string) => unknown;
        set: (key: string, value: unknown) => void;
      };
      const nodes = new LiveMap<string, LiveObject<JsonObject>>();
      const edges = new LiveMap<string, LiveObject<JsonObject>>();

      for (const node of design.nodes) {
        nodes.set(node.id, LiveObject.from(node as unknown as JsonObject, {
          position: "atomic",
          data: "atomic",
          sourcePosition: "atomic",
          targetPosition: "atomic",
        }) as LiveObject<JsonObject>);
      }
      for (const edge of design.edges) {
        edges.set(
          edge.id,
          LiveObject.from(edge as unknown as JsonObject, { data: "atomic" }) as LiveObject<JsonObject>,
        );
      }

      const flow = looseRoot.get("flow") as
        | { set: (key: "nodes" | "edges", value: unknown) => void }
        | undefined;
      if (flow) {
        flow.set("nodes", nodes as unknown);
        flow.set("edges", edges as unknown);
      } else {
        looseRoot.set("flow", new LiveObject({ nodes, edges }));
      }
    });

    metadata.set("status", "complete").set("nodeCount", design.nodes.length).set("edgeCount", design.edges.length);
    logger.info("Generated design", { projectId: payload.projectId, nodes: design.nodes.length, edges: design.edges.length });
    return { projectId: payload.projectId, nodes: design.nodes, edges: design.edges };
  },
});
