import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const packagePath=process.env.DOM_QA_PACKAGE;
const domTest=(name,fn)=>test(name,{skip:!packagePath},fn);
const KEY='alpp_attempt_draft_v14';
const savedFields={'attempt-subject':'physics','attempt-date':'2026-10-28','attempt-type':'fresh-transfer','attempt-topic':'physics|0|0','attempt-question':'Earlier saved question','marks-earned':'2','marks-total':'5','trusted-earned':'1.5','attempt-minutes':'10','attempt-items':'1','attempt-confidence':'medium','attempt-guesses':'0','attempt-error':'K','attempt-note':'Earlier correction','attempt-unaided':true,'attempt-novel':false,'v6-edit-id':'edit-original','v6-source-id':'source-original'};
const draft=(fields=savedFields,extra={})=>({schema:'powerhouse-attempt-draft-v1',savedAt:'2026-10-28T00:00:00Z',fields:{...fields},...extra});

async function mount({raw=JSON.stringify(draft()),paused=false,withSourcePicker=false,attempts=[{id:'source-original',subject:'physics',topicKey:'physics|0|0'}]}={}){
 const {parseHTML}=await import(pathToFileURL(packagePath).href);
 const index=readFileSync('public/index.html','utf8'),start=index.indexOf('<dialog id="attempt-dialog">'),end=index.indexOf('</dialog>',start)+9;
 assert.ok(start>=0&&end>start,'Actual attempt dialog must be available');
 const {window}=parseHTML('<html><body><button id="share-safe-btn">Share-safe</button><section id="panel-attempts"></section>'+index.slice(start,end)+'</body></html>');
 const document=window.document,form=document.getElementById('attempt-form'),dialog=document.getElementById('attempt-dialog'),selection=new WeakMap();
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){if(selection.has(this))return selection.get(this);return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value||'';},set(value){selection.set(this,[...this.querySelectorAll('option')].some(option=>option.value===String(value))?String(value):'');}});
 for(const id of ['v6-edit-id','v6-source-id']){const input=document.createElement('input');input.id=id;input.type='hidden';form.append(input);}
 const defaults=new Map([...form.querySelectorAll('input,textarea,select')].map(input=>[input,input.type==='checkbox'?input.hasAttribute('checked'):input.tagName==='SELECT'?input.value:input.getAttribute('value')||'']));
 form.reset=()=>{for(const input of form.querySelectorAll('input,textarea,select'))if(input.type==='checkbox')input.checked=defaults.get(input)===true;else input.value=defaults.get(input)??'';};
 let opened=0,writes=0,attemptedWrites=0,denyWrites=false,blob=null,urls=0,serial=0;
 dialog.showModal=()=>{opened++;dialog.open=true;};dialog.close=()=>{dialog.open=false;};
 window.HTMLElement.prototype.focus=()=>{};
 const values=new Map(raw===null?[]:[[KEY,raw]]),jobs=new Map();
 const localStorage={getItem:key=>values.get(key)??null,setItem(key,value){attemptedWrites++;if(denyWrites)throw Error('Synthetic quota refusal');writes++;values.set(key,value);},keys:()=>[...values.keys()],removeItem:key=>values.delete(key)};
 const location={href:'http://fixture.local/'};
 const context=vm.createContext({window,document,localStorage,location,URL:class extends URL{static createObjectURL(value){urls++;blob=value;return 'blob:private-draft';}static revokeObjectURL(){}},Blob,Event:window.Event,setTimeout(fn,delay){const id=++serial;jobs.set(id,{fn,delay});return id;},clearTimeout:id=>jobs.delete(id),shareSafeMode:false,PowerhouseCoreStore:{readOnly:paused},PowerhouseUpgrade:{showEvidence(){}},state:{attempts,retests:[{id:'due-original',completedAt:null}]},allTopics:subject=>[{key:'physics|0|0',subject:'physics'},{key:'chemistry|0|0',subject:'chemistry'}].filter(topic=>!subject||topic.subject===subject),$:id=>document.getElementById(id),getTopic:()=>null,SUBJECTS:['physics','chemistry','biology'],activePanel:'command',todayISO:()=> '2026-10-28',SYL:{physics:{units:[{n:'Synthetic physics unit',t:['Synthetic topic']}]},chemistry:{units:[{n:'Synthetic chemistry unit',t:['Synthetic topic']}]},biology:{units:[{n:'Synthetic biology unit',t:['Synthetic topic']}]}},topicKey:(subject,unit,topic)=>[subject,unit,topic].join('|'),escapeHTML:value=>String(value),refreshDiagnosisHint(){},navigate(){},toast(){}});
 const opener=index.slice(index.indexOf('function fillTopicSelect('),index.indexOf('\nfunction completeEligibleRetests('));
 vm.runInContext(opener,context,{filename:'public/index.html source-extracted actual opener'});
 let notifyPickerMutation;
 if(withSourcePicker){
  context.Option=function(text,value){
   const option=document.createElement('option');
   option.textContent=text;
   option.value=value;
   return option;
  };
  Object.defineProperty(window.HTMLSelectElement.prototype,'add',{configurable:true,value(option){this.append(option);}});
  Object.defineProperty(window.HTMLSelectElement.prototype,'selectedIndex',{
   configurable:true,
   get(){return [...this.querySelectorAll('option')].findIndex(option=>option.value===this.value);},
   set(index){this.value=[...this.querySelectorAll('option')][index]?.value??'';}
  });
  context.MutationObserver=class {
   constructor(callback){this.callback=callback;}
   observe(element){assert.equal(element,dialog);notifyPickerMutation=this.callback;}
  };
  vm.runInContext(readFileSync('public/evidence-rules.js','utf8'),context,{filename:'public/evidence-rules.js'});
  const shell=readFileSync('public/workspace-shell/shell.js','utf8').replaceAll('\r\n','\n');
  const startPicker=shell.indexOf('// Keep an explicit source link');
  const endPicker=shell.lastIndexOf('\n }\n})();');
  assert.ok(startPicker>=0&&endPicker>startPicker,'Actual workspace source-picker code must be available');
  vm.runInContext('(()=>{\n'+shell.slice(startPicker,endPicker)+'\n})();',context,{filename:'public/workspace-shell/shell.js source picker'});
  assert.equal(typeof notifyPickerMutation,'function','Actual picker must monitor editor opening');
 }
 vm.runInContext(readFileSync('public/data-safety/safe-store.js','utf8'),context,{filename:'public/data-safety/safe-store.js'});
 vm.runInContext(readFileSync('public/data-safety/powerhouse-evidence-v14.js','utf8'),context,{filename:'public/data-safety/powerhouse-evidence-v14.js'});
 const collect=()=>Object.fromEntries([...form.querySelectorAll('input[id],textarea[id],select[id]')].map(input=>[input.id,input.type==='checkbox'?input.checked:input.value]));
 return {window,document,context,form,dialog,values,jobs,collect,notifyPickerMutation,restore:document.getElementById('v14-draft-restore'),exportButton:document.getElementById('v14-draft-export'),status:document.getElementById('v14-draft-status'),get opened(){return opened;},get writes(){return writes;},get attemptedWrites(){return attemptedWrites;},get urls(){return urls;},get blob(){return blob;},set denyWrites(value){denyWrites=value;},edit(id,value){const input=document.getElementById(id);if(input.type==='checkbox')input.checked=value;else input.value=value;input.dispatchEvent(new window.Event('input',{bubbles:true}));},flush(delay=250){for(const[id,job]of [...jobs])if(job.delay===delay){jobs.delete(id);job.fn();}}};
}

