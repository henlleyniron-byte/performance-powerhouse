import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
const dir=new URL('../public/practical-lab/clinic/',import.meta.url),read=n=>fs.readFileSync(new URL(n,dir),'utf8');
async function fixture({share=false,stored=null,data=null}={}){
 const elements=new Map(),writes=[],reads=[],removes=[],downloads=[],events=new Map(),timers=[],storageData=new Map(),clinicKey='performance_powerhouse_practical_clinic_v32';let failWrite=null,onSet=null;
 if(data)for(const [key,value]of data)storageData.set(key,value);else if(stored!==null)storageData.set(clinicKey,stored);
 class Element{
  constructor(tag='div',attrs=''){this.tagName=tag;this.value='';this.checked=false;this.hidden=false;this.disabled=false;this.dataset={};this.listeners={};this.attrs={};this.classList={toggle(){}};for(const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g)){if(m[1]==='id')this.id=m[2];else if(m[1]==='value')this.value=m[2];else if(m[1].startsWith('data-'))this.dataset[m[1].slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=m[2];this.attrs[m[1]]=m[2];}this._html='';this.textContent='';this.queryCache={};this.disabled=/\bdisabled(?:\s|$)/.test(attrs);}
  set innerHTML(s){this._html=s;this.queryCache={};for(const m of s.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)){const e=new Element(m[1],m[2]);elements.set(e.id,e);const closing=s.indexOf('</'+m[1]+'>',m.index);if(closing>=0)e._html=s.slice(m.index+m[0].length,closing);}}
  get innerHTML(){return this._html;}setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];}addEventListener(k,f){this.listeners[k]=f;}click(){this.clickCount=(this.clickCount||0)+1;this.onclick?.();this.listeners.click?.();}focus(){}scrollIntoView(){}close(){this.open=false;}showModal(){this.open=true;}
  querySelectorAll(selector){if(this.queryCache[selector])return this.queryCache[selector];let result=[];if(selector==='[name=point]')result=[...this._html.matchAll(/<input\b([^>]*name="point"[^>]*)>/g)].map(m=>new Element('input',m[1]));else if(selector==='[name=tag]:checked')result=[];else if(selector.startsWith('[data-')){const key=selector.slice(1,-1);result=[...this._html.matchAll(/<(button|form)\b([^>]*?)>/g)].filter(m=>m[2].includes(key+'=')).map(m=>new Element(m[1],m[2]));}if(selector==='[name=point]'){this.points??=result;return this.points;}this.queryCache[selector]=result;return result;}
 }
 const source=read('index.html');for(const m of source.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)){const e=new Element(m[1],m[2]);elements.set(e.id,e);}
 for(const [id,value]of Object.entries({subject:'all',edition:'V5','activity-filter':'all','progress-filter':'all'}))elements.get(id).value=value;
 const location={get search(){return new URL(this.href).search;},href:'https://example.test/practical-lab/clinic/'+(share?'?share=1':'')};
 class TestURL extends URL{static createObjectURL(blob){downloads.push(blob);return 'blob:clinic-recovery-'+downloads.length;}static revokeObjectURL(){}}
 const localStorage={get length(){return storageData.size;},key(i){return [...storageData.keys()][i]??null;},getItem(k){reads.push(k);return storageData.has(k)?storageData.get(k):null;},setItem(k,v){const value=String(v);writes.push({key:k,value});onSet?.(k,value,storageData);if(failWrite?.(k,value))throw Error('Synthetic quota full');storageData.set(k,value);},removeItem(k){removes.push(k);storageData.delete(k);}};
 const window={addEventListener(name,fn){const rows=events.get(name)||[];rows.push(fn);events.set(name,rows);}};
 const document={getElementById:id=>elements.get(id),body:{classList:{toggle(){}}}};
 const c=vm.createContext({window,document,location,history:{replaceState(_s,_t,url){location.href='https://example.test'+url;}},URL:TestURL,URLSearchParams,Date,Intl,crypto,Blob,navigator:{},console,localStorage,setTimeout(fn,delay){timers.push({fn,delay});return timers.length;},fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(new URL(url,dir),'utf8'))})});
 for(const path of ['../../powerhouse/verification.js','v5-content.js','model.js','../../data-safety/safe-store.js','app.js'])vm.runInContext(read(path),c);
 await new Promise(setImmediate);await new Promise(setImmediate);
 return {elements,c,writes,reads,removes,downloads,storageData,events,timers,clinicKey,location,get stored(){return storageData.get(clinicKey)??null;},set stored(v){if(v===null)storageData.delete(clinicKey);else storageData.set(clinicKey,v);},snapshot(){return [...storageData.entries()];},activeRaw(){const checkpoint=storageData.get(clinicKey+'__trinity_checkpoint_v1');return checkpoint?JSON.parse(checkpoint).head:null;},failWrite(fn){failWrite=fn;},onSet(fn){onSet=fn;},emit(name,event){for(const fn of events.get(name)||[])fn(event);},flushTimers(){for(const timer of timers.splice(0))timer.fn();},open(){elements.get('results').querySelectorAll('[data-open]')[0].onclick();}};
}
test('V5 UI loads full coverage and opens a real dataset without exposing the model key',async()=>{
 const f=await fixture();assert.match(f.elements.get('notice').textContent,/V5 ready/);assert.match(f.elements.get('result-count').textContent,/126/);assert.equal(f.writes.length,0);f.open();
 const html=f.elements.get('workspace').innerHTML;assert.match(html,/fictional|Fictional/);assert.match(html,/Structured|Your attempt/);assert.doesNotMatch(html,/One mark per demonstrated point/);assert.equal(f.writes.length,0);
});
test('answer-first marking records an honest zero in the isolated clinic checkpoint',async()=>{
 const f=await fixture();f.open();f.elements.get('answer').value='My own incomplete answer.';f.elements.get('answer-form').onsubmit({preventDefault(){}});
 assert.match(f.elements.get('marking').innerHTML,/five|0–5|0-5/);const form=f.elements.get('mark-form');form.querySelectorAll=selector=>selector==='[name=point]'?Array.from({length:5},()=>({checked:false})):selector==='[name=tag]:checked'?[{value:'evidence'}]:[];
 form.onsubmit({preventDefault(){},target:form});assert.match(f.elements.get('notice').textContent,/0\/5 saved privately/);
 const p=JSON.parse(f.activeRaw());assert.equal(p.records['PM5-B01'].attempts[0].earned,0);assert.equal(f.stored,null);assert.ok(f.storageData.has(f.clinicKey+'__trinity_checkpoint_v1'));
});
test('saved unfinished answers create no attempts and survive a reload',async()=>{
 const f=await fixture();f.open();f.elements.get('answer').value='An unfinished private calculation.';f.elements.get('save-draft').onclick();
 const p=JSON.parse(f.activeRaw());assert.equal(Object.keys(p.records).length,0);assert.equal(p.drafts['PM5-B01'].answer,'An unfinished private calculation.');
 const again=await fixture({data:f.snapshot()});again.open();assert.equal(again.elements.get('answer').value,'An unfinished private calculation.');assert.equal(again.writes.length,0);
});
test('cold Share-safe entry does not read or alter seeded private records; toggling clears visible private content',async()=>{
 const owner=await fixture();owner.open();owner.elements.get('answer').value='Synthetic private answer';owner.elements.get('answer-form').onsubmit({preventDefault(){}});
 const form=owner.elements.get('mark-form');form.querySelectorAll=selector=>selector==='[name=point]'?Array.from({length:5},(_,i)=>({checked:i===0})):selector==='[name=tag]:checked'?[{value:'evidence'}]:[];
 form.onsubmit({preventDefault(){},target:form});const privateBytes=owner.activeRaw();assert.ok(privateBytes.includes('Synthetic private answer'));
 const shared=await fixture({share:true,data:owner.snapshot()});assert.equal(shared.reads.length,0);assert.equal(shared.writes.length,0);shared.open();assert.doesNotMatch(shared.elements.get('workspace').innerHTML,/Synthetic private answer|id="answer-form"|Private marked history/);assert.equal(shared.elements.get('owner').hidden,true);assert.deepEqual(shared.snapshot(),owner.snapshot());shared.elements.get('download-recovery').onclick();assert.equal(shared.downloads.length,0);assert.equal(shared.reads.length,0);assert.equal(shared.writes.length,0);
 const f=await fixture();f.open();f.elements.get('answer').value='Private answer';f.elements.get('share').onclick();assert.doesNotMatch(f.elements.get('workspace').innerHTML,/Private answer|id="answer-form"|Private marked history/);assert.equal(f.writes.length,0);
});
test('a stale tab and unreadable original records cannot be silently overwritten',async()=>{
 const f=await fixture();f.open();f.elements.get('answer').value='Unfinished';const newer='{"newer":"other tab"}';f.stored=newer;f.elements.get('save-draft').onclick();assert.match(f.elements.get('notice').textContent,/changed|paused|review/i);assert.equal(f.stored,newer);assert.equal(f.storageData.has(f.clinicKey+'__trinity_checkpoint_v1'),false);assert.equal([...f.storageData.keys()].filter(k=>k.startsWith(f.clinicKey+'__trinity_claim_v1:')).length,1);
 const broken=await fixture({stored:'{broken'});assert.match(broken.elements.get('notice').textContent,/preserved/);broken.open();assert.equal(broken.elements.get('save-draft').disabled,true);
 assert.match(broken.elements.get('workspace').innerHTML,/id="save-draft" disabled/);broken.elements.get('backup').onclick();assert.equal(broken.elements.get('backup-json').value,'{broken');assert.equal(broken.removes.length,0);
});

