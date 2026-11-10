import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  errorResponse,
  getAuthUserId,
  parseProjectName,
  readJsonBody,
  requireProjectOwner,
} from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const userId = await getAuthUserId();
  if (!userId) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId } = await params;
  const owner = await requireProjectOwner(projectId, userId);
  if (!owner.ok) {
    return owner.response;
  }

  const body = await readJsonBody(request);
  if (!body) {
    return errorResponse("Invalid JSON body", 400);
  }

  const name = parseProjectName(body.name, true);
  if (!name.ok) {
    return errorResponse(name.error, 400);
  }

  // Scoping by ownerId keeps the mutation safe even if ownership changed after the check.
  const result = await prisma.project.updateMany({
    where: { id: projectId, ownerId: userId },
    data: { name: name.name },
  });
  if (result.count === 0) {
    return errorResponse("Project not found", 404);
  }

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  return NextResponse.json({ project });
}

export async function DELETE(_request: Request, { params }: RouteParams) {
  const userId = await getAuthUserId();
  if (!userId) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId } = await params;
  const owner = await requireProjectOwner(projectId, userId);
  if (!owner.ok) {
    return owner.response;
  }

  const result = await prisma.project.deleteMany({
    where: { id: projectId, ownerId: userId },
  });
  if (result.count === 0) {
    return errorResponse("Project not found", 404);
  }

  return NextResponse.json({ success: true });
}
