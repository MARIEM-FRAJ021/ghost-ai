import { auth } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentIdentity } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";

export async function POST(request: Request) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const body = await readJsonBody(request);
  if (!body) return errorResponse("Invalid JSON body", 400);

  const { runId } = body;
  if (typeof runId !== "string" || !runId.trim()) {
    return errorResponse("runId is required", 400);
  }

  const taskRun = await prisma.taskRun.findUnique({
    where: { runId },
    select: { userId: true },
  });
  if (!taskRun) return errorResponse("Run not found", 404);
  if (taskRun.userId !== identity.userId) {
    return errorResponse("Forbidden", 403);
  }

  const token = await auth.createPublicToken({
    scopes: {
      read: {
        runs: [runId],
      },
    },
  });

  return NextResponse.json({ token });
}
