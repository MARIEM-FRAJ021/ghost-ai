import { createOpenAI } from "@ai-sdk/openai";
import { LiveMap, LiveObject, type JsonObject } from "@liveblocks/node";
import {
  generateObject,
  jsonSchema,
  NoObjectGeneratedError,
  type JSONSchema7,
} from "ai";
import {
  AbortTaskRunError,
  logger,
  metadata,
  task,
} from "@trigger.dev/sdk";

import { liveblocks } from "@/lib/liveblocks";
import {
  ALLOWED_NODE_SHAPES,
  applyDesignActions,
  getCanvasCursor,
  parseCanvasEdge,
  parseCanvasNode,
  parseDesignActionOutput,
  resolveDesignActionIds,
  type DesignActionOutput,
} from "@/lib/design-agent-actions";
import { layoutCanvasGraph } from "@/lib/canvas-layout";
import {
  NODE_COLORS,
  type CanvasEdge,
  type CanvasNode,
} from "@/types/canvas";

export interface DesignAgentPayload {
  prompt: string;
  roomId: string;
}

interface CanvasState {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

type DesignStatus = "start" | "processing" | "complete" | "error";

interface LooseStorageRoot {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}

interface LooseFlow {
  get: (key: "nodes" | "edges") => unknown;
  set: (key: "nodes" | "edges", value: unknown) => void;
}

interface StatusFeed {
  set: (key: "status" | "message" | "updatedAt", value: string) => void;
}

interface AiPresenceCursor {
  x: number;
  y: number;
}

const AI_AGENT_ID = "ghost-ai-agent";
const AI_AGENT_NAME = "Ghost AI";
const AI_AGENT_COLOR = "#6457F9";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";
const MAX_SCHEMA_VALIDATION_ATTEMPTS = 3;
const SOURCE_HANDLE_IDS = [
  "top-source",
  "right-source",
  "bottom-source",
  "left-source",
] as const;
const TARGET_HANDLE_IDS = [
  "top-target",
  "right-target",
  "bottom-target",
  "left-target",
] as const;

class DesignActionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DesignActionValidationError";
  }
}

function createNodeDataSchema(): JSONSchema7 {
  return {
    oneOf: NODE_COLORS.map((pair) => ({
      type: "object",
      properties: {
        label: { type: "string", minLength: 1, maxLength: 100 },
        color: { type: "string", enum: [pair.fill] },
        textColor: { type: "string", enum: [pair.text] },
        shape: {
          type: "string",
          enum: [...ALLOWED_NODE_SHAPES],
        },
        width: { type: "number", minimum: 80, maximum: 500 },
        height: { type: "number", minimum: 60, maximum: 500 },
      },
      required: ["label", "color", "textColor", "shape"],
      additionalProperties: false,
    })),
  };
}

function createNodeDataUpdateSchema(): JSONSchema7 {
  const properties: JSONSchema7["properties"] = {
    label: { type: "string", maxLength: 100 },
    color: { type: "string" },
    textColor: { type: "string" },
    shape: {
      type: "string",
      enum: [...ALLOWED_NODE_SHAPES],
    },
    width: { type: "number", minimum: 80, maximum: 500 },
    height: { type: "number", minimum: 60, maximum: 500 },
  };

  return {
    oneOf: [
      ...NODE_COLORS.map((pair): JSONSchema7 => ({
        type: "object",
        properties: {
          ...properties,
          color: { type: "string", enum: [pair.fill] },
          textColor: { type: "string", enum: [pair.text] },
        },
        required: ["color", "textColor"],
        additionalProperties: false,
      })),
      {
        type: "object",
        properties,
        not: {
          required: ["color", "textColor"],
        } satisfies JSONSchema7,
        additionalProperties: false,
      },
    ],
  };
}

const canvasNodeSchema: JSONSchema7 = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 1 },
    type: { type: "string", enum: ["canvasNode"] },
    position: {
      type: "object",
      properties: {
        x: { type: "number" },
        y: { type: "number" },
      },
      required: ["x", "y"],
      additionalProperties: false,
    },
    data: createNodeDataSchema(),
  },
  required: ["id", "type", "position", "data"],
  additionalProperties: false,
};

