import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const packagePath=process.env.DOM_QA_PACKAGE;
const domTest=(name,fn)=>test(name,{skip:!packagePath},fn);
const KEY='al_performance_powerhouse_v4',CYCLE='alpp_evidence_cycle_v1';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const source=readFileSync('public/index.html','utf8');
const actualImport=source.slice(source.indexOf('let backupImportRevision ='),source.indexOf('\nfunction showWelcome()'));
const actualExport=source.slice(source.indexOf('function backupDownloadPrivate()'),source.indexOf('let backupImportRevision ='));
const actualCycle=source.slice(source.indexOf('const CYCLE_KEY ='),source.indexOf('function renderCycle()'));
const backup=name=>' \n'+JSON.stringify({version:8,profile:{name},attempts:[],retests:[],ratings:{},futureRoot:{literal:'retain unknown source'},evidenceCycle:{subject:'physics',step:0,done:[]}})+'\n ';

async function mount({sourceKey=KEY}={}){
 const {parseHTML}=await import(pathToFileURL(packagePath).href);
 const {window}=parseHTML('<html><body><button id="reset-data">Reset</button><button id="share-safe-btn">Share</button><button id="data-btn">Data</button><button id="export-data">Export</button><button id="weekly-report">Review</button><input id="profile-name"><input id="import-file" type="file"><dialog id="data-dialog"></dialog><dialog id="welcome-dialog"></dialog><main></main></body></html>');
 const initial={version:8,profile:{name:'Original',year:'2027'},attempts:[],retests:[],ratings:{},dailyTargets:{physics:1},dailyEntries:[],courseCorrection:{dailyAudits:{},rabbitHoleEvents:[],planningOverrides:[],rescueRuns:[]}};
 const legacy=' '+JSON.stringify(initial)+' ',memory=new Map([[sourceKey,legacy]]),jobs=[],blobs=[],readers=[],messages=[];
 let writes=0,reads=0,denied=false,snapshots=0,confirms=0,confirmAction=()=>true;
 let beforeWrite=()=>{};
 const api={getItem(key){reads++;if(denied)throw Error('Storage denied');return memory.get(key)??null;},setItem(key,value){beforeWrite(key);writes++;memory.set(key,String(value));},removeItem(key){writes++;memory.delete(key);},keys:()=>[...memory.keys()]};
 const localStorage=new Proxy({}, {get:(_target,key)=>api[key],ownKeys:()=>[...memory.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})});
 const location={search:'',reload(){throw Error('Main import must not reload');}};
 const context=vm.createContext({window,document:window.document,localStorage,location,URLSearchParams,Blob,Event:window.Event,CustomEvent:window.CustomEvent,MutationObserver:window.MutationObserver,crypto:{randomUUID:()=> 'fixture-'+writes+'-'+jobs.length},APP_KEY:KEY,shareSafeMode:false,state:JSON.parse(legacy),OLD_V6_DAILY_TARGETS:{legacy:true},DEFAULT_DAILY_TARGETS:{physics:1},setTimeout(fn,delay){jobs.push({fn,delay});return jobs.length;},URL:{createObjectURL(blob){blobs.push(blob);return 'blob:main-fixture';},revokeObjectURL(){}},confirm(){confirms++;return confirmAction();},toggleShareSafe(){context.shareSafeMode=!context.shareSafeMode;},PowerhouseEvidence:{validateBackup(){},normalizeCycle:value=>value??{subject:'physics',step:0,done:[]}},allTopics:()=>[],SUBJECTS:['biology','chemistry','physics'],ATTEMPT_TYPE_NAMES:{},ERROR_NAMES:{},todayISO:()=> '2026-10-29',SYLLABUS_PLAN:[],toast:message=>messages.push(message),defaultState:()=>structuredClone(initial),normalizeDailyTargets:value=>value,snapshotState(){snapshots++;return true;},refreshAll(){},renderCycle(){},mapDonatedTrackerToDaily(){throw Error('This fixture does not reimplement the legacy mapper');},FileReader:class{constructor(){readers.push(this);}readAsText(file){this.file=file;}},$:id=>window.document.getElementById(id)});
 vm.runInContext(readFileSync('public/data-safety/safe-store.js','utf8'),context);
 context.PowerhouseCoreStore=context.TrinityStore.open(localStorage,KEY,{isolated:true,validate:context.TrinityStore.core,fallbacks:['al_performance_powerhouse_v3']});
 context.saveState=()=>{try{context.PowerhouseCoreStore.save(context.state);return true;}catch{return false;}};
 vm.runInContext(actualCycle,context);
 vm.runInContext(readFileSync('public/data-safety/powerhouse-core-ui.js','utf8'),context);
 vm.runInContext(actualImport,context);
 const backupStatus=window.document.createElement('p');
 backupStatus.id='backup-status';
 window.document.getElementById('data-dialog').append(backupStatus);
 vm.runInContext('let backupExportedInTab = null;'+actualExport,context);
 context.refreshBackupHealth=()=>{};
 context.setBeforeFixtureWrite=fn=>{beforeWrite=fn;};
 for(const id of ['data-dialog','welcome-dialog'])window.document.getElementById(id).close=()=>{};
 class FileFixture extends Blob{constructor(raw){super([raw]);this.raw=raw;}}
 return {window,document:window.document,context,memory,legacy,jobs,blobs,messages,location,get writes(){return writes;},get reads(){return reads;},get snapshots(){return snapshots;},get confirms(){return confirms;},set storageDenied(value){denied=value;},set confirmAction(fn){confirmAction=fn;},choose(raw){const file=new FileFixture(raw);context.importData(file);const reader=readers.at(-1);return {file,reader,complete:()=>{reader.result=raw;return reader.onload();}};},flush(){for(const job of jobs.splice(0).filter(job=>job.delay===0))job.fn();},head(){const raw=memory.get(KEY+'__trinity_checkpoint_v1');return raw?JSON.parse(JSON.parse(raw).head):null;},otherSave(name){const other=context.TrinityStore.open(localStorage,KEY,{isolated:true,validate:context.TrinityStore.core});other.save({...structuredClone(initial),profile:{name}});},snapshot:()=>[...memory.entries()]};
}

