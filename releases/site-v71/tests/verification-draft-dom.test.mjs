import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const packagePath=process.env.DOM_QA_PACKAGE;const domTest=(title,fn)=>test(title,{skip:!packagePath},fn),KEY='alpp_verification_chains_v7';
async function mount(options={}){const {parseHTML}=await import(pathToFileURL(packagePath).href),{window}=parseHTML('<html><body><section id="panel-repairs"></section><button id="outside">Elsewhere</button></body></html>'),document=window.document;window.HTMLElement.prototype.scrollIntoView=()=>{};window.HTMLElement.prototype.focus=()=>{};
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value||'';},set(value){for(const o of this.querySelectorAll('option'))if(o.value===String(value))o.setAttribute('selected','');else o.removeAttribute('selected');}});
 const saved={a:{originalId:'a',skill:'Saved weakness',diagnosis:'Saved diagnosis',repair:'Saved repair',markingSource:'Scheme'},b:{originalId:'b',skill:'Other weakness',diagnosis:'Other diagnosis'}};let stored=options.raw??JSON.stringify(saved),writes=0,blob=null;
 const extra=new Map(options.checkpoint?[[KEY+'__trinity_checkpoint_v1',options.checkpoint]]:[]);const storage={getItem:key=>key===KEY?stored:extra.get(key)??null,setItem(key,value){writes++;if(key===KEY)stored=value;else extra.set(key,value);},keys:()=>[KEY,...extra.keys()],removeItem:key=>extra.delete(key)};
 class FormDataFixture{constructor(form){return new Map([...form.querySelectorAll('[name]')].filter(el=>el.type!=='checkbox'||el.checked||el.hasAttribute('checked')).map(el=>[el.name||el.getAttribute('name'),el.value||'']));}}
 const context=vm.createContext({window,document,FormData:FormDataFixture,localStorage:storage,Event:window.Event,Blob,URL:{createObjectURL:value=>{blob=value;return 'blob:fixture';},revokeObjectURL(){}},setTimeout:(fn,delay)=>delay===0?setTimeout(fn,0):1,confirm:()=>true,shareSafeMode:false,PowerhouseUpgrade:{},state:{attempts:['a','b'].map(id=>({id,question:'Synthetic '+id,date:'2026-10-01',subject:'physics',earned:2,total:5,guesses:0,unaided:true}))},todayISO:()=> '2026-10-19',navigate(){}});window.PowerhouseUpgrade=context.PowerhouseUpgrade;
 vm.runInContext(readFileSync('public/data-safety/safe-store.js','utf8'),context);vm.runInContext(readFileSync('public/powerhouse/verification.js','utf8'),context);vm.runInContext(readFileSync('public/powerhouse/verification-ui.js','utf8'),context);
 return {context,window,document,api:window.PowerhouseVerificationDesk,extra,get writes(){return writes;},get stored(){const checkpoint=storage.getItem(KEY+'__trinity_checkpoint_v1');return checkpoint?JSON.parse(checkpoint).head:stored;},get legacyStored(){return stored;},set stored(value){stored=value;},get blob(){return blob;}};}
