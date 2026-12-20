import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const path=process.env.STUDY_LIBRARY_PATH;
function model(){const c=vm.createContext({URL,Date,crypto:webcrypto});for(const f of ['science-model.js','model.js'])vm.runInContext(readFileSync(new URL('../public/study-library/'+f,import.meta.url),'utf8'),c);return c.StudyLibrary;}
// A transaction harness exercises failure/concurrent-tab boundaries; it is not browser QA.
function storage(options={}){
 const missing=Symbol('missing');
 let saved=Object.hasOwn(options,'initial')?options.initial:missing,opens=0,closes=0;
 function transaction(store,mode){
  assert.equal(store,'library');
  let pending=saved,aborted=false;
  const tx={db:{objectStoreNames:['library']},objectStore:()=>api,abort(){
   aborted=true;
   setImmediate(()=>tx.onabort?.());
  }};
  function commit(){
   if(aborted)return;
   if(mode==='readwrite')saved=pending;
   tx.oncomplete?.();
  }
  function read(key,result){
   assert.equal(key,'owner-import');
   const request={};
   setImmediate(()=>{request.result=result;request.onsuccess?.();setImmediate(commit);});
   return request;
  }
  const api={
   keyPath:null,autoIncrement:false,indexNames:[],
   get:key=>read(key,saved===missing?undefined:saved),
   openCursor:key=>read(key,saved===missing?null:{value:saved}),
   put(value,key){
    assert.equal(key,'owner-import');
    if(options.quota){tx.error=new Error('Quota exceeded');tx.abort();}
    else pending=value;
   },
   delete(key){assert.equal(key,'owner-import');pending=missing;setImmediate(commit);}
  };
  return tx;
 }
 const factory={open(name){
  assert.equal(name,'henlley_study_library_v1');opens++;
  const request={};
  setImmediate(()=>{request.result={version:2,objectStoreNames:{contains:name=>name==='library'},close(){closes++;},transaction};request.onsuccess?.();});
  return request;
 }};
 return {factory,get saved(){return saved===missing?null:saved;},get present(){return saved!==missing;},get opens(){return opens;},get closes(){return closes;}};
}

function syntheticLibrary(){
 const counts={biology:10,chemistry:14,physics:11};
 const units={},records=[],diagnostics=[];
 for(const [subject,count] of Object.entries(counts)){
  units[subject]=Array.from({length:count},(_,i)=>({code:'U'+(i+1),name:'Synthetic unit',periods:0}));
  for(let question=1;question<=50;question++){
   const identity={subject,exam_year:2020,sitting_year:null,paper_part:'I',question_number:question,stable_id:subject+':2020:I:'+question+':'};
   const unit=units[subject][(question-1)%count].code;
   records.push({...identity,subpart:'',classification_status:'PROVISIONAL',concept_focus_paraphrase:'Synthetic test data',principal_unit:unit,answer_status:'WITHHELD',official_paper_verified:false});
   if(question<=count*2){
    const set=question<=count?'A':'B',position=(question-1)%count+1;
    diagnostics.push({...identity,set,position,position_id:subject+':'+set+':'+position,principal_unit:unit,answer_status:'WITHHELD',official_paper_verified:false});
   }
  }
 }
 const science_package={schema:'powerhouse-science-package',schema_version:1,dataset_version:'synthetic',units,records,diagnostics,counts:{biology:50,chemistry:50,physics:50},merge_decisions:[],source_register:[],paper2:[],original_practice:[],limitations:[]};
 const resource={id:'fixture',title:'Synthetic document',subject:'all',kind:'document',status:'synthetic',text:'',modified_at:'',captured_at:'2025-01-01',sha256:'',url:'https://nie.lk/',tables:[]};
 return {schema:'henlley-study-library',schema_version:1,captured_at:'2025-01-01',title:'Synthetic',scope:'Storage testing',resources:[resource],heatmaps:[],review_notes:[],science_package};
}
const corpusTest=(name,fn)=>test(name,{skip:!path},fn);
corpusTest('browser save/load keeps the private package and guards stale writers',async()=>{const m=model(),p=JSON.parse(readFileSync(path,'utf8')),s=storage();const rev=await m.save(p,null,s.factory);assert.equal((await m.readSaved(s.factory)).revision,rev);assert.equal(s.saved.package.resources.length,47);await assert.rejects(m.save(p,null,s.factory),/changed|not been loaded/);assert.equal(s.saved.revision,rev);const next=await m.save(p,rev,s.factory);assert.notEqual(next,rev);assert.equal(s.saved.revision,next);assert.equal(s.opens,s.closes);});
corpusTest('quota failure preserves the previous copy and removal touches only the library record',async()=>{const m=model(),p=JSON.parse(readFileSync(path,'utf8')),old={revision:'old',package:p},s=storage({quota:true,initial:old});await assert.rejects(m.save(p,'old',s.factory),/Quota/);assert.equal(s.saved,old);await m.forget('old',s.factory);assert.equal(s.saved,null);assert.equal(s.opens,s.closes);});
test('unreadable saved data is returned without automatic replacement',async()=>{const m=model(),s=storage({initial:{revision:'broken',package:{schema:'unknown'}}});const raw=await m.readSaved(s.factory);assert.throws(()=>m.validate(raw.package));assert.equal(s.saved,raw);});