domTest('cold linked draft restores both source fields from an older visible or hidden ID without committing',async()=>{
 const source='source-original';
 for(const link of [{'fs-source':source},{'fs-source':source,'v6-source-id':''},{'v6-source-id':source},{'fs-source':source,'v6-source-id':source}]){
  const fields={...savedFields};
  delete fields['v6-source-id'];
  const raw=' \n'+JSON.stringify(draft({...fields,...link}))+'\n';
  const q=await mount({raw,withSourcePicker:true});
  const before=JSON.stringify(q.context.state);
  assert.equal(q.document.getElementById('fs-source').querySelectorAll('option').length,1);
  q.restore.click();
  assert.equal(q.opened,1);
  assert.equal(q.collect()['fs-source'],source);
  assert.equal(q.collect()['v6-source-id'],source);
  assert.equal(q.collect()['attempt-question'],savedFields['attempt-question']);
  assert.equal(q.collect()['marks-earned'],savedFields['marks-earned']);
  assert.equal(q.values.get(KEY),raw);
  assert.equal(q.attemptedWrites,0);
  assert.equal(JSON.stringify(q.context.state),before);
 }
});

domTest('unverifiable linked drafts preserve exact downloadable bytes without opening the editor',async()=>{
 const source={id:'source-original',subject:'physics',topicKey:'physics|0|0'};
 const cases=[
  {fields:{'fs-source':source.id,'v6-source-id':'other-source'}},
  {fields:{'fs-source':''}},
  {attempts:[]},
  {attempts:[{...source,topicKey:'physics|0|1'}]},
  {attempts:[{...source,subject:'chemistry'}]},
  {attempts:[{...source,type:'fresh-transfer'}]},
  {fields:{'attempt-type':'topic-question'}},
 ];
 for(const sample of cases){
  const raw=' \n'+JSON.stringify(draft({...savedFields,'fs-source':source.id,...sample.fields}))+'\n';
  const q=await mount({raw,attempts:sample.attempts??[source],withSourcePicker:true});
  const before=q.collect(), academic=JSON.stringify(q.context.state);
  q.restore.click();
  assert.equal(q.opened,0);
  assert.deepEqual(q.collect(),before);
  assert.match(q.status.textContent,/review/i);
  q.exportButton.click();
  assert.equal(await q.blob.text(),raw);
  assert.equal(q.values.get(KEY),raw);
  assert.equal(q.attemptedWrites,0);
  assert.equal(JSON.stringify(q.context.state),academic);
 }
});

