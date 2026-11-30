import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clerkClient } from "@clerk/nextjs/server";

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

const MAX_PROJECT_ID_LENGTH = 128;
const PROJECT_ID_PATTERN = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;

export type IdResult =
  | { ok: true; id: string | undefined }
  | { ok: false; error: string };

// A client-supplied ID doubles as the Liveblocks room ID; omitted means the schema's cuid().
export function parseProjectId(value: unknown): IdResult {
  if (value === undefined || value === null) {
    return { ok: true, id: undefined };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "id must be a string" };
  }
  if (value.length > MAX_PROJECT_ID_LENGTH || !PROJECT_ID_PATTERN.test(value)) {
    return {
      ok: false,
      error: `id must be a hyphen-separated slug of at most ${MAX_PROJECT_ID_LENGTH} characters`,
    };
  }
  return { ok: true, id: value };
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

export async function findClerkUserByEmail(
  email: string,
): Promise<{ id: string; emailAddresses: Array<{ emailAddress: string; verification?: { status: string } }> } | null> {
  try {
    const clerk = await clerkClient();
    const users = await clerk.users.getUserList({ emailAddress: [email.toLowerCase()], limit: 1 });
    if (users.data.length === 0) return null;

    const user = users.data[0];
    const verifiedEmail = user.emailAddresses.find(
      (e) => e.verification?.status === "verified" && e.emailAddress.toLowerCase() === email.toLowerCase()
    );
    if (!verifiedEmail) return null;

    return {
      id: user.id,
      emailAddresses: user.emailAddresses.map(e => ({
        emailAddress: e.emailAddress,
        verification: e.verification ?? undefined,
      })),
    };
  } catch {
    return null;
  }
}

export async function searchClerkUsers(
  query: string,
  excludeEmails: string[] = [],
): Promise<Array<{ id: string; name: string | null; email: string; imageUrl: string }>> {
  try {
    const clerk = await clerkClient();
    const lowerQuery = query.toLowerCase();
    const excludeSet = new Set(excludeEmails.map(e => e.toLowerCase()));

    const users = await clerk.users.getUserList({
      query: lowerQuery,
      limit: 10
    });

    return users.data
      .filter(user => {
        const verifiedEmail = user.emailAddresses.find(
          e => e.verification?.status === "verified"
        );
        return verifiedEmail && !excludeSet.has(verifiedEmail.emailAddress.toLowerCase());
      })
      .map(user => {
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || null;
        const verifiedEmail = user.emailAddresses.find(e => e.verification?.status === "verified");
        return {
          id: user.id,
          name,
          email: verifiedEmail!.emailAddress.toLowerCase(),
          imageUrl: user.imageUrl,
        };
      });
  } catch {
    return [];
  }
}
