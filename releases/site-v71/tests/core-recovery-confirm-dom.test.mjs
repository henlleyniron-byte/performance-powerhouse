import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const packagePath=process.env.DOM_QA_PACKAGE;
const domTest=(name,fn)=>test(name,{skip:!packagePath},fn);
const KEY='al_performance_powerhouse_v4',CYCLE_KEY='alpp_evidence_cycle_v1';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function mount({mobile=false,cycleRaw=' {malformed evidence-cycle raw} ',storedRaw}={}){
 const {parseHTML}=await import(pathToFileURL(packagePath).href);
 const {window}=parseHTML('<html><body><button id="share-safe-btn">Share</button><button id="data-btn">Data</button><button id="export-data">Export</button><button id="weekly-report">Review</button><input id="profile-name"><main></main></body></html>');Object.defineProperty(window,'matchMedia',{configurable:true,value:()=>({matches:mobile,addEventListener(){}})});
 const legacy=' {"version":8,"profile":{"name":"Original"},"attempts":[],"retests":[],"ratings":{}} ';
 const memory=new Map([[KEY,storedRaw??legacy],[CYCLE_KEY,cycleRaw]]),jobs=[],blobs=[];let writes=0,reloads=0,confirms=0,confirmAction=()=>true;
 let beforeWrite=()=>{};
 const api={getItem:key=>memory.get(key)??null,setItem(key,value){beforeWrite(key);writes++;memory.set(key,String(value));},removeItem(key){writes++;memory.delete(key);},keys:()=>[...memory.keys()]};
 const localStorage=new Proxy({}, {get(_target,key){return api[key];},ownKeys:()=>[...memory.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})});
 const location={search:'',reload(){reloads++;}};
 const context=vm.createContext({window,document:window.document,localStorage,location,URLSearchParams,Blob,Event:window.Event,MutationObserver:window.MutationObserver,crypto:{randomUUID:()=> 'fixture-'+writes+'-'+jobs.length},shareSafeMode:false,state:JSON.parse(legacy),setTimeout(fn,delay){jobs.push({fn,delay});return jobs.length;},URL:{createObjectURL(blob){blobs.push(blob);return 'blob:private-core-fixture';},revokeObjectURL(){}},confirm(){confirms++;return confirmAction();},toggleShareSafe(){context.shareSafeMode=!context.shareSafeMode;},PowerhouseEvidence:{validateBackup(){},normalizeCycle(value,subjects,count){return value&&subjects.includes(value.subject)&&Number.isInteger(value.step)&&value.step>=0&&value.step<count&&Array.isArray(value.done)?value:{subject:'biology',step:0,done:[]};}},allTopics:()=>[],SUBJECTS:['biology','chemistry','physics'],RECOVERY_KEY:'al_performance_powerhouse_v4_recovery',ATTEMPT_TYPE_NAMES:{},ERROR_NAMES:{},todayISO:()=> '2026-10-29',SYLLABUS_PLAN:[]});
 const comparison=window.document.createElement('dialog');
 comparison.id='cycle-review-dialog';
 comparison.innerHTML='<p id="cycle-review-current"></p><p id="cycle-review-legacy"></p>';
 comparison.showModal=()=>{comparison.open=true;};
 comparison.close=()=>{comparison.open=false;};
 window.document.body.append(comparison);
 vm.runInContext(readFileSync('public/data-safety/safe-store.js','utf8'),context);
 context.backupImportPrivate=()=>!context.shareSafeMode&&new URLSearchParams(location.search).get('share')!=='1';
 context.messages=[];
 context.toast=text=>context.messages.push(text);
 context.$=id=>window.document.getElementById(id);
 context.titleCase=subject=>subject[0].toUpperCase()+subject.slice(1);
 context.renderCycle=()=>{};
 const page=readFileSync('public/index.html','utf8'),cycleStart=page.indexOf('const CYCLE_KEY ='),cycleEnd=page.indexOf('function renderCycle()',cycleStart);
 if(cycleStart<0||cycleEnd<0)throw new Error('V53 evidence-cycle reader not found');
 vm.runInContext(page.slice(cycleStart,cycleEnd),context);
 context.PowerhouseCoreStore=context.TrinityStore.open(localStorage,KEY,{isolated:true,validate:context.TrinityStore.core});
 vm.runInContext(readFileSync('public/data-safety/powerhouse-core-ui.js','utf8'),context);
 const input=window.document.getElementById('trinity-core-file');let files=[];
 Object.defineProperty(input,'files',{configurable:true,get:()=>files});
 class FileFixture extends Blob{constructor(raw,reader){super([raw]);this.reader=reader;this.raw=raw;}text(){return this.reader?this.reader():Promise.resolve(this.raw);}}
 return {window,document:window.document,context,memory,legacy,jobs,blobs,location,input,get writes(){return writes;},get reloads(){return reloads;},get confirms(){return confirms;},set beforeWrite(fn){beforeWrite=fn;},set confirmAction(fn){confirmAction=fn;},choose(raw,reader){const file=new FileFixture(raw,reader);files=[file];return{file,promise:input.onchange({target:input})};},flush(){for(const job of jobs.splice(0).filter(job=>job.delay===0))job.fn();},head(){const raw=memory.get(KEY+'__trinity_checkpoint_v1');return raw?JSON.parse(JSON.parse(raw).head):null;},otherSave(name){const other=context.TrinityStore.open(localStorage,KEY,{isolated:true,validate:context.TrinityStore.core});other.save({...JSON.parse(legacy),profile:{name}});},snapshot:()=>[...memory.entries()]};
}
const incoming=name=>' \n'+JSON.stringify({version:8,profile:{name},attempts:[],retests:[],ratings:{},futureRoot:{retain:'literal original'}})+'\n ';

