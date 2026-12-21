import { tasks } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

import type { generateSpec } from "@/src/trigger/generate-spec";
import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";
import { specRequestSchema, type GenerateSpecPayload } from "@/types/tasks";

export async function POST(request: Request) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const body = await readJsonBody(request);
  if (!body) return errorResponse("Invalid JSON body", 400);

  const parsed = specRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { roomId, chatHistory, nodes, edges } = parsed.data;

  // The Liveblocks room ID is the project ID; any client-supplied projectId is ignored.
  const access = await getProjectAccess(roomId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  const payload: GenerateSpecPayload = {
    projectId: access.id,
    roomId,
    chatHistory,
    nodes,
    edges,
  };

  const handle = await tasks.trigger<typeof generateSpec>(
    "generate-spec",
    payload,
  );

  await prisma.taskRun.create({
    data: {
      runId: handle.id,
      projectId: access.id,
      userId: identity.userId,
    },
  });

  return NextResponse.json({ runId: handle.id }, { status: 202 });
}
