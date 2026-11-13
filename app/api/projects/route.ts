import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  errorResponse,
  getAuthUserId,
  parseProjectId,
  parseProjectName,
  readJsonBody,
} from "@/lib/project-api";

export async function GET() {
  const userId = await getAuthUserId();
  if (!userId) {
    return errorResponse("Unauthorized", 401);
  }

  const projects = await prisma.project.findMany({
    where: { ownerId: userId },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const userId = await getAuthUserId();
  if (!userId) {
    return errorResponse("Unauthorized", 401);
  }

  // An empty body is allowed: the name then defaults to "Untitled Project".
  const body = await readJsonBody(request, true);
  if (!body) {
    return errorResponse("Invalid JSON body", 400);
  }

  const name = parseProjectName(body.name, false);
  if (!name.ok) {
    return errorResponse(name.error, 400);
  }

  const id = parseProjectId(body.id);
  if (!id.ok) {
    return errorResponse(id.error, 400);
  }

  let project;
  try {
    project = await prisma.project.create({
      data: { id: id.id, ownerId: userId, name: name.name },
    });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "P2002") {
      return errorResponse("A project with this id already exists", 409);
    }
    throw error;
  }

  return NextResponse.json({ project }, { status: 201 });
}
