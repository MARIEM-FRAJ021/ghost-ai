import { Liveblocks, CreateRoomOptions } from "@liveblocks/node";

const globalForLiveblocks = globalThis as unknown as {
  liveblocksClient: Liveblocks | undefined;
};

// Fixed palette of cursor colors for consistent user identification
const CURSOR_COLORS = [
  "#FF6B6B", // Red
  "#4ECDC4", // Teal
  "#FFD93D", // Yellow
  "#6BCB77", // Green
  "#4D96FF", // Blue
  "#FF6B9D", // Pink
  "#A8E6CF", // Mint
  "#FFB347", // Orange
  "#C7CEEA", // Lavender
  "#FF8B94", // Coral
];

/**
 * Deterministically maps a user ID to a consistent color from the fixed palette.
 * Uses a simple hash function to ensure the same user always gets the same color.
 */
export function getUserColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash) + userId.charCodeAt(i);
    hash |= 0; // Convert to 32-bit integer
  }
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length];
}

function createLiveblocksClient(): Liveblocks {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  if (!secret) {
    throw new Error("LIVEBLOCKS_SECRET_KEY is not set");
  }
  return new Liveblocks({ secret });
}

export function getLiveblocksClient(): Liveblocks {
  if (!globalForLiveblocks.liveblocksClient) {
    globalForLiveblocks.liveblocksClient = createLiveblocksClient();
  }
  return globalForLiveblocks.liveblocksClient;
}

// Lazy getter - only initializes when actually accessed
export const liveblocks = {
  getRoom: (roomId: string) => getLiveblocksClient().getRoom(roomId),
  createRoom: (roomId: string, options: CreateRoomOptions) => getLiveblocksClient().createRoom(roomId, options),
  getOrCreateRoom: (roomId: string, options: CreateRoomOptions) => getLiveblocksClient().getOrCreateRoom(roomId, options),
  updateRoom: (
    roomId: string,
    options: Parameters<Liveblocks["updateRoom"]>[1],
  ) => getLiveblocksClient().updateRoom(roomId, options),
  upsertRoom: (
    roomId: string,
    options: Parameters<Liveblocks["upsertRoom"]>[1],
  ) => getLiveblocksClient().upsertRoom(roomId, options),
  broadcastEvent: (
    roomId: string,
    event: { type: "ACCESS_REVOKED"; userId: string },
  ) => getLiveblocksClient().broadcastEvent(roomId, event),
  setPresence: (
    roomId: string,
    params: Parameters<Liveblocks["setPresence"]>[1],
  ) => getLiveblocksClient().setPresence(roomId, params),
  identifyUser: (userId: string, options: { userInfo: { name: string; avatar: string; color: string }; groupIds?: string[]; organizationId?: string }) => getLiveblocksClient().identifyUser({ userId, groupIds: options.groupIds ?? [], organizationId: options.organizationId }, { userInfo: options.userInfo }),
  getStorageDocument: (
    roomId: string,
    format: "plain-lson" | "json",
  ) => format === "json"
    ? getLiveblocksClient().getStorageDocument(roomId, "json")
    : getLiveblocksClient().getStorageDocument(roomId, "plain-lson"),
  mutateStorage: (
    roomId: string,
    callback: Parameters<Liveblocks["mutateStorage"]>[1],
  ) => getLiveblocksClient().mutateStorage(roomId, callback),
};