import { get } from "@vercel/blob";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import { errorResponse } from "@/lib/project-api";
import { specFileName } from "@/lib/specs";

interface RouteParams {
  params: Promise<{ projectId: string; specId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) return errorResponse("Unauthorized", 401);

  const { projectId, specId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) return errorResponse("Forbidden", 403);

  // The spec must belong to the project the user was authorized for.
  const spec = await prisma.projectSpec.findFirst({
    where: { id: specId, projectId: access.id },
    select: {
      filePath: true,
      createdAt: true,
      project: { select: { name: true } },
    },
  });
  if (!spec) return errorResponse("Spec not found", 404);

  try {
    const blob = await get(spec.filePath, {
      access: "private",
      useCache: false,
    });
    if (!blob) return errorResponse("Spec not found", 404);
    if (blob.statusCode !== 200) {
      return errorResponse("Spec could not be downloaded", 502);
    }

    const markdown = await new Response(blob.stream).text();
    return new NextResponse(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${specFileName(spec.project.name, spec.createdAt)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Failed to download spec blob", { projectId, specId, error });
    return errorResponse("Spec could not be downloaded", 502);
  }
}
