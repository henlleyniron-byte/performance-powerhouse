import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const packagePath=process.env.DOM_QA_PACKAGE,domTest=(name,fn)=>test(name,{skip:!packagePath},fn);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function mount(){
 const {parseHTML}=await import(pathToFileURL(packagePath).href);
 const {window}=parseHTML('<html><body><section class="v12-home"></section><section id="v12-review-summary"></section><button id="share-safe-btn">Share</button><button id="data-btn">Data</button></body></html>'),document=window.document,create=document.createElement.bind(document);
 document.createElement=tag=>{const node=create(tag);if(tag==='dialog'){Object.defineProperty(node,'open',{get:()=>node.hasAttribute('open')});node.showModal=()=>node.setAttribute('open','');node.close=()=>{if(!node.open)return;node.removeAttribute('open');node.dispatchEvent(new window.Event('close'));};}return node;};
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value||'';},set(value){for(const option of this.querySelectorAll('option'))option.toggleAttribute('selected',option.value===String(value));}});
 window.HTMLElement.prototype.scrollIntoView=()=>{};
 const blobs=[],revoked=[],clipboard=[],opened=[],handed=[],messages=[],jobs=[],navigated=[];
 const state={attempts:[{id:'legacy-source',subject:'biology',date:'2026-10-01',question:'SYNTHETIC private question reference',earned:2,total:5,guesses:0,unaided:true,error:'C',futureAcademicField:{original:'preserve literal unknown metadata'}}],retests:[],ratings:{},futureRoot:{retain:true}};
 const location={search:''},context=vm.createContext({window,document,location,URLSearchParams,Event:window.Event,MutationObserver:window.MutationObserver,Blob,URL:{createObjectURL:blob=>{blobs.push(blob);return 'blob:private-'+blobs.length;},revokeObjectURL:value=>revoked.push(value)},navigator:{clipboard:{writeText:text=>new Promise((resolve,reject)=>clipboard.push({text,resolve,reject}))}},setTimeout:fn=>{jobs.push(fn);return jobs.length;},state,shareSafeMode:false,todayISO:()=> '2026-11-03',escapeHTML:value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),titleCase:value=>value.charAt(0).toUpperCase()+value.slice(1),PowerhouseUpgrade:{},PowerhouseVerificationDesk:{snapshot:()=>({readable:true,records:{}}),open:(...args)=>{opened.push(args);return true;}},PowerhouseAttemptDraft:{openLinked:(...args)=>{handed.push(args);return{ok:true,message:'Synthetic handoff'};}},navigate:()=>{},openAttemptDialog:()=>handed.push(['manual']),toast:message=>messages.push(message)});
 window.PowerhouseVerificationDesk=context.PowerhouseVerificationDesk;window.PowerhouseUpgrade=context.PowerhouseUpgrade;window.PowerhouseAttemptDraft=context.PowerhouseAttemptDraft;
 for(const file of ['review-model.js','verification.js','repair-inspector-model.js','repair-board-model.js','repair-session-model.js','repair-board-ui.js'])vm.runInContext(readFileSync('public/powerhouse/'+file,'utf8'),context);
 context.navigate=panel=>navigated.push(panel);
 return{window,document,context,location,blobs,revoked,clipboard,opened,handed,messages,state,navigated,snapshot:()=>JSON.stringify(state),flush(){for(const fn of jobs.splice(0))fn();},share(value){context.shareSafeMode=value;document.dispatchEvent(new window.Event('powerhouse-share-state'));},exportBrief(){document.querySelector('#rc-export').click();return document.querySelector('.rc-brief-dialog');},prepare(){document.querySelector('[data-rc-prepare]').click();return document.querySelector('.rc-work-dialog');}};
}