domTest('actual core recovery yields after native confirmation and normally commits with exact legacy original preserved',async()=>{
 const q=await mount(),raw=incoming('Reviewed import'),run=q.choose(raw);await tick();
 assert.equal(q.confirms,1);assert.equal(q.writes,0,'No commit before the queued task boundary');
 q.flush();await run.promise;
 assert.equal(q.head().profile.name,'Reviewed import');assert.deepEqual(q.head().futureRoot,{retain:'literal original'});
 assert.equal(q.memory.get(KEY),q.legacy);assert(q.memory.get(KEY+'__trinity_originals_v1').includes('Original'));assert.equal(q.reloads,1);assert.equal(q.blobs.length,0);
});

domTest('actual core recovery refuses newer real-store checkpoint after confirm and retains exact selected bytes for private export',async()=>{
 const q=await mount(),raw=incoming('Uncommitted incoming');let winner;
 q.confirmAction=()=>{q.otherSave('Winner B');winner=q.snapshot();return true;};
 const run=q.choose(raw);await tick();q.flush();await run.promise;
 assert.deepEqual(q.snapshot(),winner);assert.equal(q.head().profile.name,'Winner B');assert.equal(q.reloads,0);
 assert.match(q.document.getElementById('trinity-restore-message').textContent,/kept.*private export/);
 q.document.getElementById('trinity-export-incoming').onclick();assert.equal(q.blobs.length,1);
 assert.equal(Buffer.from(await q.blobs[0].arrayBuffer()).toString(),raw);
});

domTest('captured original/cycle/copies/modules/incoming exports refuse a bare shared URL before flags/events and resume privately',async()=>{
 const q=await mount(),raw=incoming('Private selected original');q.confirmAction=()=>false;
 await q.choose(raw).promise;
 const ids=['trinity-export-original','trinity-export-cycle-original','trinity-export-copies','trinity-export-pending-modules','trinity-export-incoming'];
 const callbacks=ids.map(id=>q.document.getElementById(id).onclick),before=q.snapshot();
 q.location.search='?share=1';callbacks.forEach(fn=>fn());
 assert.equal(q.blobs.length,0);assert.deepEqual(q.snapshot(),before);
 q.window.dispatchEvent(new q.window.Event('popstate'));
 assert.equal(q.document.getElementById('trinity-data-status').hidden,true);assert.equal(q.document.getElementById('trinity-export-incoming').hidden,true);
 q.location.search='';q.window.dispatchEvent(new q.window.Event('popstate'));
 assert.equal(q.document.getElementById('trinity-export-incoming').hidden,false);
 q.document.getElementById('trinity-export-incoming').onclick();assert.equal(Buffer.from(await q.blobs[0].arrayBuffer()).toString(),raw);
});

