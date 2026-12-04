import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { LiveObject } from "@liveblocks/client";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "lib", "liveblocks-edges.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };

vm.runInThisContext(`(function(require, module, exports) { ${source}\n})`, {
  filename,
})((name) => {
  if (name === "@liveblocks/client") return { LiveObject };
  throw new Error(`Unexpected dependency: ${name}`);
}, loadedModule, loadedModule.exports);

const {
  hasLiveblocksEdgeLocalState,
  toLiveblocksInternalEdge,
  updateLiveblocksEdgeLabel,
} = loadedModule.exports;

test("converts plain canvas edges to Liveblocks edges with local selection state", () => {
  const edge = {
    id: "edge-1",
    type: "canvasEdge",
    source: "node-1",
    target: "node-2",
    data: {},
  };

  assert.equal(hasLiveblocksEdgeLocalState(edge), false);

  const liveEdge = toLiveblocksInternalEdge(edge);

  assert.equal(hasLiveblocksEdgeLocalState(liveEdge), true);
  assert.doesNotThrow(() => liveEdge.setLocal("selected", true));
});

test("updates labels on LiveObject edge data", () => {
  const edge = toLiveblocksInternalEdge({
    id: "edge-2",
    source: "node-1",
    target: "node-2",
    data: { label: "Before", detail: "Keep me" },
  });
  const data = edge.get("data");

  assert.ok(data instanceof LiveObject);
  updateLiveblocksEdgeLabel(edge, "After");

  assert.deepEqual(data.toJSON(), { label: "After", detail: "Keep me" });
});

test("preserves plain JSON edge data when saving a label", () => {
  const edge = new LiveObject({
    id: "edge-3",
    source: "node-1",
    target: "node-2",
    data: { label: "Before", detail: "Keep me" },
  });

  updateLiveblocksEdgeLabel(edge, "After");

  const data = edge.get("data");
  assert.ok(data instanceof LiveObject);
  assert.deepEqual(data.toJSON(), { label: "After", detail: "Keep me" });
});

test("initializes missing edge data as a LiveObject when saving a label", () => {
  const edge = toLiveblocksInternalEdge({
    id: "edge-4",
    source: "node-1",
    target: "node-2",
  });

  updateLiveblocksEdgeLabel(edge, "New label");

  const data = edge.get("data");
  assert.ok(data instanceof LiveObject);
  assert.deepEqual(data.toJSON(), { label: "New label" });
});