domTest('source picker input snapshots one exact ID and changing check type clears both fields',async()=>{
 const source='source-original';
 const q=await mount({raw:null,withSourcePicker:true});
 const before=JSON.stringify(q.context.state);
 q.context.openAttemptDialog('physics|0|0','fresh-transfer','physics');
 // Custom LinkeDOM value tracking cannot observe a select's option replacement.
 q.document.getElementById('attempt-topic').value='physics|0|0';
 q.notifyPickerMutation();
 q.edit('fs-source',source);
 q.flush();
 const linked=JSON.parse(q.values.get(KEY)).fields;
 assert.equal(linked['fs-source'],source);
 assert.equal(linked['v6-source-id'],source);
 const type=q.document.getElementById('attempt-type');
 type.value='topic-question';
 type.dispatchEvent(new q.window.Event('change',{bubbles:true}));
 q.flush();
 const unlinked=JSON.parse(q.values.get(KEY)).fields;
 assert.equal(unlinked['fs-source'],'');
 assert.equal(unlinked['v6-source-id'],'');
 assert.equal(JSON.stringify(q.context.state),before);
 q.dialog.remove();
 assert.doesNotThrow(q.notifyPickerMutation);
});

domTest('saved-only recovery restores exact fields and source IDs without storage writes or academic credit',async()=>{
 const raw=' \n'+JSON.stringify(draft())+'\n',q=await mount({raw}),before=JSON.stringify(q.context.state);q.restore.click();
 for(const[id,value]of Object.entries(savedFields))assert.equal(q.collect()[id],value,id);
 assert.equal(q.writes,0);assert.equal(q.values.get(KEY),raw);assert.equal(JSON.stringify(q.context.state),before);
});

domTest('Restore prefers the latest pending snapshot and a subsequent edit cannot save the older question or marks',async()=>{
 const q=await mount();q.restore.click();q.edit('attempt-question','Latest exact question <keep>\tnew line\nreason');q.edit('marks-earned','4');q.edit('trusted-earned','3.5');q.edit('attempt-note','Latest diagnosis');q.edit('attempt-unaided',false);q.edit('attempt-novel',true);q.edit('v6-edit-id','new-edit-id');q.edit('v6-source-id','new-source-id');
 const latest=q.collect(),raw=q.values.get(KEY),before=JSON.stringify(q.context.state);q.dialog.close();q.restore.click();
 assert.deepEqual(q.collect(),latest);assert.equal(q.writes,0,'Restore must not force the pending save');assert.equal(q.values.get(KEY),raw);
 q.edit('attempt-note','One further correction');q.flush();const stored=JSON.parse(q.values.get(KEY));
 assert.equal(stored.fields['attempt-question'],latest['attempt-question']);assert.equal(stored.fields['marks-earned'],'4');assert.equal(stored.fields['v6-source-id'],'new-source-id');assert.equal(stored.fields['attempt-note'],'One further correction');assert.equal(JSON.stringify(q.context.state),before);
});