domTest('actual core recovery stops on direct shared URL, later typed edits and detached owner without any write',async()=>{
 for(const action of ['url','input','detach']){
  const q=await mount(),before=q.snapshot();
  q.confirmAction=()=>{if(action==='url')q.location.search='?share=1';if(action==='input')q.document.getElementById('profile-name').dispatchEvent(new q.window.Event('input',{bubbles:true}));if(action==='detach')q.document.getElementById('trinity-data-status').remove();return true;};
  const run=q.choose(incoming('Must remain uncommitted'));await tick();q.flush();await run.promise;
  assert.deepEqual(q.snapshot(),before,action);assert.equal(q.writes,0,action);assert.equal(q.reloads,0,action);
 }
});

domTest('superseded slow file cannot overwrite the latest reviewed import or clear its selected request',async()=>{
 const q=await mount();let resolveOld;
 const old=q.choose(incoming('Old request'),()=>new Promise(resolve=>{resolveOld=resolve;}));
 const current=q.choose(incoming('Latest request'));await tick();q.flush();await current.promise;
 const saved=q.snapshot();resolveOld(incoming('Old request'));await old.promise;
 assert.deepEqual(q.snapshot(),saved);assert.equal(q.head().profile.name,'Latest request');assert.equal(q.reloads,1);assert.equal(q.confirms,1);
});

domTest('cancel, pagehide and unsupported schemas preserve stored originals and never add academic credit',async()=>{
 for(const action of ['cancel','pagehide','future']){
  const q=await mount(),before=q.snapshot();let resolveRead;
  const raw=action==='future'?JSON.stringify({version:999,attempts:[],retests:[]}):incoming('Not committed');
  const run=q.choose(raw,action==='future'?undefined:()=>new Promise(resolve=>{resolveRead=resolve;}));
  if(action==='cancel')q.input.dispatchEvent(new q.window.Event('cancel'));
  if(action==='pagehide')q.window.dispatchEvent(new q.window.Event('pagehide'));
  if(resolveRead)resolveRead(raw);await run.promise;
  assert.deepEqual(q.snapshot(),before,action);assert.equal(q.writes,0,action);assert.equal(q.confirms,0,action);assert.equal(q.reloads,0,action);
 }
});

domTest('V13 evidence-cycle bytes export exactly through the actual CYCLE_KEY, readCycle and saveCycle path',async()=>{
 const raw=' \n{"subject":"chemistry","step":2,"done":[0,1]}\n ';
 const q=await mount({cycleRaw:raw});
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(evidenceCycle)',q.context)),{subject:'chemistry',step:2,done:[0,1]});
 const before=q.snapshot();
 q.document.getElementById('trinity-export-cycle-original').onclick();
 const exact=JSON.parse(await q.blobs.at(-1).text());
 assert.equal(exact.schema,'powerhouse-evidence-cycle-raw-v1');assert.equal(exact.storageKey,CYCLE_KEY);assert.equal(exact.present,true);assert.equal(exact.raw,raw);
 assert.deepEqual(q.snapshot(),before,'export is read-only');
 assert.equal(vm.runInContext('saveCycle({...evidenceCycle,step:3})',q.context),true);
 assert.equal(q.memory.get(CYCLE_KEY),raw);
 assert.deepEqual(JSON.parse(JSON.parse(q.memory.get(CYCLE_KEY+'__trinity_checkpoint_v1')).head),
  {subject:'chemistry',step:3,done:[0,1]});
});

