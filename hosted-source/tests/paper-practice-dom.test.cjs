const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const folder=path.join(__dirname,'../public/paper-analysis');
test('a cross-sitting blank sheet preserves the selected source and leaves topic labels off until requested',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.get('historical-range').fire('click');
 const unit=h.get('cross-unit');
 unit.value='Oscillations and Waves';unit.fire('change');
 const results=h.get('cross-results');
 const first=results.children[0];
 const paper=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8')).papers.find(p=>p.id===first.dataset.paperId);
 const question=paper.questions.find(q=>q.unit===unit.value);
 assert.ok(first.textContent.includes(question.locator));
 assert.ok(!first.querySelectorAll('span').some(n=>n.textContent===question.topic));
 const show=h.get('cross-topics');show.checked=true;show.fire('change');
 assert.ok(results.children[0].querySelectorAll('span').some(n=>n.textContent===question.topic));
 assert.equal(unit.value,'Oscillations and Waves');
 const buttons=results.children[0].querySelectorAll('button');
 buttons.find(b=>b.textContent==='Prepare blank attempt sheet').click();
 assert.equal(h.get('packet-sitting').value,paper.id);
 assert.equal(h.get('worksheet-phase').value,'attempt');
 assert.equal(h.get('worksheet-results').hidden,false);
 assert.equal(h.get('packet-results').dataset.sheetOnly,'true');
 assert.ok(h.get('worksheet-output').textContent.includes(question.locator));
 assert.equal(h.downloads.length,0);
 buttons.find(b=>b.textContent==='Practise this unit here').click();
 assert.equal(h.get('packet-results').dataset.sheetOnly,undefined);
});
const fixture=(id='private-source',year=2020)=>({schema:'al-paper-observatory-v1',title:'Synthetic private locator dataset',notes:'No real student work',papers:[{id,subject:'physics',examYear:year,sitting:'Exact original sitting '+id,medium:'English',syllabus:'Synthetic variant',expectedQuestions:2,unitRegister:['Mechanics','Thermal Physics'],source:{label:'Synthetic paper source',locator:'Original paper PDF p1',sha256:'a'.repeat(64),review:'provisional',basis:'question-records'},questions:[1,2].map(number=>({number,unit:'Mechanics',topic:'Synthetic label',review:'provisional',locator:'Original PDF page1 Q'+number,rationale:'Do not export answer-like rationale'})),unitCounts:{}}]});
class Element{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.attrs={};this.value='';this.checked=false;this.hidden=false;this.disabled=false;this.open=false;this.dataset={};this.files=[];this._text='';const set=new Set();this.classList={add:s=>set.add(s),remove:s=>set.delete(s),toggle:(s,on)=>{if(on)set.add(s);else set.delete(s);},contains:s=>set.has(s)};}
 set textContent(s){this._text=String(s);this.children=[];}get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ');}
 set innerHTML(_value){throw Error('Imported data must never use innerHTML');}
 append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[...items];this._text='';if(this.tagName==='SELECT')this.value=items[0]?.value||'';}
 add(option){this.children.push(option);}get options(){return this.children;}
 setAttribute(name,value){this.attrs[name]=value;}getAttribute(name){return this.attrs[name];}
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}fire(name,event={}){return (this.listeners[name]||[]).map(fn=>fn({target:this,...event}));}
 click(){this.fire('click');}focus(){this.focused=true;}showModal(){this.open=true;}close(){this.open=false;}
 querySelectorAll(selector){const all=this.children.flatMap(c=>[c,...c.querySelectorAll(selector)]);return all.filter(c=>c.tagName===selector.toUpperCase());}
}
async function harness(seed=fixture(), settings={}){
 const nodes=new Map();for(const m of fs.readFileSync(path.join(folder,'index.html'),'utf8').matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"/gi))nodes.set(m[2],new Element(m[1]));
 const defaults={subject:'physics',medium:'English',from:'1980',to:'2026',variant:'all',metric:'share','packet-unit':'','packet-review':'any','packet-count':'5','packet-minutes':'20','worksheet-phase':'attempt'};for(const [id,value]of Object.entries(defaults))nodes.get(id).value=value;
 const body=new Element('body'),downloads=[],events={},location=new URL(settings.path||'/paper-analysis/', 'https://synthetic.local');let printed=0;
 class LocalURL extends URL{}LocalURL.createObjectURL=blob=>{downloads.push(blob);return 'blob:synthetic';};LocalURL.revokeObjectURL=()=>{};
 const outgoing=['/index.html','/index.html#attempts','/physics-intelligence/'].map(href=>{
  const link=new Element('a');link.setAttribute('href',href);return link;
 });
 const document={body,querySelectorAll:()=>outgoing,getElementById:id=>{assert(nodes.has(id),'Missing HTML control '+id);return nodes.get(id);},createElement:tag=>{const e=new Element(tag);if(tag==='a')e.click=()=>{};return e;}};
 const changeUrl=(_a,_b,url)=>{if(url!==undefined&&url!==null)location.href=new URL(url,location.href).href;};
 const context={document,location,history:{pushState:changeUrl,replaceState:changeUrl},URL:LocalURL,URLSearchParams,Blob,Option:class extends Element{constructor(label,value){super('option');this.textContent=label;this.value=value;}},fetch:settings.fetch|| (async()=>({ok:true,json:async()=>seed})),setTimeout:fn=>fn(),confirm:()=>true,module:{exports:{}},print:()=>{printed++;},addEventListener:(name,fn)=>(events[name]??=[]).push(fn)};
 Object.defineProperty(context,'localStorage',{get(){throw Error('Academic storage must not be read');}});Object.defineProperty(context,'indexedDB',{get(){throw Error('Academic storage must not be read');}});
 context.window=context;vm.runInNewContext(fs.readFileSync(path.join(folder,'model.js'),'utf8'),context);context.PaperObservatory=context.module.exports;vm.runInNewContext(fs.readFileSync(path.join(folder,'app.js'),'utf8'),context);await new Promise(setImmediate);
 return {nodes,body,downloads,events,context,printed:()=>printed,get:id=>nodes.get(id),build:()=>nodes.get('packet-build').fire('click')};
}
test('actual UI prepares, inspects and exports exact original locators without rationale or academic writes',async()=>{const h=await harness();h.build();assert.equal(h.get('packet-results').hidden,false);assert(h.get('packet-output').textContent.includes('Original PDF page1 Q1'));assert(h.get('packet-output').textContent.includes('provisional / provisional / provisional'));assert(!h.get('packet-output').textContent.includes('answer-like rationale'));h.get('packet-json').fire('click');const exported=JSON.parse(await h.downloads[0].text());assert.equal(exported.questions[0].paperId,'private-source');assert.equal(exported.questions.length,2);h.get('packet-print').fire('click');assert.equal(h.printed(),1);assert.equal(h.body.classList.contains('packet-printing'),false);});
test('stale export and print handlers recheck controls even without a change event',async()=>{const h=await harness();h.build();const stale=h.get('packet-json').listeners.click[0],print=h.get('packet-print').listeners.click[0];h.get('from').value='2021';stale();print();assert.equal(h.downloads.length,0);assert.equal(h.printed(),0);assert.equal(h.get('packet-output').textContent,'');assert.equal(h.get('packet-results').hidden,true);});
test('invalid settings clear old packets and Share-safe clears private DOM, stale exports and print',async()=>{const h=await harness();h.build();h.get('packet-count').value='21';h.build();assert.equal(h.get('packet-results').hidden,true);assert(h.get('packet-status').textContent.includes('outside'));h.get('packet-count').value='5';h.build();h.get('share').checked=true;h.get('share').fire('change');h.get('packet-json').listeners.click[0]();h.get('packet-markdown').listeners.click[0]();h.get('packet-print').listeners.click[0]();assert.equal(h.downloads.length,0);assert.equal(h.printed(),0);assert.equal(h.get('packet-output').textContent,'');h.get('share').checked=false;h.get('share').fire('change');assert.equal(h.get('packet-results').hidden,true);assert.equal(h.get('packet-output').textContent,'');});
test('dataset replacement invalidates old packet and pending import cannot return after a privacy round trip',async()=>{const h=await harness();h.build();const file=new Blob([JSON.stringify(fixture('replacement',2021))]);h.get('import').files=[file];await Promise.all(h.get('import').fire('change'));assert.equal(h.get('preview').open,true);h.get('apply').fire('click');assert.equal(h.get('packet-output').textContent,'');h.build();h.get('packet-json').fire('click');assert.equal(JSON.parse(await h.downloads[0].text()).questions[0].paperId,'replacement');let finish;h.get('import').files=[{size:100,text:()=>new Promise(resolve=>{finish=resolve;})}];const running=h.get('import').fire('change');h.get('share').checked=true;h.get('share').fire('change');h.get('share').checked=false;h.get('share').fire('change');finish(JSON.stringify(fixture('late-private')));await Promise.all(running);assert.equal(h.get('preview').open,false);assert.equal(h.get('packet-output').textContent,'');});
test('known complete registered zero is shown consistently in actual inspector',async()=>{const h=await harness(),button=h.get('heatmap').querySelectorAll('button').find(b=>b.getAttribute('aria-label')?.startsWith('Thermal Physics, 2020: 0'));assert(button);button.fire('click');assert(h.get('inspector').textContent.includes('0 primary-unit MCQs'));assert(h.get('inspector').textContent.includes('complete declared taxonomy establishes zero'));});

test('mounted worksheet phases produce blank private downloads without changing the v1 packet or legacy Markdown',async()=>{
 const seed=fixture();seed.papers[0].questions.forEach(q=>q.topic='SECRET_TOPIC_CUE');const h=await harness(seed);h.build();h.get('packet-json').fire('click');h.get('packet-markdown').fire('click');const json=await h.downloads[0].text(),md=await h.downloads[1].text();
 for(const phase of ['attempt','review']){h.get('worksheet-phase').value=phase;h.get('worksheet-phase').fire('change');h.get('worksheet-prepare').fire('click');assert.equal(h.get('worksheet-results').hidden,false);assert(h.get('worksheet-output').textContent.includes('Unverified blank worksheet'));assert(!h.get('worksheet-output').textContent.includes('SECRET_TOPIC_CUE'));assert(!h.get('worksheet-output').textContent.includes('answer-like rationale'));h.get('worksheet-html').fire('click');h.get('worksheet-markdown').fire('click');const html=await h.downloads.at(-2).text();assert.equal(h.downloads.at(-2).type,'text/html;charset=utf-8');assert.equal((html.match(/<strong>Original Q\d+<\/strong>/g)||[]).length,2);assert(!/<script\b|<input\b|<a\b/i.test(html));assert.equal(h.printed(),0);}
 h.get('packet-json').fire('click');h.get('packet-markdown').fire('click');assert.equal(await h.downloads.at(-2).text(),json);assert.equal(await h.downloads.at(-1).text(),md);
});

test('worksheet phase changes invalidate previews and detached download callbacks even without events',async()=>{
 const h=await harness();h.build();h.get('worksheet-prepare').fire('click');const stale=h.get('worksheet-html').listeners.click[0];h.get('worksheet-phase').value='review';stale();assert.equal(h.downloads.length,0);assert.equal(h.get('worksheet-output').textContent,'');assert.equal(h.get('worksheet-results').hidden,true);h.get('worksheet-prepare').fire('click');assert(h.get('worksheet-output').textContent.includes('Strict-marking & one-error repair'));h.get('worksheet-markdown').fire('click');assert((await h.downloads[0].text()).includes('Actual earned / available marks'));h.get('worksheet-phase').value='future';h.get('worksheet-prepare').fire('click');assert.equal(h.get('worksheet-results').hidden,true);assert(h.get('worksheet-status').textContent.includes('attempt or review'));
});

test('every worksheet download rechecks packet settings, filters and dataset identity',async()=>{
 for(const [id,value]of [['from','2021'],['packet-minutes','25'],['metric','count'],['packet-review','reviewed'],['packet-unit','Thermal Physics']]){const h=await harness();h.build();h.get('worksheet-prepare').fire('click');const html=h.get('worksheet-html').listeners.click[0],md=h.get('worksheet-markdown').listeners.click[0];h.get(id).value=value;html();md();assert.equal(h.downloads.length,0,id);assert.equal(h.get('worksheet-output').textContent,'',id);assert.equal(h.get('packet-results').hidden,true,id);}
 const h=await harness();h.build();h.get('worksheet-prepare').fire('click');const stale=h.get('worksheet-html').listeners.click[0];h.get('import').files=[new Blob([JSON.stringify(fixture('replacement',2021))])];await Promise.all(h.get('import').fire('change'));stale();assert.equal(h.downloads.length,0);h.get('apply').fire('click');h.build();h.get('worksheet-prepare').fire('click');h.get('worksheet-html').fire('click');const html=await h.downloads[0].text();assert(html.includes('replacement'));assert(!html.includes('private-source'));
});

test('Share-safe clears worksheets and blocks stale downloads after a private/shared/private round trip or URL-only guard',async()=>{
 const h=await harness();h.build();h.get('worksheet-phase').value='review';h.get('worksheet-prepare').fire('click');const html=h.get('worksheet-html').listeners.click[0],md=h.get('worksheet-markdown').listeners.click[0];h.get('share').checked=true;h.get('share').fire('change');html();md();assert.equal(h.get('worksheet-phase').value,'attempt');assert.equal(h.get('worksheet-output').textContent,'');assert.equal(h.get('worksheet-results').hidden,true);h.get('share').checked=false;h.get('share').fire('change');html();md();assert.equal(h.downloads.length,0);assert.equal(h.get('worksheet-output').textContent,'');h.build();h.get('worksheet-prepare').fire('click');h.context.location.search='?share=1';html();assert.equal(h.downloads.length,0);assert.equal(h.get('worksheet-output').textContent,'');
});

test('pending imports remove worksheet text immediately and late reads cannot restore it after privacy changes',async()=>{
 const h=await harness();h.build();h.get('worksheet-prepare').fire('click');const stale=h.get('worksheet-html').listeners.click[0];let finish;h.get('import').files=[{size:100,text:()=>new Promise(resolve=>{finish=resolve;})}];const running=h.get('import').fire('change');assert.equal(h.get('worksheet-output').textContent,'');stale();assert.equal(h.downloads.length,0);h.get('share').checked=true;h.get('share').fire('change');h.get('share').checked=false;h.get('share').fire('change');finish(JSON.stringify(fixture('late-private')));await Promise.all(running);assert.equal(h.get('preview').open,false);assert.equal(h.get('worksheet-output').textContent,'');assert.equal(h.get('worksheet-results').hidden,true);stale();assert.equal(h.downloads.length,0);
});

test('mounted worksheet preview uses literal text and HTML export escapes hostile source metadata',async()=>{
 const seed=fixture();seed.papers[0].source.locator='</style><script>bad()</script>\r\n\t[link](javascript:bad)\u2028next';const raw=JSON.stringify(seed),h=await harness(seed);h.build();h.get('worksheet-prepare').fire('click');assert(h.get('worksheet-output').textContent.includes('<script>bad()</script>'));h.get('worksheet-html').fire('click');const html=await h.downloads[0].text();assert(html.includes('&lt;/style&gt;&lt;script&gt;bad()&lt;/script&gt;&#13;&#10;&#9;[link](javascript:bad)&#8232;next'));assert(!/<script\b/i.test(html));assert.equal(JSON.stringify(seed),raw);h.get('packet-clear').fire('click');assert.equal(h.get('worksheet-output').textContent,'');assert.equal(h.get('worksheet-prepare').disabled,true);
});

async function previewFile(h, data, file=new Blob([JSON.stringify(data)])) {
 h.get('import').files=[file];
 await Promise.all(h.get('import').fire('change'));
}

test('a shared URL is protected before seed load and preserves unrelated URL state',async()=>{
 const h=await harness(fixture(),{path:'/paper-analysis/?share=0&panel=paper&share=1#workspace',fetch:async()=>{throw Error('Offline');}});
 assert.equal(h.body.classList.contains('shared'),true);
 assert.equal(h.get('share').checked,true);
 h.get('template').fire('click');
 assert.equal(h.downloads.length,0);
 assert.equal(h.context.location.searchParams.get('panel'),'paper');
 assert.equal(h.context.location.hash,'#workspace');
 assert.equal(h.context.document.querySelectorAll('a')[1].getAttribute('href'),'/index.html?share=1#attempts');
});

test('history and suspended pages redact a private inventory even when the year interval is invalid',async()=>{
 const h=await harness();
 const privateSet=fixture('PRIVATE_ID',2021);
 privateSet.title='PRIVATE_TITLE'; privateSet.notes='PRIVATE_NOTES';
 privateSet.papers[0].syllabus='PRIVATE_VARIANT';
 privateSet.papers[0].questions[0].unit='PRIVATE_UNIT';
 privateSet.papers[0].unitRegister.push('PRIVATE_UNIT');
 const file=new Blob(['\uFEFF'+JSON.stringify(privateSet)]);
 await previewFile(h,privateSet,file);
 h.get('apply').fire('click');
 assert.equal(h.get('dataset-title').textContent,'PRIVATE_TITLE');
 h.get('from').value='2080';
 h.context.history.pushState({},'', '?share=0&share=1');
 const checkHidden=()=>{
  assert.equal(h.body.classList.contains('shared'),true);
  for(const [id,node] of h.nodes) assert.doesNotMatch(node.textContent,/PRIVATE_/,id);
  h.get('original').fire('click'); h.get('csv').fire('click');
  assert.equal(h.downloads.length,0);
 };
 checkHidden();
 h.context.history.replaceState({},'', '?share=0');
 assert.equal(h.context.document.querySelectorAll('a')[1].getAttribute('href'),'/index.html#attempts');
 h.get('from').value='1980'; h.get('from').fire('change');
 assert.equal(h.get('dataset-title').textContent,'PRIVATE_TITLE');
 h.events.pagehide.forEach(handler=>handler({persisted:true}));
 checkHidden();
 h.events.pageshow.forEach(handler=>handler({persisted:true}));
 h.get('original').fire('click');
 assert.deepEqual(new Uint8Array(await h.downloads[0].arrayBuffer()),new Uint8Array(await file.arrayBuffer()));
});

test('2026 inventory labels stay out of previews when release is denied, offline or ambiguous',async()=>{
 for(const reply of [false,'true',null,'offline']){
  const calls=[];
  const h=await harness(fixture(),{fetch:async(url,init)=>{
   if(url==='seed.json')return {ok:true,json:async()=>fixture()};
   if(url==='historical.json')return {ok:false};
   calls.push({url,init}); if(reply==='offline')throw Error('Offline');
   return {ok:true,json:async()=>({released:reply})};
  }});
  const previous=fixture('previous');previous.title='Earlier work';
  await previewFile(h,previous);h.get('apply').fire('click');
  const sealed=fixture('2026_PLACEHOLDER',2026);sealed.title='SEALED_LABEL';
  await previewFile(h,sealed);
  assert.equal(h.get('preview').open,false);
  assert.equal(h.get('dataset-title').textContent,'Earlier work');
  for(const [id,node] of h.nodes)assert.doesNotMatch(node.textContent,/SEALED_LABEL|2026_PLACEHOLDER/,id);
  assert.match(h.get('status').textContent,/1 July 2027/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/api/paper-release');
  assert.equal(calls[0].init.credentials,'omit');assert.equal(calls[0].init.body,undefined);
 }
});

test('release approval enables preview only and cannot revive a cancelled or shared import',async()=>{
 let approve;
 const h=await harness(fixture(),{fetch:async url=>url==='seed.json'
  ? {ok:true,json:async()=>fixture()}
  : url==='historical.json'?{ok:false}:new Promise(resolve=>{approve=()=>resolve({ok:true,json:async()=>({released:true})});})});
 const sealed=fixture('synthetic-policy-placeholder',2026);
 const first=previewFile(h,sealed);await new Promise(setImmediate);
 h.context.history.pushState({},'', '?share=0&share=1');
 h.context.history.replaceState({},'', '?panel=paper');
 approve();await first;assert.equal(h.get('preview').open,false);
 const next=previewFile(h,sealed);await new Promise(setImmediate);approve();await next;
 assert.equal(h.get('preview').open,true);assert.equal(h.get('packet-results').hidden,true);
 assert.equal(h.get('dataset-title').textContent,'Synthetic private locator dataset');
});

test('a heatmap cell prepares only matching exact references and leaves aggregate cells unselectable for practice',async()=>{
 const base=fixture('earlier',2020);
 const later=fixture('later',2021).papers[0];
 later.questions[1].unit='Thermal Physics';
 base.papers.push(later);
 const agg=fixture('summarised',2010).papers[0];
 agg.questions=[];agg.unitCounts={Mechanics:2};agg.source.basis='aggregate';base.papers.push(agg);
 const h=await harness(base);
 const cell=(year)=>h.get('heatmap').querySelectorAll('button').find(b=>b.getAttribute('aria-label')?.startsWith('Mechanics, '+year+':'));
 cell(2010).fire('click');assert.equal(h.get('inspector').querySelectorAll('button').length,0);
 cell(2021).fire('click');const action=h.get('inspector').querySelectorAll('button')[0];assert.ok(action);
 action.fire('click');h.get('packet-json').fire('click');
 const packet=JSON.parse(await h.downloads[0].text());
 assert.deepEqual(packet.questions.map(q=>[q.paperId,q.number]),[['later',1]]);
 assert.equal(h.get('packet-title').focused,true);
 h.context.history.replaceState({},'', '?share=1');
 action.fire('click');assert.equal(h.get('packet-results').hidden,true);
 assert.equal(h.get('inspector').querySelectorAll('button').length,0);
});

test('unit history selects the exact resit and preserves wider analysis filters and original bytes',async()=>{
 const seed=fixture('same-year-main',2020),resit=fixture('same-year-resit',2020).papers[0];
 resit.questions[0].unit='Thermal Physics';
 seed.papers.push(resit);
 const before=JSON.stringify(seed),h=await harness(seed);
 h.get('history-unit').value='Mechanics';h.get('history-unit').fire('change');
 assert.match(h.get('history-groups').textContent,/Present in 2/);
 assert.match(h.get('history-groups').textContent,/Original paper PDF p1/);
 const action=h.get('history-groups').querySelectorAll('button').find(b=>b.getAttribute('aria-label').includes('same-year-resit'));
 assert.ok(action);
 action.fire('click');
 assert.equal(h.get('packet-sitting').value,'same-year-resit');assert.equal(h.get('from').value,'1980');
 assert.equal(h.get('packet-title').focused,true);
 h.get('packet-json').fire('click');
 const packet=JSON.parse(await h.downloads[0].text());
 assert.deepEqual(packet.questions.map(q=>[q.paperId,q.number]),[['same-year-resit',2]]);
 h.get('packet-sitting').value='same-year-main';
 h.get('packet-json').listeners.click[0]();
 assert.equal(h.downloads.length,1);
 h.get('from').value='2021';
 action.fire('click');
 assert.equal(h.get('packet-results').hidden,true);
 assert.equal(JSON.stringify(seed),before);
});

test('sitting pair keeps same-year resits distinct, compares registered counts and opens only numbered questions',async()=>{
 const seed=fixture('exact-main',2020);
 const summary=fixture('annual-resit',2020).papers[0];
 summary.questions=[];summary.unitCounts={Mechanics:1,'Thermal Physics':1};summary.source.basis='aggregate';
 const different=fixture('other-format',2020).papers[0];different.syllabus='Older format';
 seed.papers.push(summary,different);
 const h=await harness(seed);
 h.get('pair-reference').value=seed.papers[0].id;h.get('pair-reference').fire('change');
 assert.deepEqual(h.get('pair-comparison').options.map(item=>item.value),['annual-resit']);
 assert.match(h.get('pair-table').textContent,/Lower/);assert.match(h.get('pair-table').textContent,/-50\.00 pp/);
 assert.match(h.get('pair-sources').textContent,/aggregate counts/);assert.match(h.get('pair-sources').textContent,/numbered references/);
 const buttons=h.get('pair-table').querySelectorAll('button');
 assert.equal(buttons.length,1);assert.match(buttons[0].getAttribute('aria-label'),/Practise Mechanics from.*exact-main/);
 buttons[0].fire('click');h.get('packet-json').fire('click');
 const exported=JSON.parse(await h.downloads[0].text());
 assert.deepEqual(exported.questions.map(q=>[q.paperId,q.number]),[['exact-main',1],['exact-main',2]]);
 h.get('packet-clear').fire('click');
 h.get('packet-review').value='reviewed';buttons[0].fire('click');assert.equal(h.get('packet-results').hidden,true);
 h.get('packet-review').fire('change');assert.equal(h.get('pair-table').querySelectorAll('button').length,0);
 h.get('pair-reference').value=different.id;h.get('pair-reference').fire('change');
 assert.equal(h.get('pair-scroll').hidden,true);assert.equal(h.get('pair-table').textContent,'');
 buttons[0].fire('click');assert.equal(h.get('packet-results').hidden,true);
});

test('small confirmed changes stay visible for different declared paper lengths',async()=>{
 const seed=fixture('first',2020),later=fixture('second',2021).papers[0];seed.papers.push(later);
 for(const [index,paper] of seed.papers.entries()){
  paper.source.basis='aggregate';paper.expectedQuestions=200-index;paper.questions=[];
  paper.unitCounts={Mechanics:1,'Thermal Physics':paper.expectedQuestions-1};
 }
 const h=await harness(seed);
 assert.match(h.get('pair-table').textContent,/\+0\.003 pp/);
 assert.match(h.get('pair-table').textContent,/-0\.003 pp/);
});

test('shared pair comparisons use bundled sources and reject detached private practice actions',async()=>{
 const publicSeed=fixture('bundled-a');publicSeed.papers.push(fixture('bundled-b',2021).papers[0]);
 const h=await harness(publicSeed);
 const draft=fixture('PRIVATE_A');draft.papers.push(fixture('PRIVATE_B',2021).papers[0]);
 await previewFile(h,draft);h.get('apply').fire('click');
 assert.match(h.get('pair-table').textContent,/PRIVATE_/);
 const button=h.get('pair-table').querySelectorAll('button')[0];
 h.context.history.pushState({},'', '?share=0&share=1');
 for(const [id,node] of h.nodes)assert.doesNotMatch(node.textContent,/PRIVATE_/,id);
 assert.match(h.get('pair-table').textContent,/bundled-/);assert.equal(h.get('pair-table').querySelectorAll('button').length,0);
 button.fire('click');assert.equal(h.get('packet-results').hidden,true);
 h.context.history.replaceState({},'', '?share=0');
 assert.match(h.get('pair-table').textContent,/PRIVATE_/);
 button.fire('click');assert.equal(h.get('packet-results').hidden,true);
});

test('unit history removes private source labels and disables stale practice actions in Share-safe',async()=>{
 const h=await harness();
 const imported=fixture('PRIVATE_SITTING',2021);
 imported.papers[0].syllabus='PRIVATE_VARIANT';
 imported.papers[0].questions[0].unit='PRIVATE_UNIT';imported.papers[0].unitRegister.push('PRIVATE_UNIT');
 await previewFile(h,imported);h.get('apply').fire('click');
 h.get('history-unit').value='PRIVATE_UNIT';h.get('history-unit').fire('change');
 const action=h.get('history-groups').querySelectorAll('button')[0];
 assert.ok(action);
 h.context.history.pushState({},'', '?share=0&share=1');
 for(const [id,node] of h.nodes)assert.doesNotMatch(node.textContent,/PRIVATE_(?:VARIANT|UNIT|SITTING)/,id);
 assert.equal(h.get('history-groups').querySelectorAll('button').length,0);
 action.fire('click');assert.equal(h.get('packet-results').hidden,true);
 h.context.history.replaceState({},'', '?panel=paper');
 action.fire('click');assert.equal(h.get('packet-results').hidden,true);
 assert.match(h.get('history-groups').textContent,/PRIVATE_VARIANT/);
});

test('historical scan inventory distinguishes medium, coverage, and original practice locators',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 const archive=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8'));
 assert.equal(archive.papers.length,40);
 for(const subject of ['physics','chemistry']){
   h.get('subject').value=subject;h.get('subject').fire('change');
   for(const medium of ['English','Sinhala']){
     h.get('medium').value=medium;h.get('medium').fire('change');h.get('historical-range').fire('click');
     assert.match(h.get('historical-summary').textContent,/10 of 20/);
     assert.equal(h.get('historical-list').children.length,10);
     const sitting=h.get('historical-list').children[0];
     assert.match(sitting.textContent,medium==='English'?/1990/:/1980/);
     sitting.querySelectorAll('button')[0].fire('click');
     assert.equal(h.get('packet-results').hidden,false);
     assert.match(h.get('packet-output').textContent,/Original Q/i);
   }
 }
});

test('historical question positions show traceable pages, distinguish gaps and preserve an unknown endpoint',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 const model=h.context.PaperObservatory;
 const positions=model.questionPositions({expectedQuestions:null,questions:[{number:5},{number:2}]});
 assert.deepEqual(JSON.parse(JSON.stringify(positions.missing)),[[1,1],[3,4]]);
 assert.deepEqual(Array.from(positions.ordered,q=>q.number),[2,5]);
 assert.equal(positions.openEnded,true);
 assert.deepEqual(JSON.parse(JSON.stringify(model.questionPositions({expectedQuestions:6,questions:[{number:3}]}).missing)),[[1,2],[4,6]]);

 h.get('subject').value='physics';h.get('subject').fire('change');
 h.get('historical-range').fire('click');
 const archive=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8'));
 for(const index of [0,8,9]){
   const paper=archive.papers.find(p=>p.subject==='physics'&&p.medium==='English'&&p.examYear===1990+index);
   const details=h.get('historical-list').children[index].querySelectorAll('details')[0];
   details.open=true;details.fire('toggle');
   assert.equal(details.querySelectorAll('li').length,paper.questions.length);
   assert.ok(details.textContent.includes(paper.questions[0].locator));
   assert.match(details.textContent,index===0?/No recorded question reference/:/Every declared question number/);
   details.open=false;details.fire('toggle');assert.equal(details.querySelectorAll('li').length,0);
 }
});