function edit(q,name,value){const el=q.document.querySelector('[name="'+name+'"]');el.value=value;el.dispatchEvent(new q.window.Event('input',{bubbles:true}));}
domTest('unsaved chain fields survive background renders, source switches and share-safe toggling',async()=>{const q=await mount();q.api.open('a');edit(q,'skill','Unsaved exact wording <keep>');q.context.PowerhouseUpgrade.onSave();assert.equal(q.document.querySelector('[name=skill]').value,'Unsaved exact wording <keep>');q.api.open('b');edit(q,'diagnosis','Second draft');q.api.open('a');assert.equal(q.document.querySelector('[name=skill]').value,'Unsaved exact wording <keep>');q.context.shareSafeMode=true;q.context.PowerhouseUpgrade.onSave();assert.equal(q.document.querySelector('form'),null);q.context.shareSafeMode=false;q.context.PowerhouseUpgrade.onSave();assert.equal(q.document.querySelector('[name=skill]').value,'Unsaved exact wording <keep>');assert.equal(q.writes,0);});
domTest('compare-before-save blocks an unseen newer tab value and preserves the current draft',async()=>{const q=await mount();q.api.open('a');edit(q,'skill','Keep this draft');const newer=JSON.stringify({a:{originalId:'a',skill:'A newer saved revision'}});q.stored=newer;q.document.querySelector('form').dispatchEvent(new q.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(q.stored,newer);assert.equal(q.writes,0);assert.equal(q.document.querySelector('[name=skill]').value,'Keep this draft');assert.match(q.document.querySelector('.v7-notice').textContent,/Another tab/);assert.equal(q.api.snapshot().readable,false);});
domTest('cross-tab notifications preserve drafts and private draft export contains unsubmitted text',async()=>{const q=await mount();q.api.open('a');edit(q,'diagnosis','My unsaved failure analysis');const event=new q.window.Event('storage');event.key=KEY;event.newValue='{"a":{"originalId":"a","skill":"Newer"}}';q.stored=event.newValue;q.window.dispatchEvent(event);assert.equal(q.document.querySelector('[name=diagnosis]').value,'My unsaved failure analysis');q.document.querySelector('#v7-draft-export').click();const exported=JSON.parse(await q.blob.text());assert.equal(exported.schema,'powerhouse-verification-drafts-v1');assert.equal(exported.drafts.a.diagnosis,'My unsaved failure analysis');assert.match(exported.notice,/not assessed or saved evidence/);assert.equal(q.writes,0);});
domTest('a successful same-baseline save commits the submitted fields and removes their draft',async()=>{const q=await mount();q.api.open('a');edit(q,'skill','A completed edited weakness');q.document.querySelector('form').dispatchEvent(new q.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(JSON.parse(q.stored).a.skill,'A completed edited weakness');assert.equal(JSON.parse(q.legacyStored).a.skill,'Saved weakness');assert.equal(q.api.snapshot().readable,true);q.document.querySelector('#v7-draft-export').click();assert.match(q.document.querySelector('.v7-notice').textContent,/No unsaved chain draft/);});
domTest('unsupported or overlong historical verification fields pause saving and export exact bytes',async()=>{
 for(const record of [{originalId:'a',skill:'Keep all future fields',newerProof:{id:'newer'}},{originalId:'a',skill:'x'.repeat(1501)},{originalId:'a',diagnosis:12}]){const raw=JSON.stringify({a:record}),q=await mount({raw});assert.equal(q.api.snapshot().readable,false);assert.match(q.document.querySelector('#v7-verification').textContent,/counts are paused/);assert.doesNotMatch(q.document.querySelector('#v7-verification').textContent,/0 retained chosen weaknesses/);q.api.open('a');edit(q,'skill','Do not replace unreadable source');q.document.querySelector('form').dispatchEvent(new q.window.Event('submit',{bubbles:true,cancelable:true}));assert.equal(q.legacyStored,raw);assert.equal(q.writes,0);q.document.querySelector('#v7-export').click();assert.equal(await q.blob.text(),raw);}
});
domTest('reviewed verification import rejects unsupported fields before normalization or replacement',async()=>{
 const q=await mount(),before=q.legacyStored,file=q.document.querySelector('#v7-file'),backup=JSON.stringify({schema:'powerhouse-verification-v7',records:{a:{originalId:'a',skill:'Future record',newerProof:'Must not disappear'}}});Object.defineProperty(file,'files',{value:[{size:backup.length,text:async()=>backup}]});await file.onchange({target:file});assert.equal(q.legacyStored,before);assert.equal(q.writes,0);assert.match(q.document.querySelector('.v7-notice').textContent,/Unsupported verification fields/);
});
domTest('explicit reviewed import can recover an unsupported original while retaining its exact bytes',async()=>{
 const raw=JSON.stringify({a:{originalId:'a',skill:'Future record',futureNote:'Retain exact original'}}),q=await mount({raw}),file=q.document.querySelector('#v7-file'),backup=JSON.stringify({schema:'powerhouse-verification-v7',records:{a:{originalId:'a',skill:'Reviewed supported copy',diagnosis:'Reviewed diagnosis'}}});Object.defineProperty(file,'files',{value:[{size:backup.length,text:async()=>backup}]});await file.onchange({target:file});assert.equal(q.legacyStored,raw);assert.equal(JSON.parse(q.extra.get(KEY+'__trinity_originals_v1')).some(copy=>copy.raw===raw),true);assert.equal(q.api.snapshot().readable,true);assert.equal(q.api.snapshot().records.a.skill,'Reviewed supported copy');assert.match(q.document.querySelector('.v7-notice').textContent,/imported/);
});
domTest('reviewed import still refuses newer legacy changes and keeps both original and in-tab draft',async()=>{
 const q=await mount(),backup=JSON.stringify({schema:'powerhouse-verification-v7',records:{a:{originalId:'a',skill:'Imported supported copy'}}});q.api.open('a');edit(q,'diagnosis','Keep unsubmitted diagnosis');const file=q.document.querySelector('#v7-file'),newer=JSON.stringify({a:{originalId:'a',skill:'Newer legacy tab copy'}});q.stored=newer;Object.defineProperty(file,'files',{value:[{size:backup.length,text:async()=>backup}]});await file.onchange({target:file});assert.equal(q.legacyStored,newer);assert.equal(q.writes,0);assert.equal(q.document.querySelector('[name=diagnosis]').value,'Keep unsubmitted diagnosis');assert.match(q.document.querySelector('.v7-notice').textContent,/Another tab/);
});
domTest('unsupported checkpoint recovery preserves the full checkpoint and refuses an unseen newer head',async()=>{
 const unsupported=JSON.stringify({schema:'future-checkpoint-v99',head:'future original head',futureData:{keep:'all fields'}}),q=await mount({checkpoint:unsupported}),before=q.legacyStored,file=q.document.querySelector('#v7-file'),backup=JSON.stringify({schema:'powerhouse-verification-v7',records:{a:{originalId:'a',skill:'Reviewed current schema'}}});assert.equal(q.api.snapshot().readable,false);Object.defineProperty(file,'files',{value:[{size:backup.length,text:async()=>backup}]});await file.onchange({target:file});assert.equal(q.api.snapshot().readable,true);assert.equal(q.legacyStored,before);assert.equal(JSON.parse(q.extra.get(KEY+'__trinity_originals_v1')).some(copy=>copy.raw===unsupported),true);
 const late=await mount(),newHead=JSON.stringify({schema:'trinity-checkpoint-v1',mode:'isolated-v1',head:JSON.stringify({a:{originalId:'a',skill:'Another current tab'}})}),lateFile=late.document.querySelector('#v7-file');late.extra.set(KEY+'__trinity_checkpoint_v1',newHead);Object.defineProperty(lateFile,'files',{value:[{size:backup.length,text:async()=>backup}]});await lateFile.onchange({target:lateFile});assert.equal(late.extra.get(KEY+'__trinity_checkpoint_v1'),newHead);assert.ok([...late.extra.keys()].some(key=>key.startsWith(KEY+'__trinity_claim_v1:')));assert.match(late.document.querySelector('.v7-notice').textContent,/Another tab/);
});
domTest('turning Share-safe on while a backup file is reading stops its private import',async()=>{
 const q=await mount(),before=q.legacyStored,file=q.document.querySelector('#v7-file');let finish;const reading=new Promise(resolve=>{finish=resolve;});Object.defineProperty(file,'files',{value:[{size:100,text:()=>reading}]});const pending=file.onchange({target:file});q.context.shareSafeMode=true;finish(JSON.stringify({schema:'powerhouse-verification-v7',records:{a:{originalId:'a',skill:'Must not import while shared'}}}));await pending;assert.equal(q.legacyStored,before);assert.equal(q.writes,0);
});

domTest('new linked check opens its chain and stages evidence without saving or keeping an old scope confirmation',async()=>{
 const raw=JSON.stringify({a:{originalId:'a',skill:'Saved weakness',diagnosis:'Saved diagnosis',repair:'Saved repair',markingSource:'Scheme',confirmSkill:true}});
 const q=await mount({raw});
 q.context.state.attempts.push({id:'checked',sourceAttemptId:'a',type:'reattempt',question:'<Exact checked question>',date:'2026-10-19',subject:'physics',earned:5,total:5,guesses:0,unaided:true});
 q.api.open('a');edit(q,'diagnosis','Keep my in-tab diagnosis');
 assert.equal(q.api.reviewSavedCheck('checked'),true);
 assert.match(q.document.querySelector('#v25-check-review').textContent,/<Exact checked question>/);
 const select=q.document.querySelector('[data-check-id="checked"]');
 select.click();
 assert.equal(q.document.querySelector('[name=reattemptId]').value,'checked');
 assert.equal(q.document.querySelector('[name=confirmSkill]').hasAttribute('checked'),false);
 assert.equal(q.document.querySelector('[name=diagnosis]').value,'Keep my in-tab diagnosis');
 assert.equal(q.writes,0);
 assert.match(q.document.querySelector('#v25-check-review').textContent,/Save the chain to apply/);
 q.document.querySelector('form').dispatchEvent(new q.window.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal(JSON.parse(q.stored).a.reattemptId,'checked');
 assert.equal(JSON.parse(q.stored).a.confirmSkill,false);
 q.context.shareSafeMode=true;q.context.PowerhouseUpgrade.onSave();
 assert.equal(q.document.querySelector('#v25-check-review'),null);
 assert.equal(q.api.reviewSavedCheck('checked'),false);
});

domTest('browsing beyond five links preserves unsaved wording and offers an older valid check only in its active private view',async()=>{
 const q=await mount(), before=q.stored;
 const original=q.context.state.attempts[0];
 const valid={...original,id:'valid',question:'Older valid check',sourceAttemptId:'a',type:'reattempt',earned:5,date:'2026-10-02'};
 q.context.state.attempts.push(valid,...Array.from({length:5},(_,i)=>({...valid,id:'conflict'+i,chainId:'b',date:'2026-10-03'})));
 q.api.open('a');
 const panel=q.document.querySelector('#v25-check-review');
 const next=()=>panel.querySelector('[data-review-page="1"]');
 assert.match(panel.textContent,/Checks 1–5 of 6/);
 assert.equal(panel.querySelectorAll('[data-check-id]').length,0);
 const notice=q.document.querySelector('.v7-notice').textContent;
 next().click();
 assert.equal(q.document.querySelector('.v7-notice').textContent,notice);
 assert.match(panel.textContent,/Checks 6–6 of 6/);
 const stale=panel.querySelector('[data-check-id="valid"]');
 panel.querySelector('[data-review-page="0"]').click();
 stale.click();
 assert.equal(q.document.querySelector('[name=reattemptId]').value,'');
 edit(q,'diagnosis','Keep this exact unsaved diagnosis');
 const staleNext=next();
 next().click();
 panel.querySelector('[data-check-id="valid"]').click();
 assert.equal(q.document.querySelector('[name=diagnosis]').value,'Keep this exact unsaved diagnosis');
 assert.equal(q.document.querySelector('[name=reattemptId]').value,'valid');
 assert.match(q.document.querySelector('#v25-check-review').textContent,/Save the chain to apply/);
 q.context.shareSafeMode=true;q.context.PowerhouseUpgrade.onSave();
 staleNext.click();
 assert.equal(q.document.querySelector('#v25-check-review'),null);
 assert.equal(q.stored,before);
 assert.equal(q.writes,0);
});

domTest('manual scope changes retire confirmation but notes and a fresh confirmation survive',async()=>{
 const raw=JSON.stringify({a:{originalId:'a',skill:'Saved weakness',diagnosis:'Diagnosis',repair:'Repair',markingSource:'Scheme',confirmSkill:true}});
 const q=await mount({raw});q.api.open('a');
 const confirm=q.document.querySelector('[name=confirmSkill]');
 const confirmNow=()=>{confirm.checked=true;confirm.dispatchEvent(new q.window.Event('input',{bubbles:true}));};
 confirmNow(); edit(q,'diagnosis','Preserve a new note');
 assert.equal(confirm.checked,true);
 edit(q,'markingSource','A different scheme');assert.equal(confirm.checked,false);
 confirmNow(); edit(q,'skill','Another weakness');assert.equal(confirm.checked,false);
 confirmNow();edit(q,'repair','Explain the reason');assert.equal(confirm.checked,true);
 assert.equal(q.stored,raw);
});

domTest('checkpoint notifications distinguish saved copies from damaged heads and always preserve drafts',async()=>{
 for (const [newValue,valid] of [
  [JSON.stringify({schema:'trinity-checkpoint-v1',mode:'isolated-v1',head:JSON.stringify({a:{originalId:'a',skill:'Newer'}})}),true],
  [null,true],
  [JSON.stringify({schema:'trinity-checkpoint-v1',head:'{'}),false],
  [JSON.stringify({schema:'future-version',head:'{}'}),false],
  [JSON.stringify({schema:'trinity-checkpoint-v1',head:''}),false],
  [JSON.stringify({schema:'trinity-checkpoint-v1',head:'{"a":{"originalId":"a","unknown":true}}'}),false]
 ]){
  const q=await mount();q.api.open('a');edit(q,'diagnosis','unsaved work');
  const event=new q.window.Event('storage');event.key=KEY+'__trinity_checkpoint_v1';event.newValue=newValue;
  q.window.dispatchEvent(event);
  assert.match(q.document.querySelector('.v7-notice').textContent,valid?/Another tab changed this ledger/:/unreadable verification data/);
  assert.equal(q.api.snapshot().readable,false);
  assert.equal(q.document.querySelector('[name=diagnosis]').value,'unsaved work');
  assert.equal(q.writes,0);
 }
});

const submitChain = q => q.document.querySelector('#v7-form')
  .dispatchEvent(new q.window.Event('submit', {bubbles:true, cancelable:true}));

for (const field of ['reattemptId', 'transferId', 'delayedId']) {
  domTest('editing a diagnosis keeps an unavailable ' + field + ' through recovery', async () => {
    const id = 'lost-"' + field + '&<test>';
    const raw = JSON.stringify({a:{originalId:'a', skill:'Check signs', diagnosis:'Original', [field]:id}});
    const q = await mount({raw});
    const picker = () => q.document.querySelector('[name="' + field + '"]');
    q.api.open('a');
    edit(q, 'diagnosis', 'Keep this correction');
    submitChain(q);
    assert.equal(q.writes, 0);
    assert.equal(q.stored, raw);
    assert.equal(picker().value, id);
    assert.match(picker().querySelector('option[selected]').textContent, /missing/i);
    assert.equal(picker().querySelector('test'), null);
    assert.match(q.document.querySelector('.v7-notice').textContent, /restore/i);

    q.api.open('b');
    q.api.open('a');
    q.document.querySelector('#v7-draft-export').click();
    const draft = JSON.parse(await q.blob.text()).drafts.a;
    assert.equal(draft[field], id);
    assert.equal(draft.diagnosis, 'Keep this correction');
    q.context.shareSafeMode = true;
    q.context.PowerhouseUpgrade.onSave();
    assert.doesNotMatch(q.document.querySelector('#v7-verification').textContent, /lost-|Keep this correction/);
    assert.equal(q.writes, 0);

    q.context.state.attempts.push({...q.context.state.attempts[0], id, question:'Restored check'});
    q.context.shareSafeMode = false;
    q.context.PowerhouseUpgrade.onSave();
    assert.equal(picker().value, id);
    assert.match(picker().querySelector('option[selected]').textContent, /Restored check/);
    submitChain(q);
    const saved = JSON.parse(q.stored).a;
    assert.equal(saved[field], id);
    assert.equal(saved.diagnosis, draft.diagnosis);
    assert.equal(q.legacyStored, raw);
  });
}

domTest('a draft keeps its check when the ledger changes until the user explicitly clears it', async () => {
  const q = await mount();
  q.api.open('a');
  edit(q, 'transferId', 'b');
  const before = q.stored;
  q.context.state.attempts.pop();
  q.context.PowerhouseUpgrade.onSave();
  edit(q, 'repair', 'Try a new graph');
  submitChain(q);
  assert.equal(q.stored, before);
  assert.equal(q.document.querySelector('[name=transferId]').value, 'b');
  assert.match(q.document.querySelector('[name=transferId] option[value=""]').textContent, /clear/i);
  edit(q, 'transferId', '');
  submitChain(q);
  assert.equal(JSON.parse(q.stored).a.transferId, '');
  assert.equal(JSON.parse(q.stored).a.repair, 'Try a new graph');
});

domTest('replacing an unavailable link needs a new scope confirmation even for similar IDs', async () => {
  const raw = JSON.stringify({a:{originalId:'a', skill:'Signs', reattemptId:'b ', confirmSkill:true}});
  const q = await mount({raw});
  q.api.open('a');
  edit(q, 'reattemptId', 'b');
  submitChain(q);
  const saved = JSON.parse(q.stored).a;
  assert.equal(saved.reattemptId, 'b');
  assert.equal(saved.confirmSkill, false);
  assert.equal(q.legacyStored, raw);
});

domTest('restoring one of two missing checks does not silently clear the other', async () => {
  const raw = JSON.stringify({a:{originalId:'a', skill:'Signs', diagnosis:'Mixed up axes',
    reattemptId:'one', delayedId:'two', confirmSkill:true, keyHold:true}});
  const q = await mount({raw});
  q.api.open('a');
  edit(q, 'delayedId', 'b');
  submitChain(q);
  assert.equal(q.writes, 0);
  q.context.state.attempts.push({...q.context.state.attempts[0], id:'one', question:'First return'});
  q.context.PowerhouseUpgrade.onSave();
  submitChain(q);
  const saved = JSON.parse(q.stored).a;
  assert.equal(saved.reattemptId, 'one');
  assert.equal(saved.delayedId, 'b');
  assert.equal(saved.keyHold, true);
  assert.equal(saved.confirmSkill, false);
  assert.equal(q.legacyStored, raw);
});

domTest('when the active original disappears the desk still identifies its draft', async () => {
  const q = await mount();
  q.api.open('a');
  edit(q, 'repair', 'Use a labelled diagram');
  q.context.state.attempts.shift();
  q.context.PowerhouseUpgrade.onSave();
  assert.equal(q.document.querySelector('#v7-original').value, 'a');
  assert.match(q.document.querySelector('#v7-original option[selected]').textContent, /missing original/i);
  submitChain(q);
  assert.equal(q.writes, 0);
  q.document.querySelector('#v7-draft-export').click();
  const {drafts} = JSON.parse(await q.blob.text());
  assert.equal(drafts.a.repair, 'Use a labelled diagram');
  assert.equal(drafts.b, undefined);
});