domTest('private backup exports the current tab without saving, including a V13 fallback and its original bytes',async()=>{
 const v13='al_performance_powerhouse_v3',q=await mount({sourceKey:v13});
 q.document.getElementById('data-dialog').open=true;
 q.context.state.profile.name='Unsaved tab draft';
 q.context.exportData();
 assert.equal(q.blobs.length,1);
 const payload=JSON.parse(await q.blobs[0].text());
 assert.equal(payload.profile.name,'Unsaved tab draft');
 assert.equal(payload.version,8);
 assert.equal(payload.evidenceCycle.subject,'physics');
 assert.ok(Date.parse(payload.lastExportedAt)>0);
 assert.equal(q.context.state.lastExportedAt,undefined);
 assert.deepEqual(q.snapshot(),[[v13,q.legacy]]);
 assert.equal(q.writes,0);
 assert.equal(q.snapshots,0);
 assert.match(q.document.getElementById('backup-status').textContent,/in this tab/);
});

domTest('a cycle write failure reports the saved core and keeps the uncommitted input privately exportable',async()=>{
 const q=await mount(),raw=backup('Core committed');
 q.context.setBeforeFixtureWrite(key=>{if(key===CYCLE+'__trinity_checkpoint_v1')throw Error('Synthetic quota failure');});
 const run=q.choose(raw),pending=run.complete();await tick();q.flush();await pending;
 assert.equal(q.head().profile.name,'Core committed');
 assert.equal(q.memory.has(CYCLE),false);
 assert.equal(q.memory.has(CYCLE+'__trinity_checkpoint_v1'),false);
 assert.match(q.messages.at(-1),/Core evidence imported.*study cycle could not be saved/);
 q.document.getElementById('trinity-export-incoming').onclick();
 assert.equal(await q.blobs.at(-1).text(),raw);
});

