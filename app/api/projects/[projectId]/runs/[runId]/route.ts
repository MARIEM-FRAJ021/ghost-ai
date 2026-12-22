import { runs } from "@trigger.dev/sdk";
import { NextResponse } from "next/server";

interface RunPayload {
  projectId?: string;
}
import { prisma } from "@/lib/prisma";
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
    // The routes that start design and spec runs record which project each
    // run belongs to. Design runs carry no `projectId` in their payload (only
    // `roomId`), so the payload check alone rejected every design run. The
    // payload check stays for runs started by the older generate-design
    // route, which records no TaskRun.
    const [run, record] = await Promise.all([
      runs.retrieve(runId),
      prisma.taskRun.findUnique({ where: { runId }, select: { projectId: true } }),
    ]);
    const payload = run.payload as RunPayload | undefined;

    if (record?.projectId !== projectId && payload?.projectId !== projectId) {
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
