import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const source = read("../public/physics-intelligence/app.js").split("\ninit().catch")[0];
const safeStore = read("../public/data-safety/safe-store.js");
const data = JSON.parse(read("../public/physics-intelligence/assets/physics-intelligence-data.json"));
const key = "al_performance_powerhouse_physics_intelligence_v1";
const attempt = {
  familyId: data.currentFamilies[0].familyId,
  outcome: "wrong",
  timeSeconds: 147,
  confidence: 4,
  recordedAt: "2026-10-07T15:00:00Z",
};
const backup = (attempts = [attempt]) => JSON.stringify({ version: 1, storageKey: key, attempts });

async function openPhysics(search = "", raw = backup()) {
  const values = { [key]: raw };
  const storage = { reads: 0, writes: 0 };
  Object.defineProperties(values, {
    getItem: { value(name) { storage.reads++; return this[name] ?? null; } },
    setItem: { value(name, value) { storage.writes++; this[name] = value; } },
    removeItem: { value(name) { storage.writes++; delete this[name]; } },
  });
  const nodes = new Map();
  const element = () => ({
    innerHTML: "", textContent: "", value: "", listeners: {},
    addEventListener(type, callback) { this.listeners[type] = callback; },
    setAttribute() {},
    insertAdjacentHTML(_position, html) { this.innerHTML += html; },
    replaceChildren() { this.innerHTML = this.textContent = ""; },
  });
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const drafts = { attemptFamily: attempt.familyId, attemptOutcome: "correct", attemptTime: "90", attemptConfidence: "3" };
  Object.assign(node("attemptForm"), { reset() { for (const [id, value] of Object.entries(drafts)) node(id).value = value; } });
  node("attemptForm").reset();
  const privateNodes = [node("performance"), node("exportBackup"), node("importLabel")];
  Object.defineProperty(node("importBackup"), "value", {
    set(value) { if (value === "") this.files = []; },
    get() { return this.files?.length ? "selected.json" : ""; },
  });
  node("eraFilter").value = node("familyUnit").value = "all";
  node("familyRecurrence").value = "1";
  const links = [{ href: "https://example.test/index.html#attempts" }];
  const document = {
    getElementById: node,
    querySelectorAll(selector) { return selector === ".private-only" ? privateNodes : links; },
    body: { classList: { toggle() {} } },
    createElement() {
      return { click() { downloads.push({ name: this.download, blob: blobs.get(this.href) }); } };
    },
  };
  const downloads = [];
  const blobs = new Map();
  const confirmations = [];
  class CaptureURL extends URL {
    static createObjectURL(blob) {
      const url = "blob:test";
      blobs.set(url, blob);
      return url;
    }
    static revokeObjectURL(url) { blobs.delete(url); }
  }
  let location = new URL("https://example.test/physics-intelligence/" + search);
  const context = vm.createContext({
    document, URL: CaptureURL, URLSearchParams, Blob, localStorage: values,
    get location() { return location; },
    history: { replaceState(_state, _title, url) { location = new URL(url); } },
    fetch: async () => ({ ok: true, json: async () => data }),
    confirm: message => { confirmations.push(message); return true; },
  });
  vm.runInContext(safeStore, context);
  vm.runInContext(source, context);
  await vm.runInContext("init()", context);
  const dispatch = (id, type) => node(id).listeners[type]({ target: node(id), preventDefault() {} });
  return { node, dispatch, storage, values, links, downloads, confirmations, context };
}

