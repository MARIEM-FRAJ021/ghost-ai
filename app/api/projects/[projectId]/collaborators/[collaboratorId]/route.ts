import { clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { liveblocks } from "@/lib/liveblocks";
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

  const collaborator = await prisma.projectCollaborator.findFirst({
    where: { id: collaboratorId, projectId },
    select: { email: true },
  });
  if (!collaborator) {
    return errorResponse("Collaborator not found", 404);
  }

  const clerk = await clerkClient();
  const users = await clerk.users.getUserList({
    emailAddress: [collaborator.email],
    limit: 1,
  });
  const removedUser = users.data.find((user) =>
    user.emailAddresses.some(
      (email) =>
        email.verification?.status === "verified" &&
        email.emailAddress.toLowerCase() === collaborator.email.toLowerCase(),
    ),
  );
  if (!removedUser) {
    return errorResponse("Unable to resolve the collaborator account for revocation", 409);
  }

  try {
    await liveblocks.getOrCreateRoom(projectId, { defaultAccesses: [] });
    await liveblocks.updateRoom(projectId, {
      defaultAccesses: [],
      usersAccesses: { [removedUser.id]: null },
    });
  } catch (error) {
    console.error("[collaborators] Failed to revoke Liveblocks room access:", error);
    return errorResponse("Unable to revoke Liveblocks room access", 502);
  }

  const result = await prisma.projectCollaborator.deleteMany({
    where: { id: collaboratorId, projectId, project: { ownerId: userId } },
  });
  if (result.count === 0) {
    return errorResponse("Collaborator not found", 404);
  }

  try {
    await liveblocks.updateRoom(projectId, {
      defaultAccesses: [],
      usersAccesses: { [removedUser.id]: null },
    });
  } catch (error) {
    console.error("[collaborators] Failed to confirm Liveblocks access revocation:", error);
    return errorResponse(
      "Collaborator was removed, but Liveblocks room access could not be confirmed as revoked",
      502,
    );
  }

  try {
    await liveblocks.broadcastEvent(projectId, {
      type: "ACCESS_REVOKED",
      userId: removedUser.id,
    });
  } catch (error) {
    console.error("[collaborators] Failed to disconnect removed Liveblocks user:", error);
    return errorResponse(
      "Collaborator was removed, but their active Liveblocks session could not be disconnected",
      502,
    );
  }

  return NextResponse.json({ success: true });
}
