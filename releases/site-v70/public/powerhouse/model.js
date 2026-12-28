(function(root){
  const day = value => { const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value || Date.now())); const get=t=>parts.find(p=>p.type===t).value; return `${get('year')}-${get('month')}-${get('day')}`; };
  const shift = (date,n) => new Date(Date.parse(date+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
  function summary(attempts,start,end) {
    const rows=attempts.filter(a=>a.date>=start&&a.date<=end);
    const total=rows.reduce((n,a)=>n+Number(a.total||0),0), earned=rows.reduce((n,a)=>n+Number(a.earned||0),0);
    const audited=rows.filter(a=>a.trustedEarned!=null&&a.trustedEarned!==''), trustedTotal=audited.reduce((n,a)=>n+Number(a.total||0),0);
    const errors={}; rows.forEach(a=>{if(a.error)errors[a.error]=(errors[a.error]||0)+Math.max(0,Number(a.total)-Number(a.earned))});
    return {rows,total,earned,accuracy:total?earned/total*100:null,trusted:trustedTotal?audited.reduce((n,a)=>n+Number(a.trustedEarned),0)/trustedTotal*100:null,audited:audited.length,days:new Set(rows.map(a=>a.date)).size,minutes:rows.reduce((n,a)=>n+Number(a.minutes||0),0),errors,clean:rows.filter(a=>a.unaided&&Number(a.earned)===Number(a.total)&&!a.error&&!Number(a.guesses||0)).length};
  }
  function validateAttempt(a,today) {
    const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
    if(!a.question?.trim())return 'Add a question or paper reference.';
    if(!validDate(today)||!validDate(a.date)||a.date>today)return 'Use a real calendar date for a completed attempt.';
    if(!Number.isFinite(a.earned)||!Number.isFinite(a.total)||a.total<=0||a.earned<0||a.earned>a.total)return 'Marks earned must be between zero and the marks available.';
    if(a.trustedEarned!==null&&(!Number.isFinite(a.trustedEarned)||a.trustedEarned<0||a.trustedEarned>a.earned))return 'Trusted marks must be between zero and raw marks.';
    if(!Number.isFinite(a.minutes)||a.minutes<=0||a.minutes>360)return 'Enter a duration between 1 and 360 minutes.';
    if(!Number.isInteger(a.items)||a.items<1||a.items>500||!Number.isInteger(a.guesses)||a.guesses<0||a.guesses>a.items)return 'Guessed items cannot exceed completed items.';
    if(a.earned<a.total&&!a.error)return 'Choose the dominant error family for the lost marks.';
    return '';
  }
  // Live form values are explicit. Preserve the existing reader for historical records.
  function parseCounts(itemText, guessText) {
    if (String(itemText ?? '').trim() === '') return {error:'Enter the number of completed items.'};
    if (String(guessText ?? '').trim() === '') return {error:'Enter the guessed or unsupported item count. Use 0 only if there were none.'};
    const items = Number(itemText), guesses = Number(guessText);
    if (!Number.isInteger(items) || items < 1 || items > 500 || !Number.isInteger(guesses) || guesses < 0 || guesses > items) {
      return {error:'Check the completed and guessed item counts. Guesses cannot exceed completed items.'};
    }
    return {items, guesses, error:''};
  }
  function parseMarks(earnedRaw,totalRaw) {
    const earnedText=String(earnedRaw??'').trim(), totalText=String(totalRaw??'').trim();
    if(!earnedText||!totalText)return {earned:null,total:null,error:'Marking is unavailable. Enter marks only after strict marking; no zero was recorded.'};
    const earned=Number(earnedText), total=Number(totalText);
    if(!Number.isFinite(earned)||!Number.isFinite(total)||total<=0||earned<0)return {earned:null,total:null,error:'Enter valid earned and available marks.'};
    return {earned,total,error:''};
  }
  // Elapsed minutes are a suggestion only. Sub-minute work stays blank.
  function checkTime(minutes, start, now) {
    if (![5,10,15].includes(minutes) || !Number.isFinite(start) || !Number.isFinite(now) || now < start) return null;
    const limit = minutes * 60;
    const elapsed = Math.min(limit, Math.floor((now - start) / 1000));
    return {elapsed, remaining:limit - elapsed, finished:elapsed === limit,
      logMinutes:elapsed < 60 ? null : Math.round(elapsed / 60)};
  }
  // Call only with the evidence-checked schedule and verified transfer map.
  function timedTarget(row, source, today, transfer) {
    if (!row || !source || row.evidenceConflict || row.completedByAttemptId ||
        ![1,2].includes(row.stage) || typeof source.id !== 'string' || !source.id || source.id !== row.sourceAttemptId ||
        typeof source.topicKey !== 'string' || source.topicKey !== row.topicKey || !['biology','chemistry','physics'].includes(source.subject) ||
        !source.topicKey.startsWith(source.subject + '|') || typeof source.question !== 'string' || !source.question.trim() ||
        ['reattempt','fresh-transfer','delayed-retest'].includes(source.type)) return null;
    const valid = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
    if (![source.date,row.due,today].every(valid) || row.due > today) return null;
    const days = (later, earlier) => (Date.parse(later) - Date.parse(earlier)) / 86400000;
    if (days(today,source.date) < 3) return null;
    if (row.stage === 2 && (!transfer?.completedByAttemptId || transfer.sourceAttemptId !== source.id ||
        transfer.stage !== 1 || transfer.topicKey !== source.topicKey || !valid(transfer.completedAt) ||
        days(transfer.completedAt,source.date) < 3 || days(today,transfer.completedAt) < 4)) return null;
    return {id:source.id, type:row.stage === 1 ? 'fresh-transfer' : 'delayed-retest', topic:source.topicKey, due:row.due};
  }
  root.PowerhouseModel=Object.freeze({day,shift,summary,validateAttempt,parseMarks,parseCounts,checkTime,timedTarget});
})(globalThis);
