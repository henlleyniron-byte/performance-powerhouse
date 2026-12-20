import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { privateJson, readBoundedJson, validateJsonWrite } from "../app/api/request-security.ts";

const origin = "https://powerhouse.example";
const post = (headers, body = "{}") => new Request(origin + "/api/study-tracker", {
  method: "POST", headers, body, duplex: "half",
});

test("cloud writes require same-origin JSON", () => {
  const json = { "content-type": "application/json; charset=utf-8" };
  assert.equal(validateJsonWrite(post({ ...json, origin })), null);
  assert.equal(validateJsonWrite(post({ ...json, origin: "https://other.example" })), 403);
  assert.equal(validateJsonWrite(post(json)), 403);
  assert.equal(validateJsonWrite(post({ origin, "content-type": "text/plain" })), 415);
});

test("the JSON reader checks bytes as they arrive and accepts normal Unicode", async () => {
  const bytes = new TextEncoder().encode('{"note":"💙"}');
  const streamed = () => new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 11));
      controller.enqueue(bytes.subarray(11));
      controller.close();
    },
  });
  assert.deepEqual(await readBoundedJson(post({}, streamed()), bytes.length), {
    status: 200, value: { note: "💙" },
  });
  assert.deepEqual(await readBoundedJson(post({}, streamed()), bytes.length - 1), { status: 413 });
  assert.deepEqual(await readBoundedJson(post({}, "{"), 20), { status: 400 });
});

test("cloud responses explicitly opt out of caching", () => {
  const result = privateJson({ authenticated: true });
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
  assert.equal(result.headers.get("Vary"), "Cookie");
});

test("the tracker normalizes loaded records and treats formula-like CSV cells as text", async () => {
  const source = await readFile(new URL("../public/study-tracker/app.js", import.meta.url), "utf8");
  const startup = source.indexOf("populateSelects();applyCommandBridge();");
  assert.ok(startup > 0);
  const row = { id: "sample-01", topic: "Waves", notes: "Review", durationSeconds: 120,
    subject: "physics", sessionType: "mcq-set", outputCount: 7, extension: "retained" };
  const context = vm.createContext({
    TrinityStore: { open: () => ({ value: { sessions: [row,
      { ...row, id: "sample-02", outputCount: "seven", sessionType: "toString" },
    ] } }) },
    window: {},
  });
  vm.runInContext(source.slice(0, startup), context);
  assert.equal(vm.runInContext("state.sessions[0].outputCount", context), 7);
  assert.equal(vm.runInContext("state.sessions[0].extension", context), "retained");
  assert.equal(vm.runInContext("state.sessions[1].outputCount", context), 0);
  assert.equal(vm.runInContext("state.sessions[1].sessionType", context), "targeted-theory-repair");
  const csvCell = vm.runInContext("csvCell", context);
  assert.equal(csvCell("=1+1"), '"[text] =1+1"');
  assert.equal(csvCell(" ＋1"), '"[text]  ＋1"');
  assert.equal(csvCell("Waves, notes"), '"Waves, notes"');
  assert.equal(csvCell(7), '"7"');
});
