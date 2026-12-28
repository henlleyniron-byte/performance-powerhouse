(function(root){'use strict';
 // Index once for this render or export. Never retain a ledger across renders.
 function forLedger(attempts,retests,snapshot,today,assess) {
  const rules=root.PowerhouseEvidence;
  const links=rules.completedLinks?.(retests)||Object.create(null);
  const groups=new Map(), cache=new Map(), ids=new Set(attempts.map(a=>a.id));
  for(const row of retests){
   if(!groups.has(row.sourceAttemptId)) groups.set(row.sourceAttemptId,[]);
   groups.get(row.sourceAttemptId).push(row);
  }
  const blocked=(source,label)=>({kind:'repair',label,next:'Inspect the original evidence in Repairs before using this result.',source});
  return attempt=>{
   if(!snapshot?.readable||!snapshot.records)return blocked(attempt.id,'Verification records unavailable');
   const claims=[attempt.sourceAttemptId,attempt.chainId,links[attempt.id]].filter(x=>x!=null&&x!=='');
   const source=claims.length?claims[0]:attempt.id;
   if(!source||!ids.has(source)||claims.some(x=>x!==source))return blocked(attempt.id,'Check the original link');
   if(cache.has(source))return cache.get(source);
   const chains=snapshot.records;
   const chain=Object.hasOwn(chains,source)?chains[source]:null;
   if(chain){
    if(!assess||chain.originalId!==source)return blocked(source,'Verification needs review');
    const result=assess(chain,attempts,today,links);
    const {stage,label,next,due,waiting}=result;
    let value;
    if(stage==='delayed'){
     value=waiting===false&&due&&due<=today
       ? {kind:'ready',label:'Delayed retest ready',next,source}
       : {kind:'waiting',label:due?'Delayed retest from '+due:label,next,source};
    }else{
     const kinds={retained:'retained',transfer:'transfer',reattempt:'reattempt'};
     value={kind:kinds[stage]||'repair',label,next,source};
    }
    cache.set(source,value);return value;
   }
   const checks=groups.get(source)||[];
   const due=rules.actionableRetests(checks).find(row=>row.due<=today);
   if(due)return {kind:'ready',label:due.stage===1?'Fresh transfer ready':'Delayed retest ready',next:'Inspect the source and perform an independent marked check. Scheduling is not completion.',source};
   if(checks.some(row=>!rules.hasProof(row)))return {kind:'waiting',label:'Retest scheduled · eligibility pending',next:'Check the due date and preceding transfer evidence before claiming a result.',source};
   if(checks.some(row=>row.completedAt&&row.completedAt<=today))return {kind:'recorded',label:'Retest completion recorded',next:'Inspect its actual linked attempt. A completion date alone does not establish mastery.',source};
   if(attempt.error||Number(attempt.earned)<Number(attempt.total)||Number(attempt.guesses)>0)return {kind:'repair',label:'Diagnosis / repair evidence needed',next:'Review the scheme, name one weakness and link the independent follow-up.',source};
   return {kind:'recorded',label:'Marked attempt recorded',next:'This result applies to the marked question only.',source};
  };
 }
 function status(attempt,attempts,retests,chains,today,assess){
  return forLedger(attempts,retests,{readable:true,records:chains||{}},today,assess)(attempt);
 }
 root.PowerhouseRecordReview={status,forLedger};
 if(typeof module!=='undefined')module.exports=root.PowerhouseRecordReview;
})(globalThis);
