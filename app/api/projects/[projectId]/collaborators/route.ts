import { clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import type { Collaborator } from "@/lib/collaborators";
import { prisma } from "@/lib/prisma";
import { getCurrentIdentity, getProjectAccess } from "@/lib/project-access";
import {
  errorResponse,
  getAuthUserId,
  readJsonBody,
  requireProjectOwner,
  findClerkUserByEmail,
} from "@/lib/project-api";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const identity = await getCurrentIdentity();
  if (!identity) {
    return errorResponse("Unauthorized", 401);
  }

  const { projectId } = await params;
  const access = await getProjectAccess(projectId, identity);
  if (!access) {
    return errorResponse("Project not found", 404);
  }

  const records = await prisma.projectCollaborator.findMany({
    where: { projectId },
    select: { id: true, email: true },
    orderBy: { createdAt: "asc" },
  });
  const profiles = new Map<string, { name: string | null; imageUrl: string }>();

  if (records.length > 0) {
      const clerk = await clerkClient();
      for (let start = 0; start < records.length; start += 100) {
        const emailAddress = records.slice(start, start + 100).map((record) => record.email);
        let offset = 0;
        let totalCount: number;
        do {
          const page = await clerk.users.getUserList({ emailAddress, limit: 100, offset });
          totalCount = page.totalCount;
          if (page.data.length === 0 && offset < totalCount) {
            throw new Error("Clerk returned an incomplete user list");
          }
          for (const user of page.data) {
            const name = [user.firstName, user.lastName].filter(Boolean).join(" ")
              || user.username
              || null;
            for (const email of user.emailAddresses) {
              if (email.verification?.status === "verified") {
                profiles.set(email.emailAddress.toLowerCase(), {
                  name,
                  imageUrl: user.imageUrl,
                });
              }
            }
          }
          offset += page.data.length;
        } while (offset < totalCount);
      }
  }

  const collaborators: Collaborator[] = records.map((record) => {
    const profile = profiles.get(record.email.toLowerCase());
    return {
      ...record,
      name: profile?.name ?? null,
      imageUrl: profile?.imageUrl ?? null,
    };
  });

  return NextResponse.json(
    { role: access.role, collaborators },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request, { params }: RouteParams) {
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
  if (typeof body.email !== "string") {
    return errorResponse("A valid email is required", 400);
  }
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("A valid email is required", 400);
  }

  // Verify the email exists in Clerk with a verified status
  const clerkUser = await findClerkUserByEmail(email);
  if (!clerkUser) {
    return errorResponse("User not found or email not verified", 404);
  }

  // Get project owner's email to prevent self-invite
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });

  const clerk = await clerkClient();
  const ownerUser = await clerk.users.getUser(project!.ownerId);
  const ownerEmail = ownerUser.emailAddresses.find(
    (e) => e.verification?.status === "verified"
  )?.emailAddress.toLowerCase();

  if (ownerEmail && email === ownerEmail) {
    return errorResponse("Cannot invite the project owner", 400);
  }

  const existing = await prisma.projectCollaborator.findFirst({
    where: { projectId, email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    return errorResponse("This email already has access", 409);
  }

  try {
    const collaborator = await prisma.projectCollaborator.create({
      data: { projectId, email },
      select: { id: true, email: true },
    });
    return NextResponse.json({ collaborator }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return errorResponse("This email already has access", 409);
    }
    throw error;
  }
}