domTest('a V13 write inside the final checkpoint write remains exact and a later candidate write pauses',async()=>{
 const original=' {"subject":"chemistry","step":2,"done":[0,1]} ';
 const late=' {"subject":"physics","step":0,"done":[]} ';
 const key=CYCLE_KEY+'__trinity_checkpoint_v1',q=await mount({cycleRaw:original});
 q.beforeWrite=storageKey=>{if(storageKey===key)q.memory.set(CYCLE_KEY,late);};
 assert.equal(vm.runInContext('saveCycle({...evidenceCycle,step:3})',q.context),true);
 assert.equal(q.memory.get(CYCLE_KEY),late);
 const saved=q.memory.get(key);
 assert.deepEqual(JSON.parse(JSON.parse(saved).head),{subject:'chemistry',step:3,done:[0,1]});
 assert.equal(vm.runInContext('saveCycle({...evidenceCycle,step:4})',q.context),false);
 assert.equal(q.memory.get(key),saved);
 q.document.getElementById('trinity-export-cycle-original').onclick();
 const recovery=JSON.parse(await q.blobs.at(-1).text());
 assert.equal(recovery.raw,late);
 assert.equal(recovery.candidateCopies.checkpointRaw,saved);
 assert.equal(JSON.parse(saved).legacyRaw,original);
});

domTest('unknown cycle records and quota refusals preserve legacy bytes and the displayed state',async()=>{
 const bad=' {"version":99,"subject":"physics"} ';
 const blocked=await mount({cycleRaw:bad});
 assert.equal(vm.runInContext('saveCycle({...evidenceCycle,step:1})',blocked.context),false);
 assert.equal(blocked.writes,0);
 assert.equal(blocked.memory.get(CYCLE_KEY),bad);
 const original=' {"subject":"chemistry","step":2,"done":[0,1]} ';
 const q=await mount({cycleRaw:original});
 q.beforeWrite=key=>{if(key===CYCLE_KEY+'__trinity_checkpoint_v1')throw new Error('Synthetic quota failure');};
 assert.equal(vm.runInContext('saveCycle({...evidenceCycle,step:3})',q.context),false);
 assert.equal(vm.runInContext('evidenceCycle.step',q.context),2);
 assert.equal(q.memory.get(CYCLE_KEY),original);
 assert.equal(q.memory.has(CYCLE_KEY+'__trinity_checkpoint_v1'),false);
 assert.ok([...q.memory.keys()].some(key=>key.startsWith(CYCLE_KEY+'__trinity_claim_v1:')));
});

domTest('review keeps either chosen version, archives the prior values and re-enables the study cycle',async()=>{
 const previous=' {"subject":"chemistry","step":1,"done":[0]} ';
 const later=' {"subject":"biology","step":2,"done":[0,1]} ';
 const checkpoint=CYCLE_KEY+'__trinity_checkpoint_v1';
 for(const useLegacy of [false,true]){
  const q=await mount({cycleRaw:previous});
  assert.equal(vm.runInContext('saveCycle({...evidenceCycle,subject:"physics"})',q.context),true);
  const earlierCandidate=JSON.parse(q.memory.get(checkpoint)).head;
  q.memory.set(CYCLE_KEY,later);
  vm.runInContext('openCycleReview()',q.context);
  assert.match(q.document.getElementById('cycle-review-current').textContent,/Physics/);
  assert.match(q.document.getElementById('cycle-review-legacy').textContent,/Biology/);
  const pending=vm.runInContext(`chooseReviewedCycle(${useLegacy})`,q.context);
  assert.equal(JSON.parse(q.memory.get(checkpoint)).head,earlierCandidate,'Choice waits for the next task');
  q.flush();await pending;
  assert.equal(q.memory.get(CYCLE_KEY),later);
  assert.equal(JSON.parse(JSON.parse(q.memory.get(checkpoint)).head).subject,useLegacy?'biology':'physics');
  const originals=JSON.parse(q.memory.get(CYCLE_KEY+'__trinity_originals_v1')).map(row=>row.raw);
  for(const raw of [previous,later,earlierCandidate])assert.ok(originals.includes(raw));
  assert.equal(vm.runInContext('PowerhouseCycleStore.readOnly',q.context),false);
  assert.equal(q.document.getElementById('cycle-review-legacy').textContent,'');
  assert.equal(q.memory.get(KEY),q.legacy);
 }
});

