// One overlay widget per window: ?type=performance|launch|music|browser|settings|power.
const api = window.vellium, ov = api.overlay;
const TYPE = new URLSearchParams(location.search).get('type');
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TITLES = { performance: ['PERFORMANCE', 'bolt'], launch: ['LAUNCH', 'rocket'], music: ['MUSIC', 'music'], browser: ['BROWSER', 'globe'], settings: ['SETTINGS', 'gear'], power: ['POWER', 'power'] };
let settings = {}, state = {}, sys = {};
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
const isMac = () => sys.platform === 'mac';

// ---------- frame ----------
$('#title').innerHTML = ICON(TITLES[TYPE][1]) + TITLES[TYPE][0];
$('#close').innerHTML = ICON('x');
$('#pin').innerHTML = ICON('pin');
$('#close').onclick = () => ov.closeWidget(TYPE);
$('#pin').onclick = () => ov.pin(TYPE, !(state.widgets && state.widgets[TYPE].pinned));
function onState(s) {
  state = s;
  const pinned = s.widgets[TYPE].pinned;
  $('#pin').classList.toggle('on', pinned);
  document.body.classList.toggle('pinned', pinned);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && TYPE !== 'browser') ov.close(); });

// ---------- performance ----------
function performance_() {
  const hist = [];
  $('#body').innerHTML = `<div class="pad">
    <div class="row"><div class="st"><b>Performance Mode</b><small>${isMac() ? 'Keeps your Mac awake at full speed' : 'Max clocks + game priority'}</small></div><button class="toggle" id="perf"></button></div>
    <canvas class="spark" id="spark" width="700" height="140"></canvas>
    <div class="meters">
      <div class="meter"><small>CPU</small><b id="cpu">--</b><div class="bar2"><i id="bcpu"></i></div></div>
      <div class="meter"><small>GPU</small><b id="gpu">--</b><div class="bar2"><i id="bgpu"></i></div></div>
      <div class="meter"><small>RAM</small><b id="ram">--</b><div class="bar2"><i id="bram"></i></div></div>
    </div></div>`;
  const perf = $('#perf');
  api.getPerf().then(on => perf.classList.toggle('on', on));
  perf.onclick = async () => perf.classList.toggle('on', await api.setPerf(!perf.classList.contains('on')));
  const draw = () => {
    const c = $('#spark'), x = c.getContext('2d'), W = c.width, H = c.height;
    x.clearRect(0, 0, W, H);
    if (hist.length < 2) return;
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    x.beginPath();
    hist.forEach((v, i) => { const px = W - (hist.length - 1 - i) * (W / 59), py = H - 6 - v / 100 * (H - 12); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.strokeStyle = acc; x.lineWidth = 3; x.shadowColor = acc; x.shadowBlur = 10; x.stroke();
  };
  const poll = async () => {
    const s = await api.getStats();
    hist.push(s.cpu); if (hist.length > 60) hist.shift();
    $('#cpu').textContent = Math.round(s.cpu) + '%'; $('#bcpu').style.width = s.cpu + '%';
    $('#gpu').textContent = s.gpu != null ? Math.round(s.gpu) + '%' : '--'; $('#bgpu').style.width = (s.gpu || 0) + '%';
    $('#ram').textContent = (s.ram.used / 1e9).toFixed(1) + 'G'; $('#bram').style.width = s.ram.used / s.ram.total * 100 + '%';
    draw();
  };
  poll(); setInterval(poll, 1500);
}

// ---------- launch ----------
async function launch_() {
  let tab = 'games';
  const lib = await api.getLibrary(), made = api.getMade ? await api.getMade() : [];
  const games = [...lib.games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
  const render = () => {
    const items = tab === 'games' ? games : made.filter(a => a.installed);
    $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">
      <div class="tabs"><button class="tab ${tab === 'games' ? 'on' : ''}" data-t="games">Games</button><button class="tab ${tab === 'apps' ? 'on' : ''}" data-t="apps">Our apps</button></div>
      <div class="pad"><div class="lgrid">${items.map(g => tab === 'games'
        ? `<div class="lt" data-id="${esc(g.id)}">${ART.cover(g)}<div class="nm">${esc(g.name)}</div></div>`
        : `<div class="lt app" data-id="${esc(g.id)}"><div class="top" style="background:linear-gradient(135deg,${g.color.join(',')})">${g.icon ? `<img class="appicon" src="${g.icon}">` : `<span>${esc(g.name[0])}</span>`}</div><div class="nm">${esc(g.name)}</div></div>`).join('')}</div></div></div>`;
    $('#body').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
    $('#body').querySelectorAll('[data-id]').forEach(el => el.onclick = async () => {
      const it = items.find(i => i.id === el.dataset.id);
      toast(`Starting ${it.name}…`);
      const r = await api.launch(it);
      if (r && r.msg) toast(r.msg);
    });
  };
  render();
}

// ---------- music ----------
async function music_() {
  let tab = 'mine', songs = [], lists = [], queue = [], idx = -1, openList = null, addFor = null, naming = false, shuffle = false;
  const audio = new Audio();
  audio.volume = 0.8;
  const fmt = t => isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '0:00';
  const byUrl = u => songs.find(x => x.url === u);
  const saveLists = () => api.savePlaylists(lists);
  const player = (title, sub, art, playing) => `
    <div class="np"><div class="art">${art ? `<img src="${art}">` : ICON('music')}</div>
      <div class="meta"><b>${esc(title)}</b><small>${esc(sub)}</small>
      <div class="ctl"><button class="cbtn" data-c="prev">${PLAYER.prev}</button><button class="cbtn big" data-c="play">${playing ? PLAYER.pause : PLAYER.play}</button><button class="cbtn" data-c="next">${PLAYER.next}</button>
        <button class="tab ${shuffle ? 'on' : ''}" data-c="shuffle" style="margin-left:6px">Shuffle</button></div></div></div>`;
  const songRow = (x, i, extra = '') => `<div class="song ${queue[idx] && queue[idx].url === x.url ? 'on' : ''}" data-i="${i}">${ICON('music')}<span>${esc(x.name)}</span><small>${esc(x.folder)}</small>${extra}</div>`;
  async function render() {
    const tabs = `<div class="tabs">${[['mine', 'My music'], ['lists', 'Playlists'], ['spotify', 'Spotify'], ['youtube', 'YouTube']].map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-t="${k}">${n}</button>`).join('')}</div>`;
    const now = queue[idx];
    const nowBlock = () => `${player(now ? now.name : 'Pick a song', now ? (openList && tab === 'lists' ? openList.name : now.folder) : `${songs.length} songs on this computer`, null, !audio.paused)}
        <div class="seek" id="seek"><i id="pos"></i></div><div class="times"><span id="t0">0:00</span><span id="t1">${fmt(audio.duration)}</span></div>`;
    if (tab === 'mine') {
      $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}${nowBlock()}
        <div class="songs">${songs.length ? songs.map((x, i) => songRow(x, i, `<button class="tb" data-add="${i}" title="Add to a playlist">${ICON('plus')}</button>`)
          + (addFor === i ? `<div class="row" style="margin:4px 6px 8px">${lists.length ? lists.map((l, j) => `<button class="tab" data-to="${j}">${esc(l.name)}</button>`).join('') : '<span class="muted">No playlists yet. Make one in the Playlists tab.</span>'}</div>` : '')).join('')
          : '<p class="muted" style="padding:10px">No music found. Songs in Music, Desktop and our song folders show up here.</p>'}</div></div>`;
      $('#body').querySelectorAll('[data-i]').forEach(el => el.onclick = e => { if (e.target.closest('[data-add]')) return; playFrom(songs, +el.dataset.i); });
      $('#body').querySelectorAll('[data-add]').forEach(el => el.onclick = () => { addFor = addFor === +el.dataset.add ? null : +el.dataset.add; render(); });
      $('#body').querySelectorAll('[data-to]').forEach(el => el.onclick = () => {
        const l = lists[+el.dataset.to], song = songs[addFor];
        if (!l.songs.includes(song.url)) { l.songs.push(song.url); saveLists(); toast(`Added to ${l.name}`); } else toast(`Already in ${l.name}`);
        addFor = null; render();
      });
    } else if (tab === 'lists') {
      if (!openList) {
        $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}<div class="pad">
          ${naming ? `<div class="row"><input class="url" id="pname" placeholder="Playlist name" style="flex:1"><button class="btn metal" id="pmake">Make</button></div>` : `<button class="btn metal" id="pnew" style="margin-bottom:12px">${ICON('plus')}New playlist</button>`}
          ${lists.map((l, j) => `<div class="pw" data-open="${j}">${ICON('music')}<div>${esc(l.name)}<small>${l.songs.length} song${l.songs.length === 1 ? '' : 's'}</small></div></div>`).join('') || '<p class="muted">No playlists yet.</p>'}</div></div>`;
        const pn = $('#pnew'); if (pn) pn.onclick = () => { naming = true; render(); setTimeout(() => $('#pname').focus(), 30); };
        const make = () => { const n = $('#pname').value.trim(); if (!n) return; lists.push({ id: Date.now().toString(36), name: n, songs: [] }); saveLists(); naming = false; render(); };
        const pm = $('#pmake'); if (pm) { pm.onclick = make; $('#pname').onkeydown = e => { if (e.key === 'Enter') make(); if (e.key === 'Escape') { naming = false; render(); } }; }
        $('#body').querySelectorAll('[data-open]').forEach(el => el.onclick = () => { openList = lists[+el.dataset.open]; render(); });
      } else {
        const ls = openList.songs.map(byUrl).filter(Boolean);
        $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}${nowBlock()}
          <div style="display:flex;gap:8px;align-items:center;padding:6px 14px"><button class="tb" id="pback">${ICON('back')}</button><b style="flex:1">${esc(openList.name)}</b>
            <button class="btn metal" id="pplay" ${ls.length ? '' : 'disabled'}>Play</button><button class="btn" id="pdel">Delete</button></div>
          <div class="songs">${ls.map((x, i) => songRow(x, i, `<button class="tb" data-rm="${i}" title="Remove from playlist">${ICON('x')}</button>`)).join('') || '<p class="muted" style="padding:10px">Empty. Add songs with + in My music.</p>'}</div></div>`;
        $('#pback').onclick = () => { openList = null; render(); };
        $('#pplay').onclick = () => playFrom(ls, shuffle ? Math.floor(Math.random() * ls.length) : 0);
        $('#pdel').onclick = () => { if ($('#pdel').dataset.sure) { lists = lists.filter(l => l !== openList); saveLists(); openList = null; render(); } else { $('#pdel').dataset.sure = 1; $('#pdel').textContent = 'Sure?'; } };
        $('#body').querySelectorAll('[data-i]').forEach(el => el.onclick = e => { if (e.target.closest('[data-rm]')) return; playFrom(ls, +el.dataset.i); });
        $('#body').querySelectorAll('[data-rm]').forEach(el => el.onclick = () => { openList.songs = openList.songs.filter(u => u !== ls[+el.dataset.rm].url); saveLists(); render(); });
      }
    } else if (tab === 'spotify') {
      const st = await api.spotify('status');
      if (!st || !st.installed) {
        $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}<div class="pad"><p class="muted">Spotify isn't installed on this computer. Install the Spotify app and its controls show up here.</p>
          <button class="btn" id="getsp">Get Spotify</button></div></div>`;
        $('#getsp').onclick = () => api.launch({ id: 'web:https://www.spotify.com/download', name: 'Spotify' });
      } else {
        $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}${player(st.track || 'Nothing playing', st.artist || 'Spotify', st.art, st.playing)}
          <p class="muted" style="padding:4px 16px">${st.running ? '' : 'Spotify isn\'t open. Press play to start it.'}</p></div>`;
        wire({ play: () => api.spotify('playpause').then(later), next: () => api.spotify('next').then(later), prev: () => api.spotify('previous').then(later) });
      }
    } else {
      $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">${tabs}<div class="pad">
        <p class="muted">YouTube and YouTube Music play in the Vellium browser, with ads blocked.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn metal" data-yt="https://music.youtube.com">YouTube Music</button><button class="btn" data-yt="https://www.youtube.com">YouTube</button></div></div></div>`;
      $('#body').querySelectorAll('[data-yt]').forEach(b => b.onclick = () => openInBrowser(b.dataset.yt));
    }
    if (tab === 'mine' || (tab === 'lists' && openList)) {
      $('#seek').onclick = e => { if (audio.duration) audio.currentTime = e.offsetX / e.currentTarget.clientWidth * audio.duration; };
      wire({ play: () => idx < 0 ? playFrom(songs, 0) : (audio.paused ? audio.play() : audio.pause()), next: () => step(1), prev: () => step(-1),
        shuffle: () => { shuffle = !shuffle; render(); } });
    }
    $('#body').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; addFor = null; render(); });
  }
  const later = () => setTimeout(render, 400);
  function wire(fns) { $('#body').querySelectorAll('[data-c]').forEach(b => { if (fns[b.dataset.c]) b.onclick = fns[b.dataset.c]; }); }
  function playFrom(list, i) { if (!list[i]) return; queue = list.slice(); idx = i; audio.src = queue[i].url; audio.play(); render(); }
  function step(d) {
    if (!queue.length) return;
    idx = shuffle ? Math.floor(Math.random() * queue.length) : (idx + d + queue.length) % queue.length;
    audio.src = queue[idx].url; audio.play(); render();
  }
  audio.onplay = audio.onpause = () => { if (tab === 'mine' || tab === 'lists') render(); };
  audio.onended = () => step(1);
  audio.ontimeupdate = () => {
    const p = $('#pos'); if (!p) return;
    p.style.width = (audio.currentTime / (audio.duration || 1) * 100) + '%';
    $('#t0').textContent = fmt(audio.currentTime); $('#t1').textContent = fmt(audio.duration);
  };
  setInterval(() => { if (tab === 'spotify') render(); }, 4000);
  [songs, lists] = await Promise.all([api.getMusic(), api.getPlaylists ? api.getPlaylists() : []]);
  render();
}
// tell the browser widget to open a page (widgets share storage: same app, same origin)
function openInBrowser(url) {
  localStorage.setItem('vellium-open-url', JSON.stringify({ url, t: Date.now() }));
  if (!state.widgets.browser.open) ov.toggleWidget('browser');
}

