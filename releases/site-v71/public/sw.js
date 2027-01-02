const CACHE='powerhouse-local-7558976c8433c54a-powerhouse-stage15-historical-papers-powerhouse-stage13-practice-desk-powerhouse-bioatlas-09-paper-unit-history-08-powerhouse-paper-observatory-02-powerhouse-v28-academy-and-draft-recovery-powerhouse-v28-private-journal-powerhouse-v27-practice-and-recall-v25-security-repair-powerhouse-v25-repair-handoff-powerhouse-v24-retest-runway-powerhouse-v22-latest-draft-20261028-powerhouse-v21-reviewed-imports-20261025-powerhouse-v20-practice-worksheets-20261025-powerhouse-v19-exact-practice-20261024-powerhouse-v18-focused-repair-20261023-powerhouse-v17-direction-recovery-20261023-powerhouse-v16-trinity-evidence-recovery-20261021-powerhouse-v15-evidence-trail-20261019-powerhouse-v14-repair-command-20261019-powerhouse-v13-unified-20261018-powerhouse-v11-practice-review-v8-study-flow-candidate-subscription-playbook-physics-parity-dark-prudent-r3-practical-v32-flagship-v9-20261016-practical-v5-r1';
const ASSETS=["./favicon.svg","./biology-academy/index.html","./biology-academy/academy.css","./biology-academy/academy.js","./biology-academy/sim-engine.js","./biology-academy/labs.js","./biology-academy/journal-entry.js","./biology-academy/content.js","./powerhouse/recall.css","./powerhouse/recall-model.mjs","./powerhouse/recall-ui.mjs","./powerhouse/paper-tally.js","./powerhouse/repair-session-model.js","./powerhouse/repair-inspector-model.js","./powerhouse/repair-board-model.js","./powerhouse/repair-board-ui.js","./powerhouse/repair-board.css","./powerhouse/command-plan-model.js","./powerhouse/command-plan-ui.js","./powerhouse/command-plan-shared.css","./powerhouse/command-workspace-v13.js","./powerhouse/command-workspace-v13.css","./powerhouse/review-model.js","./powerhouse/workspace-v12.js","./powerhouse/workspace-v12.css","./powerhouse/flagship.css","./powerhouse/practice-desk.css","./workflow-studio/run-model.js","./workflow-studio/run-ui.js","./workflow-studio/home.js","./workflow-studio/index.html","./workflow-studio/styles.css","./workflow-studio/app.js","./workflow-studio/model.js","./workflow-studio/missions.json","./powerhouse/execution-v10.js","./practical-lab/clinic/practical-lab-coverage-completion-v4_0.json","./practical-lab/clinic/v5-content.js","./practical-lab/clinic/practical-lab-v5.json","./practical-lab/clinic/practical-lab-evidence-integrity-v3_3.json","./workspace-shell/shell.js","./workspace-shell/shell.css","./practical-lab/clinic/index.html","./practical-lab/clinic/model.js","./practical-lab/clinic/app.js","./practical-lab/clinic/styles.css","./practical-lab/clinic/practical-lab-graph-clinic-v3_2.json","./practical-lab/clinic/practical-lab-question-bank-v3_1.json","./practical-lab/","./practical-lab/index.html","./practical-lab/model.js","./practical-lab/app.js","./practical-lab/host.js","./practical-lab/styles.css","./practical-lab/practical-lab-catalog-v3.json","./ui-theme/theme.js","./ui-theme/theme.css","./subscription-lab/index.html","./subscription-lab/styles.css","./subscription-lab/model.js","./subscription-lab/app.js","./subject-intelligence/advanced-model.js","./subject-intelligence/advanced-ui.js","./subject-intelligence/advanced.css","./study-library/practice-model.js","./subscription-playbook/index.html","./subscription-playbook/styles.css","./subscription-playbook/model.js","./subscription-playbook/app.js","./subscription-playbook/AI_Subscriptions_Practical_Guide_2026-10-14.md","./study-library/index.html","./study-library/recovery.html","./study-library/recovery.js","./study-library/styles.css","./study-library/model.js","./study-library/app.js","./study-library/science-model.js","./powerhouse/launchpad-model.js","./powerhouse/launchpad-ui.js","./science-intelligence/index.html","./science-intelligence/styles.css","./science-intelligence/model.js","./science-intelligence/app.js","./chemistry-intelligence/index.html","./chemistry-intelligence/source-audit.json","./biology-intelligence/index.html","./biology-intelligence/source-audit.json","./subject-intelligence/styles.css","./subject-intelligence/model.js","./subject-intelligence/app.js","./powerhouse/planning.js","./powerhouse/planning-ui.js","./powerhouse/planning.css","./powerhouse/verification.js","./powerhouse/verification-ui.js","./powerhouse/model.js","./powerhouse/app.js","./powerhouse/styles.css","./index.html","./evidence-rules.js","./al-performance-command-centre.html","./community-share.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./study-tracker/","./study-tracker/index.html","./study-tracker/styles.css","./study-tracker/app.js","./resource-desk/index.html","./resource-desk/styles.css","./resource-desk/app.js","./resource-desk/catalogue.json","./resource-desk/biology-review-queue.json","./resource-desk/biology-review-queue.csv","./physics-intelligence/","./physics-intelligence/index.html","./physics-intelligence/styles.css","./physics-intelligence/app.js","./physics-intelligence/assets/physics-intelligence-data.json","./data-safety/compatible-read.js","./data-safety/powerhouse-backup-import.js","./data-safety/powerhouse-record-review.js","./data-safety/powerhouse-evidence-v14.js","./data-safety/safe-store.js","./data-safety/powerhouse-core-ui.js","./data-safety/powerhouse-v14.css"];
// Install these public files as one version. The digests accept LF and CRLF checkouts.
// Fetch the HTML as plain text so host-added HTML scripts cannot alter the verified bytes.
const PAPER_DOCUMENT = "/paper-analysis/index.html.txt";
const PAPER_INTEGRITY = {
  "./paper-analysis/index.html.txt": "sha256-crmFi8V7TTMdPW4IOKzbTGj7kVR4t+vCih/zpMFhwIo= sha256-zYJO891PuaGZ/3Vb4Zj3C/B1C+yd0tOXccx+zXHgNXQ=",
  "./paper-analysis/styles.css": "sha256-kSw8AZqh+ChQFum0BBUNH/AzIDQbDaWNzfdxEpW/nqY= sha256-rfxT/dM//6NtqD6qhhHk1uy2QUq7LeefqFs7Y10Otfs=",
  "./paper-analysis/model.js": "sha256-6JZofXNtb71EJdorH+ghzzKuraYg3PHms2Tk4fJcgP0= sha256-qdTysXdi5IsSb6cNtqUuDG1Lptz4iCquKjC92P/wJK0=",
  "./paper-analysis/app.js": "sha256-jZgo2dxcd0vPKhc6ErH70MqEC5mUDwBqWM0t4Cn5htA= sha256-xF/YvDiJT+kTTJx2S12s2y6D72k4qMaiM4EI0rg7hfc=",
  "./paper-analysis/seed.json": "sha256-QxFZX3z8fD4JTVbkvok8Jeay/F3FOuZPzscK895DF8s= sha256-NeyL21c/yUqj9HtX6NtwtIamcw6a2gxsUMUXtInPOkY=",
  "./paper-analysis/historical.json": "sha256-U7x+8VXKQmRgCgXj0ySspfZ5JkMrgqDkTC+PkW9pilk= sha256-SELlJTptp/nTAD20GC0rC1G5GKYXPz+PsICi1FEAFLM="
};
const PAPER_CACHE = 'paper-observatory-public-6877880a67e7d84a';
const paperRoutes = new Map(Object.keys(PAPER_INTEGRITY).map(path => [path.slice(1), path.slice(1)]));
paperRoutes.delete(PAPER_DOCUMENT);
paperRoutes.set('/paper-analysis/', PAPER_DOCUMENT);
paperRoutes.set('/paper-analysis/index.html', PAPER_DOCUMENT);

