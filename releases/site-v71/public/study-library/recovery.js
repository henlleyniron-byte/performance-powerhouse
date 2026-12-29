(() => {
  'use strict';
  const button=document.getElementById('recover');
  const message=document.getElementById('message');
  // A rollback can retain just this page and script. Never open storage during page load.
  let active=true,epoch=0,working=false;
  function allowed(){
    return active&&!document.prerendering&&window.top===window&&window.opener===null&&
      !new URL(location.href).searchParams.getAll('share').includes('1');
  }
  function refresh(){
    epoch++;
    working=false;
    const privatePage=allowed();
    button.disabled=!privatePage;
    message.textContent=privatePage?'No saved data has been read on this visit.':'Private recovery requires a separate, unshared tab on the original site.';
    document.getElementById('back').href=privatePage?'./':'./?share=1';
  }
  addEventListener('pagehide',()=>{active=false;refresh();});
  addEventListener('pageshow',()=>{active=true;refresh();});
  addEventListener('popstate',refresh);
  addEventListener('hashchange',refresh);
  globalThis.navigation?.addEventListener('currententrychange',refresh);
  document.addEventListener('prerenderingchange',refresh);
  refresh();
  function savedLibrary(){
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('henlley_study_library_v1');
      let empty=false;
      open.onupgradeneeded=()=>{empty=true;open.transaction.abort();};
      open.onerror=()=>empty?resolve(null):reject(open.error);
      let blocked=false;
      open.onblocked=()=>{blocked=true;reject(new Error('Close other Study Library tabs and try again.'));};
      open.onsuccess=()=>{
        const db=open.result;
        if(blocked){db.close();return;}
        try{
          if(![1,2].includes(db.version)||!db.objectStoreNames.contains('library'))throw new Error('This storage version needs a compatible recovery page.');
          const tx=db.transaction('library','readonly');
          const request=tx.objectStore('library').openCursor('owner-import');
          let row=null, reason;
          request.onsuccess=()=>{
            if(!request.result)return;
            const entry=request.result.value;
            if(typeof entry?.revision!=='string'||!entry.revision.trim()||Object.keys(entry).length!==2||
              entry.package?.schema!=='henlley-study-library'||entry.package.schema_version!==1){
              reason=new Error('The saved format is unrecognized. Its original remains on this browser.');
            }else row=entry.package;
          };
          tx.oncomplete=()=>{db.close();if(reason)reject(reason);else resolve(row);};
          tx.onabort=()=>{db.close();reject(tx.error||new Error('The recovery read was interrupted.'));};
        }catch(error){db.close();reject(error);}
      };
    });
  }
  button.addEventListener('click',async()=>{
    if(!allowed()||working)return;
    const visit=epoch;
    working=true;
    button.disabled=true;
    try{
      const library=await savedLibrary();
      if(visit!==epoch||!allowed())return;
      if(!library){message.textContent='No saved Study Library was found in this browser profile.';return;}
      // This page can run by itself after rollback. Mirror the library input's 16 MB limit.
      // Keep every field, including in older records that exceed the limit even when compact.
      const options={type:'application/json'};
      let file=new Blob([JSON.stringify(library,null,2)],options);
      if(file.size>16_000_000)file=new Blob([JSON.stringify(library)],options);
      const url=URL.createObjectURL(file);
      const link=document.createElement('a');
      link.download='private-study-library-recovery.json';link.href=url;
      if(visit!==epoch||!allowed()){URL.revokeObjectURL(url);return;}
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      message.textContent='Private JSON download requested. Keep the file in a private folder.';
    }catch(error){if(visit===epoch&&allowed())message.textContent=error.message||'Recovery failed. Your saved copy remains on this browser.';}
    finally{if(visit===epoch){working=false;button.disabled=!allowed();}}
  });
})();