domTest('a first-ever pending draft is restorable before any storage flush',async()=>{
 const q=await mount({raw:null});q.context.openAttemptDialog();q.edit('attempt-question','First unsaved question');q.edit('marks-earned','4');const latest=q.collect();q.dialog.close();
 assert.equal(q.restore.disabled,false);q.restore.click();assert.deepEqual(q.collect(),latest);assert.equal(q.writes,0);assert.equal(q.values.has(KEY),false);
});

domTest('new pending work takes priority over a previously submitted saved draft',async()=>{
 const raw=JSON.stringify(draft(savedFields,{status:'submitted'})),q=await mount({raw});q.context.openAttemptDialog();q.edit('attempt-question','New attempt after submitted draft');q.edit('marks-earned','1');const latest=q.collect();q.dialog.close();
 assert.equal(q.restore.disabled,false);q.restore.click();assert.deepEqual(q.collect(),latest);assert.equal(q.values.get(KEY),raw);assert.equal(q.writes,0);
});

domTest('a captured Restore cannot reset an occupied editor or mutate its latest pending fields',async()=>{
 const q=await mount();q.restore.click();q.edit('attempt-question','Occupied editor latest');const before=q.collect(),opened=q.opened;q.restore.onclick();
 assert.deepEqual(q.collect(),before);assert.equal(q.opened,opened);assert.equal(q.writes,0);assert.match(q.status.textContent,/already open|current fields|kept/i);
});

domTest('quota failure and competing saved changes preserve both raw originals and latest pending export without forced restoration writes',async()=>{
 for(const mode of ['quota','conflict']){const q=await mount(),original=q.values.get(KEY);q.restore.click();q.edit('attempt-question','Latest pending through '+mode);q.dialog.close();
  if(mode==='quota'){q.denyWrites=true;q.flush();}else q.values.set(KEY,' {"newer":"Competing saved draft must remain"} ');
  const raw=q.values.get(KEY),before=q.collect(),attempted=q.attemptedWrites,opened=q.opened;q.restore.onclick();
  assert.equal(q.opened,opened);assert.deepEqual(q.collect(),before);assert.equal(q.attemptedWrites,attempted);assert.equal(q.values.get(KEY),raw);
  q.exportButton.onclick();const exported=JSON.parse(await q.blob.text());assert.equal(exported.fields['attempt-question'],'Latest pending through '+mode);assert.notEqual(original,null);
 }
});

domTest('unreadable, future and interrupted saved drafts remain exact and cannot reset fields',async()=>{
 const cases=[{raw:'{broken original'},{raw:JSON.stringify({schema:'future-attempt-draft-v99',fields:{'attempt-question':'Future record'}})},{raw:JSON.stringify(draft()),checkpoint:JSON.stringify({schema:'future-checkpoint-v99',head:'Keep interrupted bytes'})}];
 for(const fixture of cases){const q=await mount({raw:fixture.raw});if(fixture.checkpoint)q.values.set(KEY+'__trinity_checkpoint_v1',fixture.checkpoint);const before=q.collect(),opened=q.opened;q.restore.onclick();assert.equal(q.opened,opened);assert.deepEqual(q.collect(),before);assert.equal(q.writes,0);assert.equal(q.values.get(KEY),fixture.raw);q.exportButton.onclick();assert.equal(await q.blob.text(),fixture.raw);if(fixture.checkpoint)assert.equal(q.values.get(KEY+'__trinity_checkpoint_v1'),fixture.checkpoint);}
});

domTest('unsupported recovered field IDs, types, options and wrong-subject topics refuse before resetting the form',async()=>{
 const cases=[{...savedFields,'future-field':'Keep unknown original'},{...savedFields,'marks-earned':true},{...savedFields,'attempt-subject':'future-subject'},{...savedFields,'attempt-type':'future-attempt-kind'},{...savedFields,'attempt-topic':'chemistry|0|0'}];
 for(const fields of cases){const raw=JSON.stringify(draft(fields)),q=await mount({raw}),before=q.collect();q.restore.onclick();assert.equal(q.opened,0);assert.deepEqual(q.collect(),before);assert.equal(q.values.get(KEY),raw);assert.equal(q.writes,0);assert.match(q.status.textContent,/review|unsupported|unreadable/i);q.exportButton.onclick();assert.equal(await q.blob.text(),raw);}
});

