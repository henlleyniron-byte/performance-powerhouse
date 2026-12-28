import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const packagePath=process.env.DOM_QA_PACKAGE;const domTest=(title,fn)=>test(title,{skip:!packagePath},fn);
async function mount({broken=false,clipboardFails=false,withRetests=false}={}){
 const {parseHTML}=await import(pathToFileURL(packagePath).href),{window}=parseHTML('<html><body><section class="v12-home"></section><section id="v12-review-summary"></section><button id="share-safe-btn"></button><button id="data-btn"></button></body></html>'),document=window.document,create=document.createElement.bind(document);
 document.createElement=(tag)=>{const el=create(tag);if(tag==='dialog'){el.showModal=()=>el.setAttribute('open','');el.close=()=>{el.removeAttribute('open');el.dispatchEvent(new window.Event('close'));};}return el;};
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value||'';},set(value){for(const option of this.querySelectorAll('option')){if(option.value===String(value))option.setAttribute('selected','');else option.removeAttribute('selected');}}});
 window.HTMLElement.prototype.scrollIntoView=()=>{};let opened=null,copied='',revoked=0;
 const rows=Array.from({length:29},(_,i)=>({id:'a'+i,question:'Synthetic Q'+i,date:'2026-10-01',subject:i%2?'physics':'biology',earned:2,total:5,guesses:0,unaided:true,error:'C'}));
 const records={};
 if(withRetests){
   for(const [id,transferDate,subject] of [['due','2026-10-12','biology'],['later','2026-10-14','physics']]){
     const source={...rows[0],id,subject,question:'Original '+id,date:'2026-10-01'};
     const repeat={...source,id:id+'-repeat',question:'Reattempt '+id,date:'2026-10-02',earned:5,error:''};
     const transfer={...repeat,id:id+'-transfer',question:'Fresh '+id,date:transferDate,novelQuestion:true};
     rows.push(source,repeat,transfer);
     records[id]={originalId:id,skill:'Weakness '+id,diagnosis:'Private diagnosis',repair:'Private repair',markingSource:'Synthetic marking source',reattemptId:repeat.id,transferId:transfer.id,confirmSkill:true};
   }
 }
 const context=vm.createContext({window,document,location:{search:''},URLSearchParams,Event:window.Event,Blob,URL:{createObjectURL:()=> 'blob:private-test',revokeObjectURL:()=>revoked++},navigator:{clipboard:{writeText:async text=>{if(clipboardFails)throw Error('denied');copied=text;}}},setTimeout:fn=>{fn();return 1;},state:{attempts:rows,retests:[],ratings:{}},shareSafeMode:false,todayISO:()=> '2026-10-19',escapeHTML:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),titleCase:s=>s.charAt(0).toUpperCase()+s.slice(1),PowerhouseUpgrade:{},PowerhouseVerificationDesk:{snapshot:()=>({readable:!broken,records}),open:id=>{opened=id;return true;}},navigate:()=>{},openAttemptDialog:()=>{},toast:()=>{}});
 window.PowerhouseVerificationDesk=context.PowerhouseVerificationDesk;window.PowerhouseUpgrade=context.PowerhouseUpgrade;
 for(const f of ['review-model.js','verification.js','repair-inspector-model.js','repair-board-model.js','repair-session-model.js','repair-board-ui.js'])vm.runInContext(readFileSync('public/powerhouse/'+f,'utf8'),context);
 return {context,window,document,get opened(){return opened;},get copied(){return copied;},get revoked(){return revoked;}};
}
domTest('board pagination and filtering retain every synthetic record without changing evidence',async()=>{const q=await mount(),before=JSON.stringify(q.context.state);assert.equal(q.document.querySelectorAll('#rc-results article').length,12,q.document.querySelector('#rc-count').textContent);q.document.querySelector('#rc-more').click();assert.equal(q.document.querySelectorAll('#rc-results article').length,24);q.document.querySelector('#rc-more').click();assert.equal(q.document.querySelectorAll('#rc-results article').length,29);const search=q.document.querySelector('#rc-query');search.value='Synthetic Q28';search.dispatchEvent(new q.window.Event('input'));assert.equal(q.document.querySelectorAll('#rc-results article').length,1);assert.equal(JSON.stringify(q.context.state),before);});
domTest('review brief exposes all matching records and clipboard denial has a manual-copy fallback',async()=>{const q=await mount({clipboardFails:true});q.document.querySelector('#rc-export').click();const field=q.document.querySelector('#rc-brief-text');assert.match(field.value,/Synthetic Q28/);assert.ok(q.document.querySelector('.rc-brief-dialog').hasAttribute('open'));field.focus=()=>{};let selected=false;field.select=()=>selected=true;q.document.querySelector('#rc-brief-copy').click();await new Promise(resolve=>setImmediate(resolve));assert.equal(selected,true);assert.match(q.document.querySelector('#rc-brief-status').textContent,/copy it manually/);q.context.shareSafeMode=true;q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));assert.equal(field.value,'');assert.equal(q.document.querySelector('.rc-brief-dialog').hasAttribute('open'),false);assert.equal(q.document.querySelectorAll('[data-rc-inspect]').length,0);assert.ok(q.revoked>0);});
domTest('trail inspection opens the exact linked source and closes without writing records',async()=>{const q=await mount(),before=JSON.stringify(q.context.state);q.document.querySelector('[data-rc-inspect]').click();assert.equal(q.document.querySelectorAll('.rc-trail>li').length,7);assert.match(q.document.querySelector('.rc-inspector').textContent,/No marked check is linked/);const id=q.document.querySelector('[data-rc-inspect]').getAttribute('data-rc-inspect');q.document.querySelector('#rc-inspector-open').click();assert.equal(q.opened,id);assert.equal(q.document.querySelector('.rc-inspector').textContent,'');assert.equal(JSON.stringify(q.context.state),before);});
domTest('unreadable verification records produce a recovery notice and disable export',async()=>{const q=await mount({broken:true});assert.match(q.document.querySelector('#rc-count').textContent,/could not be read safely/);assert.equal(q.document.querySelector('#rc-export').disabled,true);assert.equal(q.document.querySelectorAll('#rc-results article').length,0);});
domTest('subject focus and keyboard group controls select existing records without saving evidence',async()=>{const q=await mount(),before=JSON.stringify(q.context.state),focus=q.document.querySelector('#rc-focus');focus.value='physics';focus.dispatchEvent(new q.window.Event('change'));assert.equal(q.document.querySelector('#rc-subject').value,'physics');q.document.querySelector('[data-rc-group="unlinked"]').click();assert.equal(q.document.querySelector('#rc-group').value,'unlinked');assert.equal(q.document.querySelector('[data-rc-group="unlinked"]').getAttribute('aria-pressed'),'true');assert.equal(JSON.stringify(q.context.state),before);});
domTest('work brief opens the exact diagnosis stage and Share-safe clears private text and stale actions',async()=>{const q=await mount(),before=JSON.stringify(q.context.state),button=q.document.querySelector('[data-rc-prepare]'),id=button.dataset.rcPrepare;button.click();assert.match(q.document.querySelector('#rc-work-title').textContent,/first cause/);assert.match(q.document.querySelector('#rc-work-text').value,new RegExp('Source attempt ID: '+id));assert.equal(q.document.querySelector('#rc-work-log'),null);q.document.querySelector('#rc-work-stage').click();assert.equal(q.opened,id);button.click();const stale=q.document.querySelector('#rc-work-stage');q.context.shareSafeMode=true;q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));assert.equal(q.document.querySelector('.rc-work-dialog').textContent,'');assert.equal(q.document.querySelector('.rc-work-dialog').hasAttribute('open'),false);stale.click();assert.equal(JSON.stringify(q.context.state),before);});

