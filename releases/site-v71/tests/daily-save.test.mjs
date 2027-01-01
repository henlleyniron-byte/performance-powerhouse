import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const key = 'al_performance_powerhouse_v4';
const saved = JSON.stringify({
  version:8, dailyEntries:[{id:'old',date:'2026-01-03',note:'Existing entry'}],
  dailyTargets:{physics:{mcqs:8}},
  attempts:[{id:'paper',subject:'physics',date:'2026-01-03',question:'Example',earned:0,total:5}],
  retests:[{id:'later',sourceAttemptId:'paper',due:'2026-01-05'}]
});

function setup(page, failure) {
  const html = read(page);
  const fields = {
    'data-dialog':{open:true}, 'daily-note':{value:'  Fictional draft  '}, 'daily-date':{value:'2026-01-04'},
    'daily-form':{reset(){ controls.resets++; }}, 'daily-target-grid':{innerHTML:'typed values'}
  };
  for (const id of ['daily-output-status','daily-target-status','daily-delete-status']) {
    if (html.includes('id="'+id+'" role="alert"')) fields[id] = {textContent:''};
  }
  const input = {dataset:{dailyInput:'physics|mcqs'}, value:'7'};
  const target = {dataset:{dailyTarget:'physics|mcqs'}, value:'12'};
  const bytes = new Map([[key,saved]]);
  const storage = {
    getItem:k => bytes.get(k) ?? null, keys:() => [...bytes.keys()], removeItem:k => bytes.delete(k),
    setItem(k,v) {
      if (failure === 'quota' || (failure === 'checkpoint' && k.endsWith('__trinity_checkpoint_v1'))) throw Error('Storage full');
      bytes.set(k,v);
    }
  };
  const controls = {resets:0, renders:0, alerts:[], fields, input, target, bytes};
  const redraw = () => {controls.renders++};
  const scope = vm.createContext({
    state:JSON.parse(saved), shareSafeMode:false, $:id=>fields[id],
    document:{querySelectorAll:q=>q==='[data-daily-input]'?[input]:[target], dispatchEvent(){}},
    confirm:()=>true, uid:()=>'new', toast:message=>controls.alerts.push(message), Event,
    todayISO:()=>'2026-01-09', refreshAll:redraw, renderDailyOutput:redraw
  });
  scope.window = scope;
  vm.runInContext(read('data-safety/safe-store.js'),scope);
  const store = scope.TrinityStore.open(storage,key,{isolated:true,validate:scope.TrinityStore.core});
  scope.PowerhouseCoreStore = store;
  if (failure === 'stale') bytes.set(key,saved+' ');
  const func = name => {
    const start = html.indexOf('function '+name+'(');
    assert.notEqual(start,-1);
    return html.slice(start,html.indexOf('\n}',start)+2);
  };
  const actions = html.slice(html.indexOf('\n}',html.indexOf('function renderDailyOutput('))+2,
    html.indexOf('\n}',html.indexOf('function deleteDailyEntry('))+2);
  vm.runInContext([
    'const SUBJECTS=["physics"], DAILY_FIELDS=[{id:"mcqs"}], DEFAULT_DAILY_TARGETS={physics:{mcqs:0}};',
    ...['exportData','blankDailyValues','normalizeDailyTargets','saveState','renderDailyTargetGrid'].map(func), actions
  ].join('\n'),scope);
  return Object.assign(controls,{scope,store,submit:()=>scope.submitDailyOutput({preventDefault(){}})});
}