domTest('historically incomplete draft restores its exact known text while absent required selections remain blank for manual review',async()=>{
 const raw=JSON.stringify(draft({'attempt-question':'Historical question without topic','marks-earned':'2'})),q=await mount({raw});q.restore.click();
 assert.equal(q.document.getElementById('attempt-question').value,'Historical question without topic');assert.equal(q.document.getElementById('marks-earned').value,'2');
 for(const id of ['attempt-subject','attempt-topic','attempt-type','attempt-confidence'])assert.equal(q.document.getElementById(id).value,'',id+' must not be silently defaulted');
 assert.equal(q.values.get(KEY),raw);assert.equal(q.writes,0);
});

domTest('live shared URL, shared body and global privacy flag refuse captured recovery/export and pending writes immediately',async()=>{
 for(const mode of ['url','body','flag']){const q=await mount(),restore=q.restore.onclick,exportDraft=q.exportButton.onclick;q.restore.click();q.edit('attempt-question','Pending private question');q.dialog.close();const before=q.collect(),opened=q.opened,raw=q.values.get(KEY);
  if(mode==='url')q.context.location.href='http://fixture.local/?share=%31';else if(mode==='body')q.document.body.classList.add('share-safe');else q.context.shareSafeMode=true;
  restore();exportDraft();q.flush();assert.equal(q.opened,opened);assert.deepEqual(q.collect(),before);assert.equal(q.urls,0);assert.equal(q.writes,0);assert.equal(q.values.get(KEY),raw);assert.equal(q.context.window.PowerhouseAttemptDraft.openLinked('source-original','reattempt').ok,false);
  q.context.location.href='http://fixture.local/';q.document.body.classList.remove('share-safe');q.context.shareSafeMode=false;restore();assert.equal(q.document.getElementById('attempt-question').value,'Pending private question');exportDraft();assert.equal(JSON.parse(await q.blob.text()).fields['attempt-question'],'Pending private question');
 }
});

domTest('normal private autosave and exact saved-original export still work independently of restoration',async()=>{
 const q=await mount(),raw=q.values.get(KEY);q.exportButton.click();assert.equal(await q.blob.text(),raw);q.context.openAttemptDialog();q.edit('attempt-question','Normally autosaved attempt');q.edit('marks-earned','3');q.flush();
 assert.equal(JSON.parse(q.values.get(KEY)).fields['attempt-question'],'Normally autosaved attempt');assert.ok(q.writes>0);assert.equal(JSON.parse(q.values.get(KEY+'__trinity_originals_v1')).some(copy=>copy.raw===raw),true);
 q.exportButton.click();assert.equal(await q.blob.text(),q.values.get(KEY));assert.equal(q.context.state.attempts.length,1);assert.equal(q.context.state.retests[0].completedAt,null);
});