// Static hosts may canonicalise the HTML paths. Only follow those
// redirects for the expected public documents (LF and CRLF respectively).
const commandPage = '/al-performance-command-centre.html';
const verificationUI = '/powerhouse/verification-ui.js';
const pinnedPages = new Map([
  [commandPage, 'sha256-QdE4XEYLOMCZK4FFBBZLjCRkdAQ38ogaRmOBsdqR+m4= sha256-k7UCmgcwB3BniKhWi5qAshSPL7GHAzK4zxhg34WCth8='],
  ['/study-library/index.html', 'sha256-/DQ6zDzq65yJsor9oTdU2xwbOsAqHoIM38YyWPHyjz4= sha256-6hVCOHxNvDDQ1NzPbYoyGqRqjkP2rCCZaBXT75iu2f0='],
  ['/study-library/recovery.html', 'sha256-cNAMJAixRGnrPTS6q6xxwbZUVrKWTOVPdN5DRoSj6JI= sha256-wfzHpKAgD4Lpd7dGz9QP8jm2nhbGg+ksBnUWNwSWivY=']
]);
// A rolling update can return an old control with status 200. Pin the
// scripts and stylesheet too, without allowing them to follow redirects.
const pinnedFiles = new Map([
  ...pinnedPages,
  [verificationUI, 'sha256-rWqnE9SLLiMmQiT6YZvv4rqa5hSTCs17XdSBrrhQHgo= sha256-NJgCrdDLAg5Ba3cOh+zFxiO98G7BNJZEsG78uCnp8kk='],
  ['/study-library/app.js', 'sha256-1cAGDzEL/BLhTFqTXMlV55T0Es1jB9q7pwXpd/IsVLo= sha256-Ah3lFFM45qmlTKavUGdvrk0uy3bbmebADsycNyK6cfQ='],
  ['/study-library/recovery.js', 'sha256-/6yhn9fp3V7cmn0DhcMbnJDrsMQkfxZ0c/+IhEYaijk= sha256-TzlM7Q5uSiXo6CA7dsNx8L2tQC8lFCWvmfYs2PIMUac='],
  ['/study-library/styles.css', 'sha256-6mMkMub30wakijzfba3qnNuwNV8vzdZqiWCXwz6wYGg= sha256-7SZSSfnor1aNHQEZGuXthGrevBpTCvCFHo/0mJFJd1E=']
]);