domTest('backup from a stale tab exports newer exact checkpoint bytes and the separate draft without writes',async()=>{
 const q=await mount();
 q.document.getElementById('data-dialog').open=true;
 q.context.state.profile.name='Stale draft';
 q.memory.set(CYCLE,' {"unrecognizedCycle":"preserve exact text"} ');
 q.otherSave('Newer tab');
 const before=q.snapshot(),writes=q.writes;
 q.context.exportData();
 const recovery=JSON.parse(await q.blobs[0].text());
 assert.equal(recovery.schema,'trinity-raw-recovery-v1');
 assert.equal(recovery.storedRaw,q.legacy);
 assert.equal(recovery.checkpointRaw,q.memory.get(KEY+'__trinity_checkpoint_v1'));
 assert.equal(JSON.parse(JSON.parse(recovery.checkpointRaw).head).profile.name,'Newer tab');
 assert.equal(recovery.inMemoryDraft.profile.name,'Stale draft');
 assert.equal(recovery.cycleStoredRaw,q.memory.get(CYCLE));
 assert.equal(recovery.inMemoryEvidenceCycle.subject,'physics');
 assert.deepEqual(q.snapshot(),before);
 assert.equal(q.writes,writes);
 assert.equal(q.snapshots,0);
});

domTest('unavailable storage leaves a draft download with explicit unavailable-copy indicators',async()=>{
 const q=await mount();
 q.document.getElementById('data-dialog').open=true;
 q.storageDenied=true;
 q.context.exportData();
 const recovery=JSON.parse(await q.blobs[0].text());
 assert.equal(recovery.inMemoryDraft.profile.name,'Original');
 assert.equal(recovery.storedCopiesUnavailable,true);
 assert.equal(recovery.cycleStoredRawUnavailable,true);
 assert.equal(q.writes,0);
 assert.match(q.messages.at(-1),/could not be read/);
});

domTest('direct backup and weekly report actions stop before private reads in share mode and with a closed dialog',async()=>{
 const q=await mount(),dialog=q.document.getElementById('data-dialog'),reads=q.reads;
 for(const setup of [
  ()=>{dialog.open=false;},
  ()=>{dialog.open=true;q.location.search='?share=1';},
  ()=>{q.location.search='';q.document.body.classList.add('share-safe');},
  ()=>{q.document.body.classList.remove('share-safe');q.context.shareSafeMode=true;},
  ()=>{q.context.shareSafeMode=false;q.window.dispatchEvent(new q.window.Event('pagehide'));},
 ]){
  setup();q.context.exportData();q.context.exportWeeklyReport();
 }
 assert.equal(q.reads,reads);
 assert.equal(q.writes,0);
 assert.equal(q.blobs.length,0);
});

domTest('actual main import commits only after its task boundary and preserves normalization, unknown fields and legacy bytes',async()=>{
 const q=await mount(),run=q.choose(backup('Reviewed import')),promise=run.complete();await tick();
 assert.equal(q.confirms,1);assert.equal(q.writes,0);assert.equal(q.snapshots,0);
 q.flush();await promise;
 assert.equal(q.head().profile.name,'Reviewed import');assert.equal(q.head().profile.year,'2027');assert.deepEqual(q.head().futureRoot,{literal:'retain unknown source'});
 assert.equal(q.head().version,8);assert.equal(q.head().productVersion,'V6');assert.equal(q.memory.get(KEY),q.legacy);assert.equal(q.snapshots,1);
 assert.equal(q.memory.has(CYCLE),false,'Import must leave the V13 key untouched');
 assert.deepEqual(JSON.parse(JSON.parse(q.memory.get(CYCLE+'__trinity_checkpoint_v1')).head),
  {subject:'physics',step:0,done:[]});
 assert.equal(q.document.getElementById('trinity-export-incoming').hidden,true);assert.equal(q.blobs.length,0);
});

domTest('main import rejects the raw legacy export with a clear restore warning and no storage mutation',async()=>{
 const q=await mount(),raw=JSON.stringify({schema:'powerhouse-retained-legacy-raw-v1',records:[{key:'al_performance_command_centre_v6',present:true,raw:'private sentinel'}]}),before=q.snapshot();
 const run=q.choose(raw);await run.complete();
 assert.deepEqual(q.snapshot(),before);assert.equal(q.writes,0);assert.equal(q.snapshots,0);assert.equal(q.confirms,0);
 assert.match(q.messages.at(-1),/raw legacy export is not a restorable Powerhouse backup.*cannot restore those records here/i);
});