test('new saves remain in a clinic checkpoint while exact local recovery exports every raw copy',async()=>{
 const M=(await fixture()).c.PowerhouseClinic,legacyRaw=JSON.stringify(M.blank()),f=await fixture({stored:legacyRaw});f.open();assert.equal(f.reads.some(k=>k===f.clinicKey),true);assert.equal(f.writes.length,0);f.elements.get('answer').value='Synthetic checkpoint answer';f.elements.get('save-draft').onclick();assert.equal(f.stored,legacyRaw);const checkpointRaw=f.storageData.get(f.clinicKey+'__trinity_checkpoint_v1');assert.ok(checkpointRaw);assert.equal(JSON.parse(JSON.parse(checkpointRaw).head).drafts['PM5-B01'].answer,'Synthetic checkpoint answer');
 f.elements.get('download-recovery').onclick();assert.equal(f.downloads.length,1);const bundle=JSON.parse(await f.downloads[0].text());assert.equal(bundle.schema,'powerhouse-practical-clinic-recovery-v1');assert.equal(bundle.copies.storedRaw,legacyRaw);assert.equal(bundle.copies.checkpointRaw,checkpointRaw);assert.equal(bundle.copies.activeRaw,JSON.parse(checkpointRaw).head);assert.equal(f.elements.get('recovery-file').clickCount,1);assert.match(f.elements.get('recovery-export-status').textContent,/private recovery file/i);
});

