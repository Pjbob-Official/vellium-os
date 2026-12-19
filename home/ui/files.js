// Vellium Files: a hub (Recent + categories detected from what you have) and a full browser
// (sidebar, icons/list, preview, right-click menu, drag to move, keyboard shortcuts).
// Removing always means Move to Trash. Talks to backend/files.js through api.files(op, ...).
(function () {
  const api = window.vellium;
  const fx = (op, ...a) => api.files(op, ...a);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const url = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const IS_MAC = navigator.platform.includes('Mac');
  const F = { mode: 'hub', dir: null, back: [], fwd: [], items: null, sel: new Set(), last: null, view: 'icons', sort: 'name', hidden: false,
    clip: null, cat: null, q: '', loading: false, place: null, home: null };
  let root, ph;

  // ---------- icons ----------
  const P = {
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2.2h8.4A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    video: '<rect x="3" y="5" width="14" height="14" rx="2"/><path d="M17 10l4-2.5v9L17 14"/>',
    audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    code: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M13.5 5l-3 14"/>',
    archive: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v2m0 2v2m0 2v2"/><rect x="10.5" y="13" width="3" height="4" rx="1"/>',
    app: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 12h6M12 9v6"/>',
    other: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    drive: '<rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="17" cy="12" r="1"/>',
    big: '<path d="M4 20h16M7 20V10M12 20V4M17 20v-7"/>',
    back: '<path d="M15 6l-6 6 6 6"/>', fwd: '<path d="M9 6l6 6-6 6"/>', up: '<path d="M6 15l6-6 6 6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    hub: '<path d="M12 2l2.4 5.6L20 10l-5.6 2.4L12 18l-2.4-5.6L4 10l5.6-2.4z"/>',
    clips: '<path d="M4 7h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    mods: '<path d="M14 4h6v6M10 14L20 4M20 14v6H4V4h6"/>',
    saves: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    projects: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4"/>',
  };
  const ic = (k, cls = 'fi') => `<svg viewBox="0 0 24 24" class="${cls}">${P[k] || P.other}</svg>`;
  const CAT_LOOK = { clips: ['clips', '#ff8a3d'], music: ['music', '#b77bff'], pictures: ['image', '#38bdf8'], videos: ['video', '#ff4f6d'],
    downloads: ['fwd', '#45e0a0'], mods: ['mods', '#f0c45a'], saves: ['saves', '#7ddc5a'], documents: ['doc', '#9fb6ff'], projects: ['projects', '#e2e8f0'], archives: ['archive', '#c8a27a'] };

  // ---------- helpers ----------
  const fmtSize = b => b == null ? '' : b < 1e3 ? b + ' B' : b < 1e6 ? (b / 1e3).toFixed(0) + ' KB' : b < 1e9 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e9).toFixed(2) + ' GB';
  const fmtDate = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); };
  const base = p => p.split('/').filter(Boolean).pop() || '/';
  const parent = p => p.replace(/\/[^/]+\/?$/, '') || '/';
  let toastT;
  const toast = m => { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); };
  const fail = e => toast(String(e && e.message || e).replace(/^Error invoking remote method 'vellium': Error: /, ''));
  const thumb = e => e.kind === 'image' ? `<img loading="lazy" src="${url(e.path)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{innerHTML:'${ic('image').replace(/'/g, "\\'").replace(/"/g, '&quot;')}'}))">` : ic(e.kind === 'app' ? 'app' : e.kind);
  const sorted = list => {
    const l = [...list];
    if (F.sort === 'date') l.sort((a, b) => b.mtime - a.mtime);
    else if (F.sort === 'size') l.sort((a, b) => (b.size || 0) - (a.size || 0));
    else l.sort((a, b) => (a.isDir !== b.isDir ? (a.isDir ? -1 : 1) : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })));
    return l;
  };

  // ---------- mount ----------
  async function mount(el) {
    root = el;
    if (!ph) ph = await fx('places');
    F.home = ph.home;
    if (!F.dir) F.dir = ph.home;
    root.innerHTML = `<div class="fx">
      <div class="fxhead"><h1>FILES</h1>
        <div class="fxmode"><button data-mode="hub" class="${F.mode === 'hub' ? 'on' : ''}">${ic('hub')}Hub</button><button data-mode="browse" class="${F.mode !== 'hub' ? 'on' : ''}">${ic('folder')}All folders</button></div>
        <label class="search fxsearch">${ic('search', '')}<input id="fxq" placeholder="${F.mode === 'hub' ? 'Search all your files' : 'Search this folder'}" value="${esc(F.q)}"></label></div>
      <div class="fxbody" id="fxbody"></div></div>`;
    root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { F.mode = b.dataset.mode; F.q = ''; if (F.mode === 'browse') F.items = null; mount(root); });
    const q = root.querySelector('#fxq');
    let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(() => doSearch(q.value.trim()), 350); };
    q.onkeydown = e => { if (e.key === 'Enter') { clearTimeout(qt); doSearch(q.value.trim()); } if (e.key === 'Escape') { q.value = ''; doSearch(''); q.blur(); e.stopPropagation(); } };
    if (F.mode === 'hub') hub(); else browser();
  }
  async function doSearch(q) {
    F.q = q;
    if (!q) { if (F.mode === 'search') { F.mode = F.prevMode || 'browse'; } return F.mode === 'hub' ? hub() : browser(); }
    if (F.mode !== 'search') F.prevMode = F.mode;
    const where = F.mode === 'hub' || F.prevMode === 'hub' ? F.home : F.dir;
    F.mode = 'search';
    F.items = null; browser(`Searching for “${q}”…`);
    try { F.items = await fx('search', where, q, { hidden: F.hidden }); } catch (e) { F.items = []; fail(e); }
    F.sel.clear(); browser();
  }

  // ---------- hub ----------
  async function hub() {
    const body = root.querySelector('#fxbody');
    body.innerHTML = `<div class="fxhub"><div class="fxsec">RECENT</div><div class="fxrecent" id="fxrecent"><div class="fxempty">Loading…</div></div>
      <div class="fxsec">YOUR STUFF <span id="fxscan"></span></div><div class="fxcats" id="fxcats"><div class="fxempty">Looking through your files…</div></div></div>`;
    fx('recent', 18).then(rec => {
      const r = root.querySelector('#fxrecent'); if (!r) return;
      r.innerHTML = rec.length ? rec.map(e => `<div class="fxrc" data-p="${esc(e.path)}" title="${esc(e.path)}"><div class="fxrt">${thumb(e)}</div><b>${esc(e.name)}</b><small>${fmtDate(e.mtime)}</small></div>`).join('') : '<div class="fxempty">Nothing recent.</div>';
      r.querySelectorAll('[data-p]').forEach(el => {
        el.ondblclick = () => fx('openPath', el.dataset.p).catch(fail);
        el.onclick = () => { F.mode = 'browse'; F.dir = parent(el.dataset.p); F.sel = new Set([el.dataset.p]); mount(root); };
      });
    }).catch(fail);
    const cats = await fx('categories').catch(e => { fail(e); return { cats: [] }; });
    const c = root.querySelector('#fxcats'); if (!c) return;
    root.querySelector('#fxscan').textContent = cats.scanning ? '· updating…' : '';
    c.innerHTML = cats.cats.length ? cats.cats.map(x => { const [i, col] = CAT_LOOK[x.id] || ['other', '#888']; return `<div class="fxcat" data-cat="${x.id}" style="--c:${col}"><div class="fxci">${ic(i)}</div><b>${esc(x.name)}</b><small>${x.count.toLocaleString()}</small></div>`; }).join('') : '<div class="fxempty">No files found yet.</div>';
    c.querySelectorAll('[data-cat]').forEach(el => el.onclick = () => openCat(el.dataset.cat, el.querySelector('b').textContent));
    if (cats.scanning) setTimeout(() => { if (F.mode === 'hub' && root.querySelector('#fxcats')) hub(); }, 6000);
  }
  async function openCat(id, name) {
    F.mode = 'cat'; F.cat = { id, name }; F.items = null; F.sel.clear();
    browser('Loading…');
    try { F.items = await fx('categoryItems', id); } catch (e) { F.items = []; fail(e); }
    browser();
  }

  // ---------- browser ----------
  async function load(dir, push = true) {
    if (push && F.dir && F.dir !== dir) { F.back.push(F.dir); F.fwd = []; }
    F.dir = dir; F.mode = 'browse'; F.items = null;
    browser('Loading…');
    try { F.items = await fx('list', dir, { hidden: F.hidden }); } catch (e) { F.items = []; fail(e); }
    F.sel = new Set([...F.sel].filter(p => F.items.some(i => i.path === p)));
    browser();
  }
  async function bigView() {
    F.mode = 'big'; F.items = null; F.sel.clear();
    browser('Finding your biggest files (this can take a few seconds)…');
    try { F.items = await fx('biggest', F.home); } catch (e) { F.items = []; fail(e); }
    browser();
  }
  function browser(loadingMsg) {
    const body = root.querySelector('#fxbody'); if (!body) return;
    if (F.mode === 'browse' && F.items == null && !loadingMsg) return load(F.dir, false);
    const items = F.items ? (F.mode === 'big' ? F.items : sorted(F.items)) : [];
    const listMode = F.view === 'list' || F.mode === 'big';
    const crumbs = F.mode === 'browse' ? crumbsHTML(F.dir) : F.mode === 'cat' ? `<button class="fxcr" data-hub>Hub</button><span>›</span><b>${esc(F.cat.name)}</b>`
      : F.mode === 'big' ? '<b>Biggest files</b>' : `<b>Search: “${esc(F.q)}”</b>`;
    body.innerHTML = `<div class="fxbrowse">
      <aside class="fxside">${[['home', 'Home', F.home], ...ph.places.slice(1).map(p => [p.name === 'Applications' ? 'app' : p.name === 'Music' ? 'audio' : p.name === 'Pictures' ? 'image' : p.name === 'Movies' || p.name === 'Videos' ? 'video' : p.name === 'Downloads' ? 'fwd' : 'folder', p.name, p.path])]
        .map(([i, n, p]) => `<div class="fxpl ${F.mode === 'browse' && F.dir === p ? 'on' : ''}" data-go="${esc(p)}" data-drop="${esc(p)}">${ic(i)}<span>${esc(n)}</span></div>`).join('')}
        ${ph.drives.length ? `<div class="fxsl">DRIVES</div>${ph.drives.map(d => `<div class="fxpl ${F.dir === d.path ? 'on' : ''}" data-go="${esc(d.path)}" data-drop="${esc(d.path)}">${ic('drive')}<span>${esc(d.name)}</span></div>`).join('')}` : ''}
        <div class="fxsl">TOOLS</div><div class="fxpl ${F.mode === 'big' ? 'on' : ''}" data-big>${ic('big')}<span>Biggest files</span></div></aside>
      <section class="fxmain">
        <div class="fxbar">
          <button class="fxb" data-nav="back" ${F.back.length && F.mode === 'browse' ? '' : 'disabled'} title="Back">${ic('back')}</button>
          <button class="fxb" data-nav="fwd" ${F.fwd.length && F.mode === 'browse' ? '' : 'disabled'} title="Forward">${ic('fwd')}</button>
          <button class="fxb" data-nav="up" ${F.mode === 'browse' && F.dir !== '/' ? '' : 'disabled'} title="Enclosing folder (${IS_MAC ? 'Cmd' : 'Ctrl'}+Up)">${ic('up')}</button>
          <div class="fxcrumbs">${crumbs}</div>
          ${F.mode === 'browse' ? `<button class="fxb" data-act="newfolder" title="New folder (${IS_MAC ? 'Cmd' : 'Ctrl'}+Shift+N)">${ic('plus')}</button>` : ''}
          <select class="fxsort" title="Sort">${[['name', 'Name'], ['date', 'Date'], ['size', 'Size']].map(([v, n]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button class="fxb ${F.hidden ? 'on' : ''}" data-act="hidden" title="Show hidden files">${ic('eye')}</button>
          <button class="fxb ${!listMode ? 'on' : ''}" data-view="icons" title="Icons">${ic('grid')}</button><button class="fxb ${listMode ? 'on' : ''}" data-view="list" title="List">${ic('list')}</button>
        </div>
        <div class="fxitems ${listMode ? 'list' : 'icons'}" id="fxitems" tabindex="0" data-drop="${F.mode === 'browse' ? esc(F.dir) : ''}">
          ${loadingMsg ? `<div class="fxempty">${esc(loadingMsg)}</div>` : !items.length ? `<div class="fxempty">${F.mode === 'search' ? 'Nothing found.' : 'This folder is empty.'}</div>`
          : (listMode ? `<div class="fxlh"><span>Name</span><span>Date modified</span><span>Size</span><span>Kind</span></div>` : '') + items.map(e => `<div class="fxit ${F.sel.has(e.path) ? 'sel' : ''} ${F.clip && F.clip.op === 'cut' && F.clip.paths.includes(e.path) ? 'cut' : ''}" draggable="true" data-p="${esc(e.path)}" ${e.isDir && e.kind === 'folder' ? `data-drop="${esc(e.path)}"` : ''} title="${esc(e.path)}">
              <div class="fxt ${e.kind}">${thumb(e)}</div><span class="fxn">${esc(e.name)}</span>${listMode ? `<span>${fmtDate(e.mtime)}</span><span>${e.isDir ? '' : fmtSize(e.size)}</span><span>${e.kind}</span>` : ''}</div>`).join('')}
        </div>
        <div class="fxstatus">${items.length ? `${items.length} items` : ''}${F.sel.size ? ` · ${F.sel.size} selected` : ''}${F.clip ? ` · ${F.clip.paths.length} on the clipboard (${F.clip.op})` : ''}</div>
      </section>
      <aside class="fxprev" id="fxprev"></aside></div>`;
    wire(body, items);
    preview(items);
  }
  function crumbsHTML(dir) {
    const parts = dir.split('/').filter(Boolean);
    const out = [];
    let acc = '';
    parts.forEach((p, i) => { acc += '/' + p; if (acc.length < F.home.length && F.home.startsWith(acc)) return; out.push(`<button class="fxcr" data-go="${esc(acc)}" data-drop="${esc(acc)}">${esc(acc === F.home ? 'Home' : p)}</button>`); });
    return out.join('<span>›</span>') || '<b>/</b>';
  }

  // ---------- events ----------
  function wire(body, items) {
    body.querySelectorAll('[data-go]').forEach(el => el.onclick = () => load(el.dataset.go));
    const bg = body.querySelector('[data-big]'); if (bg) bg.onclick = bigView;
    const hb = body.querySelector('[data-hub]'); if (hb) hb.onclick = () => { F.mode = 'hub'; mount(root); };
    body.querySelectorAll('[data-nav]').forEach(el => el.onclick = () => nav(el.dataset.nav));
    body.querySelectorAll('[data-view]').forEach(el => el.onclick = () => { F.view = el.dataset.view; browser(); });
    body.querySelector('.fxsort').onchange = e => { F.sort = e.target.value; browser(); };
    body.querySelectorAll('[data-act]').forEach(el => el.onclick = () => act(el.dataset.act));
    const box = body.querySelector('#fxitems');
    box.onclick = e => { if (e.target === box) { F.sel.clear(); browser(); } };
    box.oncontextmenu = e => { if (e.target.closest('.fxit')) return; e.preventDefault(); F.sel.clear(); menu(e.clientX, e.clientY, []); };
    body.querySelectorAll('.fxit').forEach(el => {
      const p = el.dataset.p;
      el.onclick = e => select(p, e, items);
      el.ondblclick = () => openItem(items.find(i => i.path === p));
      el.oncontextmenu = e => { e.preventDefault(); if (!F.sel.has(p)) { F.sel = new Set([p]); browser(); } menu(e.clientX, e.clientY, [...F.sel]); };
      // a real file drag: drop into any app (Discord, Chrome, Finder...) or onto a Vellium folder
      el.ondragstart = e => {
        if (!F.sel.has(p)) F.sel = new Set([p]);
        if (api.startDrag) { e.preventDefault(); F.dragging = [...F.sel]; setTimeout(() => { F.dragging = null; }, 60000); api.startDrag(F.dragging); return; }
        e.dataTransfer.setData('text/vellium-files', JSON.stringify([...F.sel])); e.dataTransfer.effectAllowed = 'copyMove';
      };
    });
    body.querySelectorAll('[data-drop]').forEach(el => {
      if (!el.dataset.drop) return;
      el.ondragover = e => {
        const t = e.dataTransfer.types;
        if (!t.includes('text/vellium-files') && !t.includes('Files')) return;
        e.preventDefault(); e.stopPropagation();
        e.dataTransfer.dropEffect = e.altKey || !F.dragging ? 'copy' : 'move'; el.classList.add('drop');
      };
      el.ondragleave = () => el.classList.remove('drop');
      el.ondrop = async e => {
        e.preventDefault(); e.stopPropagation(); el.classList.remove('drop');
        let paths = JSON.parse(e.dataTransfer.getData('text/vellium-files') || '[]');
        if (!paths.length && e.dataTransfer.files.length && api.pathForFile) paths = [...e.dataTransfer.files].map(f => api.pathForFile(f)).filter(Boolean);
        paths = paths.filter(p => p !== el.dataset.drop);
        if (!paths.length) return;
        // our own files move (Option = copy); files dragged in from other apps are copied
        const ours = F.dragging && paths.every(p => F.dragging.includes(p));
        const copy = e.altKey || !ours;
        F.dragging = null;
        try { await fx(copy ? 'copy' : 'move', paths, el.dataset.drop); toast(`${copy ? 'Copied' : 'Moved'} ${paths.length} item${paths.length > 1 ? 's' : ''} to ${base(el.dataset.drop)}`); } catch (er) { fail(er); }
        refresh();
      };
    });
  }
  function select(p, e, items) {
    const mod = IS_MAC ? e.metaKey : e.ctrlKey;
    if (e.shiftKey && F.last) {
      const ps = sorted(items).map(i => i.path), a = ps.indexOf(F.last), b = ps.indexOf(p);
      if (a >= 0 && b >= 0) ps.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => F.sel.add(x));
    } else if (mod) { F.sel.has(p) ? F.sel.delete(p) : F.sel.add(p); F.last = p; }
    else { F.sel = new Set([p]); F.last = p; }
    browser();
  }
  function nav(d) {
    if (d === 'back' && F.back.length) { F.fwd.push(F.dir); load(F.back.pop(), false); }
    if (d === 'fwd' && F.fwd.length) { F.back.push(F.dir); load(F.fwd.pop(), false); }
    if (d === 'up' && F.mode === 'browse' && F.dir !== '/') load(parent(F.dir));
  }
  async function openItem(e) {
    if (!e) return;
    if (e.isDir && e.kind === 'folder') return load(e.path);
    try { await fx('openPath', e.path); } catch (er) { fail(er); }
  }
  async function refresh() {
    if (F.mode === 'browse') return load(F.dir, false);
    if (F.mode === 'cat') return openCat(F.cat.id, F.cat.name);
    if (F.mode === 'big') return bigView();
    if (F.mode === 'search') return doSearch(F.q);
  }
  async function act(a, paths = [...F.sel]) {
    const here = F.mode === 'browse' ? F.dir : paths.length ? parent(paths[0]) : F.home;
    try {
      if (a === 'open') for (const p of paths) await openItem(F.items.find(i => i.path === p) || { path: p });
      if (a === 'newfolder') { const p = await fx('newFolder', here); await load(here, false); F.sel = new Set([p]); browser(); return rename(p); }
      if (a === 'hidden') { F.hidden = !F.hidden; return refresh(); }
      if (a === 'copy' || a === 'cut') { if (!paths.length) return; F.clip = { op: a, paths }; toast(`${paths.length} item${paths.length > 1 ? 's' : ''} ${a === 'cut' ? 'cut' : 'copied'}. Paste with ${IS_MAC ? 'Cmd' : 'Ctrl'}+V`); return browser(); }
      if (a === 'paste') {
        if (!F.clip || F.mode !== 'browse') return;
        await fx(F.clip.op === 'cut' ? 'move' : 'copy', F.clip.paths, F.dir);
        toast(`Pasted ${F.clip.paths.length} item${F.clip.paths.length > 1 ? 's' : ''}`);
        if (F.clip.op === 'cut') F.clip = null;
        return refresh();
      }
      if (a === 'trash') { if (!paths.length) return; await fx('trash', paths); toast(`Moved ${paths.length} item${paths.length > 1 ? 's' : ''} to the Trash`); F.sel.clear(); return refresh(); }
      if (a === 'zip') { const z = await fx('zip', paths); toast(`Made ${base(z)}`); return refresh(); }
      if (a === 'unzip') { const d = await fx('unzip', paths[0]); toast(`Unzipped into ${base(d)}`); return refresh(); }
      if (a === 'terminal') return fx('openTerminal', paths[0] && F.items.find(i => i.path === paths[0] && i.isDir) ? paths[0] : here);
      if (a === 'rename') return rename(paths[0]);
      if (a === 'showin') { F.mode = 'browse'; F.q = ''; F.sel = new Set(paths); mount(root); return load(parent(paths[0])); }
    } catch (e) { fail(e); refresh(); }
  }
  function rename(p) {
    const el = root.querySelector(`.fxit[data-p="${CSS.escape(p)}"] .fxn`);
    if (!el) return;
    const old = base(p);
    el.innerHTML = `<input class="fxren" value="${esc(old)}" spellcheck="false">`;
    const inp = el.querySelector('input');
    inp.focus();
    const dot = old.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 && !F.items.find(i => i.path === p && i.isDir) ? dot : old.length);
    let done = false;
    const finish = async ok => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (ok && v && v !== old) { try { const np = await fx('rename', p, v); F.sel = new Set([np]); } catch (e) { fail(e); } }
      refresh();
    };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
    inp.onblur = () => finish(true);
    inp.onclick = e => e.stopPropagation();
  }

  // ---------- right-click menu ----------
  function menu(x, y, paths) {
    closeMenu();
    const one = paths.length === 1 ? F.items.find(i => i.path === paths[0]) : null;
    const k = IS_MAC ? 'Cmd' : 'Ctrl';
    const rows = paths.length ? [
      ['open', 'Open', 'Double-click'], ['rename', 'Rename', ''], null,
      ['copy', 'Copy', `${k}+C`], ['cut', 'Cut', `${k}+X`], ...(F.clip && F.mode === 'browse' ? [['paste', 'Paste here', `${k}+V`]] : []), null,
      ['zip', paths.length > 1 ? `Zip ${paths.length} items` : 'Zip', ''], ...(one && /\.zip$/i.test(one.name) ? [['unzip', 'Unzip', '']] : []),
      ...(one && one.isDir && one.kind === 'folder' ? [['terminal', 'Open in Terminal', '']] : []),
      ...(F.mode !== 'browse' ? [['showin', 'Show in folder', '']] : []), null,
      ['trash', 'Move to Trash', IS_MAC ? 'Cmd+Delete' : 'Delete', 'danger']]
      : [['newfolder', 'New folder', `${k}+Shift+N`], ...(F.clip && F.mode === 'browse' ? [['paste', 'Paste', `${k}+V`]] : []), ['terminal', 'Open in Terminal', ''], ['hidden', F.hidden ? 'Hide hidden files' : 'Show hidden files', '']];
    const m = document.createElement('div');
    m.className = 'fxmenu'; m.id = 'fxmenu';
    m.innerHTML = rows.map(r => r ? `<div class="${r[3] || ''}" data-a="${r[0]}"><span>${r[1]}</span><small>${r[2]}</small></div>` : '<hr>').join('');
    document.body.appendChild(m);
    const s = document.getElementById('stage').getBoundingClientRect(), sc = s.width / 1920;
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width * sc - 8) + 'px';
    m.style.top = Math.min(y, innerHeight - r.height * sc - 8) + 'px';
    m.style.transform = `scale(${sc})`;
    m.onclick = e => { const it = e.target.closest('[data-a]'); if (!it) return; closeMenu(); act(it.dataset.a, paths); };
    setTimeout(() => addEventListener('mousedown', outside, true), 0);
  }
  const outside = e => { if (!e.target.closest('#fxmenu')) closeMenu(); };
  function closeMenu() { const m = document.getElementById('fxmenu'); if (m) m.remove(); removeEventListener('mousedown', outside, true); }

  // ---------- preview ----------
  async function preview(items) {
    const box = root.querySelector('#fxprev'); if (!box) return;
    const e = F.sel.size === 1 ? items.find(i => i.path === [...F.sel][0]) : null;
    if (!e) { box.innerHTML = `<div class="fxpe">${F.sel.size > 1 ? `${F.sel.size} items selected` : 'Select a file to preview it'}</div>`; return; }
    const info = `<div class="fxinfo"><b>${esc(e.name)}</b><div><span>Kind</span>${e.kind}</div>${e.isDir ? `<div><span>Size</span><button class="fxsz">Calculate</button></div>` : `<div><span>Size</span>${fmtSize(e.size)}</div>`}
      <div><span>Modified</span>${new Date(e.mtime).toLocaleString()}</div><div class="fxpath">${esc(e.path)}</div></div>`;
    let view = `<div class="fxpbig">${ic(e.kind === 'app' ? 'app' : e.kind)}</div>`;
    if (e.kind === 'image') view = `<img class="fxpimg" src="${url(e.path)}">`;
    if (e.kind === 'video') view = `<video class="fxpimg" src="${url(e.path)}" controls preload="metadata"></video>`;
    if (e.kind === 'audio') view = `<div class="fxpbig">${ic('audio')}</div><audio src="${url(e.path)}" controls preload="metadata"></audio>`;
    if (/\.pdf$/i.test(e.name)) view = `<embed class="fxpdf" src="${url(e.path)}" type="application/pdf">`;
    box.innerHTML = view + info + (/\.(txt|md|csv|json|js|mjs|ts|jsx|tsx|html?|css|py|java|kt|lua|luau|cpp|c|h|hpp|m|mm|swift|rs|go|sh|zsh|toml|ya?ml|xml|gradle|mcfunction|ini|cfg|log|properties)$/i.test(e.name) && e.size < 5e6 ? '<pre class="fxtext" id="fxtext">Loading…</pre>' : '');
    const sz = box.querySelector('.fxsz'); if (sz) sz.onclick = async () => { sz.textContent = 'Counting…'; try { sz.outerHTML = fmtSize(await fx('folderSize', e.path)); } catch (er) { fail(er); } };
    const tx = box.querySelector('#fxtext'); if (tx) fx('readText', e.path).then(t => { tx.textContent = t; }).catch(() => { tx.textContent = '(can’t read this file)'; });
  }

  // ---------- keyboard (only while Files is on screen) ----------
  addEventListener('keydown', e => {
    if (!root || !root.closest('.page.show') || F.mode === 'hub') return;
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
    const mod = IS_MAC ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase();
    let handled = true;
    if (mod && k === 'c') act('copy');
    else if (mod && k === 'x') act('cut');
    else if (mod && k === 'v') act('paste');
    else if (mod && k === 'a') { F.sel = new Set((F.items || []).map(i => i.path)); browser(); }
    else if (mod && e.shiftKey && k === 'n') act('newfolder');
    else if (mod && k === 'arrowup') nav('up');
    else if (mod && k === '[') nav('back');
    else if (mod && k === ']') nav('fwd');
    else if ((IS_MAC ? mod && (k === 'backspace' || k === 'delete') : k === 'delete') && F.sel.size) act('trash');
    else if (k === 'enter' && F.sel.size === 1) act('rename');
    else if ((mod && k === 'o') || (mod && k === 'arrowdown')) act('open');
    else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  window.VelliumFiles = { mount };
})();
