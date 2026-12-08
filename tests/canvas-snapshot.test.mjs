import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "lib", "canvas-snapshot.ts");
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

const { serializeCanvasSnapshot } = loadedModule.exports;

test("canvas snapshots ignore Liveblocks-local React Flow state", () => {
  const first = serializeCanvasSnapshot(
    [{
      id: "node-1",
      type: "canvasNode",
      position: { x: 10, y: 20 },
      data: { label: "Service" },
      selected: false,
      dragging: false,
      measured: { width: 120, height: 80 },
      resizing: false,
    }],
    [{
      id: "edge-1",
      source: "node-1",
      target: "node-2",
      selected: false,
    }],
  );
  const second = serializeCanvasSnapshot(
    [{
      id: "node-1",
      type: "canvasNode",
      position: { x: 10, y: 20 },
      data: { label: "Service" },
      selected: true,
      dragging: true,
      measured: { width: 180, height: 100 },
      resizing: true,
    }],
    [{
      id: "edge-1",
      source: "node-1",
      target: "node-2",
      selected: true,
    }],
  );

  assert.equal(first, second);
});

test("canvas snapshots change when persistent graph data changes", () => {
  const snapshot = (x) => serializeCanvasSnapshot(
    [{
      id: "node-1",
      type: "canvasNode",
      position: { x, y: 20 },
      data: { label: "Service" },
    }],
    [],
  );

  assert.notEqual(snapshot(10), snapshot(30));
});
