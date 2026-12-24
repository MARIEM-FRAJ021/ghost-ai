"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Bot,
  LoaderCircle,
  RotateCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  useCreateFeed,
  useCreateFeedMessage,
  useFeedMessages,
  useFeeds,
  useMutation,
  useSelf,
  useStatus,
  useStorage,
  useUpdateMyPresence,
} from "@liveblocks/react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";

import { SpecList } from "@/components/editor/spec-list";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { designAgent } from "@/src/trigger/design-agent";
import {
  parseAiChatFeedPayload,
  parseAiStatusFeedPayload,
  type AiChatFeedPayload,
} from "@/types/tasks";

interface AiSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  projectId?: string;
}

type FeedsResult = ReturnType<typeof useFeeds>;
type FeedMessagesResult = ReturnType<typeof useFeedMessages>;

type ChatLoadState = "connecting" | "loading" | "ready" | "error";

const starterPrompts = [
  "Design an e-commerce backend",
  "Create a chat app architecture",
  "Build a CI/CD pipeline",
] as const;

const AI_STATUS_FEED_ID = "ai-status-feed";
const AI_CHAT_FEED_ID = "ai-chat";

const FEEDS_LIMIT = 100;
const CHAT_MESSAGES_LIMIT = 100;
const STATUS_MESSAGES_LIMIT = 1;
// Liveblocks injects its "Powered by" badge fixed 12px from the bottom-right
// corner (38px tall). The sidebar keeps that strip free of controls so the
// badge never covers the send button or the spec list.
const BADGE_SAFE_PADDING = "pb-16";
// Delays before each automatic retry of a failed feed load. Once they are
// used up, the sidebar shows an error with a manual retry button.
const AUTO_RETRY_DELAYS_MS = [1_000, 2_000, 4_000, 8_000] as const;
const MAX_LOAD_ATTEMPTS = 20;

interface ChatMessage extends AiChatFeedPayload {
  id: string;
  createdAt: number;
}

interface DesignRunState {
  runId: string;
  publicToken: string;
}

interface DesignRunResponse {
  runId: string;
  publicToken?: string;
}

