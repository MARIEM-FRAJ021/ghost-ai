// Define Liveblocks types for your application
// https://liveblocks.io/docs/api-reference/liveblocks-react#Typing-your-data
import { LiveMap, LiveObject } from "@liveblocks/client";
import type { LiveblocksEdge } from "@liveblocks/react-flow";
import type { CanvasEdge } from "@/types/canvas";

declare global {
  interface Liveblocks {
    // Each user's Presence, for useMyPresence, useOthers, etc.
    Presence: {
      // Real-time cursor coordinates
      cursor: { x: number; y: number } | null;
      // Whether the user is currently thinking/typing
      thinking: boolean;
    };

    // The Storage tree for the room, for useMutation, useStorage, etc.
    // Use LiveMap for conflict-free maps
    Storage: {
      flow: LiveObject<{
        nodes: LiveMap<string, LsonNode>;
        edges: LiveMap<string, LiveblocksEdge<CanvasEdge>>;
      }>;
      statusFeed?: LiveObject<AiStatusFeed>;
    };

    // Custom user info set when authenticating with a secret key
    UserMeta: {
      id: string;
      info: {
        // Display name of the user
        name: string;
        // Avatar URL of the user
        avatar: string;
        // Cursor color for the user's presence
        color: string;
      };
    };

    // Custom events, for useBroadcastEvent, useEventListener
    RoomEvent: {
      type: "ACCESS_REVOKED";
      userId: string;
    };

    // Custom metadata set on threads, for useThreads, useCreateThread, etc.
    ThreadMetadata: Record<string, never>;

    // Custom room info set with resolveRoomsInfo, for useRoomInfo
    RoomInfo: Record<string, never>;
  }

  interface AiStatusFeed extends Record<string, string> {
    status: "start" | "processing" | "complete" | "error";
    message: string;
    updatedAt: string;
  }
}

// LSON-compatible node data type for Liveblocks storage (must be JSON-serializable)
type LsonNode = {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: LsonNodeData;
};

type LsonNodeData = {
  label: string;
  color: string;
  textColor: string;
  shape: string;
  width?: number;
  height?: number;
};

export {};