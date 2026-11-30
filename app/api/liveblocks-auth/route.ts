import { currentUser } from "@clerk/nextjs/server";
import { liveblocks } from "@/lib/liveblocks";
import { getProjectAccess, getCurrentIdentity } from "@/lib/project-access";
import { getUserColor } from "@/lib/liveblocks";

export async function POST(request: Request) {
  // 1. Require Clerk authentication
  const user = await currentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const identity = await getCurrentIdentity();
  if (!identity) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Parse request body to get the room ID (Liveblocks client sends "room")
  let body: { room?: string };
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }
  const { room } = body;

  if (!room || typeof room !== "string") {
    return new Response("Missing room", { status: 400 });
  }

  const projectId = room;

  // 2. Verify project access using existing access helper
  const access = await getProjectAccess(projectId, identity);
  if (!access) {
    return new Response("Forbidden", { status: 403 });
  }

  // 3. Ensure the room is private and grant access only to this member
  try {
    await liveblocks.getOrCreateRoom(projectId, {
      defaultAccesses: [],
    });
    await liveblocks.updateRoom(projectId, {
      defaultAccesses: [],
      usersAccesses: { [user.id]: ["*:write"] },
    });
  } catch (error) {
    console.error("[liveblocks-auth] Failed to ensure private room access:", error);
    return new Response("Internal Server Error: Failed to ensure room access", { status: 500 });
  }

  // A concurrent removal may have happened after the initial access check.
  const currentAccess = await getProjectAccess(projectId, identity);
  if (!currentAccess) {
    try {
      await liveblocks.updateRoom(projectId, {
        usersAccesses: { [user.id]: null },
      });
    } catch (error) {
      console.error("[liveblocks-auth] Failed to clean up stale room access:", error);
      return new Response("Internal Server Error: Failed to clean up room access", { status: 500 });
    }
    return new Response("Forbidden", { status: 403 });
  }

  // 4. Return a session token with user metadata using identifyUser (ID token auth)
  try {
    const { status, body: sessionBody } = await liveblocks.identifyUser(user.id, {
      userInfo: {
        name: user.fullName ?? user.firstName ?? "Anonymous",
        avatar: user.imageUrl ?? "",
        color: getUserColor(user.id),
      },
    });
    console.log("[liveblocks-auth] Session authorized successfully:", projectId, status);

    return new Response(sessionBody, { status });
  } catch (sessionError) {
    console.error("[liveblocks-auth] Failed to prepare/authorize session:", sessionError);
    // Check if it's a specific Liveblocks error
    if (sessionError instanceof Error) {
      console.error("[liveblocks-auth] Error details:", sessionError.message, sessionError.stack);
    }
    return new Response("Internal Server Error: Failed to authorize session", { status: 500 });
  }
}