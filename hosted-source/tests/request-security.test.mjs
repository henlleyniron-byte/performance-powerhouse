import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { DatabaseSync } from "node:sqlite";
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

test("Powerhouse saves stay with the reviewed account, even at the same revision", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(await readFile(new URL("../drizzle/0001_lush_major_mapleleaf.sql", import.meta.url), "utf8"));

  // Run the route with a fictional sign-in and its real SQL through a local D1 adapter.
  let userId = "learner-a";
  const DB = { prepare(sql) {
    const statement = db.prepare(sql);
    return { bind: (...args) => ({ first: () => statement.get(...args) ?? null }) };
  } };
  const route = await readFile(new URL("../app/api/powerhouse/route.ts", import.meta.url), "utf8");
  const handlers = stripTypeScriptTypes(route).replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const { GET, POST } = vm.runInNewContext(handlers + "\n({ GET, POST })", {
    getChatGPTUser: async () => ({ userId }), env: { DB },
    response: privateJson, readBoundedJson, validateJsonWrite,
  });
  const read = async () => (await GET()).json();
  const save = (accountKey, revision, name) => POST(new Request(origin + "/api/powerhouse", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ accountKey, revision, snapshot: {
      profile: { name }, attempts: [], retests: [], dailyEntries: [],
    } }),
  }));

  const first = await read();
  assert.equal((await save(first.accountKey, 0, "First")).status, 200);
  const reviewed = await read();
  userId = "learner-b";
  const second = await read();
  assert.equal((await save(first.accountKey, 0, "First")).status, 412);
  assert.deepEqual(await read(), second);
  assert.equal((await save(second.accountKey, 0, "Second")).status, 200);
  const current = await read();
  assert.equal(current.revision, reviewed.revision);
  assert.equal((await save(reviewed.accountKey, reviewed.revision, "First edit")).status, 412);
  assert.equal((await save(undefined, current.revision, "Older tab")).status, 412);
  assert.equal((await save(second.accountKey, 0, "Stale edit")).status, 409);
  assert.deepEqual(await read(), current);
  userId = "learner-a";
  assert.deepEqual(await read(), reviewed);
  assert.equal((await save(reviewed.accountKey, reviewed.revision, "First edit")).status, 200);
  assert.equal((await read()).snapshot.profile.name, "First edit");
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
