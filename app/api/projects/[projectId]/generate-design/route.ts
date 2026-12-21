import { tasks } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

import type { GenerateDesignPayload, generateDesign } from "@/src/trigger/generate-design";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  const body = await readJsonBody(request);
  if (!body || typeof body.prompt !== "string" || !body.prompt.trim()) {
    return errorResponse("Prompt is required", 400);
  }

  const payload: GenerateDesignPayload = {
    projectId,
    prompt: body.prompt.trim(),
  };

  if (typeof body.projectName === "string") {
    payload.projectName = body.projectName;
  }
  if (body.currentCanvas && typeof body.currentCanvas === "object") {
    const canvas = body.currentCanvas as { nodes?: unknown[]; edges?: unknown[] };
    if (Array.isArray(canvas.nodes) && Array.isArray(canvas.edges)) {
      payload.currentCanvas = canvas as unknown as GenerateDesignPayload["currentCanvas"];
    }
  }

  const handle = await tasks.trigger<typeof generateDesign>(
    "generate-design",
    payload,
  );

  return NextResponse.json({ runId: handle.id }, { status: 202 });
}