// ---------- browser ----------
function browser_() {
  const NEWTAB = new URL('newtab.html', location.href).href;
  const tabs = [];
  let cur = -1;
  $('#body').innerHTML = `<div class="bwrap"><div class="btabs" id="btabs"></div>
    <div class="btool"><button class="tb" id="bk">${ICON('back')}</button><button class="tb" id="fw">${ICON('fwd')}</button><button class="tb" id="rl">${ICON('reload')}</button>
      <input class="url" id="url" placeholder="Search or type a web address" spellcheck="false"><span class="shield" title="Ads blocked">${ICON('shield')}</span></div>
    <div class="views" id="views"></div></div>`;
  const toUrl = q => /^[a-z]+:\/\//i.test(q) ? q : /^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(q) ? 'https://' + q : 'https://www.google.com/search?q=' + encodeURIComponent(q);
  function renderTabs() {
    $('#btabs').innerHTML = tabs.map((t, i) => `<div class="btab ${i === cur ? 'on' : ''}" data-i="${i}"><span>${esc(t.title || 'New tab')}</span><span class="x" data-x="${i}">${ICON('x')}</span></div>`).join('') + `<div class="newtab" id="nt">${ICON('plus')}</div>`;
    $('#btabs').querySelectorAll('[data-i]').forEach(el => el.onclick = e => { if (e.target.closest('[data-x]')) return; select(+el.dataset.i); });
    $('#btabs').querySelectorAll('[data-x]').forEach(el => el.onclick = () => closeTab(+el.dataset.x));
    $('#nt').onclick = () => newTab();
  }
  function newTab(url = NEWTAB) {
    const wv = document.createElement('webview');
    wv.setAttribute('src', url);
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('partition', 'persist:vellium');
    $('#views').appendChild(wv);
    const t = { wv, title: 'New tab' };
    tabs.push(t);
    wv.addEventListener('page-title-updated', e => { t.title = e.title; renderTabs(); });
    wv.addEventListener('did-navigate', e => { if (tabs[cur] === t) $('#url').value = e.url === NEWTAB ? '' : e.url; });
    wv.addEventListener('did-navigate-in-page', e => { if (tabs[cur] === t && e.isMainFrame) $('#url').value = e.url; });
    select(tabs.length - 1);
    if (url === NEWTAB) setTimeout(() => $('#url').focus(), 50);
  }
  function select(i) {
    cur = i;
    tabs.forEach((t, j) => t.wv.classList.toggle('on', j === i));
    const u = tabs[i].wv.getAttribute('src');
    try { const now = tabs[i].wv.getURL(); $('#url').value = now === NEWTAB ? '' : now; } catch (e) { $('#url').value = u === NEWTAB ? '' : u; }
    renderTabs();
  }
  function closeTab(i) {
    tabs[i].wv.remove(); tabs.splice(i, 1);
    if (!tabs.length) return newTab();
    select(Math.min(i, tabs.length - 1));
  }
  const wv = () => tabs[cur].wv;
  $('#bk').onclick = () => wv().canGoBack() && wv().goBack();
  $('#fw').onclick = () => wv().canGoForward() && wv().goForward();
  $('#rl').onclick = () => wv().reload();
  $('#url').onkeydown = e => { if (e.key === 'Enter') { wv().loadURL(toUrl($('#url').value.trim())); wv().focus(); } };
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 't') { e.preventDefault(); newTab(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'w') { e.preventDefault(); closeTab(cur); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'l') { e.preventDefault(); $('#url').select(); }
  });
  const takeOpen = () => {
    try { const m = JSON.parse(localStorage.getItem('vellium-open-url')); if (m && Date.now() - m.t < 5000) { localStorage.removeItem('vellium-open-url'); newTab(m.url); return true; } } catch (e) {}
    return false;
  };
  addEventListener('storage', e => { if (e.key === 'vellium-open-url' && e.newValue) takeOpen(); });
  if (api.onNewTab) api.onNewTab(url => newTab(url));
  if (!takeOpen()) newTab();
}

