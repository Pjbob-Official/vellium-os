// Vellium Home: the launcher shown after boot. Talks to the system only through
// window.vellium (Electron preload on Linux, mock.js on the Mac).
const api = window.vellium;
const DESKTOP = new URLSearchParams(location.search).get('desktop') === '1'; // Mac desktop mode: the Vellium Dock replaces the side menu
const $ = s => document.querySelector(s);
const S = { page: 'home', tab: 'all', settingsTab: 'appearance', lib: { games: [], apps: [] }, settings: {}, perf: false, cpuHist: [] };
const DEFAULTS = { theme: 'obsidian', iconStyle: 'color', startupVideo: true, bootDefault: 'vellium', bootTimeout: 5, overlay: true };

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  library: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  pad: '<path d="M6 8h12a4 4 0 0 1 4 4.5l-.6 4A3 3 0 0 1 16 18l-2-2h-4l-2 2a3 3 0 0 1-5.4-1.5l-.6-4A4 4 0 0 1 6 8z"/><path d="M8 11v4M6 13h4"/>',
  store: '<path d="M5 7h14l-1.2 12.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  boot: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  apps: '<path d="M12 2l2.4 5.6L20 10l-5.6 2.4L12 18l-2.4-5.6L4 10l5.6-2.4z"/><path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9z"/>',
};
const svg = (k, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}">${ICON[k]}</svg>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- stage scaling ----------
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  const st = $('#stage');
  st.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px,${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener('resize', fit);

// ---------- logo ----------
function drawLogo(c, scale = 0.36, glow = 1) {
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  const s = c.height * scale;
  V.drawEmblem(x, c.width / 2, c.height / 2, s, { gemGlow: glow, rim: 0.45, seam: 0.5 });
}

// ---------- toast ----------
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- data helpers ----------
const ago = ts => {
  if (!ts) return 'Never played';
  const h = (Date.now() / 1000 - ts) / 3600;
  if (h < 1) return 'Played just now';
  if (h < 24) return `Played ${Math.round(h)}h ago`;
  return `Played ${Math.round(h / 24)}d ago`;
};
const recent = () => [...S.lib.games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
const SRC = { steam: 'STEAM', patchwork: 'PATCHWORK', windows: 'WINDOWS', emulator: 'EMULATOR' };
const srcLabel = g => SRC[g.source] || (g.note || 'APP').toUpperCase();
const isMac = () => S.sys && S.sys.platform === 'mac';
async function launch(item) {
  toast(`Starting ${item.name}…`);
  const r = await api.launch(item);
  if (r && r.msg) setTimeout(() => toast(r.msg), 900);
}

// ---------- rail ----------
const NAV = [['home', 'Home'], ['library', 'Library'], ['made', 'Apps'], ['emulators', 'Emulators'], ['store', 'Store'], null, ['settings', 'Settings'], ['power', 'Power']];
function renderRail() {
  $('#rail').innerHTML = NAV.map(n => n ? `<div class="nav f" tabindex="0" data-nav="${n[0]}">${svg({ home: 'home', library: 'library', made: 'apps', emulators: 'pad', store: 'store', settings: 'gear', power: 'power' }[n[0]])}<span class="tip">${n[1]}</span></div>` : '<div class="grow"></div>').join('');
  $('#rail').querySelectorAll('.nav').forEach(el => el.onclick = () => navTo(el.dataset.nav));
  markRail();
}
function markRail() {
  const cur = S.page === 'library' && S.tab === 'emulators' ? 'emulators' : S.page;
  $('#rail').querySelectorAll('.nav').forEach(el => el.classList.toggle('on', el.dataset.nav === cur));
}
function navTo(where) {
  if (where === 'power') return openPower();
  if (where === 'store') return launch({ id: 'steam:store', name: 'Steam Store', source: 'steam-store' });
  if (where === 'emulators' || where === 'windows') { S.tab = where; where = 'library'; }
  else if (where === 'library' && S.page !== 'library') S.tab = 'all';
  S.page = where;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('show', p.id === where));
  if (where === 'library') renderLibrary();
  if (where === 'settings') renderSettings();
  if (where === 'made') renderMade();
  if (where === 'files') renderFiles();
  markRail();
  focusFirst();
}

// ---------- home ----------
function renderHome() {
  const games = recent();
  const hero = games[0];
  const emus = S.lib.apps.filter(a => a.kind === 'emulator');
  const winGames = S.lib.games.filter(g => g.source === 'patchwork');
  const showWin = !emus.length && winGames.length;
  const quick = S.lib.apps.filter(a => a.kind === 'quick').slice(0, 4);
  $('#homeGrid').innerHTML = `
    ${hero ? `<div class="hero">
      ${ART.hero(hero)}
      <div class="shade"></div>
      <div class="pill">${ago(hero.lastPlayed)}${hero.hours ? ` · ${hero.hours} h total` : ''}</div>
      <div class="info">
        <div class="kicker">CONTINUE PLAYING</div>
        <h2>${esc(hero.name)}</h2>
        <p>${esc(hero.note || (hero.source === 'steam' ? 'Steam' : 'App'))}</p>
        <div class="btns"><div class="play metal f" tabindex="0" data-launch="${esc(hero.id)}">${svg('play')}PLAY</div>
          <div class="ghost f" tabindex="0" data-nav="library">All games</div></div>
      </div></div>` : `<div class="hero glass"><div class="info"><div class="kicker">WELCOME</div><h2>No games yet</h2><p>Install Steam games and they show up here.</p></div></div>`}
    <div class="rowhead"><h3>RECENT</h3><span class="more f" tabindex="0" data-nav="library">See all ${S.lib.games.length} →</span></div>
    <div class="games">${games.slice(1, 7).map(g => tile(g)).join('')}</div>
    ${showWin ? `<div class="rowhead"><h3>WINDOWS GAMES</h3><span class="more f" tabindex="0" data-nav="windows">Played through Patchwork →</span></div>
    <div class="retros">${winGames.slice(0, 4).map((g, i) => `<div class="retro f" tabindex="0" data-launch="${esc(g.id)}">${g.art && g.art.hero ? `<img src="${g.art.hero}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : ART.retroArt(...[['#1f8f8a', '#0b3b39'], ['#6a4bd8', '#2b1b6b'], ['#e0a020', '#7a3e00'], ['#5b6b80', '#1d2430']][i % 4], i)}<span class="ct">PATCHWORK</span><div class="nm">${esc(g.name)}</div></div>`).join('')}</div>`
    : `<div class="rowhead"><h3>EMULATORS</h3><span class="more f" tabindex="0" data-nav="emulators">Bring your own games →</span></div>
    <div class="retros">${emus.slice(0, 4).map((e, i) => `<div class="retro f" tabindex="0" data-launch="${esc(e.id)}">${ART.retroArt(e.color[0], e.color[1], i)}${e.count != null ? `<span class="ct">${e.count} games</span>` : ''}<div class="nm">${esc(e.name)}</div></div>`).join('')}</div>`}
    <div class="side">
      <div class="glass widget">
        <div class="wtitle">PERFORMANCE <span class="toggle f ${S.perf ? 'on' : ''}" tabindex="0" id="perfToggle"></span></div>
        <div class="big"><b id="cpuBig">--</b><span>% CPU · <span id="gpuName"></span></span></div>
        <canvas class="spark" id="spark" width="720" height="128"></canvas>
        <div class="meters">
          <div class="meter"><small>CPU</small><b id="mCpu">--</b><div class="bar"><i id="bCpu"></i></div></div>
          <div class="meter"><small>GPU</small><b id="mGpu">--</b><div class="bar"><i id="bGpu"></i></div></div>
          <div class="meter"><small>RAM</small><b id="mRam">--</b><div class="bar"><i id="bRam"></i></div></div>
        </div>
      </div>
      <div class="glass widget">
        <div class="wtitle">QUICK LAUNCH</div>
        <div class="ql">${quick.map(a => `<div class="qitem f" tabindex="0" data-launch="${esc(a.id)}"><span class="qicon" style="background:linear-gradient(135deg,${a.color ? a.color.join(',') : 'var(--well2),var(--well)'})">${esc(a.name[0])}</span>${esc(a.name)}</div>`).join('')}</div>
      </div>
      <div class="glass widget">
        <div class="wtitle">SYSTEM</div>
        <div class="sysrow">Storage <b id="sDisk">--</b></div>
        <div class="sysrow">Up for <b id="sUp">--</b></div>
        <div class="sysrow">Vellium <b id="sVer">--</b></div>
      </div>
    </div>
    <div class="hint"><span><kbd>A</kbd>Play</span><span><kbd>B</kbd>Back</span><span><kbd>☰</kbd>Power</span></div>`;
  wire($('#homeGrid'));
  $('#perfToggle').onclick = togglePerf;
  if (S.sys) $('#sVer').textContent = S.sys.version.split(' ')[0];
}
function tile(g, focusable = true) {
  return `<div class="game ${focusable ? 'f' : ''}" tabindex="0" data-launch="${esc(g.id)}">${ART.cover(g)}<span class="src">${esc(srcLabel(g))}</span><div class="nm">${esc(g.name)}</div></div>`;
}
function wire(root) {
  root.querySelectorAll('[data-launch]').forEach(el => el.onclick = () => {
    const id = el.dataset.launch;
    const item = S.lib.games.find(g => g.id === id) || S.lib.apps.find(a => a.id === id);
    if (item) launch(item);
  });
  root.querySelectorAll('[data-nav]').forEach(el => { if (!el.classList.contains('nav')) el.onclick = () => navTo(el.dataset.nav); });
}

// ---------- library ----------
function renderLibrary() {
  const q = ($('#q').value || '').trim().toLowerCase();
  const hasWin = S.lib.games.some(g => g.source === 'patchwork' || g.source === 'windows');
  const hasEmu = S.lib.apps.some(a => a.kind === 'emulator');
  const tabs = [['all', 'All'], ['steam', 'Steam'], ...(hasWin ? [['windows', 'Windows']] : []), ['apps', 'Apps'], ...(hasEmu || !isMac() ? [['emulators', 'Emulators']] : [])];
  let items;
  if (S.tab === 'emulators') items = S.lib.apps.filter(a => a.kind === 'emulator').map(a => ({ ...a, source: 'emulator', note: 'Emulator' }));
  else if (S.tab === 'apps') items = S.lib.apps.filter(a => a.kind !== 'emulator').map(a => ({ ...a, source: 'app', note: 'App' }));
  else if (S.tab === 'windows') items = recent().filter(g => g.source === 'patchwork' || g.source === 'windows');
  else items = recent().filter(g => S.tab === 'all' || g.source === S.tab);
  if (q) items = items.filter(i => i.name.toLowerCase().includes(q));
  $('#library').innerHTML = `
    <div class="libhead"><h1>LIBRARY</h1><span class="count">${items.length} ${S.tab === 'all' ? 'games' : 'items'}${q ? ` matching “${esc(q)}”` : ''}</span>
      <div class="tabs">${tabs.map(([k, n]) => `<span class="tab f ${S.tab === k ? 'on' : ''}" tabindex="0" data-tab="${k}">${n}</span>`).join('')}</div></div>
    <div class="libgrid">${items.length ? items.map(g => tile(g)).join('') : `<div class="empty">${S.tab === 'emulators' ? 'No emulators yet. Turn them on in first-time setup.' : 'Nothing here yet.'}</div>`}</div>`;
  $('#library').querySelectorAll('[data-tab]').forEach(el => el.onclick = () => { S.tab = el.dataset.tab; renderLibrary(); markRail(); });
  $('#library').querySelectorAll('[data-launch]').forEach(el => el.onclick = () => {
    const item = items.find(i => i.id === el.dataset.launch);
    if (item) launch(item);
  });
}
$('#q').addEventListener('input', () => { if (S.page !== 'library') { S.page = 'library'; S.tab = 'all'; document.querySelectorAll('.page').forEach(p => p.classList.toggle('show', p.id === 'library')); markRail(); } renderLibrary(); });

// ---------- files ----------
function renderFiles() {
  if (window.VelliumFiles && api.files) VelliumFiles.mount($('#files'));
  else $('#files').innerHTML = '<div class="libhead"><h1>FILES</h1><span class="count">Files works in the Vellium app (not the browser preview)</span></div>';
}

// ---------- apps we made ----------
async function renderMade() {
  const draw = () => {
    const q = (S.appsQ || '').toLowerCase();
    const apps = (S.allApps || []).filter(a => !q || a.name.toLowerCase().includes(q));
    const grid = $('#appgrid');
    if (!grid) return;
    grid.innerHTML = !S.allApps ? '<div class="empty">Finding your apps…</div>' : apps.length ? apps.map(a => `<div class="acard f" tabindex="0" data-app="${esc(a.id)}">
      <div class="atile">${a.icon ? `<img src="${a.icon}" alt="">` : `<span>${esc(a.name[0])}</span>`}</div><b>${esc(a.name)}</b></div>`).join('') : '<div class="empty">No apps match.</div>';
    grid.querySelectorAll('[data-app]').forEach(el => el.onclick = () => { const a = S.allApps.find(x => x.id === el.dataset.app); if (a) launch(a); });
    $('#appcount').textContent = S.allApps ? `${apps.length} apps` : '';
  };
  $('#made').innerHTML = `<div class="libhead"><h1>APPS</h1><span class="count" id="appcount"></span>
      <span class="tab f ${S.appsAll ? 'on' : ''}" tabindex="0" id="appsall" title="Also show system utilities, installers and helpers">Show all apps</span>
      <label class="search appsearch"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="appq" class="f" placeholder="Search apps" value="${esc(S.appsQ || '')}"></label></div>
    <div class="appgrid" id="appgrid"></div>`;
  $('#appq').oninput = e => { S.appsQ = e.target.value; draw(); };
  $('#appsall').onclick = () => { S.appsAll = !S.appsAll; S.allApps = null; renderMade(); };
  draw();
  if (api.getAllApps) { const list = await api.getAllApps(!!S.appsAll); S.allApps = list; if (S.page === 'made') draw(); }
}

// ---------- settings ----------
const STABS = [['appearance', 'Appearance', 'palette'], ['performance', 'Performance', 'bolt'], ['startup', 'Startup', 'boot'], ['about', 'About', 'info']];
async function renderSettings() {
  const st = S.settings;
  const tabsHTML = `<div class="snav glass">${STABS.map(([k, n, ic]) => `<div class="sitem f ${S.settingsTab === k ? 'on' : ''}" tabindex="0" data-stab="${k}">${svg(ic)}${n}</div>`).join('')}</div>`;
  let body = '';
  if (S.settingsTab === 'appearance') {
    body = `<h2>APPEARANCE</h2><p class="lead">Pick a theme. It also recolours the boot, shutdown and update screens.</p>
      ${row('App icons', 'Icons in the Vellium Dock and Launch: in colour, or silver to match the chrome look.', seg('iconStyle', [['color', 'Colour'], ['silver', 'Silver']]))}
      <div class="themes">${THEMES.map(t => `<div class="tcard f ${st.theme === t.id ? 'on' : ''}" tabindex="0" data-theme="${t.id}">
        <div class="sw" style="background:${t.wall}"><canvas width="300" height="180" data-em="${t.accentKey}"></canvas></div>
        <div class="tn"><div>${t.name}${t.id === 'obsidian' ? ' · default' : ''}<small>${t.blurb}</small></div><span class="check"></span></div></div>`).join('')}</div>`;
  } else if (S.settingsTab === 'performance') {
    body = `<h2>PERFORMANCE</h2><p class="lead">Performance Mode pushes your CPU and GPU to full speed and pauses background stuff while you play.</p>
      ${row('Performance Mode', isMac() ? 'Keeps your Mac awake and running at full speed while you play. (macOS Game Mode also turns on by itself in full-screen games.)' : 'Max clocks + game priority. Uses more power and runs warmer.', `<span class="toggle f ${S.perf ? 'on' : ''}" tabindex="0" data-act="perf"></span>`)}
      ${isMac() ? '' : row('In-game overlay', 'FPS, frame time and temperatures in the corner while you play (MangoHud).', `<span class="toggle f ${st.overlay ? 'on' : ''}" tabindex="0" data-set="overlay"></span>`)}`;
  } else if (S.settingsTab === 'startup') {
    body = `<h2>STARTUP</h2><p class="lead">${isMac() ? 'What happens when Vellium Home opens.' : 'What happens when the computer turns on.'}</p>
      ${isMac() ? row('OS mode', 'Home takes over the screen and blocks Cmd-Tab, like booting into Vellium. Emergency exit: Control + Option + Cmd + Q.', `<span class="toggle f ${st.osMode !== false ? 'on' : ''}" tabindex="0" data-osmode></span>`) : ''}
      ${api.overlay ? row('Overlay key', 'Opens the overlay from anywhere. Change it in the overlay\'s Settings widget.', `<span class="btn line">${esc((st.overlayKey || '').replace('Alt', isMac() ? 'Option' : 'Alt').replace(/\+/g, ' + '))}</span>`) : ''}
      ${row('Startup video', 'Play the VM power-on video and jingle when Vellium starts.', `<span class="toggle f ${st.startupVideo ? 'on' : ''}" tabindex="0" data-set="startupVideo"></span>`)}
      ${isMac() ? '' : `${row('Start in', 'Which system the boot picker chooses when you don\'t press anything.', seg('bootDefault', [['vellium', 'Vellium'], ['windows', 'Windows'], ['last', 'Last used']]))}
      ${row('Boot picker wait', 'How long the picker waits before starting.', seg('bootTimeout', [[0, 'Skip'], [3, '3 s'], [5, '5 s'], [10, '10 s']]))}
      ${row('Restart into Windows', 'Reboot straight into Windows once. Next restart shows the picker again.', `<span class="btn line f" tabindex="0" data-act="windows">Restart now</span>`)}`}`;
  } else {
    const sys = await api.getSystem();
    body = `<h2>ABOUT</h2><p class="lead">Vellium OS</p>
      <canvas id="aboutEm" width="560" height="260" style="width:280px;height:130px;display:block;margin:0 0 20px"></canvas>
      ${row('Version', esc(sys.version), '')}${row('Computer', esc(sys.hostname), '')}${row('User', esc(sys.user), '')}`;
  }
  $('#settings').innerHTML = tabsHTML + `<div class="spanel glass">${body}</div>`;
  $('#settings').querySelectorAll('[data-stab]').forEach(el => el.onclick = () => { S.settingsTab = el.dataset.stab; renderSettings().then(focusFirst); });
  $('#settings').querySelectorAll('[data-theme]').forEach(el => el.onclick = () => setTheme(el.dataset.theme));
  $('#settings').querySelectorAll('canvas[data-em]').forEach(c => { const keep = V.accent; V.setAccent(c.dataset.em); drawLogo(c, 0.3); V.accent = keep; });
  $('#settings').querySelectorAll('[data-set]').forEach(el => el.onclick = () => { S.settings[el.dataset.set] = !S.settings[el.dataset.set]; save(); renderSettings(); });
  $('#settings').querySelectorAll('[data-seg]').forEach(el => el.onclick = () => { const v = el.dataset.v; S.settings[el.dataset.seg] = isNaN(+v) ? v : +v; save(); renderSettings(); });
  $('#settings').querySelectorAll('[data-osmode]').forEach(el => el.onclick = () => { S.settings.osMode = S.settings.osMode === false; save(); renderSettings(); });
  $('#settings').querySelectorAll('[data-act="perf"]').forEach(el => el.onclick = togglePerf);
  $('#settings').querySelectorAll('[data-act="windows"]').forEach(el => el.onclick = () => doPower('windows'));
  const ab = $('#aboutEm');
  if (ab) { const x = ab.getContext('2d'); V.drawEmblem(x, 140, 120, 60, { gemGlow: 1, rim: 0.5 }); V.drawWordmark(x, 'VELLIUM', 420, 120, 30); }
}
const row = (t, s, ctl) => `<div class="srow"><div class="st"><b>${t}</b><small>${s}</small></div>${ctl}</div>`;
const seg = (key, opts) => `<div class="seg">${opts.map(([v, n]) => `<span class="f ${S.settings[key] == v ? 'on' : ''}" tabindex="0" data-seg="${key}" data-v="${v}">${n}</span>`).join('')}</div>`;
function save() { api.saveSettings(S.settings); }
function setTheme(id) {
  S.settings.theme = id; save();
  applyTheme(id);
  drawLogo($('#topEm'), 0.36);
  renderHome(); drawSpark();
  renderSettings().then(() => { const el = document.querySelector(`[data-theme="${id}"]`); if (el) focus(el); });
  toast(`Theme: ${THEMES.find(t => t.id === id).name}`);
}

// ---------- performance + stats ----------
async function togglePerf() {
  S.perf = await api.setPerf(!S.perf);
  $('#perfChip').classList.toggle('on', S.perf);
  document.querySelectorAll('#perfToggle,[data-act="perf"]').forEach(t => t.classList.toggle('on', S.perf));
  toast(S.perf ? 'Performance Mode on' : 'Performance Mode off');
}
const gb = b => (b / 1e9).toFixed(1) + 'G';
function fmtUp(s) { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}h ${m}m` : `${m}m`; }
async function pollStats() {
  const s = await api.getStats();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const bar = (id, p) => { const el = document.getElementById(id); if (el) el.style.width = Math.round(p) + '%'; };
  set('cpuT', s.cpuTemp != null ? Math.round(s.cpuTemp) + '°C' : Math.round(s.cpu) + '%');
  set('gpuT', s.gpuTemp != null ? Math.round(s.gpuTemp) + '°C' : s.gpu != null ? Math.round(s.gpu) + '%' : '--');
  set('cpuBig', Math.round(s.cpu)); set('gpuName', s.gpuName || '');
  set('mCpu', Math.round(s.cpu) + '%'); bar('bCpu', s.cpu);
  set('mGpu', s.gpu != null ? Math.round(s.gpu) + '%' : '--'); bar('bGpu', s.gpu || 0);
  set('mRam', gb(s.ram.used)); bar('bRam', s.ram.used / s.ram.total * 100);
  if (s.disk) set('sDisk', `${Math.round((s.disk.total - s.disk.used) / 1e9)} GB free`);
  set('sUp', fmtUp(s.uptime || 0));
  S.cpuHist.push(s.cpu); if (S.cpuHist.length > 60) S.cpuHist.shift();
  drawSpark();
}
function drawSpark() {
  const c = $('#spark'); if (!c) return;
  const x = c.getContext('2d'), h = S.cpuHist, W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  if (h.length < 2) return;
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  const pts = h.map((v, i) => [i / 59 * W, H - 6 - (v / 100) * (H - 12)]);
  const off = W - pts[pts.length - 1][0];
  pts.forEach(p => p[0] += off);
  const g = x.createLinearGradient(0, 0, 0, H);
  const n = parseInt(acc.slice(1), 16), rgb = `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`;
  g.addColorStop(0, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.beginPath(); x.moveTo(pts[0][0], H); pts.forEach(p => x.lineTo(p[0], p[1])); x.lineTo(W, H); x.fillStyle = g; x.fill();
  x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]));
  x.strokeStyle = acc; x.lineWidth = 3; x.shadowColor = acc; x.shadowBlur = 10; x.stroke(); x.shadowBlur = 0;
}
function tick() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// ---------- power ----------
function openPower() {
  $('#pmenu').innerHTML = `<h2>POWER</h2>
    ${pbtn('shutdown', 'power', 'Shut down', '')}${pbtn('restart', 'restart', 'Restart', isMac() ? '' : 'Shows the boot picker')}
    ${isMac() ? '' : pbtn('windows', 'monitor', 'Restart into Windows', 'Goes straight to Windows, just this once')}${pbtn('sleep', 'moon', 'Sleep', '')}
    ${isMac() ? pbtn('desktop', 'library', 'Quit to macOS', 'Close Vellium Home. Your games keep running.') : pbtn('desktop', 'library', 'Desktop mode', 'Leave Home for a normal desktop. Open Vellium Home to come back.')}`;
  $('#power').classList.add('show');
  $('#pmenu').querySelectorAll('[data-power]').forEach(el => el.onclick = () => doPower(el.dataset.power));
  focusFirst($('#pmenu'));
}
const pbtn = (k, ic, t, s) => `<div class="pbtn f" tabindex="0" data-power="${k}">${svg(ic)}<div>${t}${s ? `<small>${s}</small>` : ''}</div></div>`;
function closeOverlay() { $('#power').classList.remove('show'); focusFirst(); }
$('#power').onclick = e => { if (e.target.id === 'power') closeOverlay(); };
async function doPower(a) {
  closeOverlay();
  const r = await api.power(a);
  if (r && r.msg) toast(r.msg);
}

