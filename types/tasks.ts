import { z } from "zod";

export interface AiStatusFeedPayload {
  text?: string;
}

export function parseAiStatusFeedPayload(
  value: unknown,
): AiStatusFeedPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  if ("text" in record && typeof record.text !== "string") {
    return null;
  }

  return typeof record.text === "string" ? { text: record.text } : {};
}

export interface AiChatFeedPayload {
  sender: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export const aiChatFeedPayloadSchema = z.object({
  sender: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1),
  timestamp: z.string().datetime(),
});

export function parseAiChatFeedPayload(
  value: unknown,
): AiChatFeedPayload | null {
  const result = aiChatFeedPayloadSchema.safeParse(value);
  return result.success ? result.data : null;
}

const MAX_SPEC_CHAT_MESSAGES = 200;
const MAX_SPEC_CANVAS_ITEMS = 500;

export const specChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(10_000),
  sender: z.string().max(200).optional(),
  timestamp: z.string().optional(),
});

export const specCanvasNodeSchema = z.looseObject({
  id: z.string().min(1),
  type: z.string().optional(),
  data: z
    .looseObject({
      label: z.string().optional(),
      shape: z.string().optional(),
    })
    .optional(),
});

export const specCanvasEdgeSchema = z.looseObject({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  data: z.looseObject({ label: z.string().optional() }).optional(),
});

// Request body for POST /api/ai/spec. The project is derived server-side from roomId.
export const specRequestSchema = z.object({
  roomId: z.string().trim().min(1).max(256),
  chatHistory: z.array(specChatMessageSchema).max(MAX_SPEC_CHAT_MESSAGES),
  nodes: z.array(specCanvasNodeSchema).max(MAX_SPEC_CANVAS_ITEMS),
  edges: z.array(specCanvasEdgeSchema).max(MAX_SPEC_CANVAS_ITEMS),
});

// Payload for the generate-spec Trigger.dev task.
export const generateSpecPayloadSchema = specRequestSchema.extend({
  projectId: z.string().trim().min(1),
});

export type SpecChatMessage = z.infer<typeof specChatMessageSchema>;
export type SpecCanvasNode = z.infer<typeof specCanvasNodeSchema>;
export type SpecCanvasEdge = z.infer<typeof specCanvasEdgeSchema>;
export type SpecRequest = z.infer<typeof specRequestSchema>;
export type GenerateSpecPayload = z.infer<typeof generateSpecPayloadSchema>;
