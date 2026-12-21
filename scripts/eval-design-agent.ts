/**
 * End-to-end evaluation of the design agent.
 *
 * For each case in `lib/design-agent-eval.ts` this creates a scratch
 * Liveblocks room seeded with the same baseline canvas, triggers the real
 * `design-agent` Trigger.dev task with the case's prompt, waits for the run,
 * reads the resulting canvas and runs the case's checks plus the general
 * integrity checks. Scratch rooms are deleted afterwards.
 *
 * Needs the Trigger.dev dev worker running (`npm run trigger:dev`) and
 * LIVEBLOCKS_SECRET_KEY / TRIGGER_SECRET_KEY in .env or .env.local. Each case
 * makes real model calls.
 *
 * Usage:
 *   npm run eval:design-agent
 *   npm run eval:design-agent -- --only add-cache,rename-node
 *   npm run eval:design-agent -- --repeat 3
 *   npm run eval:design-agent -- --keep-rooms
 */
import { LiveMap, LiveObject, type JsonObject } from "@liveblocks/node";
import { runs, tasks } from "@trigger.dev/sdk";

import {
  createBaselineCanvas,
  designAgentEvalCases,
  evaluateCase,
  type CaseOutcome,
  type EvalCanvas,
  type EvalCase,
} from "@/lib/design-agent-eval";
import { parseCanvasEdge, parseCanvasNode } from "@/lib/design-agent-actions";
import { getLiveblocksClient } from "@/lib/liveblocks";
import type { designAgent } from "@/src/trigger/design-agent";

const RUN_TIMEOUT_MS = 5 * 60_000;
const POLL_INTERVAL_MS = 2_000;

interface Options {
  only: string[] | null;
  repeat: number;
  keepRooms: boolean;
}