domTest('Next Action Desk prioritizes a draft, then opens the board at the exact evidence group',async()=>{
 const q=await mount(),before=JSON.stringify(q.context.state);
 let draft='restore',recoveryOpened=false;
 q.window.PowerhouseAttemptDraft={recoveryStatus:()=>draft,openRecovery:()=>{recoveryOpened=true;}};
 const refresh=()=>q.window.dispatchEvent(new q.window.Event('powerhouse-attempt-recovery-changed'));
 refresh();
 assert.match(q.document.querySelector('#repair-next-move h3').textContent,/unsubmitted attempt/);
 assert.equal(q.document.querySelector('#rc-next-prepare'),null);
 q.document.querySelector('#rc-next-recover').click();
 assert.equal(recoveryOpened,true);
 draft=null;refresh();
 assert.ok(q.document.querySelector('#rc-next-prepare'));
 q.document.querySelector('[data-next-group="unlinked"]').click();
 assert.equal(q.document.querySelector('#rc-group').value,'unlinked');
 assert.equal(JSON.stringify(q.context.state),before);
});

domTest('retest runway separates due and scheduled checks, preserves exact handoffs, and hides private data',async()=>{
 const q=await mount({withRetests:true}), before=JSON.stringify(q.context.state);
 assert.match(q.document.querySelector('.rc-runway-heading').textContent,/1 due · 1 scheduled/);
 const due=q.document.querySelector('[data-runway-id="due"]');
 const scheduled=q.document.querySelector('[data-runway-id="later"]');
 assert.equal(due.textContent,'Prepare retest');
 assert.equal(scheduled.textContent,'View schedule');
 due.click();
 assert.match(q.document.querySelector('#rc-work-text').value,/Source attempt ID: due/);
 assert.ok(q.document.querySelector('#rc-work-log'));
 q.document.querySelector('#rc-work-close').click();
 scheduled.click();
 assert.match(q.document.querySelector('#rc-work-text').value,/2026-10-21/);
 assert.equal(q.document.querySelector('#rc-work-log'),null);
 q.document.querySelector('#rc-work-close').click();
 const focus=q.document.querySelector('#rc-focus');
 focus.value='biology';focus.dispatchEvent(new q.window.Event('change'));
 assert.equal(q.document.querySelector('[data-runway-id="later"]'),null);
 q.context.shareSafeMode=true;q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));
 assert.equal(q.document.querySelector('.rc-runway'),null);
 assert.equal(JSON.stringify(q.context.state),before);
});

