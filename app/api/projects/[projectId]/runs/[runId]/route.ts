import { runs } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

interface RunPayload {
  projectId?: string;
}
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse } from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string; runId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const { projectId, runId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  try {
    const run = await runs.retrieve(runId);
    const payload = run.payload as RunPayload | undefined;

    if (payload?.projectId !== projectId) {
      return errorResponse("Run not found", 404);
    }

    return NextResponse.json({
      id: run.id,
      status: run.status,
      isCompleted: run.isCompleted,
      isSuccess: run.isSuccess,
      output: run.output,
      error: run.error,
    });
  } catch (error) {
    console.error("Failed to retrieve Trigger.dev run", { projectId, runId, error });
    return errorResponse("Run not found", 404);
  }
}