// ---------- settings ----------
function settings_() {
  const render = () => {
    $('#body').innerHTML = `<div class="pad">
      <div class="h">THEME</div>
      <div class="themes">${THEMES.map(t => `<div class="th ${settings.theme === t.id ? 'on' : ''}" data-th="${t.id}" style="background:${t.wall}"><span>${t.name.split(' ')[0]}</span><i style="background:${t.accent};box-shadow:0 0 8px ${t.accent}"></i></div>`).join('')}</div>
      <div class="row"><div class="st"><b>App icons</b><small>Colour, or silver to match the chrome look</small></div>
        <button class="tab ${settings.iconStyle !== 'silver' ? 'on' : ''}" data-icons="color">Colour</button><button class="tab ${settings.iconStyle === 'silver' ? 'on' : ''}" data-icons="silver">Silver</button></div>
      <div class="h">OVERLAY</div>
      <div class="row"><div class="st"><b>Open the overlay</b><small>Click, then press the keys you want</small></div><button class="keycap" id="key">${keyLabel(settings.overlayKey)}</button></div>
      ${isMac() ? `<div class="h">VELLIUM ON THIS MAC</div>
      <div class="row"><div class="st"><b>OS mode</b><small>Home takes over the screen and blocks Cmd-Tab, like booting into Vellium. Emergency exit: ${keyLabel(state.escapeKey)}</small></div><button class="toggle ${settings.osMode ? 'on' : ''}" id="os"></button></div>` : ''}
      <div class="row"><div class="st"><b>Startup video</b><small>Play the VM video + jingle when Vellium starts</small></div><button class="toggle ${settings.startupVideo !== false ? 'on' : ''}" id="sv"></button></div>
    </div>`;
    $('#body').querySelectorAll('[data-th]').forEach(el => el.onclick = () => api.saveSettings({ theme: el.dataset.th }));
    $('#body').querySelectorAll('[data-icons]').forEach(el => el.onclick = () => api.saveSettings({ iconStyle: el.dataset.icons }));
    const os = $('#os'); if (os) os.onclick = () => api.saveSettings({ osMode: !settings.osMode });
    $('#sv').onclick = () => api.saveSettings({ startupVideo: settings.startupVideo === false });
    $('#key').onclick = recordKey;
  };
  function recordKey() {
    const k = $('#key');
    k.classList.add('rec'); k.textContent = 'Press keys…';
    const onKey = async e => {
      e.preventDefault();
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      removeEventListener('keydown', onKey, true);
      if (e.key === 'Escape') return render();
      const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Command'].filter(Boolean);
      if (!mods.length) { toast('Use at least one of Option, Control, Shift or Cmd'); return render(); }
      const name = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : ({ Space: 'Space', Tab: 'Tab', Backquote: '`', Enter: 'Enter' }[e.code] || e.key.toUpperCase());
      const accel = [...mods, name].join('+');
      const ok = await ov.setKey(accel);
      toast(ok ? `Overlay key: ${keyLabel(accel)}` : `${keyLabel(accel)} is taken by another app`);
    };
    addEventListener('keydown', onKey, true);
  }
  render();
  return render;
}
const keyLabel = k => (k || '').replace('Alt', isMac() ? 'Option' : 'Alt').replace('Command', 'Cmd').replace(/\+/g, ' + ');