function pinnedRequest(path) {
  return new Request(new URL(path, self.location.origin), {
    cache: 'no-store', credentials: 'omit', mode: 'same-origin',
    redirect: pinnedPages.has(path) ? 'follow' : 'error', integrity: pinnedFiles.get(path)
  });
}

// Revalidate the desk and its scripts together. A new Cache Storage name alone
// still lets the browser reuse previous responses from its HTTP cache.
function shellRequest(path) {
  // Keep partial control updates out of the browser HTTP cache.
  if (pinnedFiles.has(path.slice(1))) return pinnedRequest(path.slice(1));
  const workbench = path === './index.html'
    || path === './evidence-rules.js'
    || path === './data-safety/powerhouse-core-ui.js'
    || path === './data-safety/powerhouse-evidence-v14.js'
    || path === './data-safety/powerhouse-record-review.js'
    || (path.startsWith('./powerhouse/') && /\.m?js$/.test(path));
  return workbench ? new Request(new URL(path, self.location.origin), { cache: 'no-cache' }) : path;
}

async function installPublicFiles() {
  const paperRequests = Object.entries(PAPER_INTEGRITY).map(([path, integrity]) =>
    new Request(new URL(path, self.location.origin), {
      integrity, cache: 'reload', credentials: 'omit', redirect: 'error'
    }));
  const [shellCache, paperCache] = await Promise.all([caches.open(CACHE), caches.open(PAPER_CACHE)]);
  await Promise.all([shellCache.addAll(ASSETS.map(shellRequest)), paperCache.addAll(paperRequests)]);
}

