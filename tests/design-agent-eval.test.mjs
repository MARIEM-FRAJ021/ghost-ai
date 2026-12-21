import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "lib", "design-agent-eval.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };
vm.runInThisContext(`(function(module, exports, require) { ${source}\n})`, {
  filename,
})(loadedModule, loadedModule.exports, (specifier) => {
  throw new Error(`Unexpected import: ${specifier}`);
});

const {
  checkCanvasIntegrity,
  createBaselineCanvas,
  designAgentEvalCases,
  evaluateCase,
} = loadedModule.exports;

const getCase = (id) => designAgentEvalCases.find((c) => c.id === id);
const clone = (value) => JSON.parse(JSON.stringify(value));

function addNode(canvas, id, label, x, y, shape = "rectangle") {
  canvas.nodes.push({
    id,
    type: "canvasNode",
    position: { x, y },
    data: {
      label,
      color: "#1F1F1F",
      textColor: "#EDEDED",
      shape,
      width: 140,
      height: 76,
    },
  });
}

function addEdge(canvas, id, source, target) {
  canvas.edges.push({ id, type: "canvasEdge", source, target, data: {} });
}

test("the baseline canvas passes every integrity check", () => {
  const results = checkCanvasIntegrity(createBaselineCanvas());
  assert.deepEqual(
    results.filter((r) => !r.passed),
    [],
  );
});

test("case ids are unique", () => {
  const ids = designAgentEvalCases.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("integrity checks catch broken canvases", () => {
  const canvas = createBaselineCanvas();
  addNode(canvas, "dup", "Database", 2000, 0);
  addNode(canvas, "overlap", "Overlap", 0, 200);
  addEdge(canvas, "dangling", "client", "missing");
  addEdge(canvas, "self", "client", "client");
  addEdge(canvas, "again", "gateway", "client");

  const failed = checkCanvasIntegrity(canvas)
    .filter((r) => !r.passed)
    .map((r) => r.name);
  assert.deepEqual(failed.sort(), [
    "edges join existing nodes",
    "no duplicate connections",
    "no overlapping nodes",
    "no self-loops",
    "no two nodes share a label",
    "no unconnected nodes",
  ]);
});

test("add-cache passes for a connected cache and fails without the edge", () => {
  const evalCase = getCase("add-cache");
  const before = createBaselineCanvas();

  const good = clone(before);
  addNode(good, "cache", "Redis Cache", 640, 560);
  addEdge(good, "e-gateway-cache", "gateway", "cache");
  assert.equal(evaluateCase(evalCase, before, good).passed, true);

  const unconnected = clone(before);
  addNode(unconnected, "cache", "Redis Cache", 640, 560);
  const outcome = evaluateCase(evalCase, before, unconnected);
  assert.equal(outcome.passed, false);
  assert.ok(
    outcome.checks.some(
      (r) => r.name === "connects the cache to the API Gateway" && !r.passed,
    ),
  );
});

test("rename-node fails when a new node is added instead of renaming", () => {
  const evalCase = getCase("rename-node");
  const before = createBaselineCanvas();

  const renamed = clone(before);
  renamed.nodes.find((n) => n.id === "orders").data.label = "Checkout Service";
  assert.equal(evaluateCase(evalCase, before, renamed).passed, true);

  const added = clone(before);
  addNode(added, "checkout", "Checkout Service", 640, 560);
  addEdge(added, "e-gateway-checkout", "gateway", "checkout");
  assert.equal(evaluateCase(evalCase, before, added).passed, false);
});

test("delete-node requires the node and its edges to be gone", () => {
  const evalCase = getCase("delete-node");
  const before = createBaselineCanvas();
  const after = clone(before);
  after.nodes = after.nodes.filter((n) => n.id !== "products");
  after.edges = after.edges.filter(
    (e) => e.source !== "products" && e.target !== "products",
  );
  assert.equal(evaluateCase(evalCase, before, after).passed, true);
  assert.equal(evaluateCase(evalCase, before, clone(before)).passed, false);
});

test("question-only ignores layout moves but not structural changes", () => {
  const evalCase = getCase("question-only");
  const before = createBaselineCanvas();

  const noChanges = { actionCount: 0 };

  const moved = clone(before);
  moved.nodes[0].position = { x: -400, y: 900 };
  assert.equal(evaluateCase(evalCase, before, moved, noChanges).passed, true);

  const relabeled = clone(before);
  relabeled.nodes[0].data.label = "Web Client";
  assert.equal(
    evaluateCase(evalCase, before, relabeled, noChanges).passed,
    false,
  );
});

test("question-only fails when the run reports changes for a question", () => {
  const evalCase = getCase("question-only");
  const before = createBaselineCanvas();
  const outcome = evaluateCase(evalCase, before, clone(before), {
    actionCount: 5,
  });
  assert.equal(outcome.passed, false);
  assert.ok(
    outcome.checks.some((r) => r.name === "reports no changes" && !r.passed),
  );
});

test("no-duplicate-database is a known issue that fails on a second database", () => {
  const evalCase = getCase("no-duplicate-database");
  assert.ok(evalCase.knownIssue);
  const before = createBaselineCanvas();

  const duplicated = clone(before);
  addNode(duplicated, "pg", "Postgres DB", 960, 560, "cylinder");
  addEdge(duplicated, "e-orders-pg", "orders", "pg");
  assert.equal(evaluateCase(evalCase, before, duplicated).passed, false);

  const renamed = clone(before);
  renamed.nodes.find((n) => n.id === "database").data.label = "PostgreSQL";
  assert.equal(evaluateCase(evalCase, before, renamed).passed, true);
});