domTest('normal private review and work briefs preserve original records and export the complete exact-source guidance',async()=>{
 const q=await mount(),before=q.snapshot(),brief=q.exportBrief();assert.equal(brief.open,true);assert.match(q.document.querySelector('#rc-brief-text').value,/SYNTHETIC private question reference/);assert.equal(q.blobs.length,1);
 const promise=q.document.querySelector('#rc-brief-copy').onclick();assert.match(q.clipboard[0].text,/SYNTHETIC private question reference/);q.clipboard[0].resolve();await promise;assert.match(q.document.querySelector('#rc-brief-status').textContent,/copied/);
 brief.close();const work=q.prepare();assert.equal(work.open,true);assert.match(q.document.querySelector('#rc-work-text').value,/Source attempt ID: legacy-source/);q.document.querySelector('#rc-work-stage').click();assert.deepEqual(q.opened,[['legacy-source','diagnosis']]);assert.equal(q.snapshot(),before);
});

domTest('captured export, prepare and inspection actions refuse a bare shared URL before flags or events',async()=>{
 const q=await mount(),before=q.snapshot(),actions=[q.document.querySelector('#rc-export'),q.document.querySelector('[data-rc-prepare]'),q.document.querySelector('[data-rc-inspect]')];
 q.location.search='?share=1';actions.forEach(button=>button.click());assert.equal(q.blobs.length,0);assert.equal(q.clipboard.length,0);assert.equal(q.document.querySelectorAll('dialog[open]').length,0);assert.deepEqual(q.opened,[]);assert.equal(q.snapshot(),before);
});

domTest('shared URL navigation synchronously clears every private preview and revokes both existing download URLs',async()=>{
 const q=await mount(),before=q.snapshot();q.exportBrief();q.prepare();q.document.querySelector('[data-rc-inspect]').click();assert.equal(q.blobs.length,2);
 q.location.search='?share=1';q.window.dispatchEvent(new q.window.Event('popstate'));
 assert.equal(q.document.querySelectorAll('dialog[open]').length,0);assert.equal(q.document.querySelector('#rc-brief-text').value,'');assert.equal(q.document.querySelector('.rc-work-dialog').textContent,'');assert.equal(q.document.querySelector('.rc-inspector').textContent,'');assert.equal(q.document.querySelector('#rc-brief-download').hasAttribute('href'),false);assert.equal(q.revoked.length,2);assert.equal(q.document.querySelectorAll('[data-rc-inspect]').length,0);assert.equal(q.snapshot(),before);
});

domTest('pre-created download links cancel their default action at the current shared URL',async()=>{
 const q=await mount();q.exportBrief();q.prepare();const links=[q.document.querySelector('#rc-brief-download'),q.document.querySelector('#rc-work-download')];q.location.search='?share=1';
 for(const link of links){const event=new q.window.Event('click',{bubbles:true,cancelable:true});link.dispatchEvent(event);assert.equal(event.defaultPrevented,true,'A captured Blob link must not navigate/download from a shared URL');}
});

domTest('captured private copy callbacks refuse current body sharing and direct shared URLs without clipboard access',async()=>{
 for(const mode of ['url','body']){
  const q=await mount();q.exportBrief();q.prepare();const callbacks=[q.document.querySelector('#rc-brief-copy').onclick,q.document.querySelector('#rc-work-copy').onclick];
  if(mode==='url')q.location.search='?share=1';else q.document.body.classList.add('share-safe');
  const pending=callbacks.map(callback=>callback());await tick();const count=q.clipboard.length;for(const request of q.clipboard)request.resolve();await Promise.all(pending);assert.equal(count,0,mode);
 }
});

domTest('old work and inspection callbacks cannot reopen a chain after sharing and returning private',async()=>{
 const q=await mount(),before=q.snapshot();q.prepare();const staleWork=q.document.querySelector('#rc-work-stage');q.document.querySelector('[data-rc-inspect]').click();const staleInspect=q.document.querySelector('#rc-inspector-open');
 q.share(true);q.share(false);staleWork.click();staleInspect.click();assert.deepEqual(q.opened,[]);assert.equal(q.snapshot(),before);
 q.prepare();q.document.querySelector('#rc-work-stage').click();assert.deepEqual(q.opened,[['legacy-source','diagnosis']]);
});

