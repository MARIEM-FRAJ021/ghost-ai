import { NextResponse } from "next/server";

import { getAuthUserId, readJsonBody, requireProjectOwner, searchClerkUsers } from "@/lib/project-api";
import { prisma } from "@/lib/prisma";

interface RouteParams {
  params: Promise<{ projectId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { projectId } = await params;
  const owner = await requireProjectOwner(projectId, userId);
  if (!owner.ok) {
    return owner.response;
  }

  const body = await readJsonBody(request);
  if (!body || typeof body.query !== "string") {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const query = body.query.trim();
  if (query.length < 2) {
    return NextResponse.json({ users: [] });
  }

  // Get project owner's email to exclude from search
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });

  const clerk = await import("@clerk/nextjs/server").then(m => m.clerkClient());
  const ownerUser = await clerk.users.getUser(project!.ownerId);
  const ownerEmail = ownerUser.emailAddresses.find(
    (e) => e.verification?.status === "verified"
  )?.emailAddress.toLowerCase();

  const users = await searchClerkUsers(query, ownerEmail ? [ownerEmail] : []);

  return NextResponse.json({ users });
}