test('historical unit finder keeps the printed numbers and locators, and restores the full sitting',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.get('historical-range').fire('click');
 const paper=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8')).papers.find(p=>p.subject==='physics'&&p.medium==='English'&&p.examYear===1999);
 const details=h.get('historical-list').children[9].querySelectorAll('details')[0];
 details.open=true;details.fire('toggle');
 const select=details.querySelectorAll('select')[0];
 assert.equal(select.children.length,new Set(paper.questions.map(q=>q.unit)).size+1);
 for(const unit of [paper.questions[0].unit,'']){
   select.value=unit;select.fire('change');
   const expected=paper.questions.filter(q=>!unit||q.unit===unit).sort((a,b)=>a.number-b.number);
   const rows=details.querySelectorAll('li');
   assert.equal(rows.length,expected.length);
   expected.forEach((q,i)=>{assert.equal(rows[i].children[0].textContent,'Q'+q.number+' · '+q.topic);assert.equal(rows[i].children[2].textContent,q.locator);});
 }
});

test('explicit historical sheets contain only checked questions and expire when the selection changes',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.get('historical-range').fire('click');
 const unit=h.get('cross-unit');unit.value='Oscillations and Waves';unit.fire('change');
 const group=h.get('cross-results').children.find(node=>node.querySelectorAll('input').length>=3);
 assert.ok(group);
 const [one,two,three]=group.querySelectorAll('input');
 const prepare=group.querySelectorAll('button').find(b=>b.textContent==='Prepare selected questions');
 assert.equal(prepare.disabled,true);
 for(const box of [one,three]){box.checked=true;box.fire('change');}
 prepare.click();
 assert.equal(h.get('worksheet-results').hidden,false);
 const paper=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8')).papers.find(p=>p.id===group.dataset.paperId);
 const worksheet=h.get('worksheet-output').textContent;
 for(const box of [one,three])assert.ok(worksheet.includes(paper.questions.find(q=>q.number===Number(box.value)).locator));
 assert.ok(!worksheet.includes(paper.questions.find(q=>q.number===Number(two.value)).locator));
 one.checked=false;one.fire('change');
 assert.equal(h.get('worksheet-results').hidden,true);
 prepare.click();
 assert.equal(h.get('worksheet-results').hidden,false);
 unit.value='';unit.fire('change');prepare.click();
 assert.equal(h.get('worksheet-results').hidden,true);
 assert.equal(h.downloads.length,0);
});