test('an older V13-style write inside the checkpoint gap is retained, pauses the UI, and appears byte-exactly in recovery',async()=>{
 const M=(await fixture()).c.PowerhouseClinic,prior=JSON.stringify(M.blank()),late=JSON.stringify({...M.blank(),drafts:{'PM5-B01':{answer:'Synthetic V13-tab save',question:'original practice prompt',source:'',chainId:'',stage:'original',unaided:true,novelQuestion:false}}}),f=await fixture({stored:prior});f.open();let fired=false;f.onSet((key,_value,map)=>{if(!fired&&key===f.clinicKey+'__trinity_checkpoint_v1'){fired=true;map.set(f.clinicKey,late);}});f.elements.get('answer').value='Synthetic current candidate draft';f.elements.get('save-draft').onclick();assert.equal(f.stored,late);assert.match(f.elements.get('notice').textContent,/changed|paused|review/i);const checkpoint=JSON.parse(f.storageData.get(f.clinicKey+'__trinity_checkpoint_v1'));assert.ok(JSON.parse(checkpoint.head).drafts['PM5-B01'].answer.includes('Synthetic current candidate draft'));const removedBefore=[...f.removes];f.elements.get('download-recovery').onclick();const bundle=JSON.parse(await f.downloads[0].text());assert.equal(bundle.copies.storedRaw,late);assert.equal(bundle.copies.checkpointRaw,JSON.stringify(checkpoint));assert.ok(JSON.parse(bundle.copies.originalsRaw).some(row=>row.raw===prior));assert.deepEqual(f.removes,removedBefore);assert.ok(removedBefore.every(key=>key.startsWith(f.clinicKey+'__trinity_claim_v1:')));
});

test('a storage event from an old version immediately pauses the open clinic form',async()=>{
 const M=(await fixture()).c.PowerhouseClinic,prior=JSON.stringify(M.blank()),f=await fixture({stored:prior});f.open();f.elements.get('answer').value='Synthetic candidate draft';f.elements.get('save-draft').onclick();const writesBefore=f.writes.length;const late=JSON.stringify({...M.blank(),drafts:{'PM5-B01':{answer:'Synthetic old-version save',question:'original practice prompt',source:'',chainId:'',stage:'original',unaided:true,novelQuestion:false}}});f.stored=late;f.emit('storage',{key:f.clinicKey});assert.equal(f.writes.length,writesBefore);assert.equal(f.stored,late);assert.equal(f.elements.get('save-draft').disabled,true);assert.match(f.elements.get('notice').textContent,/changed|paused|another tab/i);
});

