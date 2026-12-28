import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const file = name => readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
for (const page of ['index.html','al-performance-command-centre.html']) {
  test(page+' leaves new evidence unclassified and requests an explicit guess count',()=>{
    const html=file(page);
    assert.match(html,/<select id="attempt-confidence"><option value="">Not recorded<\/option>/);
    assert.match(html,/<select id="attempt-error"><option value="">Choose for lost marks<\/option>/);
    const field=html.match(/<input id="attempt-guesses"[^>]*>/)[0];
    assert.match(field,/required/);
    assert.doesNotMatch(field,/\svalue=/);
    const submit=html.slice(html.indexOf('function submitAttempt('),html.indexOf('function deleteAttempt('));
    assert.ok(submit.includes("PowerhouseModel.parseCounts"));
    assert.doesNotMatch(submit,/guesses\s*>\s*0[^\n]+['"]G['"]/);
  });
}
test('a correct unsupported answer gets checks without assigning a cause of lost marks',()=>{
  const c=vm.createContext({});
  vm.runInContext(file('evidence-rules.js'),c);
  const row={id:'original',type:'mcq-set',earned:1,total:1,items:1,guesses:1,date:'2026-12-20',subject:'biology',topicKey:'topic',question:'Synthetic reference',error:'',confidence:''};
  let id=0;
  const checks=c.PowerhouseEvidence.rebuildRetests([row],[],()=>String(++id),row,[]);
  assert.equal(checks.length,2);
  assert.equal(row.error,'');
  assert.equal(row.confidence,'');
  assert.ok(checks.every(check=>check.sourceAttemptId==='original'));
});
test('both desk formats withhold file and group links while retaining all entries and routes',()=>{
  const rows=JSON.parse(file('resource-desk/catalogue.json')),html=file('resource-desk/index.html');
  assert.equal(rows.length,63);
  assert.equal(new Set(rows.map(r=>r.id)).size,63);
  assert.equal(html.match(/class="resource"/g).length,rows.length);
  const external = rows.filter(r=>r.url);
  assert.equal(external.length,9);
  const links = [...html.matchAll(/href="(https?:[^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(links.sort(),external.map(r=>r.url).sort());
  for (const r of rows) {
    if(r.url) {
      const url=new URL(r.url);
      assert.equal(url.protocol,'https:');
      assert.ok(['youtu.be','inorganiccc.netlify.app','inorganic-msnmastery.netlify.app','mastering-last10.netlify.app','chemmcqpoints.netlify.app','industrymcqpoints.netlify.app','inorganicmcqpoints.netlify.app','mastering-31to40.netlify.app'].includes(url.hostname));
      assert.match(r.access,/not verified/);
    } else {
      assert.match(r.practice,/^\.\.\/(?:biology-intelligence|chemistry-intelligence|physics-intelligence|paper-analysis)\/$/);
      assert.ok(file(r.practice.slice(3)+'index.html').length>500);
      assert.ok(html.includes('href="'+r.practice+'"'));
    }
  }
});