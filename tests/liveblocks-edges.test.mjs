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

const { hasLiveblocksEdgeLocalState, toLiveblocksInternalEdge } =
  loadedModule.exports;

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