domTest('newer numeric backup versions are refused before validation, confirmation or writes while their exact selected file remains privately exportable',async()=>{
 const q=await mount(),incoming={...JSON.parse(backup('Future schema record')),version:999},raw=' \n'+JSON.stringify(incoming)+'\n ',before=q.snapshot();
 let validations=0;q.context.PowerhouseEvidence.validateBackup=()=>{validations++;};
 const run=q.choose(raw),promise=run.complete();await tick();q.flush();await promise;
 assert.equal(validations,0,'unsupported numeric versions must not enter ordinary backup validation');
 assert.deepEqual(q.snapshot(),before);assert.equal(q.writes,0);assert.equal(q.snapshots,0);assert.equal(q.confirms,0);
 assert.equal(q.context.state.profile.name,'Original');
 assert.match(q.messages.at(-1),/version 999.*newer.*supported.*8.*keep.*file.*compatible version/i);
 const exportOriginal=q.document.getElementById('trinity-export-incoming');
 assert.equal(exportOriginal.hidden,false,'the rejected original remains available for explicit private export');
 q.location.search='?share=1';exportOriginal.onclick();
 assert.equal(q.blobs.length,0,'a rejected newer backup must not be exported through a captured control while shared');
 q.location.search='';
 exportOriginal.onclick();assert.equal(q.blobs.length,1);
 assert.equal(Buffer.from(await q.blobs[0].arrayBuffer()).toString(),raw,'selected original bytes, including whitespace, stay exact');
 assert.deepEqual(q.snapshot(),before);assert.equal(q.writes,0);assert.equal(q.snapshots,0);assert.equal(q.confirms,0);
});

domTest('missing and lower supported numeric backup versions retain their existing import behavior regardless of productVersion display text',async()=>{
 for(const version of [undefined,1,7,8]){
  const q=await mount(),incoming={...JSON.parse(backup('Supported legacy '+String(version))),productVersion:'V999 display label'};
  if(version===undefined)delete incoming.version;else incoming.version=version;
  const raw=' \n'+JSON.stringify(incoming)+'\n ',promise=q.choose(raw).complete();await tick();q.flush();await promise;
  assert.equal(q.confirms,1,String(version));assert.equal(q.snapshots,1,String(version));
  assert.equal(q.head().profile.name,incoming.profile.name,String(version));
  assert.equal(q.head().version,8,'existing supported-backup normalization remains unchanged');
  assert.deepEqual(q.head().futureRoot,incoming.futureRoot,'existing unknown source fields are retained');
  assert.equal(q.memory.get(KEY),q.legacy,'the exact previously stored legacy bytes remain intact');
 }
});

domTest('actual main import refuses a newer checkpoint committed inside native confirm before any snapshot or normalization',async()=>{
 const q=await mount(),raw=backup('Uncommitted A');let winner;
 q.confirmAction=()=>{q.otherSave('Winner B');winner=q.snapshot();return true;};
 const run=q.choose(raw),promise=run.complete();await tick();q.flush();await promise;
 assert.deepEqual(q.snapshot(),winner);assert.equal(q.head().profile.name,'Winner B');assert.equal(q.context.state.profile.name,'Original');assert.equal(q.snapshots,0);
 assert.match(q.messages.at(-1),/interrupted.*private export/);
 q.document.getElementById('trinity-export-incoming').onclick();assert.equal(Buffer.from(await q.blobs[0].arrayBuffer()).toString(),raw);
});

domTest('actual main import rejects independent evidence-cycle edits while confirming without replacing either store',async()=>{
 for(const target of ['memory','raw']){
  const q=await mount();let winner;
  q.confirmAction=()=>{if(target==='memory')vm.runInContext('evidenceCycle={subject:"biology",step:1,done:[0]}',q.context);else q.memory.set(CYCLE,' {"subject":"biology","step":1,"done":[0]} ');winner=q.snapshot();return true;};
  const run=q.choose(backup('Must remain private')),promise=run.complete();await tick();q.flush();await promise;
  assert.deepEqual(q.snapshot(),winner,target);assert.equal(q.snapshots,0,target);assert.equal(q.context.state.profile.name,'Original',target);
 }
});

