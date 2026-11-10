import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const DEFAULT_PROJECT_NAME = "Untitled Project";
export const MAX_PROJECT_NAME_LENGTH = 100;

export function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function getAuthUserId() {
  const { userId } = await auth();
  return userId;
}

export async function readJsonBody(
  request: Request,
  allowEmpty = false,
): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (allowEmpty && !text.trim()) {
      return {};
    }
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export type NameResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

export function parseProjectName(value: unknown, required: boolean): NameResult {
  if (value === undefined || value === null) {
    return required
      ? { ok: false, error: "name is required" }
      : { ok: true, name: DEFAULT_PROJECT_NAME };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "name must be a string" };
  }
  const name = value.trim();
  if (!name) {
    return required
      ? { ok: false, error: "name must not be empty" }
      : { ok: true, name: DEFAULT_PROJECT_NAME };
  }
  if (name.length > MAX_PROJECT_NAME_LENGTH) {
    return {
      ok: false,
      error: `name must be at most ${MAX_PROJECT_NAME_LENGTH} characters`,
    };
  }
  return { ok: true, name };
}

export type OwnedProjectResult =
  | { ok: true }
  | { ok: false; response: NextResponse };

export async function requireProjectOwner(
  projectId: string,
  userId: string,
): Promise<OwnedProjectResult> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });

  if (!project) {
    return { ok: false, response: errorResponse("Project not found", 404) };
  }
  if (project.ownerId !== userId) {
    return { ok: false, response: errorResponse("Forbidden", 403) };
  }
  return { ok: true };
}