test('an existing unversioned entry cannot be replaced by a first save',async()=>{
 const m=model(),p=syntheticLibrary();
 for(const entry of [null,undefined,false,0,'',{package:p},{revision:'',package:p}]){
  const s=storage({initial:entry});
  await assert.rejects(m.save(p,null,s.factory),/preserved/);
  assert.equal(s.present,true);
  assert.equal(s.saved,entry);
 }
});

test('unreadable packages and unrecognised envelopes survive both mutations',async()=>{
 const m=model(),p=syntheticLibrary();
 for(const entry of [{revision:'old',package:{schema:'future'}},{revision:'old',package:p,futureField:1}]){
  const s=storage({initial:entry});
  await assert.rejects(m.save(p,'old',s.factory),/preserved/);
  await assert.rejects(m.forget('old',s.factory),/preserved/);
  assert.equal(s.saved,entry);
  assert.equal(s.opens,s.closes);
 }
});

test('only the loaded revision may be removed, and stale saves cannot resurrect a deletion',async()=>{
 const m=model(),p=syntheticLibrary(),s=storage();
 const first=await m.save(p,null,s.factory),second=await m.save(p,first,s.factory);
 for(const token of [null,first]){
  await assert.rejects(m.forget(token,s.factory),/changed|not been loaded/);
  assert.equal(s.saved.revision,second);
 }
 await m.forget(second,s.factory);
 assert.equal(s.present,false);
 await assert.rejects(m.save(p,second,s.factory),/changed/);
 assert.equal(s.present,false);
 assert.equal(s.opens,s.closes);
});

test('storage reads leave the database version unspecified and protected saves request version two',async()=>{
 const m=model(),p=syntheticLibrary(),s=storage(),versions=[];
 const spy={open(...args){versions.push(args[1]);return s.factory.open(...args);}};
 assert.equal(await m.readSaved(spy),null);
 const revision=await m.save(p,null,spy);
 await m.forget(revision,spy);
 assert.deepEqual(versions,[undefined,2,undefined]);
});

test('blocked version change aborts if the old connection eventually closes',async()=>{
 const m=model(),p=syntheticLibrary(),request={};
 let aborted=false;
 const pending=m.save(p,null,{open(){return request;}});
 request.onblocked();
 await assert.rejects(pending,/holding the saved library/);
 request.transaction={abort(){aborted=true;}};
 request.onupgradeneeded({oldVersion:1});
 assert.equal(aborted,true);
});

test('a failed write to a protected database leaves the previously saved library intact',async()=>{
 const m=model(),p=syntheticLibrary(),original={revision:'known',package:p};
 const s=storage({quota:true,initial:original});
 await assert.rejects(m.save(p,'known',s.factory),/Quota/);
 assert.equal(s.saved,original);
 assert.equal(s.opens,s.closes);
});