domTest('main delayed reads retire on cancel, form edit, detached input, private/shared roundtrip and page lifetime',async()=>{
 for(const action of ['cancel','input','detach','url','roundtrip','pagehide']){
  const q=await mount(),before=q.snapshot(),run=q.choose(backup('Late private payload'));
  if(action==='cancel')q.document.getElementById('import-file').dispatchEvent(new q.window.Event('cancel'));
  if(action==='input')q.document.getElementById('profile-name').dispatchEvent(new q.window.Event('input',{bubbles:true}));
  if(action==='detach')q.document.getElementById('import-file').remove();
  if(action==='url')q.location.search='?share=1';
  if(action==='roundtrip'){q.location.search='?share=1';q.window.dispatchEvent(new q.window.Event('popstate'));q.location.search='';q.window.dispatchEvent(new q.window.Event('popstate'));}
  if(action==='pagehide')q.window.dispatchEvent(new q.window.Event('pagehide'));
  await run.complete();assert.deepEqual(q.snapshot(),before,action);assert.equal(q.snapshots,0,action);assert.equal(q.confirms,0,action);
 }
});

domTest('main requests are selection-bound; an old file cannot commit, replace the newer original or revive stale status',async()=>{
 const q=await mount(),old=q.choose(backup('Old read')),latest=q.choose(backup('Latest read')),promise=latest.complete();await tick();q.flush();await promise;
 const saved=q.snapshot(),message=q.messages.at(-1);await old.complete();
 assert.deepEqual(q.snapshot(),saved);assert.equal(q.head().profile.name,'Latest read');assert.equal(q.messages.at(-1),message);assert.equal(q.confirms,1);
});

domTest('main native Cancel retains exact selected original privately and captured recovery exports refuse a bare shared URL',async()=>{
 const q=await mount(),raw=backup('Cancelled original'),before=q.snapshot();q.confirmAction=()=>false;
 await q.choose(raw).complete();assert.deepEqual(q.snapshot(),before);assert.equal(q.snapshots,0);
 const ids=['trinity-export-original','trinity-export-copies','trinity-export-pending-modules','trinity-export-incoming'],callbacks=ids.map(id=>q.document.getElementById(id).onclick);
 q.location.search='?share=1';callbacks.forEach(fn=>fn());assert.equal(q.blobs.length,0);
 q.window.dispatchEvent(new q.window.Event('popstate'));assert.equal(q.document.getElementById('trinity-data-status').hidden,true);
 q.location.search='';q.window.dispatchEvent(new q.window.Event('popstate'));
 q.document.getElementById('trinity-export-incoming').onclick();assert.equal(Buffer.from(await q.blobs[0].arrayBuffer()).toString(),raw);
});

domTest('the existing legacy ratings branch still imports only its ratings and delayed legacy files cannot erase newer work',async()=>{
 const raw=' {"physics|1|1":2} ',q=await mount(),original=structuredClone(q.context.state);
 await q.choose(raw).complete();assert.equal(q.confirms,0);assert.equal(q.snapshots,0);
 assert.deepEqual(q.head(),{...original,ratings:{'physics|1|1':2}});assert.equal(q.memory.get(KEY),q.legacy);
 const later=q.choose(' {"physics|1|1":3} ');q.otherSave('Newer legacy review');const winner=q.snapshot();
 await later.complete();assert.deepEqual(q.snapshot(),winner);assert.equal(q.head().profile.name,'Newer legacy review');
});

domTest('reset refuses a changed ledger or share-safe view after the native prompt', async () => {
  for (const change of ['tab', 'share', 'edit']) {
    const q = await mount();
    q.document.getElementById('data-dialog').open = true;
    q.context.prompt = () => 'RESET';
    q.document.getElementById('reset-data').click();
    if (change === 'tab') q.otherSave('Newer');
    if (change === 'share') q.location.search = '?share=1';
    if (change === 'edit') q.context.state.profile.name = 'Edited';
    const latest = q.snapshot();
    q.flush();
    await tick();
    assert.equal(q.snapshots, 0, change);
    assert.deepEqual(q.snapshot(), latest, change);
    assert.equal(q.context.state.profile.name, change === 'edit' ? 'Edited' : 'Original');
  }
});
