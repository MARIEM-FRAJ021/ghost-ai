import { currentUser } from "@clerk/nextjs/server";
import { cache } from "react";

import { prisma } from "@/lib/prisma";

export interface CurrentIdentity {
  userId: string;
  primaryEmail: string | null;
  // Verified addresses only; these are the ones trusted for collaborator matching.
  verifiedEmails: string[];
}

type ClerkUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

// For callers that already fetched the Clerk user and need its profile too,
// so they do not fetch it a second time through getCurrentIdentity().
export function identityFromUser(user: ClerkUser): CurrentIdentity {
  return {
    userId: user.id,
    primaryEmail: user.primaryEmailAddress?.emailAddress ?? null,
    verifiedEmails: user.emailAddresses
      .filter((email) => email.verification?.status === "verified")
      .map((email) => email.emailAddress),
  };
}

// Cached per request: the editor layout and room page both need the identity,
// and currentUser() is a network call to Clerk's Backend API.
export const getCurrentIdentity = cache(async function getCurrentIdentity(): Promise<CurrentIdentity | null> {
  const user = await currentUser();
  return user ? identityFromUser(user) : null;
});

export interface ProjectAccess {
  id: string;
  name: string;
  role: "owner" | "collaborator";
}

// Returns null when the project does not exist or the user has no access,
// so callers cannot distinguish the two cases.
export async function getProjectAccess(
  projectId: string,
  identity: CurrentIdentity,
): Promise<ProjectAccess | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, ownerId: true },
  });

  if (!project) {
    return null;
  }

  if (project.ownerId === identity.userId) {
    return { id: project.id, name: project.name, role: "owner" };
  }

  if (identity.verifiedEmails.length === 0) {
    return null;
  }

  const collaborator = await prisma.projectCollaborator.findFirst({
    where: {
      projectId: project.id,
      email: { in: identity.verifiedEmails, mode: "insensitive" },
    },
    select: { id: true },
  });

  return collaborator
    ? { id: project.id, name: project.name, role: "collaborator" }
    : null;
}