test('quota failure pauses without a success notice and exact export retains the pending draft',async()=>{
 const M=(await fixture()).c.PowerhouseClinic,prior=JSON.stringify(M.blank()),f=await fixture({stored:prior});f.open();f.failWrite(key=>key===f.clinicKey+'__trinity_checkpoint_v1');f.elements.get('answer').value='Synthetic quota-pending draft';f.elements.get('save-draft').onclick();assert.match(f.elements.get('notice').textContent,/quota|failed|paused|storage/i);assert.doesNotMatch(f.elements.get('notice').textContent,/Unfinished answer saved privately/);assert.equal(f.stored,prior);assert.equal(f.storageData.has(f.clinicKey+'__trinity_checkpoint_v1'),false);f.elements.get('download-recovery').onclick();const bundle=JSON.parse(await f.downloads[0].text());assert.equal(bundle.copies.storedRaw,prior);assert.ok(bundle.copies.pendingWrites.some(row=>row.raw.includes('Synthetic quota-pending draft')));assert.equal(f.removes.length,0);
});

test('reviewed recovery after a quota interruption is available after reload and retains the pending proposal',async()=>{
 const M=(await fixture()).c.PowerhouseClinic,prior=JSON.stringify(M.blank()),failed=await fixture({stored:prior});failed.open();failed.failWrite(key=>key===failed.clinicKey+'__trinity_checkpoint_v1');failed.elements.get('answer').value='Synthetic interrupted proposal';failed.elements.get('save-draft').onclick();failed.elements.get('download-recovery').onclick();const rawBundle=JSON.parse(await failed.downloads[0].text());assert.ok(rawBundle.copies.pendingWrites.some(row=>row.raw.includes('Synthetic interrupted proposal')));
 const resumed=await fixture({data:failed.snapshot()});assert.match(resumed.elements.get('notice').textContent,/paused|review|overlapping/i);resumed.elements.get('backup').onclick();assert.equal(resumed.elements.get('backup-json').value,prior);resumed.elements.get('restore').onclick();resumed.elements.get('backup-json').value=prior;resumed.elements.get('preview').onclick();assert.equal(resumed.elements.get('confirm').hidden,false);resumed.elements.get('confirm').onclick();assert.equal(resumed.stored,prior);assert.equal(resumed.storageData.has(resumed.clinicKey+'__trinity_checkpoint_v1'),true);assert.equal([...resumed.storageData.keys()].some(k=>k.startsWith(resumed.clinicKey+'__trinity_claim_v1:')),false);assert.ok(JSON.parse(resumed.storageData.get(resumed.clinicKey+'__trinity_originals_v1')).some(row=>row.raw.includes('Synthetic interrupted proposal')));assert.match(resumed.elements.get('notice').textContent,/restored/i);
});

test('malformed and unsupported clinic originals stay exact in the private recovery download',async()=>{
 for(const raw of ['{unreadable clinic bytes',JSON.stringify({schema:'powerhouse-clinic-v99',records:{},unknownEvidence:{keep:'exact'}})]){const f=await fixture({stored:raw});assert.match(f.elements.get('notice').textContent,/preserved|paused|review/i);f.elements.get('download-recovery').onclick();const bundle=JSON.parse(await f.downloads[0].text());assert.equal(bundle.copies.storedRaw,raw);assert.equal(bundle.copies.activeRaw,raw);assert.equal(bundle.copies.checkpointRaw,null);assert.equal(f.stored,raw);assert.equal(f.writes.length,0);assert.equal(f.removes.length,0);}
});

test('Share-safe query guards owner backup, restore and exact recovery export immediately before storage access',async()=>{
 const f=await fixture({stored:JSON.stringify((await fixture()).c.PowerhouseClinic.blank())});const beforeReads=f.reads.length,beforeWrites=f.writes.length;f.location.href='https://example.test/practical-lab/clinic/?share=1';f.elements.get('download-recovery').onclick();f.elements.get('backup').onclick();f.elements.get('restore').onclick();assert.equal(f.reads.length,beforeReads);assert.equal(f.writes.length,beforeWrites);assert.equal(f.downloads.length,0);
});