interface RunTokenResponse {
  token: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDesignRunResponse(value: unknown): DesignRunResponse | null {
  if (!isRecord(value)) return null;

  const runId = value.runId;
  const publicToken = value.publicToken;
  if (typeof runId !== "string" || !runId.trim()) return null;
  if (
    publicToken !== undefined &&
    (typeof publicToken !== "string" || !publicToken.trim())
  ) {
    return null;
  }

  return {
    runId: runId.trim(),
    ...(typeof publicToken === "string"
      ? { publicToken: publicToken.trim() }
      : {}),
  };
}

function parseRunTokenResponse(value: unknown): RunTokenResponse | null {
  if (!isRecord(value)) return null;

  const token = value.token;
  return typeof token === "string" && token.trim()
    ? { token: token.trim() }
    : null;
}

// The parts of a finished run the outcome is built from, shared by the
// realtime run and the polled `/runs/[runId]` response.
interface FinishedDesignRun {
  status: string;
  isSuccess: boolean;
  output?: { actionCount?: unknown } | null;
  error?: { message?: string } | null;
}

// Statuses of a run that has not started executing yet. A run stays in
// PENDING_VERSION when no worker version is deployed for its environment.
const WAITING_RUN_STATUSES = new Set(["PENDING_VERSION", "QUEUED", "DELAYED"]);

// How often the run status route is checked while a design run is active, as
// a fallback for a realtime update that never arrives.
const DESIGN_RUN_POLL_INTERVAL_MS = 5000;

function getDesignRunOutcome(run: FinishedDesignRun): {
  succeeded: boolean;
  message: string;
} {
  if (run.isSuccess) {
    const actionCount = run.output?.actionCount;
    if (typeof actionCount !== "number") {
      return { succeeded: true, message: "Design complete." };
    }
    return {
      succeeded: true,
      message:
        actionCount === 0
          ? "No canvas changes were needed for this prompt."
          : `Design complete: ${actionCount} ${
              actionCount === 1 ? "change" : "changes"
            } applied.`,
    };
  }
  if (run.status === "CANCELED") {
    return { succeeded: false, message: "Design generation was cancelled." };
  }

  const errorMessage = run.error?.message?.trim();
  return {
    succeeded: false,
    message: errorMessage
      ? `Design generation failed: ${errorMessage}`
      : "Design generation failed.",
  };
}

function formatChatTimestamp(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// The feed queries live in render-less "reporter" components so they can be
// mounted only once the room is ready, while AiSidebarContent stays mounted at
// the same position in the tree (keeping the draft and any active design run).

interface FeedsReporterProps {
  limit: number;
  onResult: (result: FeedsResult) => void;
}

function FeedsReporter({ limit, onResult }: FeedsReporterProps) {
  const result = useFeeds({ limit });

  useEffect(() => {
    onResult(result);
  }, [onResult, result]);

  return null;
}

interface FeedMessagesReporterProps {
  feedId: string;
  limit: number;
  onResult: (result: FeedMessagesResult) => void;
}

function FeedMessagesReporter({
  feedId,
  limit,
  onResult,
}: FeedMessagesReporterProps) {
  const result = useFeedMessages(feedId, { limit });

  useEffect(() => {
    onResult(result);
  }, [onResult, result]);

  return null;
}

const REQUIRED_FEEDS = [
  { feedId: AI_STATUS_FEED_ID, name: "AI status" },
  { feedId: AI_CHAT_FEED_ID, name: "AI chat" },
] as const;

export function AiSidebar({ isOpen, onClose, projectId }: AiSidebarProps) {
  const connectionStatus = useStatus();
  const createFeed = useCreateFeed();
  const [hasConnected, setHasConnected] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [feedsResult, setFeedsResult] = useState<FeedsResult>();
  const [chatResult, setChatResult] = useState<FeedMessagesResult>();
  const [statusResult, setStatusResult] = useState<FeedMessagesResult>();
  const [feedCreationError, setFeedCreationError] = useState(false);
  const creatingFeedsRef = useRef(new Set<string>());

  const isConnected = connectionStatus === "connected";
  // Feed requests travel over the room's WebSocket and time out after 5s, so
  // sending them while the room is still authenticating and connecting (as
  // happens right after a refresh) makes them fail. Wait for the first
  // connection before querying.
  if (isConnected && !hasConnected) {
    setHasConnected(true);
  }

  const feeds =
    feedsResult && "feeds" in feedsResult ? feedsResult.feeds : undefined;
  const feedsError =
    feedsResult && "error" in feedsResult ? feedsResult.error : undefined;
  const chatMessagesError =
    chatResult && "error" in chatResult ? chatResult.error : undefined;
  const statusMessagesError =
    statusResult && "error" in statusResult ? statusResult.error : undefined;
  const aiStatusFeedExists =
    feeds?.some((feed) => feed.feedId === AI_STATUS_FEED_ID) ?? false;
  const aiChatFeedExists =
    feeds?.some((feed) => feed.feedId === AI_CHAT_FEED_ID) ?? false;

  const hasLoadError = Boolean(
    feedsError || chatMessagesError || statusMessagesError || feedCreationError,
  );
  const canRetryLoad = loadAttempt + 1 < MAX_LOAD_ATTEMPTS;
  const autoRetryDelay: number | undefined = AUTO_RETRY_DELAYS_MS[loadAttempt];

  // Liveblocks caches feed queries by their options and never retries a failed
  // first load, so remounting the hooks alone would return the same error.
  // Each attempt therefore queries with a slightly different `limit`, which
  // gives it a fresh query key.
  const retryLoad = useCallback(() => {
    if (!canRetryLoad) return;
    setLoadAttempt((attempt) => attempt + 1);
    setFeedsResult(undefined);
    setChatResult(undefined);
    setStatusResult(undefined);
    setFeedCreationError(false);
  }, [canRetryLoad]);

  useEffect(() => {
    if (!hasLoadError || !isConnected || autoRetryDelay === undefined) return;

    const timer = window.setTimeout(retryLoad, autoRetryDelay);
    return () => window.clearTimeout(timer);
  }, [autoRetryDelay, hasLoadError, isConnected, retryLoad]);

  useEffect(() => {
    if (feedsError) console.error("Failed to load AI feeds", feedsError);
  }, [feedsError]);

  useEffect(() => {
    if (chatMessagesError) {
      console.error("Failed to load AI chat feed", chatMessagesError);
    }
  }, [chatMessagesError]);

  useEffect(() => {
    if (statusMessagesError) {
      console.error("Failed to load AI status feed", statusMessagesError);
    }
  }, [statusMessagesError]);

  useEffect(() => {
    // Feed mutations go over the room's WebSocket and time out after 5s, so
    // sending one while the room is reconnecting fails ("Feed mutation
    // timeout"). This effect runs again once the room is connected.
    if (!feeds || !isConnected) return;

    for (const { feedId, name } of REQUIRED_FEEDS) {
      if (
        feeds.some((feed) => feed.feedId === feedId) ||
        creatingFeedsRef.current.has(feedId)
      ) {
        continue;
      }

      creatingFeedsRef.current.add(feedId);
      void createFeed(feedId, { metadata: { name } })
        .catch((error) => {
          // Setting the error re-queries the feeds after a short delay and
          // creates any that are still missing, so a slow connection only
          // delays this. A warning, not an error: in development Next.js
          // shows every console.error as an error overlay.
          setFeedCreationError(true);
          console.warn(`Could not create the ${name} feed yet; retrying.`, error);
        })
        .finally(() => {
          creatingFeedsRef.current.delete(feedId);
        });
    }
  }, [createFeed, feeds, isConnected]);

  let chatLoadState: ChatLoadState;
  if (!hasConnected) {
    chatLoadState = "connecting";
  } else if (feedsError || chatMessagesError || feedCreationError) {
    chatLoadState = autoRetryDelay === undefined ? "error" : "loading";
  } else if (chatResult && "messages" in chatResult) {
    chatLoadState = "ready";
  } else {
    chatLoadState = "loading";
  }

  return (
    <>
      {hasConnected ? (
        <FeedsReporter
          key="feeds"
          limit={FEEDS_LIMIT - loadAttempt}
          onResult={setFeedsResult}
        />
      ) : null}
      {aiChatFeedExists ? (
        <FeedMessagesReporter
          key="chat-messages"
          feedId={AI_CHAT_FEED_ID}
          limit={CHAT_MESSAGES_LIMIT - loadAttempt}
          onResult={setChatResult}
        />
      ) : null}
      {aiStatusFeedExists ? (
        <FeedMessagesReporter
          key="status-messages"
          feedId={AI_STATUS_FEED_ID}
          limit={STATUS_MESSAGES_LIMIT + loadAttempt}
          onResult={setStatusResult}
        />
      ) : null}
      <AiSidebarContent
        key="content"
        isOpen={isOpen}
        onClose={onClose}
        projectId={projectId}
        aiStatusFeedExists={aiStatusFeedExists}
        chatLoadState={chatLoadState}
        canRetryChatLoad={canRetryLoad}
        onRetryChatLoad={retryLoad}
        feedMessagesResult={statusResult}
        chatFeedMessagesResult={chatResult}
      />
    </>
  );
}

interface AiSidebarContentProps extends AiSidebarProps {
  aiStatusFeedExists: boolean;
  chatLoadState: ChatLoadState;
  canRetryChatLoad: boolean;
  onRetryChatLoad: () => void;
  feedMessagesResult?: FeedMessagesResult;
  chatFeedMessagesResult?: FeedMessagesResult;
}

function AiSidebarContent({
  isOpen,
  onClose,
  projectId,
  aiStatusFeedExists,
  chatLoadState,
  canRetryChatLoad,
  onRetryChatLoad,
  feedMessagesResult,
  chatFeedMessagesResult,
}: AiSidebarContentProps) {
  const [draft, setDraft] = useState("");
  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);
  const [isSendingChatMessage, setIsSendingChatMessage] = useState(false);
  const [isStartingDesignRun, setIsStartingDesignRun] = useState(false);
  const [designRun, setDesignRun] = useState<DesignRunState | null>(null);
  const [chatSendError, setChatSendError] = useState<string | null>(null);
  const [specError, setSpecError] = useState<string | null>(null);
  const [specsRefreshKey, setSpecsRefreshKey] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const createFeedMessage = useCreateFeedMessage();
  const self = useSelf();
  const updateMyPresence = useUpdateMyPresence();

  const feedMessages =
    feedMessagesResult && "messages" in feedMessagesResult
      ? feedMessagesResult.messages
      : undefined;
  const chatFeedMessages =
    chatFeedMessagesResult && "messages" in chatFeedMessagesResult
      ? chatFeedMessagesResult.messages
      : undefined;
  const isChatReady = chatLoadState === "ready";
  const isDesignRunActive = isStartingDesignRun || designRun !== null;
  const isAiGenerating =
    isStartingDesignRun || designRun !== null || isGeneratingSpec;
  const isChatBusy = isSendingChatMessage || isAiGenerating;
  const chatError = chatSendError;

  const latestStatus = useMemo(() => {
    if (!feedMessages) return null;

    let latest = feedMessages[0];
    for (const message of feedMessages) {
      if (!latest || message.createdAt > latest.createdAt) {
        latest = message;
      }
    }

    return latest ? parseAiStatusFeedPayload(latest.data) : null;
  }, [feedMessages]);

  const latestStatusText = latestStatus?.text?.trim() || null;
  // The design agent reports its progress in the room's shared storage, not
  // in the status feed used by spec generation.
  const designStatusText = useStorage((root) => {
    const statusFeed = root.statusFeed;
    if (!statusFeed) return null;
    return statusFeed.status === "start" || statusFeed.status === "processing"
      ? statusFeed.message.trim() || null
      : null;
  });

  const publishChatMessage = useCallback(
    async (role: AiChatFeedPayload["role"], content: string) => {
      await createFeedMessage(AI_CHAT_FEED_ID, {
        sender:
          role === "user" ? self?.info.name ?? "Anonymous" : "Ghost AI",
        role,
        content,
        timestamp: new Date().toISOString(),
      });
    },
    [createFeedMessage, self?.info.name],
  );

  // The task's own status updates never reach this state if the run is
  // cancelled before it executes or crashes, so the client marks the shared
  // status as finished when it is still showing an in-progress state.
  const settleStaleAiStatus = useMutation(
    ({ storage }, message: string) => {
      const statusFeed = storage.get("statusFeed");
      if (!statusFeed) return;
      const status = statusFeed.get("status");
      if (status !== "start" && status !== "processing") return;
      statusFeed.update({
        status: "error",
        message,
        updatedAt: new Date().toISOString(),
      });
    },
    [],
  );

  // Ids of the runs whose end has already been handled, so a run's result is
  // published once even if both the run update and a stream error arrive.
  const settledRunIdsRef = useRef(new Set<string>());

  const finishDesignRun = useCallback(
    (runId: string, outcome: { succeeded: boolean; message: string }) => {
      if (settledRunIdsRef.current.has(runId)) return;
      settledRunIdsRef.current.add(runId);

      setDesignRun((current) => (current?.runId === runId ? null : current));
      if (!outcome.succeeded) {
        try {
          settleStaleAiStatus(outcome.message);
        } catch (error) {
          console.error("Failed to reset AI status", error);
        }
      }

      void publishChatMessage("assistant", outcome.message).catch(
        (publishError) => {
          setChatSendError("Failed to publish the design result. Try again.");
          console.error(
            "Failed to publish design result to AI chat",
            publishError,
          );
        },
      );
    },
    [publishChatMessage, settleStaleAiStatus],
  );

  // `useRealtimeRun`'s own `onComplete` fires at most once per mounted hook,
  // so it never fires for a second run started from the same sidebar. Keying
  // the hook state by run id and watching the run status here works for
  // every run.
  const { run: realtimeRun, error: realtimeRunError } = useRealtimeRun<
    typeof designAgent
  >(designRun?.runId, {
    id: designRun ? `design-run-${designRun.runId}` : undefined,
    accessToken: designRun?.publicToken,
    enabled: designRun !== null,
    skipColumns: ["payload"],
  });

  useEffect(() => {
    if (!designRun || !realtimeRun || realtimeRun.id !== designRun.runId) {
      return;
    }
    if (!realtimeRun.isCompleted) return;

    finishDesignRun(designRun.runId, getDesignRunOutcome(realtimeRun));
  }, [designRun, finishDesignRun, realtimeRun]);

  // The realtime stream can miss a run's end (seen with a run cancelled
  // before it started), which left the sidebar on "AI is working..." for
  // good. Checking the run status route as well settles the run either way;
  // `finishDesignRun` ignores whichever of the two reports it second.
  const [polledDesignRun, setPolledDesignRun] = useState<{
    runId: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    if (!designRun || !projectId) return;
    const { runId } = designRun;
    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(
          `/api/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(runId)}`,
        );
        if (!response.ok || cancelled) return;
        const run = (await response.json()) as Partial<FinishedDesignRun> & {
          isCompleted?: boolean;
        };
        if (cancelled || typeof run.status !== "string") return;

        setPolledDesignRun({ runId, status: run.status });
        if (!run.isCompleted) return;
        finishDesignRun(
          runId,
          getDesignRunOutcome({
            status: run.status,
            isSuccess: run.isSuccess === true,
            output: run.output,
            error: run.error,
          }),
        );
      } catch {
        // A failed check is retried on the next tick.
      }
    }, DESIGN_RUN_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [designRun, finishDesignRun, projectId]);

  const designRunStatus =
    designRun && realtimeRun?.id === designRun.runId
      ? realtimeRun.status
      : designRun && polledDesignRun?.runId === designRun.runId
        ? polledDesignRun.status
        : null;
  const designRunWaitingText =
    designRunStatus && WAITING_RUN_STATUSES.has(designRunStatus)
      ? "Waiting for the AI service to start the run..."
      : null;

  const chatMessages = useMemo<ChatMessage[]>(() => {
    if (!chatFeedMessages) return [];

    return chatFeedMessages
      .flatMap((message) => {
        const payload = parseAiChatFeedPayload(message.data);
        return payload
          ? [{ id: message.id, createdAt: message.createdAt, ...payload }]
          : [];
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [chatFeedMessages]);

  useEffect(() => {
    if (!isOpen) return;

    const frame = window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    updateMyPresence({ thinking: isAiGenerating });
  }, [isAiGenerating, updateMyPresence]);

  useEffect(() => {
    if (!designRun || !realtimeRunError) return;

    finishDesignRun(designRun.runId, {
      succeeded: false,
      message: `Design generation failed: ${realtimeRunError.message}`,
    });
  }, [designRun, finishDesignRun, realtimeRunError]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "72px";
    textarea.style.height = `${Math.min(
      Math.max(textarea.scrollHeight, 72),
      160,
    )}px`;
  }, [draft]);

  useEffect(() => {
    if (!isOpen) return;

    const viewport = chatEndRef.current?.closest(
      '[data-slot="scroll-area-viewport"]',
    );
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [chatMessages, isOpen]);

  async function publishAiStatus(text: string) {
    if (!aiStatusFeedExists) return;

    try {
      await createFeedMessage(AI_STATUS_FEED_ID, { text });
    } catch (error) {
      // Only the shared status line is lost; the spec run itself goes on.
      console.warn("Failed to publish AI status", error);
    }
  }

  async function startDesignRun(content: string) {
    if (!projectId) {
      try {
        await publishChatMessage(
          "assistant",
          "Design generation failed: project is unavailable.",
        );
      } catch (error) {
        setChatSendError("Failed to publish the design error. Try again.");
        console.error("Failed to publish design error to AI chat", error);
      }
      return;
    }

    setIsStartingDesignRun(true);
    try {
      const response = await fetch("/api/ai/design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: content,
          roomId: projectId,
          projectId,
        }),
      });
      if (!response.ok) {
        throw new Error(`Design request failed (${response.status})`);
      }

      const designResponse = parseDesignRunResponse(
        (await response.json()) as unknown,
      );
      if (!designResponse) {
        throw new Error("Design request returned an invalid response");
      }

      let publicToken = designResponse.publicToken;
      if (!publicToken) {
        const tokenResponse = await fetch("/api/ai/design/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId: designResponse.runId }),
        });
        if (!tokenResponse.ok) {
          throw new Error(
            `Unable to authorize design run (${tokenResponse.status})`,
          );
        }

        const tokenData = parseRunTokenResponse(
          (await tokenResponse.json()) as unknown,
        );
        if (!tokenData) {
          throw new Error("Design token response was invalid");
        }
        publicToken = tokenData.token;
      }

      setDesignRun({
        runId: designResponse.runId,
        publicToken,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Design generation failed";
      try {
        await publishChatMessage(
          "assistant",
          `Design generation failed: ${message}`,
        );
      } catch (publishError) {
        setChatSendError("Failed to publish the design error. Try again.");
        console.error("Failed to publish design error to AI chat", publishError);
      }
    } finally {
      setIsStartingDesignRun(false);
    }
  }

  async function submitMessage() {
    const content = draft.trim();
    if (
      !content ||
      !isChatReady ||
      isChatBusy
    ) {
      return;
    }

    setChatSendError(null);
    setIsSendingChatMessage(true);
    try {
      await publishChatMessage("user", content);
      setDraft("");
      void startDesignRun(content);
    } catch (error) {
      setChatSendError("Failed to send message. Try again.");
      console.error("Failed to send AI chat message", error);
    } finally {
      setIsSendingChatMessage(false);
    }
  }

  function generateSpec() {
    if (!projectId || isGeneratingSpec) return;
    setIsGeneratingSpec(true);
    setSpecError(null);
    void publishAiStatus("Generating technical specification...");
    void (async () => {
      let failed = false;
      try {
        const response = await fetch(
          `/api/projects/${encodeURIComponent(projectId)}/generate-spec`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
        );
        if (!response.ok) throw new Error(`Spec generation failed (${response.status})`);
        const { runId } = await response.json() as { runId: string };

        // Without this, a run that never finished within the polling window
        // fell out of the loop and was reported as "complete".
        // Free models can take several minutes, so poll for as long as the
        // task may run (generate-spec maxDuration is 900s), slowing down after
        // the first minute.
        let completed = false;
        const pollUntil = Date.now() + 15 * 60 * 1000;
        for (let attempt = 0; Date.now() < pollUntil; attempt += 1) {
          await new Promise((resolve) =>
            window.setTimeout(resolve, attempt < 30 ? 2000 : 5000),
          );
          const runResponse = await fetch(
            `/api/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(runId)}`,
          );
          if (!runResponse.ok) continue;
          const run = await runResponse.json() as {
            isCompleted: boolean;
            isSuccess: boolean;
            output?: unknown;
            error?: unknown;
          };
          if (!run.isCompleted) continue;
          if (!run.isSuccess || !run.output) {
            throw new Error("Spec generation completed with an error");
          }
          setSpecsRefreshKey((key) => key + 1);
          completed = true;
          break;
        }
        if (!completed) {
          throw new Error(
            "Spec generation is taking longer than expected. It may still finish: check the Specs tab again in a moment.",
          );
        }
      } catch (error) {
        failed = true;
        setSpecError(
          error instanceof Error
            ? error.message
            : "Spec generation failed",
        );
      } finally {
        setIsGeneratingSpec(false);
        void publishAiStatus(
          failed
            ? "Technical specification generation failed."
            : "Technical specification generation complete.",
        );
      }
    })();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  }

  function applyStarterPrompt(prompt: string) {
    setDraft(prompt);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  return (
    <aside
      id="ai-sidebar"
      aria-label="AI assistant"
      aria-hidden={!isOpen}
      inert={isOpen ? undefined : true}
      className={cn(
        "absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-surface-border-subtle bg-surface/95 shadow-2xl backdrop-blur-md transition-transform duration-200 ease-out md:w-80 md:max-w-none lg:w-96",
        isOpen ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-surface-border-subtle px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent-ai/30 bg-accent-ai/15 text-accent-ai-text">
            <Bot className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <h2 className="truncate text-sm font-semibold text-copy-primary">
              AI Workspace
            </h2>
            <p className="text-xs text-copy-muted">
              Collaborate with ghost AI
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close AI sidebar"
          onClick={onClose}
          className="h-8 w-8 shrink-0 text-copy-muted hover:text-copy-primary"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <Tabs defaultValue="architect" className="min-h-0 flex-1 gap-0">
        <div className="shrink-0 px-4 pt-3">
          <TabsList
            className="h-8 w-fit gap-0.5 rounded-full bg-subtle p-1"
          >
            <TabsTrigger
              value="architect"
              className="h-6 rounded-full px-3 text-xs text-copy-muted data-[state=active]:bg-accent-ai data-[state=active]:text-copy-primary dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent-ai dark:data-[state=active]:text-copy-primary"
            >
              AI Architect
            </TabsTrigger>
            <TabsTrigger
              value="specs"
              className="h-6 rounded-full px-3 text-xs text-copy-muted data-[state=active]:bg-accent-ai data-[state=active]:text-copy-primary dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-accent-ai dark:data-[state=active]:text-copy-primary"
            >
              Specs
            </TabsTrigger>
          </TabsList>
        </div>

        {isGeneratingSpec && (
          <div
            role="status"
            aria-live="polite"
            className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-state-success/30 bg-base px-3 py-2 text-xs text-state-success"
          >
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            <span className="truncate">
              {latestStatusText ?? "AI is working..."}
            </span>
          </div>
        )}

        <TabsContent
          value="architect"
          className="min-h-0 flex-1 data-[state=active]:flex data-[state=active]:flex-col"
        >
          {/* Radix wraps the content in a `display: table` box that grows to
              fit the widest message, which pushed right-aligned bubbles past
              the sidebar edge. Keeping it a block holds it to the sidebar's
              width so long messages wrap. */}
          <ScrollArea className="min-h-0 flex-1 px-4 py-4 [&_[data-slot=scroll-area-viewport]>div]:block!">
            {chatLoadState === "connecting" || chatLoadState === "loading" ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-full flex-col items-center justify-center gap-2 px-2 pb-4 text-center text-xs text-copy-muted"
              >
                <LoaderCircle className="h-5 w-5 animate-spin text-accent-ai-text" />
                <span>
                  {chatLoadState === "connecting"
                    ? "Connecting to the room..."
                    : "Loading chat..."}
                </span>
              </div>
            ) : chatLoadState === "error" ? (
              <div
                role="alert"
                className="flex min-h-full flex-col items-center justify-center gap-3 px-2 pb-4 text-center"
              >
                <p className="text-sm text-state-error">
                  Unable to load chat messages.
                </p>
                {canRetryChatLoad ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRetryChatLoad}
                    className="h-8 rounded-full bg-subtle px-3 text-xs text-accent-ai-text hover:bg-elevated"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                ) : (
                  <p className="text-xs text-copy-muted">
                    Refresh the page to try again.
                  </p>
                )}
              </div>
            ) : chatMessages.length === 0 ? (
              <div className="flex min-h-full flex-col items-center justify-center px-2 pb-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent-ai/30 bg-accent-ai/15 text-accent-ai-text">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-copy-primary">
                  Architect your next system
                </h3>
                <p className="mt-1 max-w-64 text-xs leading-relaxed text-copy-muted">
                  Describe what you want to build and shape the architecture with ghost AI.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => applyStarterPrompt(prompt)}
                      className="rounded-full bg-subtle px-3 py-1.5 text-xs text-accent-ai-text transition-colors hover:bg-elevated"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-full flex-col gap-3">
                {chatMessages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "flex w-full",
                      message.role === "user"
                        ? "justify-end"
                        : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                        message.role === "user"
                          ? "border-2 border-state-success/50 bg-state-success text-base"
                          : "border border-surface-border bg-elevated text-copy-primary",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] leading-none">
                        <span className="font-semibold text-copy-secondary">
                          {message.sender}
                        </span>
                        <time
                          dateTime={message.timestamp}
                          className="shrink-0 text-copy-muted"
                        >
                          {formatChatTimestamp(message.timestamp)}
                        </time>
                      </div>
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </ScrollArea>

          <div
            className={cn(
              "shrink-0 border-t border-surface-border-subtle px-4 pt-4",
              BADGE_SAFE_PADDING,
            )}
          >
            {isDesignRunActive && (
              <div
                role="status"
                aria-live="polite"
                className="mb-3 flex items-center gap-2 rounded-xl border border-state-success/30 bg-base px-3 py-2 text-xs text-state-success"
              >
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                <span className="truncate">
                  {(designRun ? designStatusText ?? designRunWaitingText : null) ??
                    "AI is working..."}
                </span>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-surface-border bg-elevated p-2">
              <Textarea
                ref={textareaRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe changes to the diagram..."
                rows={1}
                disabled={isChatBusy}
                aria-busy={isChatBusy}
                className="min-h-[72px] max-h-[160px] resize-none border-0 bg-transparent px-2 py-2 text-sm leading-5 text-copy-primary placeholder:text-copy-muted focus-visible:ring-0"
              />
              <Button
                type="button"
                size="icon"
                aria-label={
                  isSendingChatMessage
                    ? "Sending message"
                    : isAiGenerating
                      ? "AI is working"
                      : "Send message"
                }
                aria-busy={isChatBusy}
                disabled={
                  !draft.trim() ||
                  !isChatReady ||
                  isChatBusy
                }
                onClick={submitMessage}
                className="mb-1 h-9 w-9 shrink-0 rounded-xl bg-state-success text-base hover:bg-state-success/90"
              >
                {isChatBusy ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
            {chatError ? (
              <p role="alert" className="mt-2 text-xs text-state-error">
                {chatError}
              </p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent
          value="specs"
          className="min-h-0 flex-1 data-[state=active]:block"
        >
          <div
            className={cn("flex h-full flex-col gap-4 px-4 pt-4", BADGE_SAFE_PADDING)}
          >
            <Button
              type="button"
              onClick={generateSpec}
              disabled={!projectId || isGeneratingSpec}
              className="h-9 w-full rounded-xl bg-accent-ai text-copy-primary hover:bg-accent-ai/90"
            >
              <Sparkles className="h-4 w-4" />
              {isGeneratingSpec ? "Generating..." : "Generate Spec"}
            </Button>

            {specError ? (
              <p role="alert" className="text-sm text-state-error">
                {specError}
              </p>
            ) : null}

            {projectId ? (
              <SpecList projectId={projectId} refreshKey={specsRefreshKey} />
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
