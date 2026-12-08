import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "lib", "canvas-hydration.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };

vm.runInThisContext(`(function(module, exports) { ${source}\n})`, {
  filename,
})(loadedModule, loadedModule.exports);

const { areCanvasElementsHydrated } = loadedModule.exports;

test("canvas hydration waits until all requested nodes and edges are visible", () => {
  const target = { nodeIds: ["node-1"], edgeIds: ["edge-1"] };

  assert.equal(areCanvasElementsHydrated(target, [], []), false);
  assert.equal(
    areCanvasElementsHydrated(target, [{ id: "node-1" }], []),
    false,
  );
  assert.equal(
    areCanvasElementsHydrated(
      target,
      [{ id: "node-1" }, { id: "node-2" }],
      [{ id: "edge-1" }],
    ),
    true,
  );
});

test("empty canvas hydration resolves without waiting for elements", () => {
  assert.equal(
    areCanvasElementsHydrated({ nodeIds: [], edgeIds: [] }, [], []),
    true,
  );
});