const WITHHELD_DOWNLOADS = new Set([
  '/practical-lab/clinic/downloads/Practical_Mastery_V5_Complete.pdf',
  '/practical-lab/clinic/downloads/Practical_Mastery_V5_Model_Answers.pdf',
  '/practical-lab/clinic/downloads/Practical_Mastery_V5_Offline_Pack.zip',
  '/practical-lab/clinic/downloads/v4-source/00A_V4.0_Coverage_Completion_70_Cases.pdf',
  '/practical-lab/clinic/downloads/Practical_Mastery_V5_Student_Workbook.pdf',
]);
// Let controlled documents finish before activating a different public bundle.
self.addEventListener('install', event => event.waitUntil(installPublicFiles()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const obsolete = (await caches.keys()).filter(key =>
    (key.startsWith('powerhouse-') || key.startsWith('v12-evidence-flagship-') || key.startsWith('paper-observatory-public-'))
    && key !== CACHE && key !== PAPER_CACHE);
  await Promise.all(obsolete.map(key => caches.delete(key)));
  await self.clients.claim();
})()));
async function fetchOnline(request){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{return await fetch(request,{signal:controller.signal})}finally{clearTimeout(timer)}}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if (/^\/biology-practice(?:$|[/.])/.test(url.pathname)) return;
  if (url.origin === self.location.origin && (event.request.method === 'GET' || event.request.method === 'HEAD')
    && WITHHELD_DOWNLOADS.has(url.pathname)) {
    event.respondWith(Promise.resolve(new Response(null, { status: 410, headers: { 'Cache-Control': 'no-store' } })));
    return;
  }
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/signin')||url.pathname.startsWith('/signout')||url.pathname.startsWith('/auth/')||url.pathname.startsWith('/oauth/')||url.pathname==='/callback')return;
  const pinnedPath = url.pathname === '/study-library/' ? '/study-library/index.html'
    : url.pathname === '/al-performance-command-centre' ? commandPage
    : url.pathname === '/study-library/recovery' ? '/study-library/recovery.html' : url.pathname;
  if (pinnedFiles.has(pinnedPath)) {
    // The HTTP cache may still hold a working but obsolete control. Prefer
    // the active worker's files and never write an older response back over it.
    event.respondWith(caches.match(pinnedPath, {cacheName: CACHE})
      .catch(() => undefined)
      .then(installed => installed || fetchOnline(pinnedRequest(pinnedPath)))
      .then(response => {
        // Return the verified bytes at the original navigation URL, including
        // its share flag. Navigations cannot consume a redirected response.
        if (!pinnedPages.has(pinnedPath) || !response.redirected) return response;
        return new Response(response.body, {
          status: response.status, statusText: response.statusText, headers: response.headers
        });
      })
      .catch(() => new Response(pinnedPath === verificationUI
        ? 'Reconnect to reopen the verification desk.'
        : pinnedPath === commandPage ? 'Reconnect to reopen Command Centre.' : 'Reconnect to reopen Study Library.', {
        status: 503, headers: {'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8'}
      })));
    return;
  }
  const publicPaperPath = paperRoutes.get(url.pathname);
  if (publicPaperPath) {
    event.respondWith(caches.match(publicPaperPath, { cacheName: PAPER_CACHE }).then(cached => {
      if (!cached) {
        return new Response('Paper files unavailable. Reconnect and reopen Powerhouse.', {
          status: 503, headers: { 'Cache-Control': 'no-store' }
        });
      }
      if (publicPaperPath !== PAPER_DOCUMENT) return cached;
      return new Response(cached.body, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }
      });
    }));
    return;
  }
  event.respondWith(fetchOnline(event.request).then(response=>{
    if(response.ok&&!response.redirected&&response.type!=='opaque'&&new URL(response.url).origin===self.location.origin&&!/private|no-store/i.test(response.headers.get('cache-control')||'')){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)).catch(()=>{}));}
    return response;
  }).catch(async()=>{
    const cached=await caches.match(event.request, { cacheName: CACHE });
    if(cached)return cached;
    if(event.request.mode==='navigate'){const directory=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;const page=await caches.match(directory, { cacheName: CACHE });return page||new Response('This page is not available offline. Reconnect to load it.',{status:503,headers:{'content-type':'text/plain;charset=utf-8'}})}
    return new Response('Offline asset unavailable',{status:503});
  }));
});