domTest('late clipboard rejection cannot select an old private field or replace the status of a newer brief',async()=>{
 const q=await mount();q.exportBrief();const staleField=q.document.querySelector('#rc-brief-text');let selections=0;staleField.focus=()=>{};staleField.select=()=>selections++;
 const pending=q.document.querySelector('#rc-brief-copy').onclick();q.share(true);q.share(false);q.exportBrief();const status=q.document.querySelector('#rc-brief-status').textContent;
 q.clipboard[0].reject(Error('Synthetic clipboard denial'));await pending;assert.equal(selections,0);assert.equal(q.document.querySelector('#rc-brief-status').textContent,status);
});

domTest('pagehide and owner removal retire captured exports while preserving academic records',async()=>{
 for(const mode of ['pagehide','detach']){
  const q=await mount(),before=q.snapshot(),exportButton=q.document.querySelector('#rc-export');q.exportBrief();const copy=q.document.querySelector('#rc-brief-copy').onclick;const count=q.blobs.length;
  if(mode==='pagehide')q.window.dispatchEvent(new q.window.Event('pagehide'));else q.document.querySelector('#repair-command').remove();
  exportButton.click();const pending=copy();await tick();const copies=q.clipboard.length;for(const request of q.clipboard)request.resolve();await pending;assert.equal(q.blobs.length,count,mode);assert.equal(copies,0,mode);assert.equal(q.document.querySelectorAll('dialog[open]').length,0,mode);assert.equal(q.snapshot(),before,mode);
 }
});

domTest('a captured copy handler from an earlier brief cannot copy a newer private brief',async()=>{
 const q=await mount(),first=q.exportBrief(),stale=q.document.querySelector('#rc-brief-copy').onclick;first.close();q.exportBrief();
 const pending=stale();await tick();const copies=q.clipboard.length;for(const request of q.clipboard)request.resolve();await pending;assert.equal(copies,0);
 const current=q.document.querySelector('#rc-brief-copy').onclick(),request=q.clipboard.at(-1);assert(request);request.resolve();await current;
});

domTest('a detached no-match reset cannot open the private attempt editor during sharing or after a round trip',async()=>{
 const q=await mount(),before=q.snapshot(),query=q.document.querySelector('#rc-query');query.value='No synthetic record matches this';query.dispatchEvent(new q.window.Event('input'));const reset=q.document.querySelector('#rc-reset');assert.equal(reset.textContent,'Show all records');
 q.share(true);reset.click();assert.deepEqual(q.handed,[],'An old no-match reset must not become the manual attempt action when shared rows are cleared');
 q.share(false);reset.click();assert.deepEqual(q.handed,[]);assert.equal(q.document.querySelector('#rc-query').value,'');assert.equal(q.snapshot(),before);
 q.state.attempts=[];q.context.PowerhouseUpgrade.onRender();q.document.querySelector('#rc-reset').click();assert.deepEqual(q.handed,[['manual']],'The current private empty-board action remains usable');
});

domTest('a captured query input cannot access controls removed by the Share-safe render',async()=>{
 const q=await mount(),before=q.snapshot(),query=q.document.querySelector('#rc-query');query.value='stale private query';q.share(true);
 assert.doesNotThrow(()=>query.oninput({target:query}));assert.equal(q.document.querySelector('#rc-count'),null);
 q.share(false);query.oninput({target:query});assert.equal(q.document.querySelector('#rc-query').value,'');assert.equal(q.document.querySelectorAll('#rc-results article').length,1);assert.equal(q.snapshot(),before);
});

domTest('a captured pagination action cannot update a shared view or paginate a later private render',async()=>{
 const q=await mount();q.state.attempts=Array.from({length:29},(_,index)=>({...q.state.attempts[0],id:'synthetic-'+index,question:'Synthetic reference '+index}));q.context.PowerhouseUpgrade.onRender();const before=q.snapshot(),more=q.document.querySelector('#rc-more');assert.equal(more.hidden,false);assert.equal(q.document.querySelectorAll('#rc-results article').length,12);
 q.share(true);assert.doesNotThrow(()=>more.onclick());q.share(false);more.onclick();assert.equal(q.document.querySelectorAll('#rc-results article').length,12,'Retired pagination cannot change the new view');
 q.document.querySelector('#rc-more').click();assert.equal(q.document.querySelectorAll('#rc-results article').length,24);assert.equal(q.snapshot(),before);
});

