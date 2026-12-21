import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse } from "@/lib/project-api";
import { specFileName, type ProjectSpecSummary } from "@/lib/specs";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

// Metadata only: spec content is read through the download route, and the
// Blob URL stored in `filePath` is never returned to the client.
export async function GET(_request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  const specs = await prisma.projectSpec.findMany({
    where: { projectId: access.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      project: { select: { name: true } },
    },
  });

  const result: ProjectSpecSummary[] = specs.map((spec) => ({
    id: spec.id,
    filename: specFileName(spec.project.name, spec.createdAt),
    createdAt: spec.createdAt.toISOString(),
  }));

  return NextResponse.json(
    { specs: result },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