const markLaterData={
 sourceId:'source-original',type:'fresh-transfer',day:'2026-10-28',
 question:'Fictional circuit C4',confidence:'medium',minutes:8
};
const markLaterSetup=(raw=null)=>mount({raw,withSourcePicker:true,attempts:[
 {id:'source-original',subject:'physics',topicKey:'physics|0|0',date:'2026-10-21',type:'topic-question',question:'Task A'}
]});
domTest('save for marking restores the exact question, original date, source and confidence without any mark or proof',async()=>{
 const q=await markLaterSetup(),before=JSON.stringify(q.context.state);
 const api=q.window.PowerhouseAttemptDraft;
 assert.equal(api.keepForMarking(markLaterData).ok,true);
 const raw=q.values.get(KEY),record=JSON.parse(raw);
 assert.equal(record.status,'awaiting-mark');
 assert.equal(record.schema,'powerhouse-attempt-draft-v1');
 assert.equal(api.recoveryStatus(),'restore');
 assert.match(q.status.textContent,/Awaiting marking/);
 assert.equal(JSON.stringify(q.context.state),before);
 const restored=await markLaterSetup(raw);
 restored.restore.click();
 assert.equal(restored.opened,1);
 const fields=restored.collect();
 for(const id of ['fs-source','v6-source-id'])assert.equal(fields[id],'source-original');
 assert.equal(fields['attempt-minutes'],'8');
 assert.equal(fields['attempt-date'],'2026-10-28');
 assert.equal(fields['attempt-question'],markLaterData.question);
 assert.equal(fields['attempt-confidence'],'medium');
 for(const id of ['marks-earned','marks-total','trusted-earned','attempt-guesses','attempt-items'])assert.equal(fields[id],'');
 for(const id of ['attempt-unaided','attempt-novel'])assert.equal(fields[id],false);
 assert.equal(restored.writes,0);
 assert.equal(JSON.stringify(restored.context.state),before);
});
domTest('deferred marking rejects unsupported or incomplete fields and never rounds sub-minute work up',async()=>{
 const q=await markLaterSetup(),api=q.window.PowerhouseAttemptDraft;
 for(const invalid of [{question:' '},{question:'x'.repeat(121)},{question:'x\ny'},{question:5},{confidence:''},{confidence:'certain'},
  {type:'full-paper'},{sourceId:'another'},{minutes:0},{minutes:16},{minutes:3.5},{day:'2026-10-29'},{day:'2026-10-27'}]){
  assert.equal(api.keepForMarking({...markLaterData,...invalid}).ok,false,JSON.stringify(invalid));
 }
 assert.equal(q.attemptedWrites,0);
 assert.equal(api.keepForMarking({...markLaterData,minutes:null,type:'delayed-retest'}).ok,true);
 const fields=JSON.parse(q.values.get(KEY)).fields;
 assert.equal(fields['attempt-minutes'],'');
 assert.equal(fields['attempt-type'],'delayed-retest');
});
domTest('saving for marking cannot displace an unreadable, newer or pending draft or a different editor',async()=>{
 for(const raw of ['{unreadable',JSON.stringify({...draft(),schema:'future-v7'}),JSON.stringify(draft())]){
  const q=await markLaterSetup(raw);
  assert.equal(q.window.PowerhouseAttemptDraft.keepForMarking(markLaterData).ok,false);
  assert.equal(q.values.get(KEY),raw);assert.equal(q.attemptedWrites,0);
 }
 const q=await markLaterSetup(),api=q.window.PowerhouseAttemptDraft;
 q.context.openAttemptDialog();
 assert.equal(api.keepForMarking(markLaterData).ok,false);
 q.edit('attempt-question','Unsaved in this tab');q.dialog.close();
 assert.equal(api.keepForMarking(markLaterData).ok,false);
 q.flush();assert.equal(JSON.parse(q.values.get(KEY)).fields['attempt-question'],'Unsaved in this tab');
 const newer=await markLaterSetup(),other=JSON.stringify(draft());
 newer.values.set(KEY,other);
 assert.equal(newer.window.PowerhouseAttemptDraft.keepForMarking(markLaterData).ok,false);
 assert.equal(newer.values.get(KEY),other);assert.equal(newer.attemptedWrites,0);
});
domTest('Share-safe and read-only mode reject a captured save for marking without exposing the reference',async()=>{
 for(const setFlag of [q=>{q.context.shareSafeMode=true;},q=>{q.context.location.href+='?share=0&share=1';},
   q=>q.document.body.classList.add('share-safe'),q=>{q.context.PowerhouseCoreStore.readOnly=true;}]){
  const q=await markLaterSetup(),save=q.window.PowerhouseAttemptDraft.keepForMarking;
  setFlag(q);
  assert.equal(save(markLaterData).ok,false);
  assert.equal(q.attemptedWrites,0);
  assert.equal(q.document.body.textContent.includes(markLaterData.question),false);
 }
});
domTest('a failed draft write gives no success and preserves a pending export only in the private view',async()=>{
 const q=await markLaterSetup();
 q.denyWrites=true;
 assert.equal(q.window.PowerhouseAttemptDraft.keepForMarking(markLaterData).ok,false);
 assert.equal(q.values.has(KEY),false);
 assert.equal(q.window.PowerhouseAttemptDraft.recoveryStatus(),'review');
 q.context.shareSafeMode=true;q.exportButton.onclick();assert.equal(q.urls,0);
 q.context.shareSafeMode=false;q.exportButton.onclick();
 assert.equal(JSON.parse(await q.blob.text()).fields['attempt-question'],markLaterData.question);
});
domTest('a cancelled submission then immediate close cannot mark a waiting draft submitted',async()=>{
 const q=await markLaterSetup();
 assert.equal(q.window.PowerhouseAttemptDraft.keepForMarking(markLaterData).ok,true);
 const raw=q.values.get(KEY);
 q.restore.click();
 q.form.dispatchEvent(new q.window.Event('submit',{bubbles:true,cancelable:true}));
 q.dialog.close();q.flush(0);
 assert.equal(q.values.get(KEY),raw);
 assert.equal(q.window.PowerhouseAttemptDraft.recoveryStatus(),'restore');
});
domTest('an unrelated new attempt needs confirmation before it can replace a waiting draft',async()=>{
 const q=await markLaterSetup(),api=q.window.PowerhouseAttemptDraft;
 assert.equal(api.keepForMarking(markLaterData).ok,true);
 const raw=q.values.get(KEY);let prompts=0;
 q.context.confirm=()=>{prompts++;return false;};
 q.context.openAttemptDialog();
 assert.equal(prompts,1);assert.equal(q.opened,0);assert.equal(q.values.get(KEY),raw);
 q.restore.click();assert.equal(q.opened,1);assert.equal(prompts,1);
 q.dialog.close();
 q.context.confirm=()=>true;q.context.openAttemptDialog();
 assert.equal(q.opened,2);assert.equal(q.values.get(KEY),raw);
});

