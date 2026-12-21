import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "lib", "design-agent-actions.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };
const mockRequire = (specifier) => {
  if (specifier === "@/types/canvas") {
    return {
      NODE_COLORS: [
        { fill: "#1F1F1F", text: "#EDEDED" },
        { fill: "#10233D", text: "#52A8FF" },
      ],
    };
  }
  throw new Error(`Unexpected import: ${specifier}`);
};

vm.runInThisContext(
  `(function(module, exports, require) { ${source}\n})`,
  { filename },
)(loadedModule, loadedModule.exports, mockRequire);

const {
  applyDesignActions,
  parseCanvasNode,
  parseDesignActionOutput,
  resolveDesignActionIds,
} = loadedModule.exports;

test("design agent actions update nodes and edges in sequence", () => {
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_node",
        node: {
          id: "a",
          type: "canvasNode",
          position: { x: 0, y: 0 },
          data: {
            label: "A",
            color: "#1F1F1F",
            textColor: "#EDEDED",
            shape: "rectangle",
          },
        },
      },
      {
        type: "add_node",
        node: {
          id: "b",
          type: "canvasNode",
          position: { x: 200, y: 0 },
          data: {
            label: "B",
            color: "#10233D",
            textColor: "#52A8FF",
            shape: "pill",
          },
        },
      },
      {
        type: "add_edge",
        edge: {
          id: "a-b",
          type: "canvasEdge",
          source: "a",
          target: "b",
        },
      },
      {
        type: "update_node_data",
        nodeId: "b",
        data: {
          label: "Updated B",
          color: "#10233D",
          textColor: "#52A8FF",
        },
      },
      {
        type: "move_node",
        nodeId: "a",
        position: { x: 0, y: 200 },
      },
      {
        type: "resize_node",
        nodeId: "a",
        width: 180,
        height: 100,
      },
      { type: "delete_edge", edgeId: "a-b" },
      { type: "delete_node", nodeId: "b" },
    ],
  });
  const nodes = new Map();
  const edges = new Map();

  applyDesignActions(nodes, edges, actions);

  assert.equal(nodes.size, 1);
  assert.equal(nodes.get("a").data.width, 180);
  assert.equal(nodes.get("a").data.height, 100);
  assert.equal(nodes.get("a").position.y, 200);
  assert.equal(edges.size, 0);
});

test("design agent actions reject node spacing conflicts", () => {
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_node",
        node: {
          id: "a",
          type: "canvasNode",
          position: { x: 0, y: 0 },
          data: {
            label: "A",
            color: "#1F1F1F",
            textColor: "#EDEDED",
            shape: "rectangle",
          },
        },
      },
      {
        type: "add_node",
        node: {
          id: "b",
          type: "canvasNode",
          position: { x: 100, y: 0 },
          data: {
            label: "B",
            color: "#10233D",
            textColor: "#52A8FF",
            shape: "pill",
          },
        },
      },
    ],
  });

  assert.throws(
    () => applyDesignActions(new Map(), new Map(), actions),
    /keep at least 40px spacing/,
  );
});

test("design agent actions can defer spacing to the layout pass", () => {
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_node",
        node: {
          id: "a",
          type: "canvasNode",
          position: { x: 0, y: 0 },
          data: {
            label: "A",
            color: "#1F1F1F",
            textColor: "#EDEDED",
            shape: "rectangle",
          },
        },
      },
      {
        type: "add_node",
        node: {
          id: "b",
          type: "canvasNode",
          position: { x: 100, y: 0 },
          data: {
            label: "B",
            color: "#10233D",
            textColor: "#52A8FF",
            shape: "pill",
          },
        },
      },
    ],
  });
  const nodes = new Map();

  applyDesignActions(nodes, new Map(), actions, {
    enforceSpacing: false,
  });

  assert.equal(nodes.size, 2);
});

test("design agent output repairs dimensions outside the supported range", () => {
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_node",
        node: {
          id: "a",
          type: "canvasNode",
          position: { x: 0, y: 0 },
          data: {
            label: "A",
            color: "#1F1F1F",
            textColor: "#EDEDED",
            shape: "rectangle",
            width: 20,
            height: 900,
          },
        },
      },
      {
        type: "resize_node",
        nodeId: "a",
        width: 700,
        height: 20,
      },
      {
        type: "update_node_data",
        nodeId: "a",
        data: {
          width: 40,
          height: 800,
        },
      },
    ],
  });

  assert.equal(actions[0].node.data.width, 80);
  assert.equal(actions[0].node.data.height, 500);
  assert.equal(actions[1].width, 500);
  assert.equal(actions[1].height, 60);
  assert.equal(actions[2].data.width, 80);
  assert.equal(actions[2].data.height, 500);
});