// ---------- focus + spatial navigation (keyboard, controller) ----------
function focusables(root = document) {
  const ov = $('#power').classList.contains('show') ? $('#power') : null;
  return [...(ov || root).querySelectorAll('.f')].filter(el => el.offsetParent !== null && (ov || !el.closest('.overlay')));
}
function focus(el) {
  document.querySelectorAll('.f.focus').forEach(e => e.classList.remove('focus'));
  if (!el) return;
  el.classList.add('focus');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function focusFirst(root) {
  const list = focusables(root || document.querySelector('.page.show') || document);
  const pref = list.find(e => e.classList.contains('play')) || list.find(e => !e.closest('.rail') && !e.closest('.top')) || list[0];
  focus(pref);
}
function move(dir) {
  const cur = document.querySelector('.f.focus');
  const all = focusables();
  if (!cur) return focusFirst();
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestD = 1e9;
  for (const el of all) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    const ok = dir === 'left' ? dx < -4 : dir === 'right' ? dx > 4 : dir === 'up' ? dy < -4 : dy > 4;
    if (!ok) continue;
    const along = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy);
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const d = along + across * 2.2;
    if (d < bestD) { bestD = d; best = el; }
  }
  if (best) focus(best);
}
function activate() { const el = document.querySelector('.f.focus'); if (el) el.click(); }
function back() {
  if ($('#power').classList.contains('show')) return closeOverlay();
  if (S.page !== 'home') navTo('home');
  else if (DESKTOP && api.overlay) api.overlay.hideHome();
}
addEventListener('keydown', e => {
  if (introPlaying) { endIntro(); e.preventDefault(); return; }
  const typing = document.activeElement && document.activeElement.id === 'q';
  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  if (map[e.key] && !(typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) { e.preventDefault(); move(map[e.key]); }
  else if (e.key === 'Enter' && !typing) { e.preventDefault(); activate(); }
  else if (e.key === 'Escape') { e.preventDefault(); if (typing) { $('#q').blur(); focusFirst(); } else back(); }
});
document.addEventListener('mouseover', e => { const f = e.target.closest('.f'); if (f && !f.matches('input')) focus(f); });

// controller: A=0 B=1 Start=9 Select=8, d-pad 12-15, left stick
const pad = { held: {}, next: {} };
function pollPad(t) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
  if (gp) {
    const btn = i => gp.buttons[i] && gp.buttons[i].pressed;
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const want = { up: btn(12) || ay < -0.5, down: btn(13) || ay > 0.5, left: btn(14) || ax < -0.5, right: btn(15) || ax > 0.5, a: btn(0), b: btn(1), start: btn(9) };
    for (const [k, on] of Object.entries(want)) {
      if (on && !pad.held[k]) { press(k); pad.next[k] = t + 380; }
      else if (on && ['up', 'down', 'left', 'right'].includes(k) && t > pad.next[k]) { press(k); pad.next[k] = t + 110; }
      pad.held[k] = on;
    }
  }
  requestAnimationFrame(pollPad);
}
function press(k) {
  if (introPlaying) return endIntro();
  if (k === 'a') activate(); else if (k === 'b') back(); else if (k === 'start') openPower(); else move(k);
}