// ---------- power ----------
function power_() {
  const items = [['home', 'home', 'Vellium Home', 'Back to your games'], ['sleep', 'moon', 'Sleep', ''], ['restart', 'restart', 'Restart', ''],
    ['shutdown', 'power', 'Shut down', ''], ...(isMac() ? [['desktop', 'exit', 'Quit to macOS', 'Close Vellium']] : [['windows', 'monitor', 'Restart into Windows', 'Just this once']])];
  $('#body').innerHTML = `<div class="pad">${items.map(([k, ic, t, s]) => `<div class="pw" data-p="${k}">${ICON(ic)}<div>${t}${s ? `<small>${s}</small>` : ''}</div></div>`).join('')}</div>`;
  $('#body').querySelectorAll('[data-p]').forEach(el => el.onclick = async () => {
    if (el.dataset.p === 'home') return ov.home();
    const r = await api.power(el.dataset.p);
    if (r && r.msg) toast(r.msg);
  });
}

// ---------- start ----------
(async () => {
  settings = await api.getSettings();
  sys = await api.getSystem();
  applyTheme(settings.theme);
  document.body.classList.toggle('silver', settings.iconStyle === 'silver');
  onState(await ov.state());
  ov.onState(onState);
  const rerender = { performance: performance_, launch: launch_, music: music_, browser: browser_, settings: settings_, power: power_ }[TYPE]();
  api.onSettings(s => { settings = s; applyTheme(s.theme); document.body.classList.toggle('silver', s.iconStyle === 'silver'); if (TYPE === 'settings' && typeof rerender === 'function') rerender(); });
})();
