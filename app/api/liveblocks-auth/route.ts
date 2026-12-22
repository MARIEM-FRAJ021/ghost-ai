import { currentUser } from "@clerk/nextjs/server";
import { liveblocks } from "@/lib/liveblocks";
import { getProjectAccess, identityFromUser } from "@/lib/project-access";
import { getUserColor } from "@/lib/liveblocks";

// Every remote call here runs before the canvas can connect, so the route
// keeps them few and runs independent ones together.
export async function POST(request: Request) {
  // 1. Require Clerk authentication. The identity is derived from the same
  // user, which saves a second call to Clerk.
  const user = await currentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }
  const identity = identityFromUser(user);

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

  // 3. Ensure the room exists, is private and grants access only to this
  // member, in one call (it creates the room with these settings if needed).
  try {
    await liveblocks.upsertRoom(projectId, {
      update: {
        defaultAccesses: [],
        usersAccesses: { [user.id]: ["*:write"] },
      },
    });
  } catch (error) {
    console.error("[liveblocks-auth] Failed to ensure private room access:", error);
    return new Response("Internal Server Error: Failed to ensure room access", { status: 500 });
  }

  // 4. Re-check access (a concurrent removal may have happened after the
  // first check) while the session token is prepared. The token is returned
  // only if the re-check passes.
  const [currentAccess, session] = await Promise.all([
    getProjectAccess(projectId, identity),
    liveblocks
      .identifyUser(user.id, {
        userInfo: {
          name: user.fullName ?? user.firstName ?? "Anonymous",
          avatar: user.imageUrl ?? "",
          color: getUserColor(user.id),
        },
      })
      .then(
        (result) => ({ ok: true as const, result }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
  ]);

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

  if (!session.ok) {
    console.error("[liveblocks-auth] Failed to prepare/authorize session:", session.error);
    if (session.error instanceof Error) {
      console.error("[liveblocks-auth] Error details:", session.error.message, session.error.stack);
    }
    return new Response("Internal Server Error: Failed to authorize session", { status: 500 });
  }

  const { status, body: sessionBody } = session.result;
  console.log("[liveblocks-auth] Session authorized successfully:", projectId, status);
  return new Response(sessionBody, { status });
}
