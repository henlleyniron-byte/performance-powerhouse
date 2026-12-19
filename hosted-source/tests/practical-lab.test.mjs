import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const base=new URL('../public/',import.meta.url),read=p=>readFileSync(new URL(p,base),'utf8'),c=JSON.parse(read('practical-lab/practical-lab-catalog-v3.json'));
function setup(){const x=vm.createContext({URL,Intl,Date,console});vm.runInContext(read('powerhouse/verification.js'),x);vm.runInContext(read('practical-lab/model.js'),x);return x.PowerhousePractical;}
const M=setup(),clone=o=>JSON.parse(JSON.stringify(o)),activity=id=>c.activities.find(a=>a.id===id),today=M.day();
function attempt(n,score=0,extra={}){return {id:'pl-'+n,date:today,at:new Date().toISOString(),answer:'Synthetic disposable answer with reasoning and a limitation.',question:activity('bio-001').recall_question,criteria:[score>0,score>1,score>2],score,errorFamily:score===3?'none':'concept',stage:'original',chainId:'',unaided:true,guessed:false,novelQuestion:false,...extra};}
function original(p,id,n,score=0){return M.addAttempt(p,c,id,attempt(n,score,{question:activity(id).recall_question}));}
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),data};};
test('all supplied records, counts, exact NIE sequences and split Physics IDs validate',()=>{assert.equal(M.catalog(c),c);assert.equal(new Set(c.activities.map(a=>a.id)).size,126);assert.equal(activity('phy-21-1').nie_number,'21.1');assert.equal(activity('phy-21-2').nie_number,'21.2');assert.equal(activity('phy-21-1').nie_print_page,47);assert.equal(activity('phy-21-2').nie_print_page,51);for(const mutate of [q=>q.activities.pop(),q=>q.activities[1].id=q.activities[0].id,q=>q.activities[0].handbook_url='javascript:alert(1)',q=>q.activities[0].nie_number=1,q=>q.activities[1].recall_question='',q=>q.activities[0].lab_procedure_included=true]){const q=clone(c);mutate(q);assert.throws(()=>M.catalog(q));}});
test('CSV index agrees with all 126 JSON IDs, titles, number strings and printed pages',()=>{const csv=read('practical-lab/practical-lab-index-v3.csv');const parse=line=>{const out=[];let val='',inside=false;for(let i=0;i<line.length;i++){if(line[i]==='"'){if(inside&&line[i+1]==='"'){val+='"';i++;}else inside=!inside;}else if(line[i]===','&&!inside){out.push(val);val='';}else val+=line[i];}out.push(val);return out;};const lines=csv.trim().split(/\r?\n/),headers=parse(lines.shift().replace(/^\uFEFF/,'')),rows=lines.map(line=>Object.fromEntries(parse(line).map((v,i)=>[headers[i],v])));assert.equal(rows.length,126);for(const row of rows){const a=activity(row.id);assert.ok(a);for(const k of ['subject','nie_number','title','nie_print_page'])assert.equal(String(a[k]),row[k],a.id+' '+k);}});
test('0/3, 1/3, 2/3 and 3/3 survive storage reload and never become performed evidence',()=>{const s=storage(),st=M.store(s,c);let p=st.get();for(let score=0;score<4;score++)p=original(p,'bio-001',String(score),score);st.save(p);const restored=M.store(s,c).get();assert.deepEqual(Array.from(restored.records['bio-001'].attempts,t=>t.score),[0,1,2,3]);assert.equal(restored.records['bio-001'].mode,'');assert.equal(s.data.size,1);});
test('P requires deliberate truth confirmation and actual date; D requires teacher dataset reference',()=>{let p=M.blank(c);p.records['bio-001']=M.record(p,activity('bio-001'));for(const bad of [{mode:'P'},{mode:'P',performedDate:today},{mode:'P',performedDate:'2099-01-01',performanceConfirmed:true},{mode:'D'}]){const q=clone(p);Object.assign(q.records['bio-001'],bad);assert.throws(()=>M.validate(q,c));}Object.assign(p.records['bio-001'],{mode:'P',performedDate:today,performanceConfirmed:true});M.validate(p,c);});
test('a reattempt and failed checks cannot close unrelated errors; exact original IDs are enforced',()=>{let p=M.blank(c);p=original(p,'bio-001','a');p=original(p,'bio-002','b');const unrelated=JSON.stringify(p.records['bio-002']);const chain=p.records['bio-001'].chains['pl-a'];Object.assign(chain,{repair:'Narrow synthetic repair',markingSource:'Teacher verified reference'});p=M.addAttempt(p,c,'bio-001',attempt('re',3,{stage:'reattempt',chainId:'pl-a'}));assert.equal(p.records['bio-001'].chains['pl-a'].reattemptId,'pl-re');assert.equal(M.assess(p.records['bio-001'],p.records['bio-001'].chains['pl-a']).stage,'transfer');assert.equal(JSON.stringify(p.records['bio-002']),unrelated);assert.throws(()=>M.addAttempt(p,c,'bio-002',attempt('wrong',3,{stage:'reattempt',chainId:'pl-a'})));const forged=clone(p);forged.records['bio-002'].chains['pl-b'].reattemptId='pl-re';assert.throws(()=>M.validate(forged,c));});
test('transfer must be new and delayed retest must wait seven days; familiar or assisted answers cannot pass',()=>{let p=original(M.blank(c),'bio-001','origin');Object.assign(p.records['bio-001'].chains['pl-origin'],{repair:'Narrow repair',markingSource:'Verified teacher reference'});assert.throws(()=>M.addAttempt(p,c,'bio-001',attempt('assisted',3,{stage:'reattempt',chainId:'pl-origin',unaided:false})));p=M.addAttempt(p,c,'bio-001',attempt('recheck',3,{stage:'reattempt',chainId:'pl-origin'}));assert.throws(()=>M.addAttempt(p,c,'bio-001',attempt('familiar',3,{stage:'transfer',chainId:'pl-origin',novelQuestion:true})));p=M.addAttempt(p,c,'bio-001',attempt('transfer',3,{stage:'transfer',chainId:'pl-origin',novelQuestion:true,question:'A different verified synthetic transfer question'}));assert.throws(()=>M.addAttempt(p,c,'bio-001',attempt('tooearly',3,{stage:'delayed',chainId:'pl-origin',novelQuestion:true,question:'A new delayed question'})));assert.equal(M.queue(p)[0].stage,'delayed');});
test('completed chronological chain reuses Powerhouse rules and leaves core keys byte-identical',()=>{const s=storage();for(const key of ['al_performance_powerhouse_v4','al_performance_powerhouse_v3','al_performance_powerhouse_physics_intelligence_v1','alpp_verification_chains_v7'])s.setItem(key,'PRIVATE-UNTOUCHED-'+key);const old=[...s.data];let p=original(M.blank(c),'bio-001','old');const ago=n=>new Date(Date.parse(today+'T00:00:00Z')-n*86400000).toISOString().slice(0,10);p.records['bio-001'].attempts[0].date=ago(9);Object.assign(p.records['bio-001'].chains['pl-old'],{repair:'Narrow repair',markingSource:'Verified source',confirmSkill:true});p=M.addAttempt(p,c,'bio-001',attempt('reold',3,{date:ago(9),stage:'reattempt',chainId:'pl-old'}));p=M.addAttempt(p,c,'bio-001',attempt('trold',3,{date:ago(8),stage:'transfer',chainId:'pl-old',novelQuestion:true,question:'Different synthetic unseen transfer question'}));p=M.addAttempt(p,c,'bio-001',attempt('deold',3,{stage:'delayed',chainId:'pl-old',novelQuestion:true,question:'Different synthetic delayed question'}));assert.equal(M.assess(p.records['bio-001'],p.records['bio-001'].chains['pl-old']).stage,'retained');M.store(s,c).save(p);for(const [key,raw] of old)assert.equal(s.getItem(key),raw);});
test('corruption and future/unknown imported progress cannot overwrite original bytes',()=>{const s=storage();s.setItem(M.KEY,'{"damaged"');assert.throws(()=>M.store(s,c));assert.equal(s.getItem(M.KEY),'{"damaged"');let p=original(M.blank(c),'bio-001','x');for(const edit of [q=>q.records.unknown=q.records['bio-001'],q=>q.records['bio-001'].attempts[0].score=3,q=>q.records['bio-001'].attempts[0].date='2099-01-01',q=>q.records['bio-001'].attempts[0].criteria=['true',false,false]]){const q=clone(p);edit(q);assert.throws(()=>M.validate(q,c));}});
test('multitab and quota failures preserve last committed progress and recovery bytes',()=>{const s=storage(),first=M.store(s,c),second=M.store(s,c);first.save(original(first.get(),'bio-001','one'));assert.throws(()=>second.save(second.get()),/Another tab/);const before=s.getItem(M.KEY),st=M.store(s,c);const set=s.setItem;s.setItem=(key,v)=>{if(key===M.KEY)throw Error('Quota');set(key,v);};assert.throws(()=>st.save(original(st.get(),'bio-002','two')));assert.equal(s.getItem(M.KEY),before);assert.equal(s.getItem(M.KEY+'_recovery'),before);});
test('public content remains immutable, searchable and split references never overwrite',()=>{const hash=JSON.stringify(c);let p=original(M.blank(c),'phy-21-1','one');p=original(p,'phy-21-2','two');assert.equal(Object.keys(p.records).length,2);assert.equal(M.search(c,'21.1','physics').length,1);assert.equal(M.search(c,'21.2','physics').length,1);assert.ok(M.search(c,'control','biology').length);assert.equal(JSON.stringify(c),hash);});
test('same-origin PWA caches catalog/shell, preserves DB bypass and never clears localStorage',()=>{const sw=read('sw.js');for(const name of ['index.html','model.js','app.js','styles.css','practical-lab-catalog-v3.json'])assert.ok(sw.includes('./practical-lab/'+name));assert.match(sw,/url\.pathname\.startsWith\('\/api\/'\)/);assert.doesNotMatch(sw,/localStorage|indexedDB\.deleteDatabase|caches\.delete\(key\).*localStorage/);});
test('all-module recovery includes original practical bytes; old backup modules remain byte-identical',()=>{const x=vm.createContext({Intl,Date});vm.runInContext(read('powerhouse/launchpad-model.js'),x);const L=x.PowerhouseLaunchpad,s=storage();s.setItem(M.KEY,JSON.stringify(original(M.blank(c),'bio-001','backup')));s.setItem('al_performance_powerhouse_v4','{"attempts":[{"id":"old"}],"retests":[{"id":"keep"}]}');const view=L.read(s),bundle=L.bundle(view);assert.equal(bundle.entries.find(e=>e.key===M.KEY).raw,s.getItem(M.KEY));assert.equal(bundle.entries.find(e=>e.key==='al_performance_powerhouse_v4').raw,s.getItem('al_performance_powerhouse_v4'));assert.equal(M.validate(JSON.parse(bundle.entries.find(e=>e.key===M.KEY).raw),c).records['bio-001'].attempts[0].score,0);});
test('service worker installs complete asset set and returns cached Lab/catalog during an actual fetch failure', async () => {
  const callbacks = {};
  const stored = new Map();
  const cleared = [];
  const origin = 'https://test.invalid';
  const urlOf = req => typeof req === 'string' ? new URL(req, origin).href : req.url;
  let failNetwork = false;
  const cache = {
    async addAll(requests) {
      for (const request of requests) {
        const url = new URL(urlOf(request));
        assert.equal(url.origin, origin);
        const path = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
        assert.doesNotThrow(() => readFileSync(new URL(path, base)), path);
        stored.set(url.href, new Response('cached ' + url.pathname));
      }
    },
    put: async (req, res) => stored.set(urlOf(req), res),
  };
  const worker = vm.createContext({
    URL, Response, AbortController, setTimeout, clearTimeout,
    // A worker resolves relative asset paths against the script URL. Node has no such base.
    Request: class extends Request {
      constructor(input, options) {
        super(new URL(input, origin), options);
      }
    },
    self: {
      location: { origin },
      addEventListener: (name, cb) => { callbacks[name] = cb; },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      keys: async () => ['powerhouse-old', 'unrelated-cache'],
      delete: async key => cleared.push(key),
      match: async req => stored.get(urlOf(req)),
    },
    fetch: async () => {
      if (failNetwork) throw Error('offline');
      return new Response('online');
    },
  });
  vm.runInContext(read('sw.js'), worker);
  for (const name of ['install', 'activate']) {
    let work;
    callbacks[name]({ waitUntil: promise => { work = promise; } });
    await work;
  }
  assert.deepEqual(cleared, ['powerhouse-old']);
  failNetwork = true;
  for (const path of ['/practical-lab/', '/practical-lab/practical-lab-catalog-v3.json']) {
    let result;
    callbacks.fetch({
      request: { url: origin + path, method: 'GET', mode: 'navigate' },
      respondWith: promise => { result = promise; },
      waitUntil: () => {},
    });
    assert.equal(await (await result).text(), 'cached ' + path);
  }
  let intercepted = false;
  callbacks.fetch({
    request: { url: origin + '/api/powerhouse', method: 'GET' },
    respondWith: () => { intercepted = true; },
  });
  assert.equal(intercepted, false);
});
test('every printed-page reference agrees with the separately checked primary NIE index tables',()=>{const audit=JSON.parse(readFileSync(new URL('../docs/practical-lab/source-audit.json',import.meta.url),'utf8'));for(const check of audit.source_reference_checks){assert.deepEqual(c.activities.filter(a=>a.subject===check.subject).map(a=>a.nie_print_page),check.verified_print_pages);assert.equal(c.source_handbooks[check.subject],check.url);}});
