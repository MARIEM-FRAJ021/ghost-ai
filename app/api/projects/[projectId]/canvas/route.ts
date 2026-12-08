import { get, put } from "@vercel/blob";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse, readJsonBody } from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

export async function PUT(request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) {
    return errorResponse("Forbidden", 403);
  }

  const body = await readJsonBody(request);
  if (
    !body ||
    !Array.isArray(body.nodes) ||
    !Array.isArray(body.edges)
  ) {
    return errorResponse("Canvas JSON must contain nodes and edges arrays", 400);
  }

  try {
    const blob = await put(`canvas/${projectId}.json`, JSON.stringify({
      nodes: body.nodes,
      edges: body.edges,
    }), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });

    try {
      await prisma.project.update({
        where: { id: projectId },
        data: { canvasJsonPath: blob.url },
      });
    } catch (error) {
      console.error("Failed to persist canvas blob URL", {
        projectId,
        blobUrl: blob.url,
        error,
      });
      return errorResponse("Failed to save canvas", 500);
    }

    return NextResponse.json({ url: blob.url });
  } catch (error) {
    console.error("Failed to upload canvas blob", {
      projectId,
      error,
    });
    return errorResponse("Failed to save canvas", 500);
  }
}

export async function GET(_request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) {
    return errorResponse("Forbidden", 403);
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { canvasJsonPath: true },
  });
  if (!project?.canvasJsonPath) {
    return NextResponse.json({ nodes: [], edges: [] });
  }

  try {
    const blob = await get(project.canvasJsonPath, {
      access: "private",
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200) {
      return errorResponse("Saved canvas could not be loaded", 502);
    }

    const canvas: unknown = await new Response(blob.stream).json();
    if (
      typeof canvas !== "object" ||
      canvas === null ||
      !Array.isArray((canvas as { nodes?: unknown }).nodes) ||
      !Array.isArray((canvas as { edges?: unknown }).edges)
    ) {
      return errorResponse("Saved canvas JSON is invalid", 502);
    }

    const { nodes, edges } = canvas as {
      nodes: unknown[];
      edges: unknown[];
    };
  return NextResponse.json({ nodes, edges });
  } catch {
    return errorResponse("Saved canvas could not be loaded", 502);
  }
}