const canvasEdgeSchema: JSONSchema7 = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 1 },
    type: { type: "string", enum: ["canvasEdge"] },
    source: { type: "string", minLength: 1 },
    target: { type: "string", minLength: 1 },
    sourceHandle: {
      type: "string",
      enum: [...SOURCE_HANDLE_IDS],
    },
    targetHandle: {
      type: "string",
      enum: [...TARGET_HANDLE_IDS],
    },
    data: {
      type: "object",
      properties: {
        label: { type: "string", maxLength: 100 },
      },
      additionalProperties: false,
    },
  },
  required: ["id", "type", "source", "target"],
  additionalProperties: false,
};

const designActionSchema = jsonSchema<DesignActionOutput>(
  {
    type: "object",
    properties: {
      actions: {
        type: "array",
        items: {
          oneOf: [
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["add_node"] },
              node: canvasNodeSchema,
            },
            required: ["type", "node"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["move_node"] },
              nodeId: { type: "string", minLength: 1 },
              position: {
                type: "object",
                properties: {
                  x: { type: "number" },
                  y: { type: "number" },
                },
                required: ["x", "y"],
                additionalProperties: false,
              },
            },
            required: ["type", "nodeId", "position"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["resize_node"] },
              nodeId: { type: "string", minLength: 1 },
              width: { type: "number", minimum: 80, maximum: 500 },
              height: { type: "number", minimum: 60, maximum: 500 },
            },
            required: ["type", "nodeId", "width", "height"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["update_node_data"] },
              nodeId: { type: "string", minLength: 1 },
              data: createNodeDataUpdateSchema(),
            },
            required: ["type", "nodeId", "data"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["delete_node"] },
              nodeId: { type: "string", minLength: 1 },
            },
            required: ["type", "nodeId"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["add_edge"] },
              edge: canvasEdgeSchema,
            },
            required: ["type", "edge"],
            additionalProperties: false,
          },
          {
            type: "object",
            properties: {
              type: { type: "string", enum: ["delete_edge"] },
              edgeId: { type: "string", minLength: 1 },
            },
            required: ["type", "edgeId"],
            additionalProperties: false,
          },
          ] satisfies JSONSchema7[],
        },
      },
    },
    required: ["actions"],
    additionalProperties: false,
  } satisfies JSONSchema7,
  {
    validate: (value) => {
      try {
        return {
          success: true,
          value: { actions: parseDesignActionOutput(value) },
        };
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error
              ? error
              : new Error("Design agent output validation failed"),
        };
      }
    },
  },
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCanvasStorage(roomId: string): Promise<CanvasState> {
  return liveblocks.getStorageDocument(roomId, "json").then((storage) => {
    const storageRecord = storage as unknown as Record<string, unknown>;
    if (!isRecord(storageRecord)) return { nodes: [], edges: [] };
    const flow = storageRecord.flow;
    if (!isRecord(flow)) return { nodes: [], edges: [] };

    const nodeRecords = flow.nodes;
    const edgeRecords = flow.edges;
    if (!isRecord(nodeRecords) || !isRecord(edgeRecords)) {
      return { nodes: [], edges: [] };
    }

    return {
      nodes: Object.values(nodeRecords).map((node) =>
        parseCanvasNode(node),
      ),
      edges: Object.values(edgeRecords).map((edge) =>
        parseCanvasEdge(edge),
      ),
    };
  });
}

async function interpretPrompt(
  prompt: string,
  canvas: CanvasState,
): Promise<DesignActionOutput> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new AbortTaskRunError("OPENROUTER_API_KEY is not set");
  }

  const openrouter = createOpenAI({
    apiKey,
    baseURL: OPENROUTER_BASE_URL,
    name: "openrouter",
  });
  const model = openrouter.chat(
    process.env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL,
  );
  let validationFeedback = "";

  for (
    let attempt = 1;
    attempt <= MAX_SCHEMA_VALIDATION_ATTEMPTS;
    attempt++
  ) {
    try {
      const result = await generateObject({
        model,
        schema: designActionSchema,
        temperature: 0.2,
        providerOptions: {
          openai: {
            strictJsonSchema: false,
          },
        },
        system:
          `Interpret the user's architecture request and return a JSON action list for the current canvas. Use only supported node shapes and exact node color pairs: ${NODE_COLORS.map((pair) => `${pair.fill}/${pair.text}`).join(", ")}. Keep nodes at least 40px apart, use finite positions, and preserve the current canvas unless the request asks to change it. Use add_node, move_node, resize_node, update_node_data, delete_node, add_edge, and delete_edge. Add edges only between existing nodes. Give every added node and edge a new id that is not already on the current canvas. Prefer right-source to left-target handles. Never include prose.`,
        prompt: `User prompt:\n${prompt}\n\nCurrent canvas:\n${JSON.stringify(canvas)}${validationFeedback}`,
      });

      const nodes = new Map(
        canvas.nodes.map((node) => [node.id, node]),
      );
      const edges = new Map(
        canvas.edges.map((edge) => [edge.id, edge]),
      );
      const actions = resolveDesignActionIds(
        nodes,
        edges,
        result.object.actions,
      );
      try {
        applyDesignActions(nodes, edges, actions, {
          enforceSpacing: false,
        });
      } catch (error) {
        throw new DesignActionValidationError(
          error instanceof Error
            ? error.message
            : "Design action validation failed",
        );
      }

      return { actions };
    } catch (error) {
      if (
        !NoObjectGeneratedError.isInstance(error) &&
        !(error instanceof DesignActionValidationError)
      ) {
        throw error;
      }

      const cause =
        error instanceof DesignActionValidationError
          ? error.message
          : error.cause instanceof Error
          ? error.cause.message
          : "The previous response did not match the required schema.";
      logger.warn("Design agent structured output validation failed", {
        attempt,
        cause,
      });

      if (attempt === MAX_SCHEMA_VALIDATION_ATTEMPTS) {
        throw error;
      }

      validationFeedback = `\n\nPrevious response validation error:\n${cause}\nCorrect the response and return only valid JSON.`;
    }
  }

  throw new Error("Design agent structured output retry loop exhausted");
}

