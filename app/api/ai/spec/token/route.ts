import { auth } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentIdentity } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";

const tokenRequestSchema = z.object({
  runId: z.string().trim().min(1),
});

export async function POST(request: Request) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const body = await readJsonBody(request);
  if (!body) return errorResponse("Invalid JSON body", 400);

  const parsed = tokenRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("runId is required", 400);
  const { runId } = parsed.data;

  const taskRun = await prisma.taskRun.findUnique({
    where: { runId },
    select: { userId: true },
  });
  // Same response for missing and foreign runs so run IDs cannot be probed.
  if (!taskRun || taskRun.userId !== identity.userId) {
    return errorResponse("Run not found", 404);
  }

  const token = await auth.createPublicToken({
    scopes: {
      read: {
        runs: [runId],
      },
    },
    expirationTime: "1h",
  });

  return NextResponse.json({ token });
}