test('reserve practice uses disjoint explicit choices and invalidates both the prepared sheet and detached controls',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.get('historical-range').fire('click');
 const unit=h.get('cross-unit');unit.value='Oscillations and Waves';unit.fire('change');
 const card=h.get('cross-results').children.find(node=>node.querySelectorAll('input').length>=4);
 const initial=card.querySelectorAll('input');
 const panel=card.querySelectorAll('details')[0];panel.open=true;panel.fire('toggle');
 const held=panel.querySelectorAll('input');
 assert.equal(held.length,initial.length);
 const hold=panel.querySelectorAll('button')[0];
 const attempt=card.querySelectorAll('button').find(b=>b.textContent==='Prepare selected questions');
 assert.ok(hold.disabled);
 const choose=box=>{box.checked=true;box.fire('change');};
 choose(held[1]);assert.ok(initial[1].disabled&&hold.disabled);
 choose(initial[0]);assert.ok(held[0].disabled);
 choose(initial[2]);choose(held[3]);
 assert.equal(hold.disabled,false);
 hold.click();
 const reserveMD=h.get('worksheet-output').textContent;
 assert.match(reserveMD,/^# Reserve practice/);
 const dataset=JSON.parse(fs.readFileSync(path.join(folder,'historical.json'),'utf8'));
 const paper=dataset.papers.find(p=>p.id===card.dataset.paperId);
 const locator=box=>paper.questions.find(q=>q.number===Number(box.value)).locator;
 for(const i of [1,3])assert.ok(reserveMD.includes(locator(held[i])));
 for(const i of [0,2])assert.ok(!reserveMD.includes(locator(initial[i])));
 attempt.click();
 const primaryMD=h.get('worksheet-output').textContent;
 assert.ok(!primaryMD.includes('Reserve practice'));
 for(const i of [0,2])assert.ok(primaryMD.includes(locator(initial[i])));
 for(const i of [1,3])assert.ok(!primaryMD.includes(locator(held[i])));
 hold.click();initial[0].checked=false;initial[0].fire('change');assert.ok(h.get('worksheet-results').hidden);
 assert.equal(held[0].disabled,false);
 unit.value='';unit.fire('change');hold.click();assert.ok(h.get('worksheet-results').hidden);
 assert.equal(h.downloads.length,0);
});

test('two-round downloads require both current selections and stay closed while an import is being read or reviewed',async()=>{
 const h=await harness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.get('historical-range').fire('click');
 const unit=h.get('cross-unit');unit.value='Oscillations and Waves';unit.fire('change');
 const card=h.get('cross-results').children.find(node=>node.querySelectorAll('input').length>=2);
 const first=card.querySelectorAll('input')[0];
 const panel=card.querySelectorAll('details')[0];panel.open=true;panel.fire('toggle');
 const later=panel.querySelectorAll('input')[1];
 const exportPlan=panel.querySelectorAll('button').find(n=>n.className.includes('cross-plan-markdown'));
 const exportMarks=panel.querySelectorAll('button').find(n=>n.className.includes('cross-marking-markdown'));
 exportPlan.click();exportMarks.click();first.checked=true;first.fire('change');exportPlan.click();exportMarks.click();
 assert.ok(exportPlan.disabled&&exportMarks.disabled);assert.equal(h.downloads.length,0);
 later.checked=true;later.fire('change');exportPlan.click();
 assert.equal(h.downloads.length,1);
 assert.deepEqual(Array.from((await h.downloads[0].text()).matchAll(/Original Q(\d+)/g),m=>m[1]),[first.value,later.value]);
 exportMarks.click();
 assert.equal(h.downloads.length,2);
 assert.deepEqual(Array.from((await h.downloads[1].text()).matchAll(/Original Q(\d+)/g),m=>m[1]),[first.value,later.value]);
 assert.ok(h.get('worksheet-results').hidden);
 let finish;
 h.get('import').files=[{size:100,text:()=>new Promise(resolve=>{finish=resolve;})}];
 const reading=h.get('import').fire('change');
 exportPlan.click();exportMarks.click();assert.equal(h.downloads.length,2);
 finish(JSON.stringify(fixture('replacement',2021)));await Promise.all(reading);
 assert.ok(h.get('preview').open);exportPlan.click();exportMarks.click();assert.equal(h.downloads.length,2);
 h.get('apply').fire('click');exportPlan.click();exportMarks.click();assert.equal(h.downloads.length,2);
});

test('the position inspector preserves a repeated selection and invalidates downloads on a different number',async()=>{
 const h=await harness();
 const grid=h.get('position-grid');
 const [one,two]=grid.children;
 const action=h.get('position-inspector').querySelectorAll('button')[0];
 assert.equal(one.tabIndex,0);
 assert.equal(two.tabIndex,-1);
 assert.doesNotMatch(h.get('position-inspector').textContent,/Synthetic label|answer-like rationale/);
 action.click();
 assert.equal(h.get('worksheet-results').hidden,false);
 assert.equal(h.get('worksheet-phase').value,'attempt');
 one.click();
 h.get('worksheet-html').click();
 assert.equal(h.downloads.length,1);
 const sheet=await h.downloads[0].text();
 assert.match(sheet,/Original PDF page1 Q1/);
 assert.doesNotMatch(sheet,/Original PDF page1 Q2|Synthetic label|answer-like rationale/);
 h.context.getComputedStyle=()=>({gridTemplateColumns:'42px 42px'});
 let prevented=false;
 grid.fire('keydown',{target:one,key:'End',preventDefault(){prevented=true;}});
 assert.ok(prevented&&two.focused);
 assert.equal(two.getAttribute('aria-pressed'),'true');
 assert.equal(one.tabIndex,-1);
 assert.equal(h.get('worksheet-results').hidden,true);
 action.click();
 h.get('worksheet-html').click();
 assert.equal(h.downloads.length,1);
 h.get('position-inspector').querySelectorAll('button')[0].click();
 assert.match(h.get('worksheet-output').textContent,/Original PDF page1 Q2/);
 assert.doesNotMatch(h.get('worksheet-output').textContent,/Original PDF page1 Q1/);
});

test('an unresolved heatmap cell selects its original question and cannot create a practice sheet',async()=>{
 const data=fixture();
 const paper=data.papers[0];
 paper.expectedQuestions=3;
 paper.questions[1].unit='Unresolved classification';
 paper.unitRegister.push(paper.questions[1].unit);
 const h=await harness(data);
 const cell=h.get('heatmap').querySelectorAll('button').find(b=>b.getAttribute('aria-label').startsWith('Unresolved classification, 2020:'));
 cell.click();
 h.get('inspector').querySelectorAll('a')[0].fire('click');
 const grid=h.get('position-grid');
 assert.deepEqual(grid.children.map(n=>n.dataset.state),['other','held','missing']);
 assert.equal(grid.children[1].getAttribute('aria-pressed'),'true');
 const inspect=h.get('position-inspector');
 assert.match(inspect.textContent,/Original PDF page1 Q2/);
 assert.equal(inspect.querySelectorAll('button').length,0);
 grid.children[2].click();
 assert.match(inspect.textContent,/Missing reference/);
 assert.equal(inspect.querySelectorAll('button').length,0);
});

test('scope changes cannot reactivate a stale map worksheet or a detached private source link',async()=>{
 const h=await harness();
 h.get('import').files=[new Blob([JSON.stringify(fixture('sensitive-resit',2021))])];
 await Promise.all(h.get('import').fire('change'));
 h.get('apply').click();
 assert.match(h.get('position-paper').textContent,/sensitive-resit/);
 const action=h.get('position-inspector').querySelectorAll('button')[0];
 h.get('heatmap').querySelectorAll('button').find(b=>b.getAttribute('aria-label').startsWith('Mechanics, 2021:')).click();
 const link=h.get('inspector').querySelectorAll('a')[0];
 action.click();
 assert.equal(h.get('worksheet-results').hidden,false);
 h.context.history.replaceState({},'', '?share=1');
 let blocked=false;
 link.fire('click',{preventDefault(){blocked=true;}});
 assert.ok(blocked);
 assert.doesNotMatch(h.get('position-paper').textContent,/sensitive-resit/);
 assert.equal(h.get('position-inspector').querySelectorAll('button').length,0);
 assert.equal(h.get('worksheet-output').textContent,'');
 h.context.history.replaceState({},'', '?share=0');
 action.click();
 h.get('worksheet-markdown').click();
 assert.equal(h.downloads.length,0);
});

test('a review change refreshes the map without allowing excluded or aggregate practice',async()=>{
 const data=fixture();
 const aggregate=fixture('counts',2010).papers[0];
 aggregate.questions=[];
 aggregate.unitCounts={Mechanics:2};
 aggregate.source.basis='aggregate';
 data.papers.push(aggregate);
 const h=await harness(data);
 const action=h.get('position-inspector').querySelectorAll('button')[0];
 const review=h.get('packet-review');
 review.value='reviewed';review.fire('change');
 assert.equal(h.get('position-inspector').querySelectorAll('button').length,0);
 review.value='any';review.fire('change');
 assert.equal(h.get('position-inspector').querySelectorAll('button').length,1);
 const picker=h.get('position-paper');
 picker.value='counts';picker.fire('change');
 assert.equal(h.get('position-grid').children.length,0);
 assert.match(h.get('position-summary').textContent,/counts only/);
 action.click();
 assert.equal(h.get('worksheet-results').hidden,true);
});

// Stage 27 uses a deterministic virtual clock. A simulated sleep can advance wall time
// without advancing performance.now or delivering any interval callbacks.
async function timedHarness(seed=fixture(),settings={}) {
 const h=await harness(seed,settings);
 let wall=Date.UTC(2026,11,12,8),steady=1000,key=0;
 const intervals=new Map();
 h.context.Date=class extends Date {static now(){return wall;}};
 h.context.performance={now:()=>steady};
 h.context.setInterval=fn=>{intervals.set(++key,fn);return key;};
 h.context.clearInterval=id=>intervals.delete(id);
 h.advance=(wallMs,steadyMs=wallMs)=>{wall+=wallMs;steady+=steadyMs;};
 h.tick=()=>{for(const fn of [...intervals.values()])fn();};
 h.intervals=intervals;
 h.edit=(id,value)=>{
  const control=h.get(id);
  control.value=String(value);
  control.fire('input');
  control.fire('change');
 };
 h.selection=()=>Array.from(h.get('timed-selection').textContent.matchAll(/\bQ(\d+)\b/g),m=>Number(m[1]));
 h.marks=()=>h.get('timed-rows').querySelectorAll('select');
 h.mark=(number,value)=>{
  const field=h.marks().find(node=>Number(node.dataset.number)===number);
  assert.ok(field,'Missing marking control for original Q'+number);
  field.value=value;
  field.fire('change');
 };
 h.start=()=>{
  assert.equal(h.get('timed-start').disabled,false,h.get('timed-selection').textContent);
  h.get('timed-start').click();
  assert.equal(h.get('timed-session').open,true);
  assert.equal(h.get('timed-results').hidden,true);
  assert.equal(intervals.size,1);
 };
 return h;
}

function timedSample(){
 const data=fixture();
 const p=data.papers[0];
 p.expectedQuestions=10;
 p.unitRegister.push('Unclassified / boundary review');
 p.questions=[10,8,7,6,5,4,2,1].map(number=>({
  ...p.questions[0],number,locator:'Exact test locator '+number,
  unit:number===4?p.unitRegister[2]:number===7?'Thermal Physics':'Mechanics',
  review:number===5?'inherited':'provisional'
 }));
 return data;
}

function timedTotals(text,counts){
 for(const [label,count] of Object.entries(counts)){
  assert.match(text,new RegExp('\\b'+count+' '+label+'\\b','i'),text);
 }
 assert.doesNotMatch(text,/\d\s*%/);
}

test('timed ranges skip missing, held and out-of-unit positions, page exactly and respect review changes',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('position-unit','Mechanics');
 h.edit('timed-from',2);h.edit('timed-to',8);h.edit('timed-count',2);
 assert.deepEqual(h.selection(),[2,5]);
 assert.equal(h.get('timed-prev-set').disabled,true);
 h.get('timed-next-set').click();
 assert.deepEqual(h.selection(),[6,8]);
 assert.equal(h.get('timed-next-set').disabled,true);
 h.get('timed-sheet').click();
 assert.equal(h.downloads.length,1);
 const sheet=await h.downloads[0].text();
 assert.match(sheet,/Exact test locator 6/);
 assert.match(sheet,/Exact test locator 8/);
 assert.doesNotMatch(sheet,/Exact test locator [12457]|Synthetic label|answer-like rationale/);
 h.get('timed-prev-set').click();
 assert.deepEqual(h.selection(),[2,5]);
 h.edit('packet-review','inherited');
 assert.deepEqual(h.selection(),[5]);
 h.edit('packet-review','reviewed');
 assert.equal(h.get('timed-start').disabled,true);
 h.get('timed-start').click();h.get('timed-sheet').click();
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.downloads.length,1);
});

test('directly changed or invalid controls cannot reuse an earlier timed set',async()=>{
 for(const [control,value] of [['timed-from','11'],['timed-count','21'],['timed-minutes','4'],['timed-to','']]){
  const h=await timedHarness(timedSample());
  assert.equal(h.get('timed-start').disabled,false);
  h.get(control).value=value;
  h.get('timed-start').click();
  h.get('timed-sheet').click();
  assert.equal(h.get('timed-session').open,false,control);
  assert.equal(h.downloads.length,0,control);
  assert.equal(h.intervals.size,0);
 }
});

