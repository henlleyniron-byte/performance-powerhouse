(()=>{'use strict';if(globalThis.StudyTheme)return;const KEY='study_ui_theme_v1',valid=new Set(['dark','light','system']),root=document.documentElement;let mode='dark',media=typeof matchMedia==='function'?matchMedia('(prefers-color-scheme: dark)'):null;try{const saved=localStorage.getItem(KEY);if(valid.has(saved))mode=saved;}catch{}
function resolved(){return mode==='system'?(media?.matches?'dark':'light'):mode}
function apply(){const theme=resolved();root.dataset.theme=theme;root.style.colorScheme=theme;root.classList.toggle('dark',theme==='dark');const label=document.getElementById('ui-theme-label');if(label)label.textContent=(theme==='dark'?'Dark':'Light')+' appearance';const select=document.getElementById('ui-theme-select');if(select)select.value=mode;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#0c1118':'#f4f7fa'}
apply();media?.addEventListener?.('change',()=>{if(mode==='system')apply()});window.addEventListener('storage',e=>{if(e.key===KEY){mode=valid.has(e.newValue)?e.newValue:'dark';apply()}});
function controls(force=false){if(root.dataset.uiShell==='react'&&!force)return;if(document.getElementById('ui-theme-control'))return;try{if(window.frameElement?.classList?.contains('command-centre'))return}catch{}
const host=document.createElement('details');host.id='ui-theme-control';host.className='ui-theme-control';const summary=document.createElement('summary');summary.id='ui-theme-label';summary.textContent='Dark appearance';const label=document.createElement('label');label.htmlFor='ui-theme-select';label.textContent='Appearance';const select=document.createElement('select');select.id='ui-theme-select';for(const [value,text]of [['dark','Dark · default'],['light','Light'],['system','Follow device']]){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option)}select.value=mode;const status=document.createElement('p');status.id='ui-theme-status';status.setAttribute('role','status');status.textContent='Theme preference only. No study data is read.';select.addEventListener('change',()=>{mode=valid.has(select.value)?select.value:'dark';apply();try{localStorage.setItem(KEY,mode);status.textContent='Appearance saved for this site on this browser.'}catch{status.textContent='Appearance changed for this visit. Browser saving is unavailable.'}});host.append(summary,label,select,status);const slot=document.querySelector('[data-appearance-home]');
if(slot&&typeof matchMedia==='function'){
  const compact=matchMedia('(max-width:600px)');
  const place=()=>{const parent=compact.matches?slot:document.body;
    if(host.parentNode===parent)return;
    const focused=host.contains(document.activeElement);
    host.open=false;parent.append(host);
    if(focused){const menu=slot.closest('details');
      const target=compact.matches&&menu&&!menu.open?menu.querySelector('summary'):summary;
      target?.focus({preventScroll:true});}
  };
  place();compact.addEventListener?.('change',place);
}else document.body.append(host);
apply()}
globalThis.StudyTheme={mount:()=>controls(true)};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>controls(),{once:true});else controls();})();
/* Trinity: keep Share-safe mode through same-origin navigation. */
(()=>{'use strict';const shared=()=>{try{if(typeof shareSafeMode!=='undefined')return shareSafeMode;}catch{}return new URL(location.href).searchParams.getAll('share').includes('1');};function carry(event){if(!shared()||!(event.target instanceof Element))return;const link=event.target.closest('a[href]');if(!link||link.hasAttribute('download'))return;try{const url=new URL(link.href,location.href);if(!['http:','https:'].includes(url.protocol)||url.origin!==new URL(location.href).origin)return;url.searchParams.set('share','1');link.href=url.href;}catch{}}for(const type of ['click','auxclick','contextmenu'])document.addEventListener(type,carry,true);})();