function toLiveNode(node: CanvasNode): LiveObject<JsonObject> {
  return LiveObject.from(node as unknown as JsonObject, {
    position: "atomic",
    data: "atomic",
    sourcePosition: "atomic",
    targetPosition: "atomic",
  }) as LiveObject<JsonObject>;
}

function toLiveEdge(edge: CanvasEdge): LiveObject<JsonObject> {
  return LiveObject.from(edge as unknown as JsonObject, {
    data: "atomic",
  }) as LiveObject<JsonObject>;
}

function syncLiveNodes(
  liveNodes: LiveMap<string, LiveObject<JsonObject>>,
  nodes: Map<string, CanvasNode>,
) {
  for (const key of liveNodes.keys()) {
    if (!nodes.has(key)) liveNodes.delete(key);
  }
  for (const node of nodes.values()) {
    liveNodes.set(node.id, toLiveNode(node));
  }
}

function syncLiveEdges(
  liveEdges: LiveMap<string, LiveObject<JsonObject>>,
  edges: Map<string, CanvasEdge>,
) {
  for (const key of liveEdges.keys()) {
    if (!edges.has(key)) liveEdges.delete(key);
  }
  for (const edge of edges.values()) {
    liveEdges.set(edge.id, toLiveEdge(edge));
  }
}

/** Applies the actions to the room and returns how many changed the diagram. */
async function applyActionsToStorage(
  roomId: string,
  actions: DesignActionOutput["actions"],
): Promise<number> {
  let changeCount = 0;
  await liveblocks.mutateStorage(roomId, ({ root }) => {
    const looseRoot = root as unknown as LooseStorageRoot;
    let flow = looseRoot.get("flow") as LooseFlow | undefined;
    if (!flow) {
      const nodes = new LiveMap<string, LiveObject<JsonObject>>();
      const edges = new LiveMap<string, LiveObject<JsonObject>>();
      flow = new LiveObject({ nodes, edges }) as unknown as LooseFlow;
      looseRoot.set("flow", flow);
    }

    let liveNodes = flow.get("nodes") as
      | LiveMap<string, LiveObject<JsonObject>>
      | undefined;
    let liveEdges = flow.get("edges") as
      | LiveMap<string, LiveObject<JsonObject>>
      | undefined;
    if (!liveNodes) {
      liveNodes = new LiveMap<string, LiveObject<JsonObject>>();
      flow.set("nodes", liveNodes);
    }
    if (!liveEdges) {
      liveEdges = new LiveMap<string, LiveObject<JsonObject>>();
      flow.set("edges", liveEdges);
    }

    const nodes = new Map<string, CanvasNode>();
    const edges = new Map<string, CanvasEdge>();
    liveNodes.forEach((node, id) => {
      nodes.set(id, parseCanvasNode(node.toJSON()));
    });
    liveEdges.forEach((edge, id) => {
      edges.set(id, parseCanvasEdge(edge.toJSON()));
    });

    // The canvas may have changed while the model was running, so ids are
    // checked again against the live storage.
    changeCount = applyDesignActions(
      nodes,
      edges,
      resolveDesignActionIds(nodes, edges, actions),
      { enforceSpacing: false },
    );
    // Nothing changed (for example, the prompt was a question), so the
    // canvas is left exactly as it was instead of being laid out again.
    if (changeCount === 0) return;

    layoutCanvasGraph(nodes, edges);
    syncLiveNodes(liveNodes, nodes);
    syncLiveEdges(liveEdges, edges);
  });
  return changeCount;
}

