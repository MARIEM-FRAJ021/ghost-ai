import { logger, tasks } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

import type { generateSpec } from "@/src/trigger/generate-spec";
import { liveblocks } from "@/lib/liveblocks";
import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";
import {
  specCanvasEdgeSchema,
  specCanvasNodeSchema,
  type GenerateSpecPayload,
} from "@/types/tasks";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

// Legacy entry point: reads the canvas from the Liveblocks room server-side.
// New clients should use POST /api/ai/spec.
async function readRoomCanvas(roomId: string) {
  try {
    const storage = (await liveblocks.getStorageDocument(roomId, "json")) as {
      flow?: { nodes?: Record<string, unknown>; edges?: Record<string, unknown> };
    };
    const nodes = specCanvasNodeSchema.array().safeParse(
      Object.values(storage.flow?.nodes ?? {}),
    );
    const edges = specCanvasEdgeSchema.array().safeParse(
      Object.values(storage.flow?.edges ?? {}),
    );
    return {
      nodes: nodes.success ? nodes.data : [],
      edges: edges.success ? edges.data : [],
    };
  } catch (error) {
    logger.warn("Failed to read Liveblocks canvas storage", { roomId, error });
    return { nodes: [], edges: [] };
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  const body = await readJsonBody(request, true);
  if (!body) return errorResponse("Invalid JSON body", 400);

  const canvas = await readRoomCanvas(access.id);
  const payload: GenerateSpecPayload = {
    projectId: access.id,
    roomId: access.id,
    chatHistory: [],
    nodes: canvas.nodes,
    edges: canvas.edges,
  };

  const handle = await tasks.trigger<typeof generateSpec>(
    "generate-spec",
    payload,
  );

  await prisma.taskRun.create({
    data: { runId: handle.id, projectId: access.id, userId: identity.userId },
  });

  return NextResponse.json({ runId: handle.id }, { status: 202 });
}