test("Physics direct share entry never reads private records or enables private actions; public CSV still works", async () => {
  const { node, dispatch, storage, links, downloads } = await openPhysics("?share=1");
  assert.equal(storage.reads, 0);
  assert.equal(node("metricQuestions").textContent, "1,410");
  assert.equal(node("familyCount").textContent, "173 families");
  assert.match(node("unitTable").innerHTML, /Mechanics/);
  assert.equal(node("recommendations").innerHTML, "");
  assert.equal(node("opportunityTable").innerHTML, "");
  assert.equal(node("performance").hidden, true);
  assert.equal(node("performance").inert, true);
  assert.equal(node("importBackup").disabled, true);
  assert.equal(node("exportBackup").disabled, true);
  assert.equal(new URL(links[0].href).searchParams.get("share"), "1");

  let fileReads = 0;
  node("importBackup").files = [{ size: 1, text: async () => { fileReads++; return backup(); } }];
  dispatch("attemptForm", "submit");
  await dispatch("importBackup", "change");
  dispatch("exportBackup", "click");
  assert.equal(fileReads, 0);
  assert.deepEqual(storage, { reads: 0, writes: 0 });
  assert.equal(downloads.length, 0);

  dispatch("downloadCsv", "click");
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].name, "physics-unit-distribution-filtered.csv");
  assert.match(await downloads[0].blob.text(), /^"exam_year","era","question_count","unit","count","normalized_percentage"/);
  assert.doesNotMatch(await downloads[0].blob.text(), /"confidence"|"recordedAt"/);
  assert.deepEqual(storage, { reads: 0, writes: 0 });

  dispatch("shareToggle", "click");
  assert.ok(storage.reads > 0);
  assert.match(node("opportunityTable").innerHTML, /1 wrong; avg 147s/);
});

test("Physics share toggle clears private DOM and rejects an import spanning a mode change", async () => {
  const { node, dispatch, storage, values, links, confirmations, downloads, context } = await openPhysics();
  assert.match(node("opportunityTable").innerHTML, /1 wrong; avg 147s/);
  node("attemptTime").value = "203";
  let finishRead;
  node("importBackup").files = [{ size: 100, text: () => new Promise(resolve => { finishRead = resolve; }) }];
  const importTask = dispatch("importBackup", "change");
  const before = { ...storage };

  dispatch("shareToggle", "click");
  assert.equal(node("attemptTime").value, "90");
  assert.equal(node("recommendations").innerHTML, "");
  assert.equal(node("opportunityTable").innerHTML, "");
  assert.equal(node("dataStatus").textContent, "");
  assert.equal(vm.runInContext("state.attempts.length", context), 0);
  dispatch("attemptForm", "submit");
  dispatch("exportBackup", "click");
  assert.equal(downloads.length, 0);
  assert.deepEqual(storage, before);

  dispatch("shareToggle", "click");
  assert.equal(new URL(links[0].href).searchParams.has("share"), false);
  assert.equal(node("attemptTime").value, "203");
  assert.match(node("opportunityTable").innerHTML, /1 wrong; avg 147s/);
  finishRead(backup([]));
  await importTask;
  assert.deepEqual(confirmations, []);
  assert.deepEqual(storage, before);
  assert.equal(values[key], backup());

  node("importBackup").files = [{ size: 100, text: async () => backup([]) }];
  await dispatch("importBackup", "change");
  assert.equal(confirmations.length, 1);
  assert.equal(values[key], backup(), "isolated restore preserves legacy bytes");
  assert.notEqual(values[key + "__trinity_checkpoint_v1"], undefined);
  assert.match(node("opportunityTable").innerHTML, /No private evidence yet/);
});

test("Physics recognizes explicit sharing and retires a cancelled file selection", async () => {
  const { node, dispatch, storage, confirmations } = await openPhysics("?share=0&share=1");
  assert.equal(storage.reads, 0);
  assert.equal(node("performance").hidden, true);
  dispatch("shareToggle", "click");
  const before = { ...storage };
  let finishRead;
  node("importBackup").files = [{ size: 100, text: () => new Promise(resolve => { finishRead = resolve; }) }];
  const importTask = dispatch("importBackup", "change");
  dispatch("importBackup", "cancel");
  finishRead(backup([]));
  await importTask;
  assert.deepEqual(confirmations, []);
  assert.deepEqual(storage, before);
  assert.match(node("opportunityTable").innerHTML, /1 wrong; avg 147s/);
});

test("Physics private recovery still exports exact unreadable bytes after a share round trip", async () => {
  const original = "not valid saved JSON";
  const { node, dispatch, storage, values, downloads } = await openPhysics("", original);
  assert.match(node("dataStatus").textContent, /original stored bytes are preserved/);
  dispatch("shareToggle", "click");
  dispatch("exportBackup", "click");
  assert.equal(downloads.length, 0);
  dispatch("shareToggle", "click");
  assert.match(node("dataStatus").textContent, /original stored bytes are preserved/);
  dispatch("exportBackup", "click");
  assert.equal(downloads.length, 1);
  assert.equal(await downloads[0].blob.text(), original);
  assert.equal(values[key], original);
  assert.equal(storage.writes, 0);
});