async function publishStatus(
  roomId: string,
  status: DesignStatus,
  message: string,
) {
  await liveblocks.mutateStorage(roomId, ({ root }) => {
    const looseRoot = root as unknown as LooseStorageRoot;
    const existing = looseRoot.get("statusFeed") as StatusFeed | undefined;
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.set("status", status);
      existing.set("message", message);
      existing.set("updatedAt", updatedAt);
      return;
    }

    looseRoot.set(
      "statusFeed",
      new LiveObject({ status, message, updatedAt }),
    );
  });
}

async function tryPublishStatus(
  roomId: string,
  status: DesignStatus,
  message: string,
) {
  try {
    await publishStatus(roomId, status, message);
  } catch (error) {
    logger.warn("Failed to publish design agent status", {
      roomId,
      status,
      error,
    });
  }
}

async function updateAiPresence(
  roomId: string,
  cursor: AiPresenceCursor | null,
  thinking: boolean,
  ttl: number,
) {
  await liveblocks.setPresence(roomId, {
    userId: AI_AGENT_ID,
    data: {
      cursor: cursor ? { x: cursor.x, y: cursor.y } : null,
      thinking,
    },
    userInfo: {
      name: AI_AGENT_NAME,
      avatar: "",
      color: AI_AGENT_COLOR,
    },
    ttl,
  });
}

async function tryUpdateAiPresence(
  roomId: string,
  cursor: AiPresenceCursor | null,
  thinking: boolean,
  ttl: number,
) {
  try {
    await updateAiPresence(roomId, cursor, thinking, ttl);
  } catch (error) {
    logger.warn("Failed to update design agent presence", {
      roomId,
      thinking,
      error,
    });
  }
}

export const designAgent = task({
  id: "design-agent",
  maxDuration: 900,
  retry: {
    maxAttempts: 3,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 30000,
    factor: 2,
    randomize: true,
  },
  // A cancelled run is stopped before its catch/finally blocks run, so the
  // shared status and the AI presence would otherwise stay "working".
  onCancel: async ({ payload }) => {
    const roomId = payload.roomId.trim();
    if (!roomId) return;

    await tryPublishStatus(roomId, "error", "Design agent cancelled");
    await tryUpdateAiPresence(roomId, null, false, 2);
  },
  run: async (payload: DesignAgentPayload) => {
    const roomId = payload.roomId.trim();
    const prompt = payload.prompt.trim();
    if (!roomId || !prompt) {
      throw new AbortTaskRunError("roomId and prompt are required");
    }

    try {
      metadata
        .set("status", "start")
        .set("roomId", roomId)
        .set("prompt", prompt);
      await tryUpdateAiPresence(roomId, { x: 0, y: 0 }, true, 3599);
      await tryPublishStatus(roomId, "start", "Design agent started");

      metadata.set("status", "processing");
      const canvas = await readCanvasStorage(roomId);
      await tryUpdateAiPresence(
        roomId,
        getCanvasCursor(canvas.nodes),
        true,
        3599,
      );
      await tryPublishStatus(roomId, "processing", "Interpreting prompt");

      const design = await interpretPrompt(prompt, canvas);
      await tryPublishStatus(
        roomId,
        "processing",
        "Applying design actions",
      );
      const actionCount = await applyActionsToStorage(
        roomId,
        design.actions,
      );

      metadata
        .del("error")
        .set("status", "complete")
        .set("actionCount", actionCount);
      await tryPublishStatus(
        roomId,
        "complete",
        actionCount === 0 ? "No changes needed" : "Design complete",
      );
      logger.info("Design agent complete", {
        roomId,
        actionCount,
        proposedActionCount: design.actions.length,
      });
      return { roomId, actionCount };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Design agent failed";
      metadata.set("status", "error").set("error", message);
      await tryPublishStatus(
        roomId,
        "error",
        `Design agent failed: ${message}`,
      );
      logger.error("Design agent failed", { roomId, error });
      throw error instanceof Error ? error : new Error(message);
    } finally {
      await tryUpdateAiPresence(roomId, null, false, 2);
    }
  },
});
