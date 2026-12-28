// The tally is a temporary calculator. Only the ordinary attempt editor owns a draft.
(function (root) {
  'use strict';
  const labels = Object.freeze({right:'Correct', wrong:'Wrong', guessRight:'Guessed right', guessWrong:'Guessed wrong', clear:'Unmarked'});
  const marks = x => typeof x === 'string' && /^(?:\d+|\d*\.50*|\d+\.0+)$/.test(x.trim()) && Number(x) <= 1000 ? Number(x) : null;
  function score(mode, rows) {
    const mcq = mode === 'mcq';
    if ((!mcq && mode !== 'written') || !Array.isArray(rows) || rows.length < 1 || rows.length > (mcq ? 50 : 20)) return null;
    let earned = 0, total = 0, guesses = 0, marked = 0;
    const lost = [], guessed = [];
    for (let i = 0; i < rows.length; ++i) {
      const entry = rows[i];
      let got, max, guess;
      if (mcq) {
        if (typeof entry !== 'string' || !Object.hasOwn(labels,entry) || entry === 'clear') continue;
        got = Number(entry === 'right' || entry === 'guessRight');
        max = 1;
        guess = entry === 'guessRight' || entry === 'guessWrong';
      } else {
        got = marks(entry?.earned);
        max = marks(entry?.total);
        if (got === null || !max || got > max || !['yes','no'].includes(entry?.guessed)) continue;
        guess = entry.guessed === 'yes';
      }
      ++marked;
      if (got < max) lost.push(i+1);
      if (guess) { ++guesses; guessed.push(i+1); }
      earned += got;
      total += max;
    }
    const complete = marked === rows.length;
    return {complete,marked,items:rows.length,earned:complete?earned:null,total:complete?total:null,guesses,lost,guessed};
  }
  // This report is derived only from an explicitly completed tally. No storage writes.
  function diagnostics(mode, rows, first=1) {
    const result=score(mode,rows);
    const mcq=mode==='mcq';
    if (!result?.complete || !Number.isInteger(first) || first<1 ||
        (mcq ? first+rows.length-1>50 : first!==1)) return null;
    const items=rows.map((row,i)=>{
      const n=first+i;
      const guessed=result.guessed.includes(i+1);
      const max=mcq?1:marks(row.total);
      const got=mcq?Number(!result.lost.includes(i+1)):marks(row.earned);
      const lost=max-got;
      return {n,got,max,lost,guessed,kind:lost?(guessed?'both':'miss'):(guessed?'guess':'full')};
    });
    const blocks=[];
    for(const item of items) {
      const bucket=mcq?Math.floor((item.n-1)/10):0;
      let b=blocks.at(-1);
      if (!b || b.bucket!==bucket) {
        b={bucket,start:item.n,end:item.n,earned:0,total:0,loss:0,guessed:0,review:0};
        blocks.push(b);
      }
      b.end=item.n; b.earned+=item.got; b.total+=item.max; b.loss+=item.lost;
      if(item.guessed) b.guessed++;
      if(item.kind!=='full') b.review++;
    }
    const flagged=items.filter(item=>item.kind!=='full');
    const fullGuesses=flagged.filter(item=>item.kind==='guess').length;
    const guessedLosses=flagged.filter(item=>item.kind==='both').length;
    const losses=flagged.filter(item=>item.lost>0);
    return {items,blocks,flagged,fullGuesses,guessedLosses,
      firstLoss:losses[0]?.n??null,firstFullGuess:flagged.find(t=>t.kind==='guess')?.n??null,
      marksLost:result.total-result.earned,
      largestLoss:losses.reduce((top,t)=>!top || t.lost>top.lost?t:top,null)};
  }
  if (!root.document) { root.PowerhouseTally = Object.freeze({score,diagnostics}); return; }
  root.powerhouseMountPrivate?.(() => {
    const byId = id => document.getElementById(id);
    const actions = document.querySelector('#panel-command .practice-actions');
    const native = byId('attempt-dialog');
    if (!actions || !native || !root.PowerhouseAttemptDraft?.recoveryStatus || !root.PowerhouseCoreStore || byId('paper-tally-open')) return;
    const open = document.createElement('button');
    open.id = 'paper-tally-open';
    open.type = 'button';
    open.className = 'secondary-btn';
    open.textContent = 'Mark by question';
    actions.append(open);
    const panel = document.createElement('dialog');
    panel.id = 'paper-tally';
    panel.setAttribute('aria-labelledby','tally-title');
    document.body.append(panel);
    const privateView = () => open.isConnected && panel.isConnected && native.isConnected &&
      !shareSafeMode && !root.__POWERHOUSE_SHARE_SAFE__ && !document.body.classList.contains('share-safe') &&
      !new URL(location.href).searchParams.getAll('share').includes('1');
    const available = () => privateView() && !native.open && !root.PowerhouseCoreStore.readOnly &&
      root.PowerhouseAttemptDraft.recoveryStatus() === null;
    let rows = [], mode = '', tool = '', changed = false, first=1, history=[];
    function purge() {
      rows = []; tool = mode = ''; changed = false; first=1; history=[];
      panel.replaceChildren();
      if (panel.open) panel.close();
    }
    function dismiss() {
      if (!changed || !privateView() || confirm('Discard this temporary tally? No attempt has been recorded.')) purge();
    }
    panel.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    panel.addEventListener('close', () => { if (!panel.open) purge(); });
    document.addEventListener('powerhouse-share-state', purge);
    root.addEventListener('pagehide', purge);
    const heading = '<div class="tally-heading"><h2 id="tally-title">Mark by question</h2><button type="button" data-dismiss>Close</button></div>';
    open.onclick = () => {
      if (!privateView() || panel.open || native.open) return;
      if (!available()) { byId('practice-record')?.click(); return; }
      panel.innerHTML = heading +
        '<p>Use one topic per attempt. For a mixed paper, use <a href="./paper-analysis/#practice-packet">Paper analysis</a> or tally one section at a time.</p>' +
        '<p>This grid is temporary. Only totals, item count and guess count go to your attempt form. Closing or sharing clears the grid.</p>' +
        '<div class="tally-setup"><label>Format<select id="tally-mode"><option value="mcq">MCQs</option><option value="written">Written parts</option></select></label>' +
        '<label id="tally-first-wrap">First question<input id="tally-first" type="number" value="1" min="1" max="50" step="1" required></label><label><span id="tally-size">Question count</span><input type="number" id="tally-count" min="1" max="50" step="1" required value="50"></label></div>' +
        '<div id="tally-presets" role="group" aria-label="Choose an MCQ range"><span>Quick selection</span>'+
        [0,1,11,21,31,41].map(start=>'<button type="button" data-range="'+start+'">'+(start?'Q'+start+'–'+(start+9):'All 50')+'</button>').join('')+'</div>' +
        '<p id="tally-range-note" role="status"></p>' +
        '<button id="tally-start" class="primary-btn" type="button">Start tally</button>';
      byId('tally-mode').onchange = () => {
        const mcq = byId('tally-mode').value === 'mcq';
        byId('tally-size').textContent = mcq?'Question count':'Parts (1–20)';
        byId('tally-first-wrap').hidden=byId('tally-presets').hidden=!mcq;
        byId('tally-first').value='1';
        byId('tally-count').max = mcq?'50':'20';
        byId('tally-count').value = mcq?'50':'2';
        rangeStatus();
      };
      for (const id of ['tally-count','tally-first']) byId(id).oninput=rangeStatus;
      rangeStatus();
      panel.showModal();
    };
    function rangeStatus() {
      const count=byId('tally-count'), field=byId('tally-first'), mcq=byId('tally-mode').value==='mcq';
      const start=field.valueAsNumber, size=count.valueAsNumber;
      count.setCustomValidity('');
      const status=byId('tally-range-note');
      if(!mcq){status.textContent='Use half marks where the scheme allows them.';return;}
      const valid=field.validity.valid && count.validity.valid;
      if(valid && start+size>51) count.setCustomValidity('This range goes beyond Q50. Enter at most '+(51-start)+' questions.');
      status.textContent=!valid?'Enter a first question and count from 1 to 50.':count.validationMessage||
        ('Marking Q'+start+(size===1?'':'–'+(start+size-1))+' · Enter the paper reference when you save.');
    }
    function firstGap() {
      const index=rows.findIndex(row=>!score(mode,[row])?.complete);
      if (index < 0) return null;
      const number=index+first;
      if (mode==='mcq') return {number,field:'question',message:'Question '+number+' needs a result.'};
      const row=rows[index], earned=marks(row.earned), total=marks(row.total);
      const prefix='Part '+number+' · ';
      if (earned===null) return {number,field:'earned',message:prefix+'Enter 0 to 1000 marks in steps of 0.5.'};
      if (!total) return {number,field:'total',message:prefix+'Enter 0.5 to 1000 available marks in steps of 0.5.'};
      if (earned>total) return {number,field:'earned',message:prefix+'Marks earned exceed the available marks.'};
      return {number,field:'guessed',message:prefix+'Choose whether you guessed.'};
    }
    function jump(number,field) {
      const target=mode==='mcq'?panel.querySelector('[data-q="'+number+'"]'):
        panel.querySelector('[data-part="'+number+'"] [data-'+field+']');
      if (!target) return;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'center',inline:'nearest'});
    }
    function disarm() {
      tool='';
      panel.querySelectorAll('[data-mark]').forEach(b=>b.setAttribute('aria-pressed','false'));
    }
    function renderMcq(n,key) {
      rows[n-first]=key;
      const btn=panel.querySelector('[data-q="'+n+'"]');
      btn.dataset.result=key;
      btn.querySelector('small').textContent=({right:'✓',wrong:'×',guessRight:'✓?',guessWrong:'×?',clear:'–'})[key];
      btn.setAttribute('aria-label','Question '+n+', '+labels[key]);
    }
    function showHistory() {
      const undo=byId('tally-undo');
      if (!undo) return;
      undo.disabled=!history.length;
      undo.textContent=history.length?'Undo Q'+history.at(-1).n:'Undo';
    }
    function changeMark(n,key) {
      const old=rows[n-first];
      if (!Object.hasOwn(labels,key) || !old || old===key) return;
      if (history.length===100) history.shift();
      history.push({n,old});
      changed=true;
      renderMcq(n,key);
      update();
    }
    function undoMark() {
      if (mode!=='mcq'||!history.length) return;
      const {n,old}=history.pop();
      renderMcq(n,old);
      disarm();
      update();
      jump(n,'question');
      byId('tally-note').textContent='Restored Q'+n+' to '+labels[old]+'. Choose a tool to mark again.';
    }
    function focusReview(n) {
      disarm();
      jump(n,'earned');
      if (mode==='mcq') byId('tally-note').textContent='Reviewing Q'+n+'. Choose a marking tool to change it.';
    }
    function filterReview() {
      const value=byId('tally-filter').value;
      let visible=0;
      for (const btn of panel.querySelectorAll('[data-review]')) {
        const type=btn.dataset.kind;
        btn.hidden=!(value==='all'||(value==='loss'?(type==='miss'||type==='both'):type===value));
        if (!btn.hidden) visible++;
      }
      byId('tally-filter-count').textContent=visible+' shown';
    }
    function drawReport(report) {
      const mcq=mode==='mcq';
      const name=n=>(mcq?'Q':'Part ')+n;
      const count=report.flagged.length;
      const blockHost=byId('tally-blocks');
      blockHost.replaceChildren();
      const hint=byId('tally-plan');
      const next=report.firstLoss??report.firstFullGuess;
      if (report.firstLoss!==null) {
        hint.textContent='Start at '+name(next)+', the first loss in paper order. Cover the answer and '+(mcq?'explain the choice before looking at the options again.':'rewrite the missing marking point from memory.');
        if (!mcq&&report.largestLoss.n!==next) hint.textContent+=' The largest loss was '+name(report.largestLoss.n)+' (−'+report.largestLoss.lost+').';
      } else if (report.firstFullGuess!==null) {
        hint.textContent='Check '+name(next)+' without the answer. Full marks from a guess still need a fresh check.';
      } else {
        hint.textContent='No flagged items. Try one fresh question without notes before deciding the topic is secure.';
      }
      byId('tally-review').textContent=report.marksLost+' mark'+(report.marksLost===1?'':'s')+' lost · '+report.guessedLosses+(report.guessedLosses===1?' guessed item lost marks':' guessed items lost marks');
      if (mcq) {
        for (const b of report.blocks) {
          const line=document.createElement('div');
          line.className='tally-block';
          const title=document.createElement('span');
          title.textContent='Q'+b.start+(b.start===b.end?'':'–'+b.end);
          const strip=document.createElement('div');
          strip.className='tally-strip';
          for (const item of report.items.filter(i=>i.n>=b.start&&i.n<=b.end)) {
            const cell=document.createElement('span');
            cell.dataset.kind=item.kind;
            const label='Q'+item.n+' '+labels[rows[item.n-first]];
            cell.setAttribute('aria-label',label);
            cell.setAttribute('role','img');
            cell.title=label;
            cell.textContent=({full:'✓',miss:'×',both:'×?',guess:'✓?'})[item.kind];
            strip.append(cell);
          }
          const scoreLabel=document.createElement('b');
          scoreLabel.textContent=b.earned+'/'+b.total;
          line.append(title,strip,scoreLabel);
          blockHost.append(line);
        }
      }
      const legend=byId('tally-legend');
      legend.textContent=mcq?'✓ Correct   × Wrong   ? Guessed':'− Marks lost   ? Guessed';
      const options=byId('tally-filter');
      byId('tally-controls').hidden=!count;
      const buckets={all:count,loss:count-report.fullGuesses,guess:report.fullGuesses,both:report.guessedLosses};
      const names={all:'All flagged',loss:'Lost marks',guess:'Guessed with full marks',both:'Guessed with a loss'};
      for (const opt of options.options) {
        opt.textContent=names[opt.value]+' ('+buckets[opt.value]+')';
        opt.disabled=!buckets[opt.value];
      }
      if (!buckets[options.value]) options.value='all';
      const revisit=byId('tally-revisit');
      for (const item of report.flagged) {
        const btn=document.createElement('button');
        btn.type='button';btn.dataset.review=String(item.n);btn.dataset.kind=item.kind;
        btn.textContent=name(item.n)+(item.lost?(mcq?' ×':' −'+item.lost):mcq?' ✓':'')+(item.guessed?'?':'');
        btn.setAttribute('aria-label','Review '+(mcq?'question ':'part ')+item.n+(item.lost?', lost '+item.lost+' of '+item.max:' full marks')+(item.guessed?', guessed':''));
        revisit.append(btn);
      }
      filterReview();
    }
    function reviewNavigation(result) {
      const gap=firstGap(), summary=byId('tally-breakdown'), find=byId('tally-find');
      const noun=mode==='mcq'?'question':'part';
      find.hidden=!gap;
      byId('tally-report').hidden=!!gap;
      byId('tally-revisit').replaceChildren();
      byId('tally-blocks').replaceChildren();
      byId('tally-note').textContent='';
      showHistory();
      if (gap) {
        summary.textContent=gap.message;
        find.textContent='Go to '+noun+' '+gap.number;
        for(const id of ['tally-plan','tally-review','tally-filter-count'])byId(id).textContent='';
        byId('tally-filter').value='all';
        return;
      }
      const report=diagnostics(mode,rows,first);
      const flagged=report.flagged.length;
      summary.textContent=flagged?
        flagged+' '+noun+(flagged===1?'':'s')+' to revisit · '+result.lost.length+' with lost marks · '+report.fullGuesses+' with full marks but guessed.'
        :'All '+(noun==='question'?'questions':'parts')+' earned full marks without a recorded guess.';
      drawReport(report);
    }
    function update() {
      const result = score(mode,rows);
      if (!result) return;
      byId('tally-apply').disabled = !result.complete;
      byId('tally-status').textContent = result.complete
        ? result.earned + ' / ' + result.total + ' marks · ' + result.guesses + ' guessed'
        : result.marked + ' of ' + result.items + ' marked · Complete every ' + (mode==='mcq'?'question.':'part and its guess status.');
      byId('tally-jump-report').hidden=!result.complete;
      byId('tally-progress').value=result.marked;
      reviewNavigation(result);
    }
    function start() {
      const count = byId('tally-count');
      if (!count) return;
      rangeStatus();
      if (byId('tally-mode').value==='mcq'&&!byId('tally-first').reportValidity()) return;
      if (!count.reportValidity()) return;
      mode = byId('tally-mode').value;
      const mcq = mode === 'mcq';
      first=mcq?byId('tally-first').valueAsNumber:1;
      rows = Array.from({length:Number(count.value)},()=>mcq?'clear':{earned:'',total:'',guessed:''});
      if (!score(mode,rows)) return;
      panel.innerHTML = heading +
        (mcq ? '<p>Choose a result, then tap questions to mark them. Undo reverses your last change.</p>' +
          '<div class="tally-tools" role="group" aria-label="Choose a marking tool">' +
          Object.entries(labels).map(([key,label])=>'<button type="button" data-mark="'+key+'" aria-pressed="false">'+label+'</button>').join('')+'<button id="tally-undo" type="button" disabled>Undo</button></div>' :
          '<p>Enter marks in steps of 0.5 and specify whether each part was guessed. Use zero only for a marked zero.</p>') +
        '<div class="tally-progress-row"><p id="tally-status" role="status"></p><button type="button" id="tally-jump-report" hidden>See review</button></div>' +
        '<progress id="tally-progress" aria-label="Items marked" value="0" max="'+rows.length+'"></progress>' +
        '<div id="tally-note" role="status"></div><div id="tally-grid" class="'+mode+'"></div>' +
        '<section class="tally-navigator" aria-label="Review this set"><strong id="tally-breakdown" tabindex="-1" role="status"></strong>' +
        '<button type="button" id="tally-find" aria-describedby="tally-breakdown" hidden>Find unmarked</button>' +
        '<div id="tally-report" hidden><div id="tally-blocks"></div><p id="tally-legend"></p><p id="tally-review"></p>' +
        '<p id="tally-plan"></p><div id="tally-controls"><div class="tally-filter-row"><label for="tally-filter">Revisit</label><span id="tally-filter-count" role="status"></span></div>' +
        '<select id="tally-filter" aria-label="Show flagged items"><option value="all">All</option><option value="loss">Lost marks</option><option value="guess">Full marks guessed</option><option value="both">Guessed with a loss</option></select>' +
        '<div id="tally-revisit" role="group" aria-label="Review flagged items"></div></div></div></section>' +
        '<p>Review the totals before opening your draft. Only the totals and counts carry over. Keep your own paper for question numbers.</p>' +
        '<button class="primary-btn" type="button" id="tally-apply" disabled>Review in attempt form</button>';
      const grid = byId('tally-grid');
      grid.innerHTML = rows.map((_,i)=>{
        const n=i+first;
        if (mcq) return '<button type="button" data-q="'+n+'" aria-label="Question '+n+', unmarked">'+n+'<small>–</small></button>';
        return '<div data-part="'+n+'"><strong>Part '+n+'</strong>'+
          '<label>Earned<input type="number" inputmode="decimal" min="0" max="1000" step="0.5" required data-earned aria-label="Part '+n+' earned"></label>'+
          '<label>Available<input type="number" inputmode="decimal" min="0.5" max="1000" step="0.5" required data-total aria-label="Part '+n+' available"></label>'+
          '<label>Guessed?<select required data-guessed aria-label="Part '+n+' guessed"><option value="">Choose</option><option value="no">No</option><option value="yes">Yes</option></select></label></div>';
      }).join('');
      byId('tally-filter').onchange=()=>{if(privateView()&&panel.open)filterReview();};
      update();
      panel.scrollTop=0;
      panel.querySelector('[data-mark],[data-earned]')?.focus();
    }
    function readParts() {
      if (mode !== 'written') return;
      rows = [...panel.querySelectorAll('[data-part]')].map(div => ({
        earned:div.querySelector('[data-earned]').value, total:div.querySelector('[data-total]').value, guessed:div.querySelector('[data-guessed]').value
      }));
    }
    function apply() {
      readParts();
      const result=score(mode,rows);
      if (!result?.complete) { update(); return; }
      if (!available() || !openAttemptDialog('',mode==='mcq'?'mcq-set':'paper-section')) {
        byId('tally-status').textContent='Your saved work needs review. Keep these totals before closing, then check Record marked work.';
        return;
      }
      byId('marks-earned').value = String(result.earned);
      byId('marks-total').value = String(result.total);
      byId('attempt-items').value = String(result.items);
      byId('attempt-guesses').value = String(result.guesses);
      byId('attempt-topic').value = '';
      byId('attempt-confidence').value = '';
      byId('attempt-title').textContent = 'Check totals and choose one topic';
      purge();
      byId('marks-earned').dispatchEvent(new Event('input',{bubbles:true}));
      byId('attempt-subject').focus();
    }
    function refreshParts() {
      if (!privateView() || !panel.open || mode !== 'written') return;
      if (!byId('tally-grid')) return;
      changed = true; readParts(); update();
    }
    panel.addEventListener('input',e=>{if(e.target.hasAttribute('data-earned')||e.target.hasAttribute('data-total'))refreshParts();});
    panel.addEventListener('change',e=>{if(e.target.hasAttribute('data-guessed'))refreshParts();});
    panel.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if (!button || !panel.open || !privateView()) return;
      if (button.hasAttribute('data-dismiss')) return dismiss();
      if(button.hasAttribute('data-range')) {
        const value=Number(button.dataset.range);
        byId('tally-first').value=String(value||1);
        byId('tally-count').value=value?'10':'50';
        rangeStatus();return;
      }
      if (button.id==='tally-undo') return undoMark();
      if (button.id==='tally-jump-report') {
        disarm();
        const el=byId('tally-breakdown');
        el.focus({preventScroll:true});el.scrollIntoView({block:'start'});return;
      }
      if (button.id === 'tally-start') return start();
      if (button.id === 'tally-apply') return apply();
      if (button.id==='tally-find') {
        const gap=firstGap();
        if (gap) { disarm();jump(gap.number,gap.field); }
        return;
      }
      if (button.dataset.review) {
        focusReview(Number(button.dataset.review));
        return;
      }
      if (button.dataset.mark) {
        tool=button.dataset.mark;
        byId('tally-note').textContent='';
        panel.querySelectorAll('[data-mark]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      } else if (button.dataset.q) {
        if (!tool) { byId('tally-note').textContent='Choose a result above the grid first.'; return; }
        changeMark(Number(button.dataset.q),tool);
      }
    });
  });
})(globalThis);