domTest('returning after the date changes rechecks eligibility without completing work or leaking a stale brief',async()=>{
 const q=await mount({withRetests:true}),before=JSON.stringify(q.context.state);
 const item=id=>q.document.querySelector('[data-runway-id="'+id+'"]');
 const focus=()=>q.window.dispatchEvent(new q.window.Event('focus'));
 const scheduled=item('later');
 assert.match(scheduled.getAttribute('aria-label'),/Opens in 2 days.*2026-10-21/);
 assert.match(item('due').closest('li').textContent,/Ready today/);
 focus();
 assert.equal(item('later'),scheduled);
 scheduled.click();
 assert.equal(q.document.querySelector('#rc-work-log'),null);
 q.context.todayISO=()=> '2026-10-20';
 focus();
 assert.equal(q.document.querySelector('.rc-work-dialog').textContent,'');
 assert.match(item('later').closest('li').textContent,/Opens tomorrow/);
 scheduled.click();
 assert.equal(q.document.querySelector('#rc-work-log'),null);
 q.context.todayISO=()=> '2026-10-21';
 q.document.dispatchEvent(new q.window.Event('visibilitychange'));
 assert.match(q.document.querySelector('.rc-runway-heading').textContent,/2 due · 0 scheduled/);
 assert.match(item('due').closest('li').textContent,/Ready for 2 days/);
 assert.equal(item('later').textContent,'Prepare retest');
 item('later').click();
 assert.match(q.document.querySelector('#rc-work-text').value,/Source attempt ID: later/);
 assert.ok(q.document.querySelector('#rc-work-log'));
 q.context.shareSafeMode=true;
 q.document.dispatchEvent(new q.window.Event('powerhouse-share-state'));
 q.context.todayISO=()=> '2026-10-22';
 focus();
 assert.equal(q.document.querySelector('.rc-runway'),null);
 assert.equal(q.document.querySelector('.rc-work-dialog').textContent,'');
 assert.equal(JSON.stringify(q.context.state),before);
});