// ---------- startup video ----------
let introPlaying = false;
function playIntro() {
  const v = $('#introV');
  introPlaying = true;
  $('#intro').classList.add('show');
  v.currentTime = 0;
  v.play().catch(() => { v.muted = true; v.play().catch(endIntro); });
  v.onended = endIntro;
}
function endIntro() {
  if (!introPlaying) return;
  introPlaying = false;
  const v = $('#introV');
  $('#intro').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450 }).onfinish = () => { $('#intro').classList.remove('show'); v.pause(); };
  focusFirst();
}
$('#intro').onclick = endIntro;

// ---------- boot ----------
(async function start() {
  fit();
  S.settings = Object.assign({}, DEFAULTS, await api.getSettings());
  applyTheme(S.settings.theme);
  drawLogo($('#topEm'), 0.36);
  const sys = S.sys = await api.getSystem();
  $('#avatar').textContent = (sys.user || '?')[0].toUpperCase();
  S.lib = await api.getLibrary();
  S.perf = await api.getPerf();
  $('#perfChip').classList.toggle('on', S.perf);
  $('#perfChip').onclick = togglePerf;
  document.querySelector('.brand').onclick = () => { if (introPlaying) endIntro(); navTo('home'); }; // logo = main page
  renderRail();
  renderHome();
  document.getElementById('home').classList.add('show');
  tick(); setInterval(tick, 5000);
  pollStats(); setInterval(pollStats, 2000);
  requestAnimationFrame(pollPad);
  document.body.classList.toggle('desktop', DESKTOP);
  if (api.onNav) api.onNav(page => { if (introPlaying) endIntro(); navTo(page); });
  if (api.onDesktop) api.onDesktop(on => document.body.classList.toggle('desktop', on));
  if (api.onSettings) api.onSettings(st => {
    const themeChanged = st.theme !== S.settings.theme;
    S.settings = Object.assign({}, DEFAULTS, st);
    if (themeChanged) { applyTheme(S.settings.theme); drawLogo($('#topEm'), 0.36); renderHome(); drawSpark(); }
    if (S.page === 'settings') renderSettings();
  });
  if (api.onFocus) api.onFocus(async () => { S.lib = await api.getLibrary(); if (S.page === 'home') renderHome(); });
  if (S.settings.startupVideo && !new URLSearchParams(location.search).has('nointro')) playIntro(); else focusFirst();
  document.fonts && document.fonts.ready.then(() => drawLogo($('#topEm'), 0.36));
})();
