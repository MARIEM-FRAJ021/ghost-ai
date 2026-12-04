import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "components", "editor", "starter-template.ts");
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
  if (name === "@/types/canvas") {
    const colors = [
      { fill: "#1F1F1F", text: "#EDEDED" },
      { fill: "#10233D", text: "#52A8FF" },
      { fill: "#2E1938", text: "#BF7AF0" },
      { fill: "#331B00", text: "#FF990A" },
      { fill: "#3C1618", text: "#FF6166" },
      { fill: "#3A1726", text: "#F75F8F" },
      { fill: "#0F2E18", text: "#62C073" },
      { fill: "#062822", text: "#0AC7B4" },
    ];
    return { DEFAULT_NODE_COLOR: colors[0], NODE_COLORS: colors };
  }
  throw new Error(`Unexpected dependency: ${name}`);
}, loadedModule, loadedModule.exports);

const { CANVAS_TEMPLATE } = loadedModule.exports;

test("Microservices template edges reference existing nodes and custom handles", () => {
  const template = CANVAS_TEMPLATE.find((item) => item.id === "microservices");
  assert.ok(template);
  assert.equal(template.edges.length, 5);

  const nodeIds = new Set(template.nodes.map((node) => node.id));
  const handleIds = new Set([
    "top-source",
    "right-source",
    "bottom-source",
    "left-source",
    "top-target",
    "right-target",
    "bottom-target",
    "left-target",
  ]);

  for (const edge of template.edges) {
    assert.ok(nodeIds.has(edge.source));
    assert.ok(nodeIds.has(edge.target));
    assert.ok(handleIds.has(edge.sourceHandle));
    assert.ok(handleIds.has(edge.targetHandle));
  }
});