test("design agent output unwraps a JSON schema response envelope", () => {
  const actions = parseDesignActionOutput({
    type: "object",
    properties: {
      actions: [
        {
          type: "add_node",
          node: {
            id: "a",
            type: "canvasNode",
            position: { x: 0, y: 0 },
            data: {
              label: "A",
              color: "#1F1F1F",
              textColor: "#EDEDED",
              shape: "rectangle",
            },
          },
        },
      ],
    },
  });

  assert.equal(actions.length, 1);
  assert.equal(actions[0].node.id, "a");
});

test("canvas node parsing remains strict for invalid dimensions", () => {
  assert.throws(
    () =>
      parseCanvasNode({
        id: "a",
        type: "canvasNode",
        position: { x: 0, y: 0 },
        data: {
          label: "A",
          color: "#1F1F1F",
          textColor: "#EDEDED",
          shape: "rectangle",
          height: 900,
        },
      }),
    /node data.height must be between 60 and 500/,
  );
});

function makeNode(id, x) {
  return {
    id,
    type: "canvasNode",
    position: { x, y: 0 },
    data: {
      label: id,
      color: "#1F1F1F",
      textColor: "#EDEDED",
      shape: "rectangle",
      width: 120,
      height: 80,
    },
  };
}

function makeEdge(id, source, target) {
  return {
    id,
    type: "canvasEdge",
    source,
    target,
    sourceHandle: "right-source",
    targetHandle: "left-target",
    data: {},
  };
}

test("design action ids that collide with the canvas get fresh ids", () => {
  const nodes = new Map([
    ["a", makeNode("a", 0)],
    ["b", makeNode("b", 300)],
  ]);
  const edges = new Map([["e1", makeEdge("e1", "a", "b")]]);
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_node",
        node: {
          id: "b",
          type: "canvasNode",
          position: { x: 600, y: 0 },
          data: {
            label: "Cache",
            color: "#10233D",
            textColor: "#52A8FF",
            shape: "rectangle",
          },
        },
      },
      {
        type: "add_edge",
        edge: { id: "e1", type: "canvasEdge", source: "a", target: "b" },
      },
    ],
  });

  const resolved = resolveDesignActionIds(nodes, edges, actions);
  assert.equal(resolved[0].node.id, "b-2");
  assert.equal(resolved[1].edge.id, "e1-2");
  assert.equal(resolved[1].edge.target, "b-2");

  applyDesignActions(nodes, edges, resolved, { enforceSpacing: false });
  assert.equal(nodes.get("b").data.label, "b");
  assert.equal(nodes.get("b-2").data.label, "Cache");
  assert.equal(edges.size, 2);
});

test("design actions count only the changes that alter the diagram", () => {
  const nodes = new Map([
    ["a", makeNode("a", 0)],
    ["b", makeNode("b", 300)],
  ]);
  const edges = new Map([["e1", makeEdge("e1", "a", "b")]]);
  const actions = parseDesignActionOutput({
    actions: [
      { type: "move_node", nodeId: "a", position: { x: 50, y: 50 } },
      { type: "update_node_data", nodeId: "a", data: { label: "a" } },
      { type: "resize_node", nodeId: "b", width: 120, height: 80 },
      { type: "delete_edge", edgeId: "missing" },
      { type: "update_node_data", nodeId: "b", data: { label: "Renamed" } },
    ],
  });

  const changeCount = applyDesignActions(nodes, edges, actions, {
    enforceSpacing: false,
  });
  assert.equal(changeCount, 1);
  assert.equal(nodes.get("b").data.label, "Renamed");
});

test("design actions drop edges that duplicate an existing connection", () => {
  const nodes = new Map([
    ["a", makeNode("a", 0)],
    ["b", makeNode("b", 300)],
  ]);
  const edges = new Map([["e1", makeEdge("e1", "a", "b")]]);
  const actions = parseDesignActionOutput({
    actions: [
      {
        type: "add_edge",
        edge: { id: "e1", type: "canvasEdge", source: "a", target: "b" },
      },
      {
        type: "add_edge",
        edge: { id: "e2", type: "canvasEdge", source: "b", target: "a" },
      },
    ],
  });

  const resolved = resolveDesignActionIds(nodes, edges, actions);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].edge.id, "e2");

  applyDesignActions(nodes, edges, resolved, { enforceSpacing: false });
  assert.equal(edges.size, 2);
});