domTest('review rejects changed source bytes and scrubs the comparison when privacy changes before commit',async()=>{
 const raw=' {"subject":"chemistry","step":1,"done":[0]} ';
 const candidate=CYCLE_KEY+'__trinity_checkpoint_v1';
 for(const scenario of ['legacy changes','privacy changes','candidate changes']){
  const q=await mount({cycleRaw:raw});
  assert.equal(vm.runInContext('saveCycle({...evidenceCycle,subject:"physics"})',q.context),true);
  q.memory.set(CYCLE_KEY,' {"subject":"biology","step":2,"done":[0,1]} ');
  vm.runInContext('openCycleReview()',q.context);
  const pending=vm.runInContext('chooseReviewedCycle(true)',q.context);
  if(scenario==='privacy changes')q.location.search='?share=1';
  if(scenario==='legacy changes')q.memory.set(CYCLE_KEY,' {"subject":"biology","step":3,"done":[0,1,2]} ');
  if(scenario==='candidate changes'){
   const latest=JSON.parse(q.memory.get(candidate));
   latest.head='{"subject":"physics","step":2,"done":[0,1]}';
   q.memory.set(candidate,JSON.stringify(latest));
  }
  const before=q.snapshot(),writes=q.writes;
  q.flush();await pending;
  assert.deepEqual(q.snapshot(),before,scenario);
  assert.equal(q.writes,writes,scenario);
  assert.equal(q.document.getElementById('cycle-review-current').textContent,'',scenario);
  assert.equal(q.document.getElementById('cycle-review-dialog').open,false,scenario);
 }
});

domTest('complete recovery exports carry exact malformed and absent V53 cycle originals without rewriting them',async()=>{
 for(const raw of [' \n{"futureField":"preserve byte-for-byte"}\n ',null]){
  const q=await mount({cycleRaw:raw});
  if(raw===null)q.memory.delete(CYCLE_KEY);
  const before=q.snapshot();
  const captures=[
   ['trinity-export-cycle-original',backup=>backup],
   ['trinity-export-copies',backup=>backup.evidenceCycle],
   ['trinity-export-pending-modules',backup=>backup.evidenceCycle]
  ];
  for(const [id,select] of captures){
   q.document.getElementById(id).onclick();
   const backup=JSON.parse(await q.blobs.at(-1).text()),cycle=select(backup);
   assert.equal(cycle.storageKey,CYCLE_KEY,id);assert.equal(cycle.present,raw!==null,id);assert.equal(cycle.raw,raw,id);
   assert.deepEqual(q.snapshot(),before,id+' is read-only');
  }
 }
});

domTest('mobile recovery gives a concise banner and keeps failures visible outside the closed disclosure',async()=>{
 const q=await mount({mobile:true}),message=q.document.getElementById('trinity-data-message'),details=q.document.querySelector('#trinity-data-status details'),guidance=q.document.querySelector('.trinity-mobile-guidance'),restore=q.document.getElementById('trinity-restore-message'),before=q.snapshot();
 assert.match(message.textContent,/stored in this browser.*Export it before rollback or refresh/i);assert.doesNotMatch(message.textContent,/older versions|other modules|older tabs/i);
 assert.equal(details.querySelector('summary').textContent,'Version & data recovery · V71');assert.match(guidance.textContent,/older versions.*Other modules.*Older tabs/i);assert.equal(details.hasAttribute('open'),false);
 assert.equal(restore.closest('details'),null);assert.equal(restore.hidden,true);
 const run=q.choose('not a valid JSON backup');await run.promise;
 assert.equal(restore.hidden,false);assert.equal(restore.getAttribute('role'),'alert');assert.equal(restore.getAttribute('aria-live'),'assertive');assert.equal(restore.getAttribute('data-kind'),'error');
 details.removeAttribute('open');assert.equal(restore.hidden,false);assert.deepEqual(q.snapshot(),before);
});

domTest('paused core failures stay visible as alerts and preserve exact unreadable original bytes',async()=>{
 const raw='synthetic unreadable core bytes',q=await mount({mobile:true,storedRaw:raw}),host=q.document.getElementById('trinity-data-status'),message=q.document.getElementById('trinity-data-message');
 assert.equal(host.getAttribute('data-paused'),'true');assert.equal(message.getAttribute('role'),'alert');assert.equal(message.getAttribute('aria-live'),'assertive');assert.match(message.textContent,/original stored bytes are preserved/i);assert.equal(q.memory.get(KEY),raw);assert.equal(q.document.querySelector('#trinity-data-status details').hasAttribute('open'),false);
});
