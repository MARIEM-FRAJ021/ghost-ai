import assert from "node:assert/strict";
import test from "node:test";

import { layoutCanvasGraph } from "../lib/canvas-layout.ts";

function node(id, x = 0, y = 0, width = 140, height = 76) {
  return {
    id,
    type: "canvasNode",
    position: { x, y },
    data: {
      label: id,
      color: "#1F1F1F",
      textColor: "#EDEDED",
      shape: "rectangle",
      width,
      height,
    },
  };
}

function edge(id, source, target) {
  return {
    id,
    type: "canvasEdge",
    source,
    target,
    sourceHandle: "bottom-source",
    targetHandle: "top-target",
    data: { label: `${source}-${target}` },
  };
}

function nodesOverlap(first, second) {
  const firstRight = first.position.x + first.data.width;
  const secondRight = second.position.x + second.data.width;
  const firstBottom = first.position.y + first.data.height;
  const secondBottom = second.position.y + second.data.height;

  const separatedHorizontally =
    firstRight + 40 <= second.position.x ||
    secondRight + 40 <= first.position.x;
  const separatedVertically =
    firstBottom + 40 <= second.position.y ||
    secondBottom + 40 <= first.position.y;

  return !(separatedHorizontally || separatedVertically);
}

test("layoutCanvasGraph prevents overlap without changing graph data", () => {
  const nodes = new Map([
    ["a", node("a")],
    ["b", node("b")],
    ["c", node("c")],
    ["d", node("d")],
  ]);
  const edges = new Map([
    ["a-b", edge("a-b", "a", "b")],
    ["a-c", edge("a-c", "a", "c")],
    ["b-d", edge("b-d", "b", "d")],
    ["c-d", edge("c-d", "c", "d")],
  ]);
  const originalData = new Map(
    [...nodes].map(([id, value]) => [id, structuredClone(value.data)]),
  );
  const originalRelationships = [...edges.values()].map(({ source, target }) => ({
    source,
    target,
  }));

  layoutCanvasGraph(nodes, edges);

  const nodeValues = [...nodes.values()];
  for (let first = 0; first < nodeValues.length; first += 1) {
    for (
      let second = first + 1;
      second < nodeValues.length;
      second += 1
    ) {
      assert.equal(
        nodesOverlap(nodeValues[first], nodeValues[second]),
        false,
      );
    }
  }

  for (const [id, value] of nodes) {
    assert.deepEqual(value.data, originalData.get(id));
  }
  assert.deepEqual(
    [...edges.values()].map(({ source, target }) => ({ source, target })),
    originalRelationships,
  );
  assert.equal(edges.get("a-b").sourceHandle, "right-source");
  assert.equal(edges.get("a-b").targetHandle, "left-target");
  assert.equal(edges.get("b-d").sourceHandle, "right-source");
  assert.equal(edges.get("b-d").targetHandle, "left-target");
  assert.equal(edges.get("a-b").data.label, "a-b");
});