test('timed review distinguishes unrecorded, blank, unmarked and guessed-correct responses without inferring a score',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('timed-count',4);
 assert.deepEqual(h.selection(),[1,2,5,6]);
 h.start();
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
 assert.doesNotMatch(h.get('timed-question').textContent,/Synthetic label|answer-like rationale/);
 h.get('timed-guessed').click();
 h.get('timed-answered').click();
 h.get('timed-blank').click();
 h.get('timed-finish').click();
 assert.equal(h.intervals.size,0);
 assert.equal(h.get('timed-results').hidden,false);
 assert.deepEqual(h.marks().map(n=>[Number(n.dataset.number),n.value]),[[1,'unmarked'],[2,'unmarked']]);
 const counts={correct:0,missed:0,guessed:1,blank:1,unmarked:2,unrecorded:1};
 timedTotals(h.get('timed-summary').textContent,counts);
 h.mark(1,'correct');h.mark(2,'missed');
 timedTotals(h.get('timed-summary').textContent,{...counts,correct:1,missed:1,unmarked:0});
 h.mark(2,'unmarked');
 const revised={...counts,correct:1,unmarked:1};
 timedTotals(h.get('timed-summary').textContent,revised);
 h.get('timed-report').click();
 const report=await h.downloads[0].text();
 timedTotals(report,revised);
 assert.doesNotMatch(report,/Synthetic label|answer-like rationale/);
 for(const number of [1,2,5,6])assert.ok(report.includes('Exact test locator '+number));
});

test('a suspended clock or a wall-clock rollback cannot grant time after the deadline',async()=>{
 for(const [wall,steady] of [[300001,0],[-30000,300001]]){
  const h=await timedHarness();
  h.edit('timed-minutes',5);
  h.start();
  h.get('timed-guessed').click();
  h.advance(wall,steady);
  h.tick();
  assert.equal(h.get('timed-results').hidden,false);
  assert.equal(h.intervals.size,0);
  assert.deepEqual(h.marks().map(n=>Number(n.dataset.number)),[1]);
  timedTotals(h.get('timed-summary').textContent,{guessed:1,unmarked:1,unrecorded:1,correct:0,missed:0});
 }
});

test('a late click cannot record an answer before a delayed timer callback runs',async()=>{
 const h=await timedHarness();
 h.edit('timed-minutes',5);
 h.start();
 h.advance(300001,0);
 h.get('timed-answered').click();
 h.tick();
 assert.equal(h.get('timed-results').hidden,false);
 assert.equal(h.marks().length,0);
 timedTotals(h.get('timed-summary').textContent,{unrecorded:2,unmarked:0,blank:0});
});

test('private review Markdown contains literal paper and locator lines without topic or rationale leakage',async()=>{
 const data=fixture('private-id\r\n# FORGED_ID');
 data.papers[0].questions[0].locator='Original locator\u2028[FORGED_LINK](url)\r<script>FORGED_SCRIPT</script>\nQ1';
 const before=JSON.stringify(data);
 const h=await timedHarness(data);
 h.start();
 assert.match(h.get('timed-question').textContent,/FORGED_LINK/);
 h.get('timed-answered').click();h.get('timed-blank').click();
 assert.equal(h.get('timed-results').hidden,false);
 h.get('timed-report').click();
 assert.equal(h.downloads.length,1);
 const report=await h.downloads[0].text();
 for(const line of ['# FORGED_ID','[FORGED_LINK](url)','<script>FORGED_SCRIPT</script>']){
  assert.ok(report.includes('\n    '+line),line);
 }
 for(const line of report.split('\n').filter(s=>s.includes('FORGED_')))assert.ok(line.startsWith('    '));
 assert.doesNotMatch(report,/Synthetic label|answer-like rationale/);
 assert.equal(JSON.stringify(data),before);
});

test('pagehide and Share-safe clear private timed results and invalidate stale reports and mark handlers',async()=>{
 for(const mode of ['pagehide','share','url']){
  const h=await timedHarness();
  const data=fixture('PRIVATE_TIMED_ID',2021);
  data.papers[0].questions[0].locator='PRIVATE_TIMED_LOCATOR';
  await previewFile(h,data);h.get('apply').click();
  h.start();
  assert.match(h.get('timed-question').textContent,/PRIVATE_TIMED_LOCATOR/);
  h.get('timed-guessed').click();h.get('timed-finish').click();
  h.mark(1,'correct');
  const oldMark=h.marks()[0];
  const report=h.get('timed-report').listeners.click[0];
  if(mode==='pagehide')h.events.pagehide.forEach(fn=>fn({persisted:true}));
  if(mode==='share')h.get('timed-share').click();
  if(mode==='url')h.context.history.pushState({},'', '?share=0&share=1');
  oldMark.value='missed';oldMark.fire('change');report();
  assert.equal(h.get('timed-session').open,false,mode);
  assert.equal(h.get('timed-builder').hidden,true,mode);
  assert.equal(h.marks().length,0);
  assert.equal(h.downloads.length,0);
  for(const [id,node] of h.nodes)assert.doesNotMatch(node.textContent,/PRIVATE_TIMED_/,id);
  if(mode==='pagehide')h.events.pageshow.forEach(fn=>fn({persisted:true}));
  else h.context.history.replaceState({},'', '?share=0');
  report();
  assert.equal(h.downloads.length,0);
  assert.equal(h.get('timed-session').open,false);
 }
});

test('a callback captured before Share-safe cannot reopen or finish a cleared running set',async()=>{
 const h=await timedHarness();
 h.start();
 const oldTick=[...h.intervals.values()][0];
 h.get('timed-share').click();
 assert.equal(h.intervals.size,0);
 h.advance(900000);oldTick();
 h.get('timed-report').click();
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.get('timed-question').textContent,'');
 assert.equal(h.get('timed-summary').textContent,'');
 assert.equal(h.downloads.length,0);
});

test('band breakdown, unit matrix and range actions reflect only real positions, with stale actions rejected',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('position-unit','Mechanics');
 const cards=h.get('position-bands').children;
 assert.deepEqual(cards.map(c=>c.dataset.band),['early','middle','late']);
 const meters=cards.map(c=>c.querySelectorAll('progress')[0]);
 assert.deepEqual(meters.map(m=>[m.value,m.max]),[[2,4],[2,3],[2,3]]);
 assert.match(cards[0].textContent,/2 assigned.*1 held.*1 missing/);
 const rows=h.get('band-matrix').querySelectorAll('tr').slice(1);
 assert.deepEqual(rows.map(r=>[r.children[0].textContent,...r.querySelectorAll('td').map(td=>td.textContent)]),[
  ['Mechanics','2','2','2','6'],['Thermal Physics','\u2014','1','\u2014','1']
 ]);
 const late=cards[2].querySelectorAll('button')[0];
 late.click();
 assert.deepEqual(h.selection(),[8,10]);
 assert.equal(h.get('timed-from').value,'8');
 assert.equal(h.get('timed-to').value,'10');
 h.edit('position-unit','Thermal Physics');
 late.click();
 assert.deepEqual(h.selection(),[7]);
 assert.equal(h.get('timed-from').value,'1');
 h.context.history.pushState({},'', '?share=1');
 assert.equal(h.get('position-bands').querySelectorAll('button').length,0);
 assert.equal(h.get('timed-builder').hidden,true);
 assert.equal(h.selection().length,0);
});

test('unknown-length papers retain only recorded positions for a custom set, aggregate sittings offer no timed action',async()=>{
 const data=timedSample();
 data.papers[0].expectedQuestions=null;
 const aggregate=fixture('counts-only',2010).papers[0];
 aggregate.source.basis='aggregate';
 aggregate.questions=[];
 aggregate.unitCounts={Mechanics:2};
 data.papers.push(aggregate);
 const h=await timedHarness(data);
 assert.equal(h.get('position-bands').children.length,0);
 assert.match(h.get('band-note').textContent,/length unknown/i);
 h.edit('timed-from',7);h.edit('timed-to',10);
 assert.deepEqual(h.selection(),[7,8,10]);
 h.edit('position-paper','counts-only');
 assert.equal(h.get('timed-builder').hidden,true);
 assert.equal(h.get('position-bands').children.length,0);
 assert.equal(h.selection().length,0);
 h.get('timed-start').click();h.get('timed-sheet').click();
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.downloads.length,0);
});

test('the foreground clock and focus catch-up end the session exactly at the limit without counting untouched questions',async()=>{
 const h=await timedHarness();
 h.edit('timed-minutes',5);h.start();
 assert.equal(h.get('timed-clock').textContent,'05:00');
 h.advance(1000);h.tick();
 assert.equal(h.get('timed-clock').textContent,'04:59');
 h.advance(298999,0);
 h.events.focus.forEach(fn=>fn());
 assert.equal(h.get('timed-clock').textContent,'00:01');
 assert.equal(h.get('timed-results').hidden,true);
 h.advance(1,0);
 h.events.focus.forEach(fn=>fn());
 assert.equal(h.get('timed-results').hidden,false);
 assert.match(h.get('timed-outcome').textContent,/Time expired.*05:00/);
 assert.equal(h.intervals.size,0);
 assert.equal(h.marks().length,0);
 timedTotals(h.get('timed-summary').textContent,{unrecorded:2,unmarked:0,correct:0,missed:0});
 h.get('timed-report').click();
 const md=await h.downloads[0].text();
 assert.match(md,/Time expired.*05:00/);
 assert.doesNotMatch(md,/### Q\d+ .*correct|### Q\d+ .*missed/);
});

test('undo preserves elapsed time, flags excessive time and correct guesses, and a rejected close retains the review',async()=>{
 const h=await timedHarness();
 h.edit('timed-minutes',5);h.start();
 h.advance(135000);h.get('timed-answered').click();
 h.advance(5000);h.get('timed-undo').click();
 assert.match(h.get('timed-question').textContent,/Original Q1\b/);
 h.advance(11500);h.get('timed-guessed').click();
 h.advance(6000);h.get('timed-answered').click();
 assert.equal(h.intervals.size,0);
 assert.match(h.get('timed-outcome').textContent,/02:37 elapsed/);
 h.mark(1,'correct');h.mark(2,'missed');
 assert.match(h.get('timed-summary').textContent,/correct guesses to recheck: Q1/i);
 assert.match(h.get('timed-summary').textContent,/150\.0 s: Q1\b/);
 assert.match(h.get('timed-repair').textContent,/Q2.*first recorded miss/);
 h.context.confirm=()=>false;
 h.get('timed-close').click();
 assert.equal(h.get('timed-session').open,true);
 h.get('timed-report').click();
 const md=await h.downloads[0].text();
 assert.match(md,/### Q1 .*Guessed.*151\.5 s.*correct/);
 assert.match(md,/### Q2 .*Answered.*6\.0 s.*missed/);
 h.context.confirm=()=>true;
 h.get('timed-close').click();
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.get('timed-rows').textContent,'');
 h.get('timed-report').click();
 assert.equal(h.downloads.length,1);
});

test('a historical archive arriving during a timed set is held until the student closes the review',async()=>{
 let deliver;
 const archive=new Promise(resolve=>{deliver=resolve;});
 const h=await timedHarness(fixture('INITIAL_PAPER'),{
  fetch:async file=>({ok:true,json:async()=>file==='historical.json'?archive:fixture('INITIAL_PAPER')})
 });
 h.start();
 h.get('timed-guessed').click();
 deliver(fixture('ARRIVED_LATE',1993));
 await new Promise(setImmediate);
 assert.doesNotMatch(h.get('position-paper').textContent,/ARRIVED_LATE/);
 assert.match(h.get('timed-paper').textContent,/INITIAL_PAPER/);
 assert.equal(h.get('timed-session').open,true);
 h.get('timed-finish').click();
 h.mark(1,'correct');h.get('timed-report').click();
 const report=await h.downloads[0].text();
 assert.match(report,/INITIAL_PAPER/);
 assert.doesNotMatch(report,/ARRIVED_LATE/);
 h.get('timed-close').click();
 assert.match(h.get('position-paper').textContent,/ARRIVED_LATE/);
 assert.equal(h.get('timed-session').open,false);
});

test('delayed import preview blocks timed practice and a confirmed replacement uses only the new source',async()=>{
 const h=await timedHarness(fixture('EARLIER_PAPER'));
 let resolveRead;
 const raw=new Promise(resolve=>{resolveRead=resolve;});
 const replacement=fixture('LATER_PAPER',2022);
 replacement.papers[0].questions[0].locator='LATER_PAPER_LOCATOR';
 h.get('import').files=[{size:800,text:()=>raw}];
 const read=h.get('import').fire('change');
 const denied=()=>{
  h.get('timed-start').click();h.get('timed-sheet').click();
  assert.equal(h.get('timed-session').open,false);
  assert.equal(h.intervals.size,0);assert.equal(h.downloads.length,0);
 };
 denied();
 resolveRead(JSON.stringify(replacement));await Promise.all(read);
 assert.equal(h.get('preview').open,true);
 denied();
 h.get('apply').click();
 h.start();
 assert.match(h.get('timed-paper').textContent,/LATER_PAPER/);
 assert.match(h.get('timed-question').textContent,/LATER_PAPER_LOCATOR/);
 h.get('timed-guessed').click();h.get('timed-finish').click();
 h.get('timed-report').click();
 const report=await h.downloads[0].text();
 assert.match(report,/LATER_PAPER_LOCATOR/);
 assert.doesNotMatch(report,/EARLIER_PAPER/);
});

test('a retry sheet uses distinct recorded misses, correct guesses and explicit blanks only',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('timed-count',6);
 h.start();
 const retry=h.get('timed-retry');
 assert.ok(retry.disabled);
 retry.click();
 assert.equal(h.downloads.length,0);
 h.get('timed-answered').fire('click',{detail:1});
 h.get('timed-answered').fire('click',{detail:2});
 assert.match(h.get('timed-question').textContent,/Exact test locator 2/);
 h.get('timed-guessed').click();
 h.get('timed-answered').click();
 h.get('timed-blank').click();
 h.get('timed-guessed').click();
 h.get('timed-finish').click();
 h.mark(1,'missed');h.mark(2,'correct');h.mark(7,'missed');
 assert.equal(retry.disabled,false);
 retry.click();
 assert.equal(h.downloads.length,1);
 const html=await h.downloads[0].text();
 assert.deepEqual([...html.matchAll(/Exact test locator (\d+)/g)].map(m=>Number(m[1])),[1,2,6,7]);
 assert.doesNotMatch(html,/Synthetic label|answer-like rationale/);
 h.mark(1,'correct');
 retry.click();
 assert.deepEqual([...(await h.downloads[1].text()).matchAll(/Exact test locator (\d+)/g)].map(m=>Number(m[1])),[2,6,7]);
 h.get('timed-share').click();
 assert.equal(h.get('timed-retry-note').textContent,'');
 assert.equal(h.get('timed-results').hidden,true);
 assert.equal(h.get('timed-session').open,false);
 retry.click();
 assert.equal(h.downloads.length,2);
});

test('unmarked, untouched and independently marked correct answers cannot fill a retry sheet',async()=>{
 const h=await timedHarness(timedSample());
 h.start();
 h.get('timed-answered').click();h.get('timed-answered').click();h.get('timed-finish').click();
 h.mark(1,'correct');
 h.get('timed-retry').click();
 assert.equal(h.downloads.length,0);
 h.mark(1,'missed');
 assert.equal(h.get('timed-retry').disabled,false);
 h.mark(1,'unmarked');
 assert.equal(h.get('timed-retry').disabled,true);
 h.get('timed-retry').click();
 assert.equal(h.downloads.length,0);
});

// Stage 28. A family is a student's diagnosis, never inferred from a mark or a time.
async function repairHarness(actions=['answered','guessed','blank'],seed=timedSample()){
 const h=await timedHarness(seed);
 h.panel=h.get('repair-analysis');
 h.tags=()=>h.panel.querySelectorAll('select').filter(n=>n.dataset.repairNumber);
 h.tag=(n,value)=>{
   const select=h.tags().find(x=>Number(x.dataset.repairNumber)===n);
   assert.ok(select);
   select.value=value;
   select.fire('change');
 };
 h.action=(name,key)=>h.panel.querySelectorAll('button').find(x=>x.dataset[name]===key);
 h.done=key=>h.action('repairDone',key);
 h.sheet=key=>h.action('repairSheet',key);
 h.report=async()=>{h.get('timed-report').click();return h.downloads.at(-1).text();};
 h.start();
 assert.equal(h.panel.textContent,'');
 for(const a of actions)h.get('timed-'+a).click();
 if(h.get('timed-results').hidden)h.get('timed-finish').click();
 return h;
}

test('review thirds follow original positions, separate missing responses and refresh after re-marking',async()=>{
 const h=await repairHarness();
 h.mark(1,'missed');h.mark(2,'correct');
 const bands=h.panel.children[1].children;
 assert.equal(bands.length,2);
 assert.match(bands[0].textContent,/Early · Q1–4 · 2 selected/);
 timedTotals(bands[0].textContent,{missed:1,correct:1,guessed:1,unrecorded:0});
 assert.match(bands[1].textContent,/Middle · Q5–7 · 3 selected/);
 timedTotals(bands[1].textContent,{missed:0,correct:0,blank:1,unrecorded:2});
 h.mark(1,'unmarked');
 timedTotals(h.panel.children[1].children[0].textContent,{missed:0,unmarked:1,correct:1,guessed:1});
 assert.match(await h.report(),/Middle · Q5–7 · 3 selected/);
});

test('recorded pace flags use strict greater-than and are independent of marking and guesses',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('timed-minutes',5);
 h.edit('timed-count',5);
 h.start();h.advance(60000);h.get('timed-guessed').click();
 h.advance(60001);h.get('timed-answered').click();h.get('timed-finish').click();
 h.mark(1,'correct');h.mark(2,'correct');
 timedTotals(h.get('repair-analysis').children[1].children[0].textContent,{correct:2,guessed:1,'over pace':1});
 assert.equal(h.get('repair-analysis').querySelectorAll('button').length,0);
});