for (const page of ['index.html','al-performance-command-centre.html']) {
  for (const failure of ['quota','checkpoint','stale']) {
    test(page+' retains the daily form and earlier records on '+failure,()=>{
      const ui = setup(page,failure);
      const {scope,submit,input,fields,bytes,store,alerts} = ui;
      const before = scope.state;
      submit();
      assert.equal(JSON.stringify(scope.state),saved);
      assert.equal(scope.state,before);
      assert.equal(ui.resets,0);
      assert.equal(ui.renders,0);
      assert.equal(input.value,'7');
      assert.equal(fields['daily-date'].value,'2026-01-04');
      assert.equal(fields['daily-note'].value,'  Fictional draft  ');
      assert.match(fields['daily-output-status'].textContent,/not saved/i);
      assert.ok(!alerts.includes('Daily output saved locally.'));
      assert.equal(store.readOnly,true);
      assert.equal(bytes.get(key),failure==='stale'?saved+' ':saved);
      assert.ok(!bytes.has(store.checkpointKey));
      const pending = store.copies().pendingWrites;
      if(failure!=='quota')assert.equal(JSON.parse(JSON.parse(pending[0].raw).head).dailyEntries[1].id,'new');
      submit();
      assert.equal(scope.state.dailyEntries.length,1);
      assert.equal(store.copies().pendingWrites.length,pending.length);
      assert.equal(scope.dailyRecoveryFields().failedDailySubmissions.entry.note,'Fictional draft');
    });
  }
  test(page+' keeps targets editable and cancelled or failed deletions out of the ledger',()=>{
    const ui=setup(page,'quota');
    const {scope,fields}=ui;
    scope.saveDailyTargets();
    assert.equal(scope.state.dailyTargets.physics.mcqs,8);
    assert.equal(ui.renders,0);
    assert.match(fields['daily-target-status'].textContent,/not saved/i);
    scope.renderDailyTargetGrid();
    assert.equal(fields['daily-target-grid'].innerHTML,'typed values');
    assert.equal(scope.dailyRecoveryFields().failedDailySubmissions.targets.physics.mcqs,12);
    scope.confirm=()=>false;
    scope.deleteDailyEntry('old');
    assert.equal(fields['daily-delete-status'].textContent,'');
    scope.confirm=()=>true;
    scope.deleteDailyEntry('old');
    assert.equal(JSON.stringify(scope.state),saved);
    assert.match(fields['daily-delete-status'].textContent,/not deleted/i);
    assert.equal(ui.renders,0);
  });
  test(page+' separates failed submissions in a private recovery download even when storage becomes unreadable',async()=>{
    const {scope,submit,store,fields,alerts}=setup(page,'quota');
    submit();
    scope.saveDailyTargets();
    store.copies=()=>{throw Error('Storage disabled')};
    let copy;
    Object.assign(scope,{
      backupImportPrivate:()=>!scope.shareSafeMode,
      backupDownloadPrivate:()=>!scope.shareSafeMode && fields['data-dialog'].open,
      PowerhouseCycleStore:{copies:()=>({})}, evidenceCycle:{}, Blob, setTimeout(){},
      URL:{createObjectURL(blob){copy=blob;return 'blob:test';}},
      downloadPrivateBackup(text){copy=new Blob([text]);return true;}
    });
    scope.document.createElement=()=>({click(){}});
    scope.shareSafeMode=true;
    scope.exportData();
    assert.equal(copy,undefined);
    scope.shareSafeMode=false;
    scope.exportData();
    const record=JSON.parse(await copy.text());
    assert.equal(record.storedCopiesUnavailable,true);
    assert.deepEqual(record.inMemoryDraft,JSON.parse(saved));
    assert.equal(record.failedDailySubmissions.entry.physics.mcqs,7);
    assert.equal(record.failedDailySubmissions.targets.physics.mcqs,12);
    assert.match(alerts.at(-1),/requested/i);
  });
  test(page+' changes the form and history only after a confirmed local save',()=>{
    const ui=setup(page);
    const {scope,store,bytes}=ui;
    const current=()=>JSON.parse(JSON.parse(bytes.get(store.checkpointKey)).head);
    ui.submit();
    assert.equal(ui.resets,1);
    assert.equal(ui.input.value,0);
    assert.equal(current().dailyEntries[1].physics.mcqs,7);
    assert.equal(current().dailyEntries[1].note,'Fictional draft');
    scope.saveDailyTargets();
    assert.equal(current().dailyTargets.physics.mcqs,12);
    scope.deleteDailyEntry('old');
    assert.deepEqual(current().dailyEntries.map(o=>o.id),['new']);
    assert.deepEqual(current().attempts,JSON.parse(saved).attempts);
    assert.deepEqual(current().retests,JSON.parse(saved).retests);
    assert.equal(bytes.get(key),saved);
    assert.equal(store.copies().pendingWrites.length,0);
    assert.equal(JSON.stringify(scope.dailyRecoveryFields()),'{}');
  });
}