function parseOptions(argv: string[]): Options {
  const options: Options = { only: null, repeat: 1, keepRooms: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--only") {
      options.only = (argv[++i] ?? "").split(",").filter(Boolean);
    } else if (arg === "--repeat") {
      const repeat = Number(argv[++i]);
      if (!Number.isInteger(repeat) || repeat < 1) {
        throw new Error("--repeat needs a whole number of 1 or more");
      }
      options.repeat = repeat;
    } else if (arg === "--keep-rooms") {
      options.keepRooms = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

function requireEnv(name: string) {
  if (!process.env[name]) {
    throw new Error(`${name} is not set. Add it to .env or .env.local.`);
  }
}

async function seedRoom(roomId: string, canvas: EvalCanvas) {
  const client = getLiveblocksClient();
  await client.createRoom(roomId, { defaultAccesses: [] });
  await client.mutateStorage(roomId, ({ root }) => {
    const nodes = new LiveMap<string, LiveObject<JsonObject>>();
    const edges = new LiveMap<string, LiveObject<JsonObject>>();
    for (const node of canvas.nodes) {
      nodes.set(
        node.id,
        LiveObject.from(node as unknown as JsonObject, {
          position: "atomic",
          data: "atomic",
        }) as LiveObject<JsonObject>,
      );
    }
    for (const edge of canvas.edges) {
      edges.set(
        edge.id,
        LiveObject.from(edge as unknown as JsonObject, {
          data: "atomic",
        }) as LiveObject<JsonObject>,
      );
    }
    (root as unknown as { set: (key: string, value: unknown) => void }).set(
      "flow",
      new LiveObject({ nodes, edges }),
    );
  });
}

async function readCanvas(roomId: string): Promise<EvalCanvas> {
  const storage = (await getLiveblocksClient().getStorageDocument(
    roomId,
    "json",
  )) as unknown as {
    flow?: { nodes?: Record<string, unknown>; edges?: Record<string, unknown> };
  };
  return {
    nodes: Object.values(storage.flow?.nodes ?? {}).map((node) =>
      parseCanvasNode(node),
    ),
    edges: Object.values(storage.flow?.edges ?? {}).map((edge) =>
      parseCanvasEdge(edge),
    ),
  };
}

interface RunResult {
  status: string;
  actionCount: number | null;
  error: string | null;
}

async function runAgent(prompt: string, roomId: string): Promise<RunResult> {
  const handle = await tasks.trigger<typeof designAgent>("design-agent", {
    prompt,
    roomId,
  });

  const deadline = Date.now() + RUN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const run = await runs.retrieve<typeof designAgent>(handle.id);
    if (run.isCompleted) {
      return {
        status: run.status,
        actionCount: run.output?.actionCount ?? null,
        error: run.error?.message ?? null,
      };
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  await runs.cancel(handle.id).catch(() => undefined);
  return {
    status: "TIMED_OUT",
    actionCount: null,
    error: `No result after ${RUN_TIMEOUT_MS / 1000}s. Is the Trigger.dev dev worker running?`,
  };
}

interface AttemptReport {
  evalCase: EvalCase;
  attempt: number;
  run: RunResult;
  outcome: CaseOutcome | null;
  roomId: string;
}

async function runCase(
  evalCase: EvalCase,
  attempt: number,
  options: Options,
): Promise<AttemptReport> {
  const roomId = `design-agent-eval-${Date.now()}-${evalCase.id}-${attempt}`;
  const before = createBaselineCanvas();
  try {
    await seedRoom(roomId, before);
    const run = await runAgent(evalCase.prompt, roomId);
    if (run.status !== "COMPLETED") {
      return { evalCase, attempt, run, outcome: null, roomId };
    }
    const after = await readCanvas(roomId);
    return {
      evalCase,
      attempt,
      run,
      outcome: evaluateCase(evalCase, before, after, {
        actionCount: run.actionCount,
      }),
      roomId,
    };
  } finally {
    if (!options.keepRooms) {
      await getLiveblocksClient()
        .deleteRoom(roomId)
        .catch((error: unknown) => {
          console.warn(`  could not delete room ${roomId}:`, error);
        });
    }
  }
}

function printReport(report: AttemptReport, options: Options) {
  const { evalCase, run, outcome } = report;
  const passed = outcome?.passed ?? false;
  const label = passed
    ? evalCase.knownIssue
      ? "FIXED"
      : "PASS"
    : evalCase.knownIssue
      ? "KNOWN"
      : "FAIL";
  const attempt = options.repeat > 1 ? ` #${report.attempt}` : "";
  const changes =
    run.actionCount === null
      ? ""
      : ` (${run.actionCount} ${run.actionCount === 1 ? "change" : "changes"})`;

  console.log(`${label.padEnd(5)} ${evalCase.id}${attempt}${changes}`);
  if (!outcome) {
    console.log(`      run ${run.status}: ${run.error ?? "no error message"}`);
  } else {
    for (const result of outcome.checks.filter((c) => !c.passed)) {
      console.log(`      ✗ ${result.name}: ${result.detail ?? ""}`);
    }
  }
  if (evalCase.knownIssue && !passed) {
    console.log(`      known issue: ${evalCase.knownIssue}`);
  }
  if (options.keepRooms) console.log(`      room: ${report.roomId}`);
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  requireEnv("LIVEBLOCKS_SECRET_KEY");
  requireEnv("TRIGGER_SECRET_KEY");

  const cases = options.only
    ? designAgentEvalCases.filter((c) => options.only!.includes(c.id))
    : designAgentEvalCases;
  if (options.only) {
    const unknown = options.only.filter(
      (id) => !designAgentEvalCases.some((c) => c.id === id),
    );
    if (unknown.length) {
      throw new Error(
        `Unknown case(s): ${unknown.join(", ")}. Available: ${designAgentEvalCases.map((c) => c.id).join(", ")}`,
      );
    }
  }

  console.log(
    `Running ${cases.length} case(s)${options.repeat > 1 ? ` × ${options.repeat}` : ""} against the design agent...\n`,
  );

  const reports: AttemptReport[] = [];
  for (const evalCase of cases) {
    for (let attempt = 1; attempt <= options.repeat; attempt += 1) {
      const report = await runCase(evalCase, attempt, options);
      printReport(report, options);
      reports.push(report);
    }
  }

  const regular = reports.filter((r) => !r.evalCase.knownIssue);
  const known = reports.filter((r) => r.evalCase.knownIssue);
  const regularPassed = regular.filter((r) => r.outcome?.passed).length;
  const knownFixed = known.filter((r) => r.outcome?.passed).length;

  console.log(
    `\n${regularPassed}/${regular.length} passed` +
      (known.length
        ? `, ${knownFixed}/${known.length} known-issue run(s) now pass`
        : ""),
  );
  process.exitCode = regularPassed === regular.length ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