domTest('hiding the tab immediately preserves the private pending draft without creating evidence',async()=>{
 const q=await mount({raw:null}),before=JSON.stringify(q.context.state);
 q.context.openAttemptDialog();
 q.edit('attempt-question','Synthetic unfinished task');
 const change=mode=>{
  Object.defineProperty(q.document,'visibilityState',{value:mode,configurable:true});
  q.document.dispatchEvent(new q.window.Event('visibilitychange'));
 };
 change('visible');
 assert.equal(q.values.has(KEY),false);
 change('hidden');
 assert.equal(JSON.parse(q.values.get(KEY)).fields['attempt-question'],'Synthetic unfinished task');
 assert.equal(JSON.stringify(q.context.state),before);
 const count=q.writes;
 q.flush();change('hidden');
 assert.equal(q.writes,count);
});
domTest('shared suspension never writes the draft and return to a private view resumes the pending snapshot',async()=>{
 const q=await mount({raw:null});
 q.context.openAttemptDialog();
 q.edit('attempt-note','Synthetic tab switch');
 q.context.shareSafeMode=true;
 Object.defineProperty(q.document,'visibilityState',{value:'hidden',configurable:true});
 const signal=()=>q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));
 signal();
 q.document.dispatchEvent(new q.window.Event('visibilitychange'));
 q.flush();
 q.exportButton.onclick();
 assert.equal(q.urls,0);
 assert.equal(q.attemptedWrites,0);
 q.context.shareSafeMode=false;
 signal();
 assert.equal(JSON.parse(q.values.get(KEY)).fields['attempt-note'],'Synthetic tab switch');
 const count=q.writes;
 signal();q.flush();
 assert.equal(q.writes,count);
});
domTest('a newer draft in another tab wins when the browser hides, and this tab retains its pending export',async()=>{
 const q=await mount({raw:null});
 q.context.openAttemptDialog();
 q.edit('attempt-note','My pending text');
 const competing=JSON.stringify(draft({'attempt-note':'Different tab'}));
 q.values.set(KEY,competing);
 Object.defineProperty(q.document,'visibilityState',{value:'hidden',configurable:true});
 q.document.dispatchEvent(new q.window.Event('visibilitychange'));q.flush();
 assert.equal(q.attemptedWrites,0);
 assert.equal(q.values.get(KEY),competing);
 assert.equal(q.window.PowerhouseAttemptDraft.recoveryStatus(),'review');
 q.exportButton.onclick();
 assert.equal(JSON.parse(await q.blob.text()).fields['attempt-note'],'My pending text');
});
