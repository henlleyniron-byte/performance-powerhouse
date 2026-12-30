import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

test("renders the V71 Practice &amp; Recall metadata and seven-stage cycle", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(html, /<title>A\/L Performance Powerhouse · V71 Practice &amp; Recall<\/title>/i);
  assert.match(html, /Attempt → mark → diagnose → repair → reattempt → fresh transfer → delayed retest/i);
  assert.match(html, /<h1>Performance Powerhouse V71<\/h1>/);
  assert.match(layout, /title: "A\/L Performance Powerhouse · V71 Practice & Recall"/);
  assert.match(home, /title="A\/L Performance Powerhouse V71 with Study Execution Studio and Practical Mastery V5"/);
  assert.match(home, /\[params\.share\]\.flat\(\)\.includes\("1"\)/);
  assert.match(home, /const source = shared \? "\/index\.html\?share=1" : "\/index\.html"/);
  assert.match(html, /id="cycle-steps"/);
  assert.match(html, /id="cycle-subject"/);
  assert.match(html, /const CYCLE_STEPS = \[/);
  assert.match(html, /CYCLE_KEY = 'alpp_evidence_cycle_v1'/);
  assert.match(html, /cycle-action'\)\.disabled = display\.step > 0 && !display\.done\.includes\(display\.step - 1\)/);
  assert.match(html, /fresh-transfer/);
  assert.match(html, /delayed-retest/);
});

test("the retained direction plan mounts when the retired V12 log button is absent", async () => {
  const script = await readFile(new URL("../public/powerhouse/command-workspace-v13.js", import.meta.url), "utf8");
  assert.match(script, /const legacyLog=el\('v12-log'\);if\(legacyLog\)/);
  assert.doesNotMatch(script, /el\('v12-log'\)\.textContent/);
  assert.match(script, /const controller=mountCommandPlan/);
});

test("ships the current core, Community Share, PWA shell and Physics Intelligence", async () => {
  const host = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const legacyAlias = await readFile(new URL("../public/al-performance-command-centre.html", import.meta.url), "utf8");
  const community = await readFile(new URL("../public/community-share.html", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
  const serviceWorker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const physicsModule = await readFile(new URL("../public/physics-intelligence/index.html", import.meta.url), "utf8");
  const moduleScript = await readFile(new URL("../public/physics-intelligence/app.js", import.meta.url), "utf8");
  const data = JSON.parse(await readFile(new URL("../public/physics-intelligence/assets/physics-intelligence-data.json", import.meta.url), "utf8"));

  assert.notEqual(legacyAlias, host);
  assert.match(host, /al_performance_powerhouse_v4/);
  assert.match(host, /al_performance_powerhouse_v3/);
  assert.match(host, /href="\.\/physics-intelligence\/"/i);
  assert.match(host, /serviceWorker\.register\('\.\/sw\.js'\)/);
  assert.match(community, /href="\.\/\?share=1"/i);
  assert.match(community, /href="\.\/physics-intelligence\/\?share=1"/i);
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.name, "A/L Performance Powerhouse V71");
  assert.equal(manifest.short_name, "Powerhouse V71");
  assert.match(serviceWorker, /\.\/evidence-rules\.js/);
  assert.match(serviceWorker, /community-share\.html/);
  assert.match(physicsModule, /Physics Intelligence \| Performance Powerhouse/i);
  assert.match(physicsModule, /href="\.\.\/index\.html"/i);
  assert.match(moduleScript, /al_performance_powerhouse_physics_intelligence_v1/);
  assert.equal(data.overview.questions, 1410);
  assert.equal(data.overview.currentEra.questions, 350);
  assert.equal(data.overview.currentEra.families, 173);
  assert.equal(data.currentFamilies.length, 173);
});

test("ships the native Study Tracker with isolated persistence and migration support", async () => {
  const host = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const tracker = await readFile(new URL("../public/study-tracker/index.html", import.meta.url), "utf8");
  const trackerScript = await readFile(new URL("../public/study-tracker/app.js", import.meta.url), "utf8");
  const serviceWorker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const schema = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
  const api = await readFile(new URL("../app/api/study-tracker/route.ts", import.meta.url), "utf8");

  assert.match(host, /href="\.\/study-tracker\/"/i);
  assert.match(tracker, /Run the block\. Then prove what it produced\./i);
  assert.match(trackerScript, /al_performance_powerhouse_study_tracker_v1/);
  assert.match(trackerScript, /study-tracker-gamma-supabase-export/);
  assert.match(trackerScript, /durationSeconds:0/);
  assert.match(serviceWorker, /\.\/study-tracker\/app\.js/);
  assert.match(schema, /study_sessions/);
  assert.match(schema, /primaryKey\(\{ columns: \[table\.userId, table\.id\] \}\)/);
  assert.match(api, /where\(eq\(studySessions\.userId, identity\.userId\)\)/);
  assert.match(api, /target: \[studySessions\.userId, studySessions\.id\]/);
});

test("the offline cache revision matches a fresh V71 export", async () => {
  // The exporter writes canonical bytes, including on Windows. Use their
  // Git blob IDs in path order, excluding the worker that embeds the key.
  const root = fileURLToPath(new URL("../public/", import.meta.url));
  const entries = await readdir(root, {recursive:true, withFileTypes:true});
  const files = entries.filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter(name => name !== "sw.js" && !name.split("/").some(part => part.startsWith(".")));
  const version = createHash("sha256");
  for (const path of files.sort()) {
    const bytes = await readFile(join(root, path));
    const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    version.update(blob);
  }
  const expected = "powerhouse-local-" + version.digest("hex").slice(0, 16);
  const worker = await readFile(join(root, "sw.js"), "utf8");
  assert.equal(worker.match(/^const CACHE='([^']+)'/)?.[1], expected);
});
