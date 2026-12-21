import { tasks } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

import type { DesignAgentPayload, designAgent } from "@/src/trigger/design-agent";
import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";

export async function POST(request: Request) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const body = await readJsonBody(request);
  if (!body) return errorResponse("Invalid JSON body", 400);

  const { prompt, roomId, projectId } = body;
  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    typeof roomId !== "string" ||
    !roomId.trim() ||
    typeof projectId !== "string" ||
    !projectId.trim()
  ) {
    return errorResponse("Prompt, roomId, and projectId are required", 400);
  }

  if (roomId !== projectId) {
    return errorResponse("roomId must match projectId", 400);
  }

  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  const payload: DesignAgentPayload = {
    prompt: prompt.trim(),
    roomId,
  };

  const handle = await tasks.trigger<typeof designAgent>(
    "design-agent",
    payload,
  );

  await prisma.taskRun.create({
    data: {
      runId: handle.id,
      projectId,
      userId: identity.userId,
    },
  });

  return NextResponse.json({ runId: handle.id }, { status: 202 });
}
