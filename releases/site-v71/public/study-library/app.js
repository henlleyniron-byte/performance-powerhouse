(() => {
  'use strict';
  const LIBRARY_BYTES=16_000_000;
  // StudyPractice.parse limits decoded text. Each UTF-16 unit costs at most 3 UTF-8 bytes.
  const DRAFT_UNITS=100_000, DRAFT_BYTES=3*DRAFT_UNITS;
  const M=globalThis.StudyLibrary,P=globalThis.StudyPractice,$=id=>document.getElementById(id);
  let library=null,view=['practice','resources','heatmaps','recall','review'].includes(new URL(globalThis.location?.href||'https://example.invalid/').searchParams.get('view'))?new URL(globalThis.location?.href||'https://example.invalid/').searchParams.get('view'):'resources',sharing=new URL(globalThis.location?.href||'https://example.invalid/').searchParams.getAll('share').includes('1'),busy=false,savedRevision=null,resourceFilter={query:'',subject:'all',kind:'all'},resourcePage=0;
  let mapId='',compareId='',selectedUnit='',selectedYear='',referenceQuery='',referencePage=0,recallQuery='',recallIndex=0;
  let draft=null,practiceSubject='all',practiceQuery='';
  let blankDraft='', exportedDraft='';
  let showingSaved=false, pendingRemoval=null;

  // Marks (including zero), timing or a source can be entered before an answer.
  // Compare with this prompt's original defaults, even across a date change.
  // An imported draft is already the learner's work, never a blank template.
  function setDraft(next, restored=false){
    draft=next;
    blankDraft=next&&!restored ? JSON.stringify(next) : '';
    exportedDraft='';
  }
  function hasPracticeWork(){
    return draft!==null && JSON.stringify(draft)!==blankDraft;
  }
  function needsDraftExport(){
    return hasPracticeWork() && JSON.stringify(draft)!==exportedDraft;
  }
  globalThis.addEventListener?.('beforeunload',event=>{if(needsDraftExport()){event.preventDefault();event.returnValue='';}});
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
  const button=(label,fn)=>{const n=el('button',label);n.type='button';n.addEventListener('click',fn);return n;};
  const link=(label,url)=>{const a=el('a',label);const safe=M.safeUrl(url);if(safe){a.href=safe;a.target='_blank';a.rel='noopener noreferrer';}return a;};
  // The status line is a live region outside the private workspace. A read
  // or write that finishes after Hide must not announce its result there.
  let deferredStatus=null;
  function announce(message,error=false){
    $('status').textContent=message;
    $('status').dataset.error=String(error);
  }
  function status(message,error=false){
    if(!sharing)announce(message,error);
    else if(busy)deferredStatus={message,error};
  }
  // Shared behavior with the standalone recovery page, which must work without imports.
  function libraryFile(source){
    const encode=text=>new Blob([text],{type:'application/json'});
    const pretty=encode(JSON.stringify(source,null,2));
    if(pretty.size<=LIBRARY_BYTES)return pretty;
    const compact=encode(JSON.stringify(source));
    if(compact.size<=LIBRARY_BYTES || typeof JSON.rawJSON!=='function')return compact;
    // Parsing 1e6 and writing 1000000 can put a valid input over the byte limit.
    // Only shorten finite numbers when the new spelling gives the identical value.
    return encode(JSON.stringify(source,(_,value)=>{
      if(!Number.isFinite(value))return value;
      const shorter=value.toExponential().replace('e+','e');
      return shorter.length<String(value).length && Object.is(Number(shorter),value)
        ? JSON.rawJSON(shorter) : value;
    }));
  }
  function download(name,data,type='application/json'){
    if(sharing||!library)return;
    const file=data===library ? libraryFile(library) :
      new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type});
    if(data===library && file.size>LIBRARY_BYTES)status('This JSON is over 16 MB. Study Library cannot reopen it. Keep your original file and any saved browser copy.',true);
    let url;
    try{
      url=URL.createObjectURL(file);
      const a=el('a');a.href=url;a.download=name;
      // A cancelled activation is observable. A later native Save choice is not.
      let activation;
      a.addEventListener('click',event=>{activation=event;},{once:true});
      a.click();
      if(activation && !activation.defaultPrevented)return file.size;
    }catch{
      // Keep the draft and avoid exposing browser error details.
    }finally{
      if(url)setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    status('Download did not start. Keep this tab open and try again.',true);
  }
  function exportPracticeDraft(){
    if(sharing||!library||!draft)return;
    try{
      P.validate(library,draft);
      const compact=JSON.stringify(draft);
      const pretty=JSON.stringify(draft,null,2);
      // Prefer the old picker's 100 kB limit when removing indentation is enough.
      const text=new Blob([pretty]).size<=DRAFT_UNITS ? pretty : compact;
      const bytes=download('private-practice-draft-'+draft.date+'.json',text);
      if(bytes===undefined)return;
      if(text.length>DRAFT_UNITS){
        status('This download contains the full draft, but Study Library cannot reopen it. Keep this tab open and save a private worksheet before editing.',true);
        return;
      }
      exportedDraft=compact;
      status(bytes>DRAFT_UNITS
        ? 'Draft download requested. Older versions cannot open this file. Test it with this version and the same source library before clearing.'
        : 'Draft download requested. Verify the file with the same source library before clearing.');
    }catch(e){status(e.message,true);}
  }
  function controls(){
    const recoveryInfo=document.getElementById('protected-save-info');
    const recoveryLink=document.getElementById('recovery-link');
    if(recoveryInfo)recoveryInfo.hidden=sharing;
    if(recoveryLink){
      if(sharing)recoveryLink.removeAttribute('href');
      else recoveryLink.setAttribute('href','./recovery.html');
    }
    const locked=busy||sharing;
    $('forget').disabled=locked||!savedRevision;
    for(const id of ['import','load'])$(id).disabled=locked;
    for(const id of ['remember','export','close'])$(id).disabled=locked||!library;
    // Visibility is independent of the storage lock. Keep Hide reachable.
    $('share').disabled=false;
    $('share').setAttribute('aria-pressed',String(sharing));
    $('share').textContent=sharing?'Show private material':'Hide private material';
    $('views').hidden=sharing||!library;
    $('content').inert=busy&&!sharing;
  }
  async function operation(fn){if(busy||sharing||pendingRemoval)return;busy=true;controls();try{await fn();}catch(e){status(e?.message||'This operation failed. Your current import remains available.',true);}finally{busy=false;controls();}}
  function install(p,fromSaved=false){showingSaved=fromSaved;library=p;setDraft(null);mapId=p.heatmaps[0]?.id||'';compareId='';selectedUnit='';selectedYear='';referencePage=0;resourcePage=0;resourceFilter={query:'',subject:'all',kind:'all'};recallQuery='';recallIndex=0;render();}
  // Keep the File for this read, but release the selection before validation.
  // Otherwise choosing the same path after a blocked import can fire cancel.
  function readSelection(input, accept){
    return operation(()=>{
      const file=input.files?.[0];
      if(!file)return;
      input.value='';
      return accept(file);
    });
  }
  $('import').addEventListener('change',()=>readSelection($('import'),async file=>{
    if(hasPracticeWork())throw new Error('Export and clear your open practice draft before replacing the source library.');
    if(file.size>LIBRARY_BYTES)throw new Error('Choose a JSON file of 16 MB or less.');
    const p=M.parse(await file.text());
    install(p);
    status('Imported '+p.resources.length+' sources, '+p.heatmaps.length+' heatmap versions. Nothing uploaded or recorded as learner performance.');
  }));
  $('load').addEventListener('click',()=>operation(async()=>{if(hasPracticeWork())throw new Error('Export and clear your practice draft before loading another source library.');const saved=await M.readSaved();if(!saved){savedRevision=null;status('No saved library on this browser. Import your private file first.');return;}const p=M.validate(saved.package);savedRevision=saved.revision;install(p,true);status('Loaded your saved browser copy. Snapshot date: '+p.captured_at+'. No live Drive refresh.');}));
  $('remember').addEventListener('click',()=>operation(async()=>{
    try{
      savedRevision=await M.save(library,savedRevision);
      showingSaved=true;
      status('Library saved on this browser. Keep the original JSON as your backup.');
    }catch(error){
      status((error?.message||'Save failed.')+' Your file is still open in this tab. Export it before closing or try saving again.',true);
    }
  }));

  // Titles and dates can match across imports. Only the stored revision identifies the copy.
  function dismissRemoval(){
    const dialog=pendingRemoval;
    pendingRemoval=null;
    if(dialog?.open)dialog.close();
  }
  $('forget').addEventListener('click',()=>{
    if(sharing||busy||pendingRemoval||!savedRevision)return;
    const revision=savedRevision;
    const dialog=el('dialog',undefined,'remove-copy');
    const title=el('h2','Remove the saved copy?');
    title.id='remove-title';
    const scope=!library?'No file is open in this tab.':showingSaved
      ? 'The open file stays in this tab until you close it.'
      : 'This removes the earlier copy saved on this browser. The separate import in this tab will stay open.';
    const detail=el('p',scope+' You cannot undo removal. Keep your original file and any separate draft. Attempt logs stay unchanged.');
    detail.id='remove-detail';
    dialog.setAttribute('aria-labelledby',title.id);
    dialog.setAttribute('aria-describedby',detail.id);
    const actions=el('div',undefined,'actions');
    const keep=button('Keep saved copy',()=>{if(pendingRemoval===dialog)dismissRemoval();});
    keep.autofocus=true;
    const remove=button('Remove saved copy',async()=>{
      if(!dialog.open||pendingRemoval!==dialog||sharing||busy||savedRevision!==revision)return;
      dismissRemoval();
      await operation(async()=>{
        // The storage transaction also checks the revision if a different tab saved first.
        await M.forget(revision);
        savedRevision=null;
        showingSaved=false;
        status('Saved browser library removed. Files in this tab and attempt logs are unchanged.');
      });
      if(!sharing)$(savedRevision?'forget':'load').focus();
    });
    actions.append(keep,remove);
    dialog.append(title,detail,actions);
    dialog.addEventListener('close',()=>{
      if(pendingRemoval===dialog)pendingRemoval=null;
      dialog.remove();
    },{once:true});
    document.body.append(dialog);
    $('forget').focus();
    try{
      pendingRemoval=dialog;
      dialog.showModal();
    }catch{
      pendingRemoval=null;
      dialog.remove();
      status('Could not open the removal confirmation. The saved copy was left alone.',true);
    }
  });
  $('export').addEventListener('click',()=>download('private-study-library-'+library.captured_at+'.json',library));
  $('close').addEventListener('click',()=>{if(busy||sharing||pendingRemoval)return;if(hasPracticeWork()){status('Export and clear your practice draft before closing the private source file.',true);return;}library=null;setDraft(null);$('import').value='';render();status('Private file closed in this tab. Your saved browser copy and study progress are unchanged.');});
  // A copied link can bypass the theme's navigation events. The shell loads
  // after this script and replaces its directory links on each search.
  const privateHrefs=new WeakMap();
  function syncNavigation(){
    const page=new URL(globalThis.location?.href||'https://example.invalid/');
    for(const a of document.body.querySelectorAll('header a[href], .fs-bar a[href], .fs-directory a[href]')){
      if(!sharing){
        if(privateHrefs.has(a))a.setAttribute('href',privateHrefs.get(a));
        privateHrefs.delete(a);
        continue;
      }
      const href=a.getAttribute('href');
      if(!href||href.startsWith('#')||a.hasAttribute('download'))continue;
      let url;
      try{url=new URL(href,page);}catch{continue;}
      if(url.origin!==page.origin||!['https:','http:'].includes(url.protocol)
        ||url.pathname.startsWith('/api/')||url.pathname.includes('signin'))continue;
      if(url.searchParams.get('share')==='1')continue;
      privateHrefs.set(a,href);
      url.searchParams.set('share','1');
      a.href=url.href;
    }
  }
  const navigationChanges=globalThis.MutationObserver && new MutationObserver(syncNavigation);
  function syncShareMode(){
    if(!document.body)return;
    navigationChanges?.disconnect();
    syncNavigation();
    if(sharing)navigationChanges?.observe(document.body,{childList:true,subtree:true});
  }
  $('share').addEventListener('click',()=>{
    dismissRemoval();
    sharing=!sharing;
    $('import').value='';
    if(sharing){
      announce(busy?'Private material hidden. Show it to check the result.':
        'Private material hidden. Import, browser saving and exports are disabled.');
    }else if(deferredStatus){
      announce(deferredStatus.message,deferredStatus.error);
      deferredStatus=null;
    }else{
      announce(busy?'Private view restored. Please wait for the current operation.':
        'Private view restored. Your current import stays in this tab.');
    }
    render();
    syncShareMode();
  });
  $('views').addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b||sharing||!library)return;view=b.dataset.view;render();});
  function render(){
    controls();$('overview').replaceChildren();$('content').replaceChildren();
    for(const b of $('views').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
    if(sharing){const n=el('div',undefined,'empty');n.append(el('h2','Private material is hidden.'),el('p','Use “Show private material” to return to your current tab.'));$('content').append(n);return;}
    if(!library){const n=el('div',undefined,'empty');n.append(el('h2','Start with the private import.'),el('p','Your sources will appear here after importing. No scores are created.'));$('content').append(n);return;}
    const stats=[[library.resources.length,'source records'],[library.resources.filter(r=>r.kind==='workbook').reduce((n,r)=>n+r.tables.length,0),'workbook tabs'],[library.resources.reduce((n,r)=>n+(r.sections?.length||0),0),'source slides'],[library.heatmaps.length,'heatmap views'],[library.captured_at,'snapshot date']];
    for(const [value,label]of stats){const n=el('div');n.append(el('strong',value),el('span',label));$('overview').append(n);}
    if(view==='practice')practice();else if(view==='resources')resources();else if(view==='heatmaps')heatmaps();else if(view==='recall')recall();else review();
  }
  function selectField(label,options,value,fn){const wrap=el('label',label),s=el('select');for(const [v,t]of options){const o=el('option',t);o.value=v;s.append(o);}s.value=value;s.addEventListener('change',()=>fn(s.value));wrap.append(s);return wrap;}
  function inputField(label,value,fn){const wrap=el('label',label),i=el('input');i.type='search';i.value=value;i.maxLength=200;i.placeholder='Type a term or source reference';i.addEventListener('input',()=>fn(i.value));wrap.append(i);return wrap;}
  const subjectOptions=[['all','All subjects'],['biology','Biology'],['chemistry','Chemistry'],['physics','Physics'],['ai','AI learning']];
  function resources(){
    const root=$('content');root.append(el('h2','Find the source you need.'));
    const f=el('div',undefined,'filters'),list=el('div',undefined,'grid'),count=el('p','', 'result-count'),pager=el('div',undefined,'actions'),reader=el('div');
    const update=()=>{if(sharing)return;const matches=M.search(library,resourceFilter);count.textContent=matches.length+' sources match. Searches include the imported document text and all workbook cells.';list.replaceChildren();pager.replaceChildren();reader.replaceChildren();for(const r of matches.slice(resourcePage*18,(resourcePage+1)*18)){
      const c=el('article',undefined,'card');c.append(el('span',r.subject+' · '+r.kind,'badge'),el('h3',r.title),el('p',r.status),el('p',M.excerpt(r,resourceFilter.query)));
      const actions=el('div',undefined,'actions');if(r.text||r.tables.length||r.sections?.length)actions.append(button(r.sections?.length?'Read source slides':r.tables.length?'Read workbook':'Read document',()=>readResource(r,reader)));
      actions.append(link('Open source in Drive',r.url));c.append(actions);list.append(c);
    }if(resourcePage>0)pager.append(button('Previous sources',()=>{resourcePage--;update();}));if((resourcePage+1)*18<matches.length)pager.append(button('Next sources',()=>{resourcePage++;update();}));};
    f.append(inputField('Search full source text',resourceFilter.query,q=>{resourceFilter.query=q;resourcePage=0;update();}),selectField('Subject',subjectOptions,resourceFilter.subject,s=>{resourceFilter.subject=s;resourcePage=0;update();}),selectField('Format',[['all','All formats'],['document','Text documents'],['workbook','Revision workbooks'],['slides','Visual decks'],['source','Linked sources']],resourceFilter.kind,k=>{resourceFilter.kind=k;resourcePage=0;update();}));root.append(f,count,reader,list,pager);update();
  }
  function readResource(r,host){
    if(sharing)return;host.replaceChildren();const box=el('article',undefined,'reader'),top=el('div',undefined,'reader-top');top.append(el('h2',r.title),button('Close reader',()=>host.replaceChildren()));box.append(top,el('p','Captured '+r.captured_at+' · '+r.status,'notes'),link('Open original source',r.url));
    if(r.sections?.length){
      const filters=el('div',undefined,'filters'),content=el('div');let query='',index=0;
      const draw=()=>{if(sharing)return;content.replaceChildren();const sections=r.sections.filter(s=>M.matches(s.title+' '+s.text,query));index=Math.max(0,Math.min(index,sections.length-1));content.append(el('p',sections.length+' matching source slides. This is text extraction in source-object order; open the original slide for figures, equations rendered as images and visual context.','notes'));if(!sections.length)return;const s=sections[index];content.append(el('h3','Slide '+s.order+' · '+s.title),link('Open this exact slide',s.source_url),el('pre',s.text||'No extractable text — inspect the original slide.'));const actions=el('div',undefined,'actions'),prev=button('Previous slide',()=>{index--;draw();}),next=button('Next slide',()=>{index++;draw();});prev.disabled=index===0;next.disabled=index===sections.length-1;actions.append(prev,next);content.append(actions);};
      filters.append(inputField('Search every source slide',query,q=>{query=q;index=0;draw();}),selectField('Jump to source slide',r.sections.map((s,i)=>[String(i),'Slide '+s.order+' · '+s.title]),'0',v=>{query='';index=Number(v);draw();}));box.append(filters,content);draw();
    }else if(r.tables.length){
      const output=el('div'),filters=el('div',undefined,'filters');let tableIndex=0,q='',page=0,reveal=false;
      const draw=()=>{if(sharing)return;output.replaceChildren();const t=r.tables[tableIndex],cueCols=t.columns.map((c,i)=>/answer|model response|marking insight|common trap/i.test(c)?i:-1).filter(i=>i>=0);
        if(cueCols.length){const check=el('label'),cb=el('input');cb.type='checkbox';cb.checked=reveal;cb.addEventListener('change',()=>{reveal=cb.checked;draw();});check.append(cb,document.createTextNode(' Reveal source model cues after attempting. This records no evidence.'));output.append(check);}
        const rs=t.rows.filter(row=>M.matches(row.join(' '),q));output.append(el('p',rs.length+' rows in this source tab. Blank source cells remain blank; source attempt templates are read-only.','notes'));const wrap=el('div',undefined,'table-wrap'),tab=el('table'),head=el('thead'),hr=el('tr');for(const c of t.columns)hr.append(el('th',c));head.append(hr);tab.append(head);const body=el('tbody');for(const row of rs.slice(page*100,(page+1)*100)){const tr=el('tr');t.columns.forEach((_,i)=>tr.append(el('td',cueCols.includes(i)&&!reveal?'Hidden until reveal':row[i]??'')));body.append(tr);}tab.append(body);wrap.append(tab);output.append(wrap);const actions=el('div',undefined,'actions');if(page>0)actions.append(button('Previous rows',()=>{page--;draw();}));if((page+1)*100<rs.length)actions.append(button('Next rows',()=>{page++;draw();}));output.append(actions);
      };
      filters.append(selectField('Source tabs',r.tables.map((t,i)=>[String(i),'Tab '+(i+1)+' · '+t.title]),'0',v=>{tableIndex=Number(v);page=0;reveal=false;draw();}),inputField('Search selected tab',q,v=>{q=v;page=0;draw();}));box.append(filters,output);draw();
    }else if(r.text.includes('{{')){
      box.append(el('p','This source contains cloze answers. Use Biology recall for one hidden-answer card at a time.','notes'),button('Open recall cards',()=>{view='recall';render();}),button('Reveal complete source text',()=>{if(sharing)return;const pre=el('pre',r.text);box.append(pre);}));
    }else box.append(el('pre',r.text));
    host.append(box);box.scrollIntoView?.({behavior:'smooth',block:'start'});
  }
  function heatmaps(){
    const root=$('content'),h=library.heatmaps.find(x=>x.id===mapId)||library.heatmaps[0];if(!h){root.append(el('p','No heatmap supplied.'));return;}mapId=h.id;
    root.append(el('h2','Inspect counts with their source version.'));const filters=el('div',undefined,'filters');
    filters.append(selectField('Heatmap version',library.heatmaps.map(x=>[x.id,x.subject+' · '+x.title]),h.id,v=>{mapId=v;compareId='';selectedUnit='';selectedYear='';referencePage=0;render();}),selectField('Compare against',[['','No comparison'],...library.heatmaps.filter(x=>x.subject===h.subject&&x.id!==h.id).map(x=>[x.id,x.title])],compareId,v=>{compareId=v;render();}));root.append(filters,el('p',h.status+' · '+h.sheet_name,'notes'));
    const notes=el('ul',undefined,'notes');for(const n of h.notes)notes.append(el('li',n));root.append(notes);
    const src=library.resources.find(r=>r.id===h.source_id);if(src)root.append(link('Open this heatmap source',src.url));
    root.append(el('p','Cell labels show assigned questions and their share of that year’s paper. Select a cell to inspect its reference list. Source agreement is not independent validation.','notes'));
    const wrap=el('div',undefined,'table-wrap'),table=el('table'),thead=el('thead'),heading=el('tr');heading.append(el('th','Unit / source topic','unit'));for(const y of h.years)heading.append(el('th',y));heading.append(el('th','Assigned total'));thead.append(heading);table.append(thead);const tbody=el('tbody');
    for(const r of h.rows){const tr=el('tr'),name=el('th',r.code+' · '+r.name,'unit');name.scope='row';tr.append(name);h.years.forEach((y,i)=>{const td=el('td'),n=r.counts[i];const b=button(n===null?'NOT AUDITED':String(n),()=>{selectedUnit=r.code;selectedYear=String(y);referencePage=0;render();$('references')?.scrollIntoView?.({behavior:'smooth'});});b.className='heat-cell';b.setAttribute('aria-label',r.code+' '+y+': '+(n===null?'not audited':n+' assigned questions; '+(100*n/h.denominators[i]).toFixed(1)+' percent; provisional'));b.setAttribute('aria-pressed',String(selectedUnit===r.code&&selectedYear===String(y)));b.style.setProperty('--heat',n===null?0:(.06+Math.min(.75,n/h.denominators[i]*2)));b.append(el('small',n===null?'':(100*n/h.denominators[i]).toFixed(1)+'%'));td.append(b);tr.append(td);});tr.append(el('td',r.counts.some(n=>n===null)?'INCOMPLETE':r.counts.reduce((a,b)=>a+b,0)));tbody.append(tr);}
    const total=el('tr');total.append(el('th','Paper denominator','unit'));h.denominators.forEach(n=>total.append(el('td',n)));total.append(el('td',h.denominators.reduce((a,b)=>a+b,0)));tbody.append(total);table.append(tbody);wrap.append(table);root.append(wrap,button('Export this heatmap CSV',()=>download(h.id+'-heatmap.csv',M.heatmapCsv(h),'text/csv;charset=utf-8')));
    if(compareId){const other=library.heatmaps.find(x=>x.id===compareId),rows=M.compare(h,other);root.append(el('h3','Version differences · shared years only'));const t=el('table'),head=el('tr');['Unit','Selected version','Comparison version','Difference'].forEach(x=>head.append(el('th',x)));t.append(head);for(const r of rows){const tr=el('tr'),a=r.pairs.some(p=>p.a===null)?null:r.pairs.reduce((n,p)=>n+p.a,0),b=r.pairs.some(p=>p.b===null)?null:r.pairs.reduce((n,p)=>n+p.b,0);tr.append(el('th',r.code+' · '+r.name),el('td',a??'NOT AUDITED'),el('td',b??'NOT AUDITED'),el('td',r.delta===null?'NOT AUDITED':(r.delta>0?'+':'')+r.delta,r.delta>0?'positive':r.delta<0?'negative':''));t.append(tr);}const w=el('div',undefined,'table-wrap');w.append(t);root.append(el('p','Selected: '+h.title+' · Comparison: '+other.title+'. Equal grand totals do not prove correct classifications.','notes'),w);}
    references(h,root);
  }
  function references(h,root){
    const box=el('section');box.id='references';box.append(el('h3','Question references · answers withheld'));const filters=el('div',undefined,'filters'),count=el('p','', 'notes'),items=el('div',undefined,'reference-list'),pager=el('div',undefined,'actions');
    const draw=()=>{if(sharing)return;const rs=M.references(library,h,selectedUnit,selectedYear,referenceQuery);count.textContent=rs.length+' references match the selected source mapping. Source-high is a source label; it is not an independently checked answer.';items.replaceChildren();pager.replaceChildren();for(const r of rs.slice(referencePage*30,(referencePage+1)*30)){const n=el('article',undefined,'reference');n.append(el('strong',r.exam_year+' · Q'+r.question_number+(r.sitting_year?' · sat '+r.sitting_year:'')),el('p',r.concept_focus_paraphrase),el('p',r.classification_status+' · answer '+r.answer_status));const chosen=['bio-earlier','bio-claude','bio-audit'].includes(h.id)?r.source_labels?.[{'bio-earlier':'earlier','bio-claude':'claude','bio-audit':'audit_copy'}[h.id]]:r.principal_unit;n.append(el('p','Selected version: '+(chosen||'UNCLASSIFIED')+' · saved candidate: '+(r.principal_unit||'UNCLASSIFIED')));if(r.review_flag)n.append(el('p',r.review_flag));if(M.safeUrl(r.source_locator))n.append(link('Open original question source',r.source_locator));n.append(button('Practise this reference',()=>choosePractice(P.referenceTarget(library,r.stable_id,h.id))));items.append(n);}if(referencePage>0)pager.append(button('Previous references',()=>{referencePage--;draw();}));if((referencePage+1)*30<rs.length)pager.append(button('Next references',()=>{referencePage++;draw();}));};
    filters.append(selectField('Unit',[['','All units'],...h.rows.map(r=>[r.code,r.code+' · '+r.name])],selectedUnit,v=>{selectedUnit=v;referencePage=0;draw();}),selectField('Exam year',[['','All years in this view'],...h.years.map(y=>[String(y),String(y)])],selectedYear,v=>{selectedYear=v;referencePage=0;draw();}),inputField('Search question focus',referenceQuery,v=>{referenceQuery=v;referencePage=0;draw();}));box.append(filters,count,items,pager);root.append(box);draw();
  }
  function recall(){
    const root=$('content'),source=library.resources.find(r=>r.text.includes('{{'));root.append(el('h2','Retrieve first. Reveal second.'));if(!source){root.append(el('p','No cloze source in this import.'));return;}
    root.append(el('p','Existing source cards from '+source.title+'. Imported as supplied; this upgrade does not independently certify their biology statements. Card views and self-ratings create no mastery evidence.','notes'),link('Open original cloze source',source.url));
    const filters=el('div',undefined,'filters'),host=el('div');const draw=()=>{if(sharing)return;host.replaceChildren();const cards=M.clozes(source).filter(c=>M.matches(c.answer,recallQuery));recallIndex=Math.max(0,Math.min(recallIndex,cards.length-1));if(!cards.length){host.append(el('p','No source cards match.'));return;}const c=cards[recallIndex],box=el('article',undefined,'recall-card');box.append(el('p','Card '+(recallIndex+1)+' of '+cards.length+' matching source cards','notes'),el('p',c.question,'recall-question'));const answer=el('div'),reveal=button('Reveal source answer',()=>{if(sharing)return;answer.replaceChildren(el('p',c.answer,'answer'),el('p','Check unclear statements against your source scheme or NIE resource. A revealed answer is not independent recall.','notes'));reveal.disabled=true;});box.append(reveal,answer);const actions=el('div',undefined,'actions');const prev=button('Previous card',()=>{recallIndex--;draw();}),next=button('Next card',()=>{recallIndex++;draw();});prev.disabled=recallIndex===0;next.disabled=recallIndex===cards.length-1;actions.append(prev,next);box.append(actions);host.append(box);};filters.append(inputField('Filter source cards by concept',recallQuery,v=>{recallQuery=v;recallIndex=0;draw();}));root.append(filters,host);draw();
  }
  function choosePractice(target){
    if(sharing)return;if(hasPracticeWork()){view='practice';render();status('Keep your current draft: export it, then use “Clear practice draft” before choosing another source.',true);return;}
    try{setDraft(P.blank(library,target));view='practice';render();$('content').scrollIntoView?.({behavior:'smooth'});status('Practice source selected. Write an actual answer; no attempt has been recorded.');}catch(e){status(e.message,true);}
  }
  function practice(){
    const root=$('content');root.append(el('h2','One source. One attempt. One repair.'));
    const notice=el('div',undefined,'notice');notice.append(el('p','Start small: 2 minutes to choose the exact question, 6 to attempt, 3 to mark, 2 to identify the smallest repair, and 2 to plan your next closed-book check. Adjust the budget to the actual question. Reading, AI output and planned checks earn no marks.'),el('p','This scratchpad stays in this tab. Export the practice draft before closing or refreshing. “Remember library” saves sources only. Review the worksheet before entering anything in your canonical Notion Paper/Error Engine.'));root.append(notice);
    const filters=el('div',undefined,'filters'),picker=el('div'),importLabel=el('label','Restore an exported practice draft'),draftInput=el('input');draftInput.type='file';draftInput.accept='.json,application/json';
    draftInput.addEventListener('change',()=>readSelection(draftInput,async file=>{
      if(hasPracticeWork())throw new Error('Export and clear the current practice draft before restoring another.');
      if(file.size>DRAFT_BYTES)throw new Error('Practice draft is too large.');
      const restored=P.parse(library,await file.text());
      setDraft(restored,true);
      render();
      status('Private practice draft restored. It remains self-reported and has not been sent to another app.');
    }));
    importLabel.append(draftInput);
    const drawPicker=()=>{if(sharing)return;picker.replaceChildren();const targets=P.originalTargets(library).filter(t=>(practiceSubject==='all'||t.subject===practiceSubject)&&M.matches(t.title+' '+t.prompt,practiceQuery));const options=targets.map(t=>[t.id,t.subject+' · '+t.title+' · '+t.prompt.slice(0,90)]);let chosen=targets[0]?.id;const wrap=selectField('Source-authored practice prompts',options,chosen||'',v=>{chosen=v;});picker.append(el('p',targets.length+' original practice prompts match. These are not national paper questions. To practise a national question, use a reference card in Heatmaps.','notes'),wrap);const choose=button('Use selected practice prompt',()=>{const target=targets.find(x=>x.id===chosen);if(target)choosePractice(target);});choose.disabled=!targets.length;picker.append(choose);};
    filters.append(selectField('Practice subject',subjectOptions.slice(0,4),practiceSubject,v=>{practiceSubject=v;drawPicker();}),inputField('Find original practice',practiceQuery,v=>{practiceQuery=v;drawPicker();}));root.append(filters,picker,importLabel);drawPicker();
    if(!draft)return;
    const box=el('section',undefined,'practice-workspace');box.append(el('h3',draft.target.title),el('p',draft.target.subject+' · '+draft.target.unit+' · '+draft.target.status,'notes'),el('p',draft.target.kind==='reference'?'Topic locator, not exact question wording. Open the original paper, verify the question and bring its scheme before marking.':'Original source-authored practice; model cues are not an official scheme.','notes'),el('p',draft.target.prompt,'recall-question'));if(draft.target.source_url)box.append(link('Open exact source',draft.target.source_url));
    const output=el('div'),cueHost=el('div');
    const invalidate=()=>output.replaceChildren();
    // A marking declaration belongs to one answer, score and marking source.
    // Keep the work itself, including a zero, when asking for a fresh check.
    function reviewMarking(key){
      const changedSource=key==='marking_source' && draft.sourceReady;
      if(changedSource) draft.sourceReady=sourceReady.checked=false;
      if(!draft.marked && !changedSource)return;
      draft.marked=marked.checked=false;
      status(changedSource
        ? 'Marking source changed. Check the source and confirm your marking again.'
        : 'Review your marks and confirm your marking again.');
    }
    const field=(label,key,type,max)=>{
      const wrap=el('label',label,'practice-field'),i=el(type==='textarea'?'textarea':'input');
      i.id='practice-'+key;
      if(type!=='textarea')i.type=type;else i.rows=key==='answer'?8:3;
      if(type==='number')i.step=key==='guesses'?'1':'any';
      if(max)i.maxLength=max;
      i.value=draft[key]??'';
      i.addEventListener('input',()=>{
        if(sharing)return;
        const value=type==='number'?(i.value.trim()===''?null:Number(i.value)):i.value;
        if(draft[key]!==value && ['answer','earned','total','marking_source'].includes(key)){
          reviewMarking(key);
        }
        draft[key]=value;
        invalidate();
      });
      wrap.append(i);
      return wrap;
    };
    box.append(field('Your original answer · write before revealing cues','answer','textarea',20000));
    const dates=el('div',undefined,'filters');dates.append(field('Attempt date · Colombo','date','date'),field('Actual minutes','minutes','number'),field('Actual earned marks','earned','number'),field('Actual available marks','total','number'),field('Guessed questions','guesses','number'));box.append(dates,field('Exact marking source / page / reference','marking_source','textarea',2000),field('One observed error from marking','error','textarea',2000),field('Smallest repair to reconstruct independently','repair','textarea',3000));
    const declarations=el('fieldset');declarations.append(el('legend','Declare only what you actually did'));
    function declaration(label,key){
      const wrap=el('label',undefined,'practice-check'),cb=el('input');
      cb.type='checkbox';
      cb.id='practice-'+key;
      cb.checked=draft[key];
      cb.addEventListener('change',()=>{
        if(sharing)return;
        const old=draft[key];
        draft[key]=cb.checked;
        if(key==='attempted' && !cb.checked)reviewMarking(key);
        if(key==='marked'){
          // An incomplete plan must never prevent withdrawing a declaration.
          if(!cb.checked)status('Marking confirmation cleared.');
          else {
            try{
              P.validate(library,draft);
              status('Marking confirmed for this answer.');
            }catch(e){
              draft[key]=old;
              cb.checked=old;
              status(e.message,true);
            }
          }
        }
        invalidate();
      });
      wrap.append(cb,document.createTextNode(label));
      declarations.append(wrap);
      return cb;
    }
    declaration('I completed an attempt before revealing source cues','attempted');
    declaration('My original attempt was unaided','unaided');
    const marked=declaration('I strictly marked my actual answer using the stated source','marked');
    const sourceReady=declaration('I have the exact question and scheme/NIE excerpt to attach to AI','sourceReady');
    box.append(declarations);
    const intervals=el('div',undefined,'filters');
    for(let index=0;index<2;index++){
      const wrap=el('label',index?'Second proposed retest · days':'First proposed retest · days');
      const i=el('input');
      i.type='number';
      i.min='1';
      i.max='90';
      i.step='1';
      i.value=draft.intervals[index]??'';
      i.addEventListener('input',()=>{
        if(sharing)return;
        // A redraw must preserve an empty edit separately from a typed zero.
        draft.intervals[index]=i.value===''?null:Number(i.value);
        invalidate();
      });
      wrap.append(i);
      intervals.append(wrap);
    }
    box.append(intervals);
    const actions=el('div',undefined,'actions');
    if(draft.target.kind==='original')actions.append(button('Reveal source cue after attempting',()=>{try{if(sharing)return;const cue=P.cue(library,draft);draft.revealed=true;cueHost.replaceChildren(el('p',cue.answer,'answer'),el('p',cue.insight,'notes'),el('p',cue.status,'notes'));invalidate();}catch(e){status(e.message,true);}}));
    actions.append(button('Prepare source-anchored repair prompt',()=>{try{if(sharing)return;const prompt=P.repairPrompt(library,draft),label=el('label','Private prompt · attach exact sources separately','practice-field'),text=el('textarea');text.rows=15;text.readOnly=true;text.value=prompt;label.append(text);output.replaceChildren(label,button('Download private repair prompt',()=>download('private-repair-prompt.txt',prompt,'text/plain;charset=utf-8')));status('Prompt prepared from your declared evidence. It was not sent to an AI service.');}catch(e){status(e.message,true);}}),button('Export private practice draft',exportPracticeDraft),button('Download practice worksheet',()=>{try{if(sharing)return;download('private-practice-worksheet-'+draft.date+'.md',P.worksheet(library,draft),'text/markdown;charset=utf-8');}catch(e){status(e.message,true);}}),button('Clear practice draft',()=>{if(sharing)return;if(needsDraftExport()&&(!globalThis.confirm||!globalThis.confirm('Clear the unsaved practice draft? Export first to keep your work.')))return;setDraft(null);render();status('Practice scratchpad cleared. Existing study logs and saved sources are untouched.');}));
    box.append(actions,cueHost,output);root.append(box);
  }
  function review(){
    const root=$('content');root.append(el('h2','Know what this integration proves.'));const scope=el('article',undefined,'notice');scope.append(el('h3','Scope & freshness'),el('p',library.scope));const notes=el('ul',undefined,'notes');library.review_notes.forEach(n=>notes.append(el('li',n)));scope.append(notes);root.append(scope);
    const split=el('div',undefined,'split'),a=el('article',undefined,'notice'),b=el('article',undefined,'notice');a.append(el('h3','Use a source in the AI study lab'),el('p','Choose an exact question, attempt it unaided, and mark it. Open AI Mastery Atlas → Study AI lab to prepare a repair prompt with your actual error and exact scheme excerpt. Text from older AI planning documents is historical context.'));const atlas=el('a','Open Atlas study AI lab');atlas.href='https://ai-mastery-atlas.phenlleyniron.chatgpt.site/#subject-study-lab';a.append(atlas);
    b.append(el('h3','Continue in the Science Intelligence Hub'),el('p','Export the retained science corpus, then import it in the Powerhouse Science Intelligence Hub. This exports sources, not sessions or marks. Mappings and original practice cues remain provisional.'),button('Export private science corpus',()=>download('powerhouse-science-private-'+library.captured_at+'.json',library.science_package)));const hub=el('a','Open Powerhouse Science Intelligence');hub.href='https://al-performance-powerhouse.phenlleyniron.chatgpt.site/science-intelligence/';b.append(hub);split.append(a,b);root.append(split);
    const table=el('table'),head=el('tr');['Source type','Imported here','Availability'].forEach(x=>head.append(el('th',x)));table.append(head);for(const [kind,name]of [['document','Text documents'],['workbook','Revision workbooks'],['slides','Visual decks'],['source','Other source links']]){const rs=library.resources.filter(r=>r.kind===kind),tr=el('tr');tr.append(el('th',name),el('td',rs.length),el('td',kind==='document'?'Searchable readable text; formatting may differ':kind==='workbook'?'All readable table snapshots; source formulas/formatting not reproduced':kind==='slides'?rs.reduce((n,r)=>n+(r.sections?.length||0),0)+' source slide text snapshots; inspect originals for figures':'Private source links; full content not copied in this refresh'));table.append(tr);}const wrap=el('div',undefined,'table-wrap');wrap.append(table);root.append(wrap);
  }
  function trustedPracticeParent(event){
    if(!globalThis.opener||event.source!==globalThis.opener||event.origin!==new URL(globalThis.location.href).origin)return false;
    try{return /^\/(chemistry|biology)-intelligence\/(index\.html)?$/.test(new URL(globalThis.opener.location.href).pathname);}catch{return false;}
  }
  globalThis.addEventListener?.('message',event=>{
    if(!trustedPracticeParent(event)||event.data?.type!=='henlley-study-open-practice-v1'||typeof event.data.request_id!=='string'||event.data.request_id.length>100)return;
    let accepted=false;
    // A blocked handoff still needs a reply, but must not replace a save result.
    if(!sharing&&!busy){
      try{
        if(pendingRemoval||hasPracticeWork())throw new Error('Existing private work kept. Export and clear the current draft before accepting another source.');
        const p=M.validate(event.data.library);
        P.resolve(p,event.data.target);
        install(p);
        setDraft(P.blank(p,event.data.target));
        view='practice';
        render();
        accepted=true;
        status('Exact source received from this site’s Intelligence page in memory. Nothing uploaded or written to a study log.');
      }catch(e){status(e.message,true);}
    }
    event.source.postMessage({type:'henlley-study-practice-reply-v1',request_id:event.data.request_id,accepted},event.origin);
  });
  render();
  syncShareMode();
  if(globalThis.opener){try{const event={source:globalThis.opener,origin:new URL(globalThis.location.href).origin};if(trustedPracticeParent(event))globalThis.opener.postMessage({type:'henlley-study-ready-v1'},event.origin);}catch{}}
})();
