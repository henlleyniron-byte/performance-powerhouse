(() => {
  const links = document.querySelectorAll('[data-owner-journal]');
  if (!links.length) return;
  let generation = 0;
  let permitted = false;
  let lastShared;
  function shared() {
    if (new URLSearchParams(location.search).getAll('share').includes('1') ||
      document.body.classList.contains('share-safe')) return true;
    let frame = window;
    while (frame.parent !== frame) {
      try {
        frame = frame.parent;
        if (frame.location.origin !== location.origin ||
          new URLSearchParams(frame.location.search).getAll('share').includes('1') ||
          frame.document.body?.classList.contains('share-safe')) return true;
      } catch { return true; } // Inaccessible ancestor state fails closed.
    }
    return false;
  }
  function draw() {
    for (const link of links) link.hidden = !permitted || shared();
  }
  async function sync() {
    const blocked = shared();
    if (blocked === lastShared) return;
    lastShared = blocked;
    const check = ++generation;
    permitted = false;
    draw();
    if (blocked) return;
    try {
      const response = await fetch('/api/biology-practice/access', {
        headers: { 'X-Powerhouse-View': 'biology-practice' }, credentials: 'same-origin', mode: 'same-origin', cache: 'no-store',
      });
      if (response.ok && (await response.json()).allowed === true && check === generation && !shared()) {
        permitted = true;
        draw();
      }
    } catch { /* Stay closed when identity cannot be confirmed. */ }
  }
  for (const link of links) {
    for (const event of ['click', 'auxclick', 'contextmenu']) link.addEventListener(event, (e) => {
      if (!permitted || shared()) { e.preventDefault(); sync(); }
    });
  }
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      sync();
      return result;
    };
  }
  addEventListener('popstate', sync);
  addEventListener('pagehide', () => { generation++; permitted = false; lastShared = undefined; draw(); });
  addEventListener('pageshow', sync);
  sync();
})();