test('a late-range-only set never looks like early-paper evidence',async()=>{
 const h=await timedHarness(timedSample());
 h.edit('timed-from',8);h.edit('timed-to',10);
 assert.deepEqual(h.selection(),[8,10]);
 h.start();h.get('timed-blank').click();h.get('timed-answered').click();
 const panel=h.get('repair-analysis');
 assert.match(panel.textContent,/Late · Q8–10 · 2 selected/);
 assert.doesNotMatch(panel.textContent,/Early ·|Middle ·/);
});

test('reviews never estimate thirds for a short paper or an unknown paper length',async()=>{
 for(const n of [2,null]){
   const data=fixture();data.papers[0].expectedQuestions=n;
   const h=await repairHarness(['guessed'],data);
   assert.match(h.panel.textContent,/thirds unavailable/);
   assert.doesNotMatch(await h.report(),/Early ·|Middle ·|Late ·/);
   h.tag(1,'G');assert.ok(h.sheet('G'));
 }
});

test('an untouched set has no tag, retest confirmation or manufactured paper outcome',async()=>{
 const h=await repairHarness([]);
 assert.equal(h.tags().length,0);
 assert.equal(h.panel.querySelectorAll('button').length,0);
 const text=await h.report();
 assert.doesNotMatch(text,/Repair confirmed|Self-reported error families/);
 timedTotals(text,{unrecorded:5,correct:0,missed:0,blank:0});
});

test('all eight family codes are opt-in and the family sheet only contains tagged references',async()=>{
 const h=await repairHarness();
 assert.deepEqual(h.tags().map(s=>s.dataset.repairNumber),['1','2','5']);
 assert.deepEqual(h.tags()[0].options.map(o=>o.value),['','K','C','R','M','P','T','A','G']);
 assert.ok(h.tags().every(s=>s.value===''));
 h.tag(1,'C');h.tag(2,'G');h.tag(5,'C');
 assert.match(h.panel.textContent,/2 tagged families · 1 repeated/);
 h.sheet('C').click();
 const sheet=await h.downloads[0].text();
 assert.match(sheet,/Exact test locator 1/);assert.match(sheet,/Exact test locator 5/);
 assert.doesNotMatch(sheet,/Exact test locator [267]|Repeated in this set|answer-like rationale|Synthetic label|Repair confirmed/);
 const report=await h.report();
 assert.match(report,/C · Concept · Repeated in this set\s+Q1, Q5/);
 assert.match(report,/G · Unsupported guess\s+Q2/);
 assert.doesNotMatch(report,/Repair confirmed|Synthetic label|answer-like rationale/);
});

test('a correct guessed answer can be given a cause without counting as a miss',async()=>{
 const h=await repairHarness(['guessed']);
 h.mark(1,'correct');
 h.tag(1,'G');
 assert.match(h.panel.textContent,/Q1 · guessed · correct/);
 timedTotals(h.get('timed-summary').textContent,{guessed:1,correct:1,missed:0});
 h.sheet('G').click();
 assert.match(await h.downloads[0].text(),/Exact test locator 1/);
 assert.match(await h.report(),/Correct guesses to recheck: Q1/);
});

test('the retest window starts at manual repair in Sri Lanka time and can be withdrawn',async()=>{
 const h=await repairHarness();
 h.tag(2,'T');
 h.advance(4*3600000);
 assert.doesNotMatch(await h.report(),/Repair confirmed/);
 h.done('T').click();
 const at='Repair confirmed 12 Dec 2026, 17:30. Retest 24–72 h later, 13 Dec 2026, 17:30 to 15 Dec 2026, 17:30 (Sri Lanka time).';
 assert.ok(h.panel.textContent.includes(at),h.panel.textContent);
 h.advance(3600000);
 assert.ok((await h.report()).includes(at));
 h.done('T').click();
 assert.doesNotMatch(await h.report(),/Repair confirmed/);
});

test('a repair window crosses a year boundary without moving to the device timezone',async()=>{
 const h=await repairHarness();
 h.tag(1,'R');
 h.advance(19*24*3600000+11*3600000);
 h.done('R').click();
 assert.match(await h.report(),/01 Jan 2027, 00:30.*02 Jan 2027, 00:30 to 04 Jan 2027, 00:30/);
});

test('editing a mark invalidates just the affected repair, preserving the original tag and other confirmations',async()=>{
 const h=await repairHarness();
 h.tag(1,'M');h.tag(2,'T');h.tag(5,'M');
 h.done('M').click();h.done('T').click();h.mark(1,'missed');
 assert.equal(h.done('M').textContent,'I repaired these now');
 assert.equal(h.done('T').textContent,'Undo confirmation');
 assert.equal(h.tags()[0].value,'M');
 assert.equal((await h.report()).match(/Repair confirmed/g).length,1);
});

test('moving a tag between groups invalidates both confirmations and detached downloads',async()=>{
 const h=await repairHarness();
 h.tag(1,'K');h.tag(2,'K');h.tag(5,'R');
 h.done('K').click();h.done('R').click();
 const old=h.sheet('K'),previous=h.done('R');
 h.tag(2,'R');old.click();previous.click();
 assert.equal(h.downloads.length,0);
 assert.doesNotMatch(h.panel.textContent,/Repair confirmed/);
 h.sheet('R').click();
 assert.doesNotMatch(await h.downloads[0].text(),/Exact test locator 1/);
 assert.match(await h.downloads[0].text(),/Exact test locator 2/);
});

test('a tampered family value never appears as a label or Markdown and cannot unlock a worksheet',async()=>{
 const h=await repairHarness();
 h.tag(2,'P');h.done('P').click();
 h.tag(2,'<script>madeup</script>');
 assert.equal(h.panel.querySelectorAll('button').length,0);
 assert.doesNotMatch(await h.report(),/madeup|Repair confirmed|Self-reported error families/);
});

test('closing and reopening clears tags, dates and actions from an older review',async()=>{
 const h=await repairHarness();
 h.tag(1,'A');h.done('A').click();
 const old=h.sheet('A'),tag=h.tags()[0];
 h.get('timed-close').click();
 assert.equal(h.panel.textContent,'');
 h.start();h.get('timed-blank').click();h.get('timed-finish').click();
 old.click();tag.value='M';tag.fire('change');
 assert.equal(h.downloads.length,0);
 assert.deepEqual(h.tags().map(x=>x.value),['']);
 assert.doesNotMatch(await h.report(),/Repair confirmed|Self-reported error families/);
});

test('Share-safe clears the panel and disables detached worksheet, confirmation and private report actions',async()=>{
 const h=await repairHarness();
 h.tag(1,'C');h.done('C').click();
 const old=h.sheet('C'),button=h.done('C');
 h.get('timed-share').click();
 old.click();button.click();h.get('timed-report').click();
 assert.equal(h.panel.textContent,'');
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.downloads.length,0);
 assert.equal(h.get('share').checked,true);
});

test('a changed source filter cannot export the previous group or confirm a stale repair',async()=>{
 const h=await repairHarness();
 h.tag(5,'A');
 const old=h.sheet('A'),button=h.done('A');
 h.get('timed-from').value='2';
 old.click();button.click();
 assert.equal(h.panel.textContent,'');
 assert.equal(h.downloads.length,0);
});

test('pagehide erases the repair group and its private retest window before restoration',async()=>{
 const h=await repairHarness();
 h.tag(2,'G');h.done('G').click();
 const old=h.sheet('G');
 for(const fn of h.events.pagehide)fn({persisted:true});
 assert.equal(h.panel.textContent,'');
 old.click();
 assert.equal(h.downloads.length,0);
});

function transferField(h){
 return h.panel.querySelectorAll('select').find(n=>n.dataset.transfer==='choice');
}
function transferAction(h){
 return h.panel.querySelectorAll('button').find(n=>n.dataset.transfer==='sheet');
}
function transferPick(h,n){
 const select=transferField(h);
 select.value=String(n);select.fire('change');
}

test('different-question choices exclude the entire timed set and match only tagged units in the same paper',async()=>{
 const h=await repairHarness();
 assert.equal(transferField(h),undefined);
 h.tag(1,'C');h.tag(5,'R');
 const field=transferField(h);
 assert.deepEqual(field.options.map(o=>o.value),['','8','10']);
 assert.equal(field.options[1].textContent,'Q8 · matches Q1, Q5');
 assert.equal(transferAction(h).disabled,true);
 assert.doesNotMatch(await h.report(),/Planned transfer question/);
 transferPick(h,8);
 assert.equal(transferAction(h).disabled,false);
 transferAction(h).click();
 const html=await h.downloads.at(-1).text();
 assert.match(html,/Exact test locator 8/);
 assert.doesNotMatch(html,/Exact test locator (?:10|[12567])|Synthetic label|answer-like rationale|Repeated in this set|Repair confirmed/);
 const report=await h.report();
 assert.match(report,/Planned transfer question\s+Q8 · matches Q1, Q5 by unit in the same sitting/);
 assert.match(report,/Unfamiliarity and outcome unverified/);
});

test('a different unit is never substituted to fill an empty transfer list',async()=>{
 const h=await repairHarness(['answered','blank','blank','blank','guessed']);
 h.tag(7,'K');
 assert.equal(transferField(h),undefined);
 assert.equal(transferAction(h),undefined);
 assert.match(h.panel.textContent,/No other matching number/);
 h.tag(1,'C');assert.equal(transferField(h).options[1].textContent,'Q8 · matches Q1');
});

test('different questions obey the review filter even when other items have matching units',async()=>{
 const h=await timedHarness(timedSample());
 h.context.Event=Event;
 const filter=h.get('packet-review');
 filter.dispatchEvent=event=>filter.fire(event.type);
 h.edit('timed-review','inherited');
 assert.equal(filter.value,'inherited');
 h.start();h.get('timed-blank').click();
 h.panel=h.get('repair-analysis');
 const tag=h.panel.querySelectorAll('select')[0];
 tag.value='A';tag.fire('change');
 assert.equal(tag.dataset.repairNumber,'5');
 assert.equal(transferField(h),undefined);
 assert.match(h.panel.textContent,/No other matching number/);
});

test('a transfer must be explicitly selected and a tampered input cannot export a previous choice',async()=>{
 const h=await repairHarness();
 h.tag(1,'M');transferAction(h).click();
 transferPick(h,8);
 transferField(h).value='10';transferAction(h).click();
 transferPick(h,2);transferAction(h).click();
 assert.equal(h.downloads.length,0);
 assert.doesNotMatch(await h.report(),/Planned transfer question/);
});

test('confirmation keeps a transfer plan while changing a tag prevents a detached export',async()=>{
 const h=await repairHarness();
 h.tag(1,'M');transferPick(h,10);
 const button=transferAction(h);
 h.done('M').click();
 assert.equal(transferField(h).value,'10');
 button.click();assert.equal(h.downloads.length,1);
 h.tag(2,'A');button.click();
 assert.equal(h.downloads.length,1);
 assert.equal(transferAction(h).disabled,true);
 assert.doesNotMatch(await h.report(),/Planned transfer question/);
});

test('a changed mark clears the associated transfer plan and cannot redownload it',async()=>{
 const h=await repairHarness();
 h.tag(1,'C');transferPick(h,8);
 const button=transferAction(h);
 h.mark(1,'missed');button.click();
 assert.equal(h.downloads.length,0);
 assert.equal(transferField(h).value,'');
 assert.doesNotMatch(await h.report(),/Planned transfer question/);
});

test('Share-safe prevents a detached transfer download even after the review has been cleared',async()=>{
 const h=await repairHarness();
 h.tag(1,'T');transferPick(h,8);
 const button=transferAction(h);
 h.get('timed-share').click();
 button.click();
 assert.equal(h.downloads.length,0);
 assert.equal(h.panel.textContent,'');
});

test('manual transfer with unknown paper length never invents missing slots or treats held rows as assigned',async()=>{
 const data=timedSample();
 data.papers[0].expectedQuestions=null;
 const h=await repairHarness(['guessed'],data);
 h.tag(1,'G');
 assert.deepEqual(transferField(h).options.map(o=>o.value),['','8','10']);
 assert.match(h.panel.textContent,/thirds unavailable/);
});

// Stage 29. Local retest files are untrusted plans. Never accept marks or answer cues.
const hour=3600000;
function enableRetest(h){
 h.context.crypto=require('node:crypto').webcrypto;
 h.context.TextEncoder=TextEncoder;
 h.openFile=async file=>{
   h.get('retest-file').files=[file];
   await Promise.all(h.get('retest-file').fire('change'));
 };
 h.retest=()=>{
   assert.equal(h.get('retest-start').disabled,false,h.get('retest-status').textContent);
   h.get('retest-start').click();
   assert.equal(h.get('timed-session').open,true);
   assert.equal(h.get('retest-status').textContent,'');
 };
 return h;
}
async function plannedRepair(){
 const h=enableRetest(await repairHarness());
 h.tag(1,'M');h.tag(5,'M');
 h.mark(1,'missed');h.mark(2,'correct');
 h.done('M').click();
 return h;
}
async function retestFile(){
 const h=await plannedRepair();
 await Promise.all(h.action('retestSave','M').fire('click'));
 assert.equal(h.downloads.length,1);
 return h.downloads[0];
}
async function returnForRetest(elapsed=25*hour){
 const h=enableRetest(await timedHarness(timedSample()));
 h.advance(elapsed);
 await h.openFile(await retestFile());
 h.retest();
 return h;
}
function writtenRetest(h,first='answered'){
 h.get('timed-'+first).click();h.get('timed-answered').click();
 h.mark(1,'correct');h.mark(5,'correct');
}
function independenceCheck(h){
 const check=h.get('retest-outcome').querySelectorAll('input')[0];
 check.checked=true;check.fire('change');
 return check;
}