domTest('old subject, stage, summary and next-focus controls cannot change a new private render',async()=>{
 for(const id of ['rc-subject','rc-group','summary','rc-focus']){
  const q=await mount(),before=q.snapshot(),control=id==='summary'?q.document.querySelector('[data-rc-group="unlinked"]'):q.document.querySelector('#'+id);
  if(id!=='summary')control.value=id==='rc-group'?'all':'physics';const callback=id==='summary'?control.onclick:control.onchange;
  q.share(true);q.share(false);assert.doesNotThrow(()=>callback({target:control}));assert.equal(q.document.querySelector('#rc-subject').value,'all',id);assert.equal(q.document.querySelector('#rc-group').value,'active',id);assert.equal(q.document.querySelector('#rc-focus').value,'all',id);assert.equal(q.snapshot(),before,id);
 }
});

domTest('a captured next-step navigation refuses a shared URL and retired controls while current private navigation works',async()=>{
 const q=await mount(),before=q.snapshot(),all=q.document.querySelector('#rc-next-all');q.location.search='?share=1';all.click();assert.deepEqual(q.navigated,[],'Current URL privacy applies before navigation events');
 q.location.search='';q.share(true);q.share(false);all.click();assert.deepEqual(q.navigated,[],'Retired next-step controls cannot navigate a newer view');
 q.document.querySelector('#rc-next-all').click();assert.deepEqual(q.navigated,['review']);assert.equal(q.snapshot(),before);
});

domTest('removed board owners retire query, filter, pagination, reset and next-step controls without writes',async()=>{
 const q=await mount(),before=q.snapshot(),query=q.document.querySelector('#rc-query'),subject=q.document.querySelector('#rc-subject'),more=q.document.querySelector('#rc-more'),focus=q.document.querySelector('#rc-focus'),all=q.document.querySelector('#rc-next-all');query.value='no match';query.dispatchEvent(new q.window.Event('input'));const reset=q.document.querySelector('#rc-reset');
 q.document.querySelector('#repair-command').remove();assert.doesNotThrow(()=>{query.oninput({target:query});subject.onchange({target:subject});more.onclick();focus.onchange({target:focus});reset.click();all.click();});assert.deepEqual(q.handed,[]);assert.deepEqual(q.navigated,[]);assert.equal(q.snapshot(),before);
});

domTest('row actions removed by a private filter cannot open an old chain or brief',async()=>{
 const q=await mount(),before=q.snapshot(),actions=[q.document.querySelector('[data-rc-open]'),q.document.querySelector('[data-rc-inspect]'),q.document.querySelector('[data-rc-prepare]')],query=q.document.querySelector('#rc-query');query.value='No matching source';query.dispatchEvent(new q.window.Event('input'));assert.equal(q.document.querySelectorAll('#rc-results article').length,0);
 actions.forEach(control=>control.click());assert.deepEqual(q.opened,[]);assert.equal(q.blobs.length,0);assert.equal(q.document.querySelectorAll('dialog[open]').length,0);assert.equal(q.snapshot(),before);
 q.document.querySelector('#rc-reset').click();q.prepare();assert.equal(q.document.querySelector('.rc-work-dialog').open,true);assert.match(q.document.querySelector('#rc-work-text').value,/Source attempt ID: legacy-source/);
});

domTest('a plain private refresh retires captured export and next navigation while current controls remain usable',async()=>{
 const q=await mount(),before=q.snapshot(),oldExport=q.document.querySelector('#rc-export'),oldNext=q.document.querySelector('#rc-next-all');q.context.PowerhouseUpgrade.onRender();oldExport.click();oldNext.click();assert.equal(q.blobs.length,0);assert.deepEqual(q.navigated,[]);assert.equal(q.snapshot(),before);
 q.exportBrief();q.document.querySelector('#rc-next-all').click();assert.equal(q.blobs.length,1);assert.deepEqual(q.navigated,['review']);assert.equal(q.snapshot(),before);
});
