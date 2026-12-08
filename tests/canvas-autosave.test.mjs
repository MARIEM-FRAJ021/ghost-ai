import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));
const filename = path.join(directory, "..", "hooks", "use-canvas-autosave.ts");
const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

function createHookHarness(fetch) {
  const slots = [];
  const timers = new Map();
  let hookIndex = 0;
  let nextTimerId = 0;
  const react = {
    useCallback: (callback) => {
      hookIndex += 1;
      return callback;
    },
    useEffect: (effect) => {
      const index = hookIndex++;
      const previous = slots[index];
      previous?.cleanup?.();
      const cleanup = effect();
      slots[index] = { cleanup };
    },
    useRef: (initialValue) => {
      const index = hookIndex++;
      if (!slots[index]) slots[index] = { current: initialValue };
      return slots[index];
    },
    useState: (initialValue) => {
      const index = hookIndex++;
      if (!slots[index]) slots[index] = { value: initialValue };
      return [
        slots[index].value,
        (value) => {
          slots[index].value = value;
        },
      ];
    },
  };
  const loadedModule = { exports: {} };

  vm.runInNewContext(source, {
    AbortController,
    DOMException,
    exports: loadedModule.exports,
    fetch,
    module: loadedModule,
    require: (name) => {
      if (name === "react") return react;
      if (name === "@/lib/canvas-snapshot") {
        return {
          serializeCanvasSnapshot: (nodes, edges) =>
            JSON.stringify({ nodes, edges }),
        };
      }
      throw new Error(`Unexpected dependency: ${name}`);
    },
    window: {
      clearTimeout: (id) => timers.delete(id),
      setTimeout: (callback) => {
        const id = ++nextTimerId;
        timers.set(id, callback);
        return id;
      },
    },
  }, { filename });

  return {
    render: (options) => {
      hookIndex = 0;
      return loadedModule.exports.useCanvasAutosave(options);
    },
    runTimers: () => {
      const callbacks = [...timers.values()];
      timers.clear();
      callbacks.forEach((callback) => callback());
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

const canvas = (label) => [{
  id: "node-1",
  position: { x: 0, y: 0 },
  data: { label },
}];

test("reverting before the debounce dispatches marks the baseline saved", () => {
  const requests = [];
  const statuses = [];
  const harness = createHookHarness((url, options) => {
    requests.push({ url, options });
    return Promise.resolve({ ok: true });
  });
  const options = (label) => ({
    projectId: "project-1",
    nodes: canvas(label),
    edges: [],
    enabled: true,
    debounceMs: 800,
    onStatusChange: (status) => statuses.push(status),
  });

  harness.render(options("baseline"));
  harness.render(options("pending"));
  harness.render(options("baseline"));
  harness.runTimers();

  assert.equal(requests.length, 0);
  assert.equal(statuses.at(-1), "saved");
});

test("an outdated dispatched write is followed by a save of the latest baseline revert", async () => {
  const requests = [];
  const responses = [];
  const statuses = [];
  const harness = createHookHarness((_url, options) => {
    const response = deferred();
    requests.push(options.body);
    responses.push(response);
    return response.promise;
  });
  const options = (label) => ({
    projectId: "project-1",
    nodes: canvas(label),
    edges: [],
    enabled: true,
    debounceMs: 800,
    onStatusChange: (status) => statuses.push(status),
  });

  harness.render(options("baseline"));
  harness.render(options("intervening"));
  harness.runTimers();
  harness.render(options("baseline"));
  harness.runTimers();

  assert.equal(requests.length, 2);
  responses[0].resolve({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requests.length, 3);
  assert.equal(requests[2], JSON.stringify({ nodes: canvas("baseline"), edges: [] }));

  responses[2].resolve({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(statuses.at(-1), "saved");
});

test("an aborted dispatched write is retried if the reverted save already dispatched", async () => {
  const requests = [];
  const responses = [];
  let rejectAbortedRequest;
  const harness = createHookHarness((_url, options) => {
    const response = deferred();
    requests.push(options.body);
    responses.push(response);
    if (requests.length === 1) {
      options.signal.addEventListener("abort", () => {
        rejectAbortedRequest = () =>
          response.reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    }
    return response.promise;
  });
  const options = (label) => ({
    projectId: "project-1",
    nodes: canvas(label),
    edges: [],
    enabled: true,
    debounceMs: 800,
  });

  harness.render(options("baseline"));
  harness.render(options("dispatched"));
  harness.runTimers();
  harness.render(options("baseline"));
  harness.runTimers();
  rejectAbortedRequest();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requests.length, 3);
  assert.equal(requests[2], JSON.stringify({ nodes: canvas("baseline"), edges: [] }));

  responses[2].resolve({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
});