test('retest exports only the confirmed sparse group and six allowed fields without answer cues',async()=>{
 const h=enableRetest(await repairHarness());
 h.tag(1,'M');h.tag(5,'M');
 assert.equal(h.action('retestSave','M'),undefined);
 h.done('M').click();
 const save=h.action('retestSave','M');
 await Promise.all(save.fire('click'));
 const raw=await h.downloads[0].text(),parsed=JSON.parse(raw);
 assert.deepEqual(Object.keys(parsed),['schema','paperId','numbers','repairedAt','minutes','digest']);
 assert.equal(parsed.schema,'powerhouse-retest-v1');
 assert.deepEqual(parsed.numbers,[1,5]);
 assert.equal(parsed.minutes,5);
 assert.match(parsed.digest,/^[a-f0-9]{64}$/);
 assert.doesNotMatch(raw,/mark|guess|topic|family|unit|answer|locator|Synthetic|Mechanics|rationale/i);
 assert.equal(h.get('timed-results').hidden,false);
});

test('opening a saved plan in a fresh tab requires explicit start and reopens only the original non-contiguous numbers',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 const before=h.selection();
 assert.equal(h.get('retest-panel').hidden,false);
 await h.openFile(await retestFile());
 assert.equal(h.get('timed-session').open,false);
 assert.equal(h.intervals.size,0);
 assert.match(h.get('retest-status').textContent,/Early practice.*Q1, Q5/s);
 assert.doesNotMatch(h.get('retest-status').textContent,/Mechanics|Method|missed|Synthetic label|rationale/);
 h.edit('retest-minutes',8);
 h.retest();
 assert.equal(h.get('timed-meter').max,480000);
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
 h.get('timed-answered').click();
 assert.match(h.get('timed-question').textContent,/Exact test locator 5/);
 h.get('timed-blank').click();
 assert.deepEqual(h.marks().map(s=>s.value),['unmarked']);
 assert.match(h.get('timed-outcome').textContent,/Early practice/);
 h.get('timed-close').click();
 assert.deepEqual(h.selection(),before);
 assert.equal(h.get('retest-outcome').textContent,'');
 h.start();
 assert.equal(h.get('timed-meter').max,600000);
 assert.doesNotMatch(h.get('timed-paper').textContent,/Early practice/);
});

test('the attempt start fixes the timing label at the inclusive 24 and 72 hour boundaries',async()=>{
 for(const [ms,phase] of [[24*hour-1,'Early practice'],[24*hour,'In-window retest'],[72*hour,'In-window retest'],[72*hour+1,'Late practice']]){
   const h=await returnForRetest(ms);
   assert.ok(h.get('timed-paper').textContent.includes(phase));
   h.advance(10);
   h.get('timed-finish').click();
   assert.ok(h.get('timed-outcome').textContent.includes(phase));
   h.get('timed-report').click();
   const md=await h.downloads[0].text();
   assert.ok(md.includes(phase));
   assert.doesNotMatch(md,/Exact test locator [267]|answer-like rationale|Synthetic label/);
 }
});

test('a file loaded early can enter the window before start but cannot move the window while being marked',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 assert.match(h.get('retest-status').textContent,/Early practice/);
 h.advance(24*hour);
 h.retest();
 h.advance(49*hour);
 h.tick();
 assert.match(h.get('timed-outcome').textContent,/In-window retest.*Time expired/);
 timedTotals(h.get('timed-summary').textContent,{unrecorded:2,correct:0,missed:0});
});

test('retiming validates every start even if a stale button is invoked directly',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 for(const value of ['','0','4','5.5','121','not a number']){
   h.get('retest-minutes').value=value;h.get('retest-start').click();
   assert.equal(h.get('timed-session').open,false);
   assert.equal(h.get('retest-start').disabled,true);
 }
 h.edit('retest-minutes',120);h.retest();
 assert.equal(h.get('timed-meter').max,7200000);
});

test('a future repair date or a clock rollback cannot begin a retest',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 const file=await retestFile();
 await h.openFile(file);h.advance(-1);
 h.get('retest-start').click();
 assert.equal(h.get('timed-session').open,false);
 assert.match(h.get('retest-status').textContent,/clock/);
 await h.openFile(file);
 assert.equal(h.get('retest-start').disabled,true);
 assert.match(h.get('retest-status').textContent,/Cannot open/);
});

test('retiming and independent confirmation never grant credit for early practice',async()=>{
 const h=await returnForRetest(15*hour);
 writtenRetest(h);independenceCheck(h);
 assert.match(h.get('retest-outcome').textContent,/outside the 24–72 hour window/);
 h.get('timed-report').click();
 const md=await h.downloads[0].text();
 assert.match(md,/Early practice/);
 assert.match(md,/No automatic mastery or completion credit/);
});

test('an in-window retest requires an explicit independent explanation and resets evidence after re-marking',async()=>{
 const h=await returnForRetest();
 writtenRetest(h);
 const panel=h.get('retest-outcome');
 assert.match(panel.textContent,/Check each explanation/);
 const old=independenceCheck(h);
 assert.match(panel.textContent,/self-reported independent in the retest window/);
 h.mark(5,'missed');
 assert.equal(panel.querySelectorAll('input')[0].checked,false);
 old.fire('change');
 assert.match(panel.textContent,/Repair the first missed step/);
 h.mark(5,'correct');
 assert.match(panel.textContent,/Check each explanation/);
 h.get('timed-report').click();
 assert.match(await h.downloads[0].text(),/verified key · unconfirmed/);
});

test('an in-window guessed-correct answer remains weak even with self-reported independence',async()=>{
 const h=await returnForRetest();
 writtenRetest(h,'guessed');independenceCheck(h);
 assert.match(h.get('retest-outcome').textContent,/Correct guesses need/);
 h.get('timed-retry').click();
 const sheet=await h.downloads[0].text();
 assert.match(sheet,/Exact test locator 1/);
 assert.doesNotMatch(sheet,/Exact test locator 5|In-window|Repair confirmed/);
});

test('slow but correct responses on retest require a further timed check',async()=>{
 const h=await returnForRetest();
 h.advance(151000);
 writtenRetest(h);independenceCheck(h);
 assert.match(h.get('retest-outcome').textContent,/slower steps/);
});

test('an edited digest, unknown schema, extra fields and duplicate keys fail closed without echoing the file',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 const raw=await (await retestFile()).text(),data=JSON.parse(raw);
 for(const value of [raw.replace(/"digest":"./,'"digest":"X'),raw.replace('v1','v2'),raw.replace('"minutes":5','"minutes":6'),
   raw.replace('{"schema":','{"schema":"fake","schema":'),JSON.stringify({...data,answers:'FORGED_PRIVATE'}),'{"__proto__":{"ok":true}}','[]','null','<script>FORGED_PRIVATE</script>']){
   await h.openFile(new Blob([value]));
   assert.match(h.get('retest-status').textContent,/Cannot open/);
   assert.doesNotMatch(h.get('retest-status').textContent,/FORGED_PRIVATE/);
   assert.equal(h.get('retest-start').disabled,true);
   assert.equal(h.get('retest-controls').hidden,true);
   h.get('retest-start').click();
   assert.equal(h.get('timed-session').open,false);
 }
});

test('empty, duplicated, out-of-order, unassigned, absent and oversized selections never start',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 const data=JSON.parse(await (await retestFile()).text());
 for(const numbers of [[],[1,1],[5,1],[4],[3],[0],[2.5],['1'],Array.from({length:21},(_,i)=>i+1)]){
   await h.openFile(new Blob([JSON.stringify({...data,numbers})]));
   assert.equal(h.get('retest-start').disabled,true);
   assert.match(h.get('retest-status').textContent,/Cannot open/);
 }
});

test('oversized and unreadable retest files cannot replace a valid preview with a stale launch',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 let reads=0;
 await h.openFile({size:4097,text(){reads++;}});
 assert.equal(reads,0);
 assert.equal(h.get('retest-start').disabled,true);
 await h.openFile({size:32,async text(){throw Error('DO_NOT_ECHO');}});
 assert.doesNotMatch(h.get('retest-status').textContent,/DO_NOT_ECHO/);
 assert.equal(h.get('retest-controls').hidden,true);
});

test('the exact source, sitting, locators and review identity must still match the returned file',async()=>{
 const file=await retestFile();
 for(const mutate of [p=>p.source.locator+=' revised',p=>p.source.sha256='9'.repeat(64),p=>p.sitting+=' extra',p=>p.questions.at(-1).locator+=' revised',p=>p.questions.at(-1).review='inherited',p=>p.questions.at(-1).unit='Thermal Physics']){
   const data=timedSample();
   mutate(data.papers[0]);
   const h=enableRetest(await timedHarness(data));
   await h.openFile(file);
   assert.match(h.get('retest-status').textContent,/Cannot open/);
   assert.equal(h.get('retest-start').disabled,true);
 }
});

test('changing unrelated inventory notes cannot invalidate an exact retest',async()=>{
 const data=timedSample();data.title='Other title';data.notes='New notes';
 const h=enableRetest(await timedHarness(data));
 await h.openFile(await retestFile());h.retest();
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
});

test('a confirmed private import never exports a reopenable plan or unlocks bundled retest input',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 h.get('import').files=[new Blob([JSON.stringify(timedSample())])];
 await Promise.all(h.get('import').fire('change'));
 h.get('apply').click();
 assert.equal(h.get('retest-panel').hidden,true);
 let reads=0;
 await h.openFile({size:14,text(){reads++;}});
 assert.equal(reads,0);
 h.start();h.get('timed-guessed').click();h.get('timed-finish').click();
 const panel=h.get('repair-analysis'),tag=panel.querySelectorAll('select')[0];
 tag.value='G';tag.fire('change');
 panel.querySelectorAll('button').find(node=>node.dataset.repairDone==='G').click();
 assert.equal(panel.querySelectorAll('button').some(node=>node.dataset.retestSave),false);
 assert.equal(h.downloads.length,0);
});

test('Share-safe does not read a retest file and clears both loaded numbers and the remaining timebox',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 h.context.history.pushState({},'','?share=0&share=1');
 assert.equal(h.get('retest-panel').hidden,true);
 assert.equal(h.get('retest-file').value,'');
 assert.equal(h.get('retest-status').textContent,'');
 assert.equal(h.get('retest-minutes').value,'');
 let reads=0;
 await h.openFile({size:14,text(){reads++;}});
 assert.equal(reads,0);
 h.context.history.replaceState({},'','?share=0');
 h.get('retest-start').click();
 assert.equal(h.get('timed-session').open,false);
});

test('a superseded slow read cannot reopen a previously selected retest',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 let resolve;
 const raw=await (await retestFile()).text();
 const slow=h.openFile({size:raw.length,text:()=>new Promise(r=>{resolve=r;})});
 await h.openFile(new Blob(['{}']));
 resolve(raw);await slow;
 assert.match(h.get('retest-status').textContent,/Cannot open/);
 assert.equal(h.get('retest-start').disabled,true);
});

test('clearing, a new run or page suspension invalidates a pending retest digest',async()=>{
 for(const action of ['clear','new','pagehide']){
   const h=enableRetest(await timedHarness(timedSample()));
   const file=await retestFile();
   let unblock,ready;
   const called=new Promise(r=>{ready=r;});
   const crypto=h.context.crypto;
   h.context.crypto={subtle:{digest(...args){ready();return new Promise(r=>{unblock=()=>r(crypto.subtle.digest(...args));});}}};
   const pending=h.openFile(file);
   await called;
   if(action==='clear')h.get('retest-clear').click();
   if(action==='new')h.start();
   if(action==='pagehide')for(const fn of h.events.pagehide)fn({persisted:true});
   unblock();await pending;
   assert.equal(h.get('retest-status').textContent,'');
   assert.equal(h.get('retest-start').disabled,true);
 }
});

test('Share-safe, undo and re-marking prevent an export while a retest file is being prepared',async()=>{
 for(const action of ['share','undo','remark','close']){
   const h=await plannedRepair();
   let resolve;
   const crypto=h.context.crypto;
   h.context.crypto={subtle:{digest(...args){return new Promise(r=>{resolve=()=>r(crypto.subtle.digest(...args));});}}};
   const stale=h.action('retestSave','M');
   const pending=Promise.all(stale.fire('click'));
   if(action==='share')h.get('timed-share').click();
   if(action==='undo')h.done('M').click();
   if(action==='remark')h.mark(1,'correct');
   if(action==='close')h.get('timed-close').click();
   resolve();await pending;await Promise.all(stale.fire('click'));
   assert.equal(h.downloads.length,0);
 }
});

test('missing browser digest support fails safely and still allows the private review',async()=>{
 const h=await plannedRepair();
 h.context.crypto=undefined;
 await Promise.all(h.action('retestSave','M').fire('click'));
 assert.equal(h.downloads.length,0);
 assert.match(h.panel.textContent,/Could not create the file/);
 assert.match(await h.report(),/Repair confirmed/);
 await h.openFile(await retestFile());
 assert.equal(h.get('retest-start').disabled,true);
});

test('clearing an active retest with Share-safe removes old controls and report details',async()=>{
 const h=await returnForRetest();
 writtenRetest(h);const old=independenceCheck(h);
 h.get('timed-share').click();
 old.fire('change');h.get('timed-report').click();
 for(const name of ['timed-paper','timed-outcome','retest-outcome','retest-status','repair-analysis'])assert.equal(h.get(name).textContent,'');
 assert.equal(h.downloads.length,0);
});

test('retaking the saved set uses only its original sitting, even after a different paper is selected',async()=>{
 const data=timedSample(),other=structuredClone(data.papers[0]);
 other.id='different-sitting';other.examYear=2021;
 for(const q of other.questions)q.locator='UNRELATED source '+q.number;
 data.papers.push(other);
 const h=enableRetest(await timedHarness(data));
 h.edit('from',2021);h.edit('position-paper',other.id);
 await h.openFile(await retestFile());h.retest();
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
 h.get('timed-guessed').click();h.get('timed-blank').click();h.get('timed-retry').click();
 const sheet=await h.downloads[0].text();
 assert.match(sheet,/Exact test locator 5/);
 assert.doesNotMatch(sheet,/UNRELATED/);
 assert.equal(h.get('from').value,'2021');
});

test('a retest can produce its own new repair without modifying the old file',async()=>{
 const original=await retestFile(),raw=await original.text();
 const h=enableRetest(await timedHarness(timedSample()));
 h.advance(26*hour);await h.openFile(original);h.retest();
 h.get('timed-blank').click();h.get('timed-finish').click();
 const panel=h.get('repair-analysis'),tag=panel.querySelectorAll('select')[0];
 tag.value='K';tag.fire('change');
 panel.querySelectorAll('button').find(b=>b.dataset.repairDone==='K').click();
 const save=panel.querySelectorAll('button').find(b=>b.dataset.retestSave==='K');
 await Promise.all(save.fire('click'));
 const next=JSON.parse(await h.downloads[0].text());
 assert.deepEqual(next.numbers,[1]);
 assert.equal(next.repairedAt,JSON.parse(raw).repairedAt+26*hour);
 assert.equal(await original.text(),raw);
});

