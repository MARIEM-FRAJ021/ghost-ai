import { randomUUID } from "node:crypto";

import { createOpenAI } from "@ai-sdk/openai";
import { put } from "@vercel/blob";
import { generateText } from "ai";
import {
  AbortTaskRunError,
  logger,
  metadata,
  schemaTask,
} from "@trigger.dev/sdk";

import { prisma } from "@/lib/prisma";
import {
  generateSpecPayloadSchema,
  type GenerateSpecPayload,
  type SpecCanvasEdge,
  type SpecCanvasNode,
  type SpecChatMessage,
} from "@/types/tasks";

export type { GenerateSpecPayload } from "@/types/tasks";

type SpecStatus = "start" | "processing" | "complete" | "error";

// Same OpenAI-compatible provider setup as the design agent.
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";

const SYSTEM_PROMPT = `You are a senior software architect writing a technical specification.
Write the specification in GitHub-flavored Markdown only. Do not wrap it in code fences.
Base it strictly on the provided architecture canvas (components and connections) and the team's chat discussion.
Do not invent components that contradict the canvas; when something is unspecified, state reasonable assumptions explicitly.
Use this structure:
# <System name> Technical Specification
## Overview
## Goals and Non-Goals
## Architecture Components (one subsection per component: responsibility, interfaces, data owned)
## Data and Request Flows
## Data Model
## APIs and Interfaces
## Security and Access Control
## Scalability, Reliability and Observability
## Assumptions and Open Questions
## Implementation Plan`;

function nodeLabel(node: SpecCanvasNode) {
  return node.data?.label?.trim() || node.id;
}

function formatCanvas(nodes: SpecCanvasNode[], edges: SpecCanvasEdge[]) {
  const labels = new Map(nodes.map((node) => [node.id, nodeLabel(node)]));
  const nodeLines = nodes.map(
    (node) =>
      `- ${nodeLabel(node)} (id: ${node.id}, shape: ${node.data?.shape ?? "rectangle"})`,
  );
  const edgeLines = edges.map((edge) => {
    const source = labels.get(edge.source) ?? edge.source;
    const target = labels.get(edge.target) ?? edge.target;
    const label = edge.data?.label?.trim();
    return `- ${source} -> ${target}${label ? `: ${label}` : ""}`;
  });

  return [
    "Components:",
    nodeLines.length ? nodeLines.join("\n") : "- (none)",
    "",
    "Connections:",
    edgeLines.length ? edgeLines.join("\n") : "- (none)",
  ].join("\n");
}

function formatChat(chatHistory: SpecChatMessage[]) {
  if (chatHistory.length === 0) return "(no discussion)";
  return chatHistory
    .map((message) => {
      const speaker = message.sender?.trim() || message.role;
      return `[${message.role}] ${speaker}: ${message.content}`;
    })
    .join("\n");
}

function stripCodeFence(markdown: string) {
  const trimmed = markdown.trim();
  const fenced = /^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

async function generateSpecMarkdown(payload: GenerateSpecPayload) {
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

  const { text } = await generateText({
    model,
    system: SYSTEM_PROMPT,
    prompt: [
      "## Architecture canvas",
      formatCanvas(payload.nodes, payload.edges),
      "",
      "## Team chat discussion",
      formatChat(payload.chatHistory),
    ].join("\n"),
  });

  const markdown = stripCodeFence(text);
  if (!markdown) throw new Error("Model returned an empty specification");
  return markdown;
}

export interface GenerateSpecOutput {
  specId: string;
  projectId: string;
  markdown: string;
}

// Same metadata + blob pattern as canvas persistence: content goes to private
// Vercel Blob, Prisma only records the blob reference linked to the project.
async function persistSpec(projectId: string, markdown: string) {
  const specId = randomUUID();
  const blob = await put(`specs/${projectId}/${specId}.md`, markdown, {
    access: "private",
    addRandomSuffix: false,
    contentType: "text/markdown; charset=utf-8",
  });

  await prisma.projectSpec.create({
    data: { id: specId, projectId, filePath: blob.url },
  });

  return specId;
}

function setStatus(status: SpecStatus) {
  metadata.set("status", status).set("updatedAt", new Date().toISOString());
}

export const generateSpec = schemaTask({
  id: "generate-spec",
  schema: generateSpecPayloadSchema,
  maxDuration: 900,
  retry: {
    maxAttempts: 3,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 30000,
    factor: 2,
    randomize: true,
  },
  run: async (payload): Promise<GenerateSpecOutput> => {
    try {
      metadata.del("error");
      setStatus("start");
      metadata
        .set("projectId", payload.projectId)
        .set("roomId", payload.roomId)
        .set("nodeCount", payload.nodes.length)
        .set("edgeCount", payload.edges.length)
        .set("messageCount", payload.chatHistory.length);

      setStatus("processing");
      const markdown = await generateSpecMarkdown(payload);
      const specId = await persistSpec(payload.projectId, markdown);

      setStatus("complete");
      metadata.set("length", markdown.length).set("specId", specId);
      logger.info("Generated and saved specification", {
        projectId: payload.projectId,
        specId,
        length: markdown.length,
      });
      // The Blob URL is never returned; downloads go through the access-checked route.
      return { specId, projectId: payload.projectId, markdown };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Spec generation failed";
      setStatus("error");
      metadata.set("error", message);
      logger.error("Spec generation failed", {
        projectId: payload.projectId,
        error,
      });
      throw error instanceof Error ? error : new Error(message);
    }
  },
});
