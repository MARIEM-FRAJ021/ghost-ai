import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  errorResponse,
  getAuthUserId,
  requireProjectOwner,
} from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string; collaboratorId: string }>;
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const userId = await getAuthUserId();
  if (!userId) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId, collaboratorId } = await params;
  const owner = await requireProjectOwner(projectId, userId);
  if (!owner.ok) {
    return owner.response;
  }

  const result = await prisma.projectCollaborator.deleteMany({
    where: { id: collaboratorId, projectId, project: { ownerId: userId } },
  });
  if (result.count === 0) {
    return errorResponse("Collaborator not found", 404);
  }

  return NextResponse.json({ success: true });
}