test('unattempted, blank, unmarked, guessed or missed retests cannot self-confirm even through a synthetic event',async()=>{
 for(const state of ['untouched','blank','unmarked','guessed','missed']){
   const h=await returnForRetest();
   if(state==='untouched')h.get('timed-finish').click();
   else if(state==='blank'){h.get('timed-blank').click();h.get('timed-blank').click();}
   else if(state==='unmarked'){h.get('timed-answered').click();h.get('timed-answered').click();}
   else if(state==='guessed')writtenRetest(h,'guessed');
   else{writtenRetest(h);h.mark(1,'missed');}
   const field=independenceCheck(h);
   assert.equal(field.disabled,true,state);
   assert.equal(field.checked,false,state);
   h.get('timed-report').click();
   const raw=await h.downloads[0].text();
   assert.match(raw,/verified key · unconfirmed/);
   assert.doesNotMatch(raw,/self-confirmed/);
 }
});

test('a preview includes exact sitting and variant before any timer starts',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 assert.match(h.get('retest-status').textContent,/Synthetic variant/);
 assert.match(h.get('retest-status').textContent,/private-source/);
 assert.equal(h.intervals.size,0);
});

test('historical inventory loading cannot silently drop a valid ticket during preview',async()=>{
 let deliver;
 const archive=new Promise(resolve=>{deliver=resolve;});
 const h=enableRetest(await timedHarness(timedSample(),{fetch:async name=>({ok:true,json:async()=>name==='historical.json'?archive:timedSample()})}));
 const file=await retestFile();
 assert.equal(h.get('retest-file').disabled,true);
 let read=0;
 await h.openFile({size:file.size,text(){read++;return file.text();}});
 assert.equal(read,0);
 deliver(fixture('LATE_ARCHIVE',1993));await new Promise(setImmediate);
 assert.equal(h.get('retest-file').disabled,false);
 await h.openFile(file);h.retest();
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
});

test('a seed repair saved while a historical bundle is held can reopen after the combined inventory activates',async()=>{
 let deliver;
 const archive=new Promise(resolve=>{deliver=resolve;});
 const h=enableRetest(await timedHarness(timedSample(),{fetch:async name=>({ok:true,json:async()=>name==='historical.json'?archive:timedSample()})}));
 h.start();h.get('timed-blank').click();h.get('timed-finish').click();
 deliver(fixture('LATE_ARCHIVE',1993));await new Promise(setImmediate);
 const panel=h.get('repair-analysis');
 const field=panel.querySelectorAll('select')[0];
 field.value='C';field.fire('change');
 panel.querySelectorAll('button').find(b=>b.dataset.repairDone==='C').click();
 await Promise.all(panel.querySelectorAll('button').find(b=>b.dataset.retestSave==='C').fire('click'));
 assert.equal(h.downloads.length,1);
 h.get('timed-close').click();
 await h.openFile(h.downloads[0]);h.retest();
 assert.match(h.get('timed-question').textContent,/Exact test locator 1/);
});

test('a valid file cleared by a paper inventory import cannot start a plan on the new dataset',async()=>{
 const h=enableRetest(await timedHarness(timedSample()));
 await h.openFile(await retestFile());
 h.get('import').files=[new Blob([JSON.stringify(fixture('NEW_DATA'))])];
 await Promise.all(h.get('import').fire('change'));
 assert.equal(h.get('retest-status').textContent,'');
 h.get('retest-start').click();
 assert.equal(h.get('timed-session').open,false);
 h.get('cancel').click();
 h.get('retest-start').click();
 assert.equal(h.get('timed-session').open,false);
 await h.openFile(await retestFile());h.retest();
});

test('the retest opener never sends an imported JSON or date to a release endpoint',async()=>{
 const calls=[];
 const h=enableRetest(await timedHarness(timedSample(),{fetch:async name=>{calls.push(name);return {ok:true,json:async()=>timedSample()};}}));
 await h.openFile(new Blob(['{"papers":[{"examYear":2026}]}']));
 assert.match(h.get('retest-status').textContent,/Cannot open/);
 await h.openFile(await retestFile());h.retest();
 writtenRetest(h);independenceCheck(h);
 assert.deepEqual(calls,['seed.json','historical.json']);
});

// Stage 30. Synthetic question references are isolated from every real student's work.
function yearSample(){
 const data=timedSample(),other=structuredClone(data.papers[0]);
 other.id='transfer';other.examYear=2019;other.sitting='Separate sitting';
 other.source.sha256='b'.repeat(64);other.source.locator='Other PDF';
 for(const q of other.questions){q.topic='Other hidden cue '+q.number;q.locator='Other locator '+q.number;}
 data.papers.push(other);
 return data;
}
const followSandbox={module:{exports:{}}};
vm.runInNewContext(fs.readFileSync(path.join(folder,'model.js'),'utf8'),followSandbox);
const followModel=followSandbox.module.exports;
function otherQuestions(data,opts={},n=1){
 return structuredClone(followModel.crossYearChoices(data.papers,data.papers[0],n,opts));
}
test('cross-year matches preserve exact numbers, omit cues and neither sort nor edit the original data',()=>{
 const d=yearSample(),before=structuredClone(d),rows=otherQuestions(d);
 assert.deepEqual(rows.map(x=>x.number),[10,8,6,5,2,1]);
 assert.ok(rows.every(x=>x.comparable&&x.paperId==='transfer'));
 assert.doesNotMatch(JSON.stringify(rows),/locator|topic|cue|rationale/i);
 assert.deepEqual(d,before);
});
for(const [name,edit] of [
 ['a different subject',p=>{p.subject='chemistry';}],
 ['a different medium',p=>{p.medium='Tamil';}],
 ['a same-year sitting',p=>{p.examYear=2020;}],
 ['another copy of the origin paper',p=>{p.id='private-source';}],
 ['the sealed 2026 year',p=>{p.examYear=2026;}],
 ['counts without question-level evidence',p=>{p.source.basis='aggregate';}],
 ['a missing source hash',p=>{delete p.source.sha256;}],
 ['a duplicated source hash',p=>{p.source.sha256='A'.repeat(64);}],
 ['a normalised duplicate document locator',p=>{p.source.locator='  ORIGINAL  paper PDF p1 ';}],
 ['a duplicate original question locator',p=>{p.questions.forEach(q=>{q.locator='exact TEST locator 1 ';});}],
 ['a repeated normalised topic',p=>{p.questions.forEach(q=>{q.topic='SYNTHETIC   label';});}]
])test('cross-year manual review still rejects '+name,()=>{
 const d=yearSample();edit(d.papers[1]);
 assert.deepEqual(otherQuestions(d,{wider:true}),[]);
});
test('cross-year practice rejects unknown, detached, excluded and invalid origin references',()=>{
 const d=yearSample(),paper=d.papers[0];
 for(const n of [0,'1',3,4,1.5])assert.deepEqual(otherQuestions(d,{wider:true},n),[]);
 assert.deepEqual(structuredClone(followModel.crossYearChoices(d.papers,structuredClone(paper),1)),[]);
 for(const opts of [{review:'unsupported'},{wider:1},{reviewedOnly:'false'}])assert.deepEqual(otherQuestions(d,opts),[]);
 paper.examYear=2026;
 assert.deepEqual(otherQuestions(d,{wider:true}),[]);
 paper.examYear=2020;paper.medium=d.papers[1].medium='Unspecified';
 assert.deepEqual(otherQuestions(d,{wider:true}),[]);
});
test('cross-year unknown and different syllabus labels require an explicit choice and remain flagged',()=>{
 for(const [a,b] of [['Unknown','Unknown'],['2017','1998']]){
   const d=yearSample();
   d.papers[0].syllabus=a;d.papers[1].syllabus=b;
   assert.deepEqual(otherQuestions(d),[]);
   const all=otherQuestions(d,{wider:true});
   assert.equal(all.length,6);
   assert.ok(all.every(x=>x.comparable===false));
 }
});
test('cross-year choices enforce paper and effective question review filters even in wider mode',()=>{
 const d=yearSample();
 assert.deepEqual(otherQuestions(d,{reviewedOnly:true,wider:true}),[]);
 assert.deepEqual(otherQuestions(d,{review:'inherited'}).map(r=>r.number),[5]);
 d.papers[1].source.review='reviewed';
 d.papers[1].questions.find(q=>q.number===8).review='reviewed';
 assert.deepEqual(otherQuestions(d,{reviewedOnly:true}),[]);
 d.papers[0].source.review='reviewed';
 const rows=otherQuestions(d,{reviewedOnly:true,review:'reviewed'});
 assert.ok(rows.some(r=>r.number===8)&&rows.every(r=>r.review==='reviewed'));
});

