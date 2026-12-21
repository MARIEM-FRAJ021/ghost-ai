import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "types", "tasks.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };

vm.runInThisContext(
  `(function(module, exports, require) { ${source}\n})`,
  { filename },
)(loadedModule, loadedModule.exports, require);

const {
  parseAiChatFeedPayload,
  parseAiStatusFeedPayload,
} = loadedModule.exports;

test("AI status payload accepts optional text", () => {
  assert.deepEqual(parseAiStatusFeedPayload({}), {});
  assert.deepEqual(parseAiStatusFeedPayload({ text: "Working" }), {
    text: "Working",
  });
});

test("AI status payload rejects invalid text values", () => {
  assert.equal(parseAiStatusFeedPayload({ text: 42 }), null);
  assert.equal(parseAiStatusFeedPayload([]), null);
  assert.equal(parseAiStatusFeedPayload(null), null);
});

test("AI chat payload accepts a valid room message", () => {
  assert.deepEqual(
    parseAiChatFeedPayload({
      sender: "Meriem",
      role: "user",
      content: "Design a microservices architecture",
      timestamp: "2026-12-14T16:33:03.673Z",
    }),
    {
      sender: "Meriem",
      role: "user",
      content: "Design a microservices architecture",
      timestamp: "2026-12-14T16:33:03.673Z",
    },
  );
});

test("AI chat payload rejects malformed room messages", () => {
  assert.equal(
    parseAiChatFeedPayload({
      sender: "Meriem",
      role: "system",
      content: "Design a system",
      timestamp: "2026-12-14T16:33:03.673Z",
    }),
    null,
  );
  assert.equal(
    parseAiChatFeedPayload({
      sender: "Meriem",
      role: "user",
      content: "Design a system",
      timestamp: "not-a-timestamp",
    }),
    null,
  );
});