async function yearHarness(data=yearSample()){
 const h=await repairHarness(undefined,data);
 h.year=name=>['section','input','select','button','strong'].flatMap(tag=>h.panel.querySelectorAll(tag)).find(x=>x.dataset.year===name);
 h.pick=(name,value)=>{
   const control=h.year(name);
   assert.ok(control,'Missing cross-year '+name);
   if(typeof value==='boolean')control.checked=value;
   else control.value=String(value);
   control.fire('change');
 };
 h.choose=()=>{h.pick('source',1);h.pick('paper','transfer');h.pick('number',8);};
 h.follow=()=>{h.choose();h.pick('fresh',true);h.year('start').click();};
 h.mark(1,'missed');h.tag(1,'M');h.done('M').click();
 return h;
}
test('cross-year origin menu only offers confirmed repairs and withdraws detached controls on undo',async()=>{
 const h=await yearHarness();h.tag(2,'G');
 assert.deepEqual(h.year('source').options.map(o=>o.value),['','1']);
 h.choose();h.pick('fresh',true);
 const start=h.year('start'),sheet=h.year('sheet');
 h.done('M').click();start.click();sheet.click();
 assert.equal(h.year('source'),undefined);
 assert.equal(h.downloads.length,0);assert.equal(h.intervals.size,0);
 h.done('G').click();
 assert.deepEqual(h.year('source').options.map(o=>o.value),['','2']);
});
test('cross-year unmatched years stay empty without consent and wider selection resets on source change',async()=>{
 const d=yearSample();d.papers[1].syllabus='Unconfirmed';
 const h=await yearHarness(d);
 h.pick('source',1);
 assert.match(h.year('panel').textContent,/No other year/);
 assert.equal(h.year('paper'),undefined);
 h.pick('wider',true);h.pick('paper','transfer');h.pick('number',8);
 assert.match(h.year('panel').textContent,/Check syllabus relevance/);
 assert.ok(!h.year('fresh').checked);
 h.pick('source','');h.pick('source',1);
 assert.equal(h.year('wider').checked,false);assert.equal(h.year('paper'),undefined);
});
test('cross-year practice displays a genuine empty state with a single paper and never offers the same sitting',async()=>{
 const h=await yearHarness(timedSample());
 h.pick('source',1);h.pick('wider',true);
 assert.match(h.year('panel').textContent,/No eligible question/);
 assert.equal(h.year('start'),undefined);assert.equal(h.year('paper'),undefined);
});
test('cross-year consent is bound to this exact paper and original number and cleared by changing either',async()=>{
 const h=await yearHarness();h.choose();
 const start=h.year('start'),sheet=h.year('sheet');
 assert.ok(start.disabled&&sheet.disabled);start.click();sheet.click();
 assert.equal(h.intervals.size,0);assert.equal(h.downloads.length,0);
 h.pick('fresh',true);h.pick('number',6);start.click();sheet.click();
 assert.ok(h.year('start').disabled&&!h.year('fresh').checked);
 h.pick('fresh',true);const stale=h.year('sheet');h.pick('paper','');stale.click();
 assert.equal(h.year('sheet'),undefined);assert.equal(h.downloads.length,0);assert.equal(h.intervals.size,0);
});
test('cross-year blank worksheet has only the target, no cues, no attempt and no change to marking',async()=>{
 const h=await yearHarness(),before=await h.report();
 h.choose();h.pick('fresh',true);h.year('sheet').click();
 const blank=await h.downloads.at(-1).text();
 assert.match(blank,/Other locator 8/);assert.match(blank,/Original Q8/);
 assert.doesNotMatch(blank,/Exact test locator|Other hidden cue|answer-like rationale|<script|<input/i);
 for(const p of yearSample().papers)for(const q of p.questions){
   assert.ok(!blank.includes(q.topic)&&!blank.includes(q.rationale));
   if(p.id==='transfer'&&q.number!==8)assert.ok(!blank.includes(q.locator));
 }
 assert.equal((blank.match(/<strong>Original Q\d+<\/strong>/g)||[]).length,1);
 assert.doesNotMatch(h.year('panel').textContent,/Other hidden cue|Synthetic label|rationale/);
 assert.equal(await h.report(),before);assert.equal(h.intervals.size,0);
});
test('cross-year timed review keeps the original outcome, report and reasoning separate from a new answer',async()=>{
 const h=await yearHarness(),original=h.get('timed-summary').textContent,base=await h.report();
 h.follow();
 assert.match(await h.report(),/In progress. No result recorded/);
 assert.equal(h.year('mark'),undefined);assert.equal(h.year('clock').textContent,'02:00');
 h.advance(2100);h.tick();assert.equal(h.year('clock').textContent,'01:58');
 h.year('answered').click();
 assert.equal(h.intervals.size,0);assert.ok(h.year('explained').disabled);
 assert.match(await h.report(),/answered · 2.1 s · unmarked/);
 h.pick('mark','correct');assert.equal(h.year('explained').checked,false);
 h.pick('explained',true);
 const report=await h.report();
 assert.match(report,/## Cross-year practice[\s\S]+2019 Q8[\s\S]+Other locator 8[\s\S]+Self-reported independent/);
 assert.ok(!report.includes('Other hidden cue'));
 assert.equal(h.get('timed-summary').textContent,original);
 assert.equal(h.marks().find(m=>m.dataset.number==='1').value,'missed');
 h.pick('mark','missed');assert.ok(h.year('explained').disabled&&!h.year('explained').checked);
 assert.doesNotMatch(await h.report(),/Self-reported independent/);
 h.year('reset').click();assert.equal(await h.report(),base);
});
test('cross-year correct guesses cannot be turned into independent answers by a stale explanation control',async()=>{
 const h=await yearHarness();h.follow();h.year('guessed').click();h.pick('mark','correct');h.pick('explained',true);
 assert.ok(!h.year('explained').checked&&h.year('explained').disabled);
 const report=await h.report();assert.match(report,/Correct guess/);assert.doesNotMatch(report,/Self-reported independent/);
});
test('cross-year blank response allows neither marks nor reasoning confirmation',async()=>{
 const h=await yearHarness();h.follow();h.year('blank').click();
 assert.equal(h.year('mark'),undefined);assert.equal(h.year('explained'),undefined);
 assert.match(await h.report(),/Response · blank/);
});
test('cross-year elapsed time never reverses and a suspended tab cannot accept a late answer',async()=>{
 const h=await yearHarness();h.follow();
 h.advance(5000,1000);h.tick();assert.equal(h.year('clock').textContent,'01:55');
 h.advance(-5000,200);h.tick();assert.equal(h.year('clock').textContent,'01:55');
 h.advance(120000,0);h.year('answered').click();
 assert.equal(h.intervals.size,0);assert.equal(h.year('mark'),undefined);
 assert.match(await h.report(),/Response · expired · 120.0 s/);
});
test('cross-year report rechecks the deadline even before the next timer tick',async()=>{
 const h=await yearHarness();h.follow();h.advance(0,121000);
 const report=await h.report();
 assert.match(report,/Time expired/);assert.doesNotMatch(report,/In progress/);
 assert.equal(h.intervals.size,0);
});
test('cross-year active timer survives retagging, requires consent to clear, and never changes target',async()=>{
 const h=await yearHarness();h.follow();const answer=h.year('answered'),reset=h.year('reset');
 h.tag(1,'T');h.mark(1,'correct');
 assert.match(await h.report(),/From original Q1 to 2019 Q8/);
 h.context.confirm=()=>false;reset.click();assert.equal(h.intervals.size,1);
 h.context.confirm=()=>true;reset.click();answer.click();
 assert.equal(h.intervals.size,0);assert.equal(h.year('mark'),undefined);
 assert.doesNotMatch(await h.report(),/Cross-year practice/);
});
for(const [name,leave] of [
 ['Share-safe URL',h=>h.context.history.replaceState({},'','?share=1')],
 ['page suspension',h=>h.events.pagehide.forEach(fn=>fn({persisted:true}))],
 ['review close',h=>h.get('timed-close').click()]
])test('cross-year '+name+' clears the temporary panel and ticker and invalidates old buttons',async()=>{
 const h=await yearHarness();h.follow();
 const answer=h.year('answered'),reset=h.year('reset');
 leave(h);
 assert.equal(h.intervals.size,0);assert.equal(h.panel.textContent,'');
 reset.click();answer.click();h.get('timed-report').click();
 assert.equal(h.downloads.length,0);assert.equal(h.year('panel'),undefined);
});

// Stage 31. The review corpus keeps original question numbers, including disagreements.
function biologyInventory(){
 return JSON.parse(fs.readFileSync(path.join(folder,'seed.json'),'utf8')).papers.filter(p=>p.subject==='biology');
}
function compareBio(papers=biologyInventory(),unit='',form='all'){
 return structuredClone(followModel.biologyComparison(papers,unit,form));
}
test('Biology preserves the complete Stage 30 seed prefix and only appends the six new papers',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(folder,'seed.json'),'utf8'));
 assert.equal(data.papers.length,35);
 const extra=data.papers.splice(29);
 assert.deepEqual(extra.map(p=>p.examYear),[2020,2021,2022,2023,2024,2025]);
 assert.ok(extra.every(p=>p.medium==='English'&&p.subject==='biology'&&p.source.review==='provisional'));
 const raw=(JSON.stringify(data,null,2)+'\n').replace(/\n/g,'\r\n');
 assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),'5eda3a41328611c64ca4a07cb19bd7ce07ce271d71853ac205d5b357742ac8ca');
});
test('Biology coverage separates unit disagreement from holds without double counting',()=>{
 const data=biologyInventory(),before=structuredClone(data),report=compareBio(data);
 assert.equal(report.slots,350);
 assert.equal(report.matches,245);assert.equal(report.excluded,105);
 assert.equal(report.rows.reduce((n,r)=>n+r.held.length,0),93);
 assert.equal(report.differences,22);
 assert.equal(report.rows[0].legacy.length,12);
 assert.deepEqual(report.rows.map(r=>r.matches.length),[37,37,35,31,34,36,35]);
 assert.deepEqual(report.counts,[3,44,19,34,90,11,14,19,10,1]);
 assert.equal(report.rows.filter(r=>r.conflicts.length).length,1);
 assert.deepEqual(data,before);
});
test('Biology question formats partition 350 positions exactly and keep different denominators',()=>{
 const all=compareBio(),first=compareBio(undefined,'','single'),last=compareBio(undefined,'','combination');
 assert.deepEqual([first.slots,first.matches,first.differences],[280,208,13]);
 assert.deepEqual([last.slots,last.matches,last.differences],[70,37,9]);
 for(let i=0;i<7;i++){
   for(const key of ['matches','excluded','differences']){
     assert.deepEqual([...first.rows[i][key],...last.rows[i][key]],all.rows[i][key]);
   }
 }
 assert.deepEqual(last.rows[6].matches,[42,43,44,45,46,47,50]);
});
for(const p of biologyInventory())test('Biology '+p.examYear+' carries all mapped or held positions through every unit and format',()=>{
 const original=Array.from({length:50},(_,i)=>i+1);
 assert.deepEqual(p.questions.map(q=>q.number),original);
 assert.ok(p.questions.every(q=>q.locator.endsWith('Q'+q.number)&&q.review==='provisional'));
 for(const form of ['single','combination','all']){
   const view=compareBio([p],'',form);
   const rows=view.units.flatMap(u=>compareBio([p],u,form).rows[0].matches);
   const merged=[...rows,...view.rows[0].excluded].sort((a,b)=>a-b);
   assert.deepEqual(merged,original.slice(view.from-1,view.to));
   assert.equal(new Set(rows).size,rows.length);
   assert.ok(view.rows[0].differences.every(n=>!rows.includes(n)));
 }
});
test('Biology comparison refuses duplicates, incomplete papers and unsupported views',()=>{
 const [paper]=biologyInventory();
 assert.equal(compareBio([paper,paper]),null);
 assert.equal(compareBio([paper],'unknown'),null);
 assert.equal(compareBio([paper],'','other'),null);
 assert.equal(compareBio([{...paper,examYear:2026}]),null);
 assert.equal(compareBio([{...paper,medium:'Sinhala'}]),null);
 assert.equal(compareBio([{...paper,questions:paper.questions.slice(1)}]),null);
 const dupe=structuredClone(paper);dupe.questions[1].number=1;
 assert.equal(compareBio([dupe]),null);
});
test('Biology keeps time-shifted sittings distinct and ties question pages to source PDF numbering',()=>{
 const data=biologyInventory();
 const starts=[[1,6,15,23,29,36,43],[1,5,12,21,30,37,43],[1,6,12,20,27,36,43],[1,6,13,22,31,37,42,49],[1,6,13,20,27,35,41,46],[1,6,13,20,27,34,40,46],[1,5,12,21,27,34,40,46]];
 for(const [i,p] of data.entries()){
   assert.equal(p.examYear,i+2019);
   if(i>=2&&i<=4)assert.ok(p.sitting.includes(p.examYear+'('+(p.examYear+1)+')'));
   for(const q of p.questions){
     const page=starts[i].filter(n=>q.number>=n).length+(i===2?4:0);
     assert.match(q.locator,new RegExp('PDF page\\s*'+page+', Q'+q.number+'$'));
   }
 }
});
test('Biology cross-year choices exclude all held destination records including additional atlas disagreements',()=>{
 const data=biologyInventory();let hasAlternative=0;
 for(const p of data)for(const q of p.questions){
   const choices=followModel.crossYearChoices(data,p,q.number);
   if(followModel.heldUnit(q.unit))assert.equal(choices.length,0);
   if(choices.length)hasAlternative++;
   for(const x of choices){
     const target=data.find(y=>y.id===x.paperId);
     assert.notEqual(target.examYear,p.examYear);
     assert.equal(target.questions[x.number-1].unit,q.unit);
     assert.equal(x.review,'provisional');
   }
 }
 assert.equal(hasAlternative,256);
});
async function bioHarness(){
 const h=await timedHarness(undefined,{fetch:async name=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'))})});
 h.edit('subject','biology');
 h.bioButton=id=>h.get('bio-detail').querySelectorAll('button').find(b=>b.id===id);
 assert.equal(h.get('bio-lab').hidden,false);
 return h;
}
test('Biology comparison prepares only the chosen format, leaves the clock stopped and respects scope edits',async()=>{
 const h=await bioHarness();assert.equal(h.get('bio-years').children.length,7);
 h.edit('bio-form','combination');h.bioButton('bio-prepare').click();
 assert.deepEqual(h.selection(),[42,43,44,45,46]);
 assert.equal(h.get('timed-session').open,false);assert.equal(h.intervals.size,0);
 h.get('timed-next-set').click();assert.deepEqual(h.selection(),[47,50]);
 h.edit('from',2024);assert.equal(h.get('bio-years').children.length,2);
 h.edit('medium','Tamil');assert.equal(h.get('bio-lab').hidden,true);
 assert.equal(h.get('bio-detail').textContent,'');
});
test('Biology comparison leaves flagged 2019 work in its legacy map and avoids preparing a conflicting set',async()=>{
 const h=await bioHarness();h.get('bio-years').children[0].click();
 assert.equal(h.bioButton('bio-prepare'),undefined);assert.match(h.get('bio-detail').textContent,/legacy map/);
 h.bioButton('bio-map').click();assert.equal(h.get('position-paper').value,'biology-2019-new-en-provisional');
 assert.equal(h.get('position-grid').children[41].dataset.state,'held');
});
test('Biology comparison clears old practice actions on share, changed filters and page suspension',async()=>{
 const h=await bioHarness();h.get('bio-years').children[2].click();
 const go=h.bioButton('bio-prepare');
 h.get('share').checked=true;h.get('share').fire('change');go.click();
 assert.equal(h.bioButton('bio-prepare'),undefined);assert.equal(h.bioButton('bio-map'),undefined);
 assert.ok(h.get('timed-builder').hidden);
 h.get('share').checked=false;h.get('share').fire('change');
 h.edit('bio-form','combination');go.click();assert.equal(h.get('position-paper').value,'biology-2025-new-en-provisional');
 const stale=h.bioButton('bio-prepare');
 h.events.pagehide.forEach(fn=>fn({persisted:true}));stale.click();
 assert.ok(h.get('timed-builder').hidden);assert.equal(h.downloads.length,0);
});
test('Biology ranking and format controls never imply that omitted positions are confirmed zeroes',async()=>{
 const h=await bioHarness();h.edit('bio-form','single');h.get('bio-ranking').children[9].click();
 assert.equal(h.get('bio-unit').value,'Applied Biology');assert.equal(h.bioButton('bio-prepare'),undefined);
 assert.match(h.get('bio-detail').textContent,/No matching assigned/);
 h.get('bio-ranking').children[9].click();assert.equal(h.get('bio-unit').value,'');
 h.edit('packet-review','reviewed');assert.equal(h.bioButton('bio-prepare'),undefined);
 h.get('reviewed').checked=true;h.get('reviewed').fire('change');assert.ok(h.get('bio-lab').hidden);
});
test('Biology custom imports cannot inherit the bundled comparison even with the same IDs',async()=>{
 const h=await bioHarness();
 const source=fixture();source.papers=biologyInventory();
 const go=h.bioButton('bio-prepare');
 h.get('import').files=[new Blob([JSON.stringify(source)])];
 await Promise.all(h.get('import').fire('change'));h.get('apply').click();
 go.click();assert.ok(h.get('bio-lab').hidden);assert.equal(h.bioButton('bio-prepare'),undefined);
 assert.equal(h.downloads.length,0);
});

test('Biology workbook review stays hidden until finish and never supplies a mark',async()=>{
 const h=await bioHarness();
 h.edit('bio-form','combination');h.bioButton('bio-prepare').click();
 h.get('timed-start').click();
 h.get('timed-guessed').click();
 assert.doesNotMatch(h.get('timed-rows').textContent,/workbook review/);
 h.get('timed-finish').click();
 const rows=h.get('timed-rows');
 assert.match(rows.textContent,/Check the key.*2025 Q42/);
 assert.doesNotMatch(rows.textContent,/2025 Q45 is on/);
 assert.equal(rows.querySelectorAll('select')[0].value,'unmarked');
});

test('Biology scheme checks require a reference and cannot assign marks or survive revisions',async()=>{
 const h=await bioHarness();
 h.edit('bio-form','combination');h.bioButton('bio-prepare').click();
 h.get('timed-start').click();
 h.get('timed-guessed').click();
 const rows=h.get('timed-rows');
 const inputs=()=>rows.querySelectorAll('input').filter(n=>n.dataset.m33);
 assert.equal(inputs().length,0);
 h.get('timed-finish').click();
 assert.deepEqual(inputs().map(n=>n.dataset.number),Array(5).fill('42'));
 const byKey=k=>inputs().find(n=>n.dataset.m33===k);
 const source=byKey('source'),checked=byKey('checked');
 assert.ok(checked.disabled);
 source.value='   ';source.fire('input');assert.ok(checked.disabled);
 source.value='Synthetic reference';source.fire('input');assert.equal(checked.disabled,false);
 checked.checked=true;checked.fire('change');
 assert.equal(h.marks()[0].value,'unmarked');
 h.mark(42,'missed');assert.equal(checked.checked,false);
 checked.checked=true;checked.fire('change');
 source.value='Revised reference';source.fire('input');assert.equal(checked.checked,false);
 byKey('error').value='Synthetic first break';
 byKey('repair').value='Synthetic correction';
 checked.checked=true;checked.fire('change');
 h.get('timed-report').click();
 const report=await h.downloads.at(-1).text();
 assert.match(report,/Synthetic first break/);
 assert.match(report,/Synthetic correction/);
 assert.match(report,/1 of 1 scheme checks recorded/);
 h.get('timed-share').click();
 assert.equal(inputs().length,0);
 assert.doesNotMatch(rows.textContent,/Synthetic first break/);
});

test('Biology set heatmap separates guesses, unmarked, blank and unrecorded with live denominators',async()=>{
 const h=await bioHarness();
 h.edit('bio-form','combination');h.bioButton('bio-prepare').click();
 h.get('timed-start').click();
 for(const state of ['guessed','blank','answered','answered'])h.get('timed-'+state).click();
 const summary=()=>h.get('timed-summary').textContent;
 assert.doesNotMatch(summary(),/unit heatmap/);
 h.get('timed-finish').click();
 h.mark(42,'correct');h.mark(44,'missed');
 assert.match(summary(),/Evolution and diversity of organisms · 1\/1 correct/);
 assert.match(summary(),/Q42 · correct · guess/);
 assert.match(summary(),/Plant form and function · No marks yet/);
 assert.match(summary(),/Animal form and function · 0\/1 correct/);
 assert.match(summary(),/Q45 · unmarked/);assert.match(summary(),/Q46 · unrecorded/);
 h.mark(45,'correct');assert.match(summary(),/Animal form and function · 1\/2 correct/);
 h.get('timed-report').click();
 assert.match(await h.downloads.at(-1).text(),/Biology units in this set/);
 h.get('timed-share').click();assert.equal(summary(),'');
});

test('transfer evidence distinguishes a broad match, changed conditions and reversed marks',async()=>{
 const h=await yearHarness();h.follow();
 assert.equal(h.year('relation'),undefined);
 h.year('answered').click();h.pick('mark','correct');h.pick('explained',true);
 assert.match(h.year('evidence').textContent,/Transfer unresolved/);
 h.pick('relation','unit');assert.match(h.year('evidence').textContent,/Same unit only/);
 assert.equal(h.year('explained').checked,false);
 h.pick('relation','changed');h.pick('explained',true);
 assert.match(h.year('evidence').textContent,/One self-reported transfer/);
 assert.match(await h.report(),/One self-reported transfer/);
 h.pick('mark','missed');
 assert.doesNotMatch(await h.report(),/One self-reported transfer/);
 h.pick('relation','repeat');assert.match(h.year('evidence').textContent,/rehearsal/);
});
test('cross-year replay in one review cannot count as fresh transfer after reset',async()=>{
 const h=await yearHarness();h.follow();h.year('answered').click();
 const old=h.year('relation');h.year('reset').click();h.follow();h.year('answered').click();
 old.value='changed';old.fire('change');
 assert.equal(h.year('relation').value,'pending');
 h.pick('relation','changed');h.pick('mark','correct');h.pick('explained',true);
 assert.match(await h.report(),/rehearsal/);
 assert.doesNotMatch(await h.report(),/One self-reported transfer/);
});
test('cross-year changed-condition guess cannot count as transfer, blank has no comparator',async()=>{
 const h=await yearHarness();h.follow();h.year('guessed').click();h.pick('mark','correct');
 h.pick('relation','changed');h.pick('explained',true);
 assert.match(h.year('evidence').textContent,/guess cannot confirm/);
 h.year('reset').click();h.follow();h.year('blank').click();
 assert.equal(h.year('relation'),undefined);
});
