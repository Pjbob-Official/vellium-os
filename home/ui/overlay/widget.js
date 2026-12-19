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
  const lib = await api.getLibrary(), made = api.getAllApps ? await api.getAllApps() : [];
  const games = [...lib.games].sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
  const render = () => {
    const items = tab === 'games' ? games : made;
    $('#body').innerHTML = `<div style="display:flex;flex-direction:column;height:100%">
      <div class="tabs"><button class="tab ${tab === 'games' ? 'on' : ''}" data-t="games">Games</button><button class="tab ${tab === 'apps' ? 'on' : ''}" data-t="apps">Apps</button></div>
      <div class="pad"><div class="lgrid">${items.map(g => tab === 'games'
        ? `<div class="lt" data-id="${esc(g.id)}">${ART.cover(g)}<div class="nm">${esc(g.name)}</div></div>`
        : `<div class="lt app" data-id="${esc(g.id)}"><div class="top">${g.icon ? `<img class="appicon" src="${g.icon}">` : `<span>${esc(g.name[0])}</span>`}</div><div class="nm">${esc(g.name)}</div></div>`).join('')}</div></div></div>`;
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
// Sidebar (All songs, playlists, Spotify, YouTube) + searchable song list + now-playing bar.
// Playing a song only updates the bar and the highlight, so the list never jumps.
async function music_() {
  let songs = [], lists = [], ytMeta = {}, queue = [], idx = -1, view = { kind: 'all' }, q = '', naming = false, shuffle = false, renaming = false;
  let ytQ = '', ytResults = [], ytBusy = false;
  const audio = new Audio();
  audio.volume = 0.8;
  const fmt = t => isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '0:00';
  const ytSong = r => ({ name: r.title, folder: 'YouTube' + (r.channel ? ' · ' + r.channel : ''), url: 'yt:' + r.id, yt: r.id, thumb: r.thumb });
  const byUrl = u => u.startsWith('yt:') ? (ytMeta[u.slice(3)] && ytSong({ id: u.slice(3), ...ytMeta[u.slice(3)] })) : songs.find(x => x.url === u);
  const saveLists = () => api.savePlaylists({ lists, yt: ytMeta });
  const curList = () => view.kind === 'list' ? lists.find(l => l.id === view.id) : null;
  // "All songs" hides files that aren't in any playlist (nothing is deleted); "Show all files" shows them
  let showAll = false;
  const inLists = () => {
    const seen = new Set(), out = [];
    for (const l of lists) for (const u of l.songs) if (!seen.has(u)) { seen.add(u); const x = byUrl(u); if (x) out.push(x); }
    return out;
  };
  const allSongs = () => (showAll ? songs : inLists());
  const viewSongs = () => {
    const base = view.kind === 'list' ? (curList() ? curList().songs.map(byUrl).filter(Boolean) : []) : allSongs();
    return q ? base.filter(x => (x.name + ' ' + x.folder).toLowerCase().includes(q.toLowerCase())) : base;
  };
  const SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2"/></svg>';
  const SHUF = '<svg viewBox="0 0 24 24"><path d="M3 6h4l10 12h4M3 18h4l3-3.6M14 9.6L17 6h4M18 3l3 3-3 3M18 15l3 3-3 3"/></svg>';
  const DOTS = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>';

  $('#body').innerHTML = `<div class="mus"><aside class="msb" id="msb"></aside><section class="mmain" id="mmain"></section><section class="ytpane" id="ytpane"></section><footer class="mbar" id="mbar"></footer></div>`;

  function sidebar() {
    const item = (kind, id, icon, name, extra = '') => `<div class="mi ${view.kind === kind && (view.id || null) === (id || null) ? 'on' : ''}" data-v="${kind}" ${id ? `data-id="${id}"` : ''}>${icon}<span>${esc(name)}</span>${extra}</div>`;
    $('#msb').innerHTML = `${item('all', null, ICON('music'), 'All songs', `<small>${allSongs().length}</small>`)}
      <div class="lbl">PLAYLISTS</div>
      ${lists.map(l => item('list', l.id, ICON('folder'), l.name, `<small>${l.songs.length}</small>`)).join('')}
      ${naming ? `<div class="mi"><input id="pname" placeholder="Playlist name"></div>` : `<div class="mi" id="pnew">${ICON('plus')}<span>New playlist</span></div>`}
      <div class="lbl">MORE</div>
      ${item('spotify', null, ICON('music'), 'Spotify')}${item('youtube', null, ICON('globe'), 'YouTube')}`;
    $('#msb').querySelectorAll('[data-v]').forEach(el => {
      el.onclick = () => go({ kind: el.dataset.v, id: el.dataset.id });
      if (el.dataset.v === 'list') {
        el.oncontextmenu = e => { e.preventDefault(); listMenu(e.clientX, e.clientY, lists.find(l => l.id === el.dataset.id)); };
        el.ondragover = e => { e.preventDefault(); el.classList.add('drop'); };
        el.ondragleave = () => el.classList.remove('drop');
        el.ondrop = e => { e.preventDefault(); el.classList.remove('drop'); addTo(lists.find(l => l.id === el.dataset.id), e.dataTransfer.getData('text/plain')); };
      }
    });
    const pn = $('#pnew'); if (pn) pn.onclick = () => { naming = true; sidebar(); $('#pname').focus(); };
    const inp = $('#pname');
    if (inp) {
      inp.onkeydown = e => {
        if (e.key === 'Enter' && inp.value.trim()) { const l = { id: Date.now().toString(36), name: inp.value.trim(), songs: [] }; lists.push(l); saveLists(); naming = false; go({ kind: 'list', id: l.id }); }
        if (e.key === 'Escape') { naming = false; sidebar(); }
      };
      inp.onblur = () => { naming = false; setTimeout(sidebar, 100); };
    }
  }
  function addTo(l, url, song) {
    if (!l || !url) return;
    if (song && song.yt) ytMeta[song.yt] = { title: song.name, channel: song.folder.replace(/^YouTube( · )?/, ''), thumb: song.thumb };
    if (l.songs.includes(url)) return toast(`Already in ${l.name}`);
    l.songs.push(url); saveLists(); sidebar(); toast(`Added to ${l.name}`);
  }
  function go(v) { view = v; q = ''; renaming = false; sidebar(); main(); parkYt(); }

  // song list (or the Spotify / YouTube page)
  function main() {
    const yt = view.kind === 'youtube';
    $('#mmain').style.display = yt ? 'none' : '';
    $('#ytpane').style.display = yt || (cur() && cur().yt) || (ytSpare && ytSpare.preloadId) ? 'flex' : 'none';
    if (yt) { ytPane(); return; }
    const options = `<option value="all">All songs</option>${lists.map(l => `<option value="list:${l.id}">${esc(l.name)}</option>`).join('')}<option value="spotify">Spotify</option><option value="youtube">YouTube</option>`;
    const sel = view.kind === 'list' ? 'list:' + view.id : view.kind;
    const head = title => `<div class="mhead"><select id="msel">${options}</select><h3 id="mtitle">${title}</h3>${view.kind === 'list' && curList() ? `
      <button class="btn metal" id="pplay">Play</button><button class="btn" id="pdel">Delete</button>` : ''}</div>`;
    if (view.kind === 'spotify') {
      $('#mmain').innerHTML = head('Spotify') + `<div class="mview" id="mview"></div>`;
      spotifyView();
    } else {
      const l = curList();
      $('#mmain').innerHTML = head(l ? esc(l.name) : 'All songs') + (l ? '' : `<div class="mshow"><span>${showAll ? `All ${songs.length} files on this Mac` : 'Songs in your playlists'}</span><button class="tab ${showAll ? 'on' : ''}" id="mshowall">Show all files</button></div>`) + `<label class="msearch">${SEARCH}<input id="msq" placeholder="Search songs" value="${esc(q)}"></label><div class="mlist" id="mlist"></div>`;
      $('#msq').oninput = e => { q = e.target.value; list(); };
      const sa = $('#mshowall'); if (sa) sa.onclick = () => { showAll = !showAll; sidebar(); main(); };
      if (l) {
        $('#pplay').onclick = () => { const v = viewSongs(); playFrom(v, shuffle ? Math.floor(Math.random() * v.length) : 0); };
        $('#pdel').onclick = () => { const r = $('#pdel').getBoundingClientRect(); listMenu(r.left - 120, r.bottom + 4, l); confirmDelete(l); };
        $('#mtitle').ondblclick = () => { // double-click a playlist's name to rename it
          $('#mtitle').innerHTML = `<input class="url" id="rn" value="${esc(l.name)}" style="width:100%;height:28px">`;
          const rn = $('#rn'); rn.focus(); rn.select();
          rn.onkeydown = e => { if (e.key === 'Enter' && rn.value.trim()) { l.name = rn.value.trim(); saveLists(); sidebar(); main(); } if (e.key === 'Escape') main(); };
        };
      }
      list();
      if (l && idx < 0) { const first = viewSongs()[0]; if (first && first.yt) setTimeout(() => preloadNext(first), 300); }
    }
    const ms = $('#msel'); ms.value = sel;
    ms.onchange = () => { const v = ms.value; go(v.startsWith('list:') ? { kind: 'list', id: v.slice(5) } : { kind: v }); };
  }
  function list() {
    const v = viewSongs();
    const playing = queue[idx];
    $('#mlist').innerHTML = v.length ? v.map((x, i) => `<div class="srow ${playing && playing.url === x.url ? 'on' : ''}" draggable="true" data-i="${i}" data-url="${esc(x.url)}">${ICON('music')}<span class="n">${esc(x.name)}</span><small>${esc(x.folder)}</small><span class="more" data-rm="${i}" title="${view.kind === 'list' ? 'Remove from this playlist' : 'Remove from all playlists'}">${ICON('x')}</span><span class="more" data-more="${i}" title="More">${DOTS}</span></div>`).join('')
      : `<div class="mempty">${q ? 'No songs match.' : view.kind === 'list' ? 'This playlist is empty. Drag songs onto it in the sidebar, or right-click a song.' : showAll ? 'No music found. Songs in Music, Desktop and our song folders show up here.' : 'Only songs in your playlists show here. Press Show all files to add more.'}</div>`;
    $('#mlist').querySelectorAll('.srow').forEach(el => {
      el.onclick = e => { if (e.target.closest('[data-more],[data-rm]')) return; playFrom(v, +el.dataset.i); };
      el.ondragstart = e => e.dataTransfer.setData('text/plain', el.dataset.url);
      el.oncontextmenu = e => { e.preventDefault(); menu(e.clientX, e.clientY, v[+el.dataset.i]); };
    });
    $('#mlist').querySelectorAll('[data-rm]').forEach(el => el.onclick = () => removeSong(v[+el.dataset.rm]));
    $('#mlist').querySelectorAll('[data-more]').forEach(el => el.onclick = e => { const r = el.getBoundingClientRect(); menu(r.left - 150, r.bottom + 4, v[+el.dataset.more]); });
  }
  function removeSong(song) {
    const l = curList();
    if (l) { l.songs = l.songs.filter(u => u !== song.url); toast(`Removed from ${l.name}`); }
    else { lists.forEach(p => { p.songs = p.songs.filter(u => u !== song.url); }); toast('Removed from your playlists'); }
    saveLists(); sidebar(); list();
  }
  // right-click a playlist in the sidebar: rename or delete it
  function listMenu(x, y, p) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'menu'; m.id = 'menu';
    m.innerHTML = `<div data-m="open">${ICON('folder')}Open</div><div data-m="ren">${ICON('gear')}Rename</div><div data-m="del" style="color:#ff6b6b">${ICON('x')}Delete playlist</div>`;
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
    m.onclick = e => {
      const t = e.target.closest('[data-m]'); if (!t) return;
      if (t.dataset.m === 'open') go({ kind: 'list', id: p.id });
      if (t.dataset.m === 'ren') { go({ kind: 'list', id: p.id }); setTimeout(() => $('#mtitle') && $('#mtitle').ondblclick(), 50); }
      if (t.dataset.m === 'del') return confirmDelete(p);
      closeMenu();
    };
    setTimeout(() => addEventListener('mousedown', outside), 0);
  }
  function confirmDelete(p) {
    const m = $('#menu'); if (!m) return;
    m.innerHTML = `<div class="h2" style="letter-spacing:0;font-weight:600;color:var(--text)">Delete “${esc(p.name)}”?</div><div class="h2" style="letter-spacing:0;font-weight:500">Your song files stay on your Mac.</div>
      <div data-y style="color:#ff6b6b">${ICON('x')}Delete</div><div data-n>Cancel</div>`;
    m.onclick = e => {
      if (e.target.closest('[data-y]')) { lists = lists.filter(x => x !== p); saveLists(); if (view.kind === 'list' && view.id === p.id) go({ kind: 'all' }); else sidebar(); toast(`Deleted ${p.name}`); closeMenu(); }
      if (e.target.closest('[data-n]')) closeMenu();
    };
  }

  // right-click / ··· menu for a song
  function menu(x, y, song, addOnly) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'menu'; m.id = 'menu';
    const l = curList();
    m.innerHTML = `${addOnly ? '' : `<div data-m="play">${ICON('music')}Play</div>
      <div data-m="rm">${ICON('x')}${l ? `Remove from ${esc(l.name)}` : 'Remove from all playlists'}</div>`}
      <div class="h2">ADD TO PLAYLIST</div>
      ${lists.filter(p => addOnly || p !== l).map(p => `<div data-to="${p.id}">${ICON('folder')}${esc(p.name)}</div>`).join('') || '<div class="h2" style="letter-spacing:0;font-weight:500">No other playlists yet</div>'}
      <div data-m="new">${ICON('plus')}New playlist with this song</div>`;
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px';
    m.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
    m.onclick = e => {
      const t = e.target.closest('[data-m],[data-to]'); if (!t) return;
      if (t.dataset.m === 'play') { const v = viewSongs(); playFrom(v, v.indexOf(song)); }
      if (t.dataset.m === 'rm') removeSong(song);
      if (t.dataset.to) addTo(lists.find(p => p.id === t.dataset.to), song.url, song);
      if (t.dataset.m === 'new') { if (song.yt) ytMeta[song.yt] = { title: song.name, channel: song.folder.replace(/^YouTube( · )?/, ''), thumb: song.thumb }; const p = { id: Date.now().toString(36), name: song.name, songs: [song.url] }; lists.push(p); saveLists(); sidebar(); toast(`Made playlist “${song.name}”. Double-click its name to rename it.`); }
      closeMenu();
    };
    setTimeout(() => addEventListener('mousedown', outside), 0);
  }
  const outside = e => { if (!e.target.closest('#menu')) closeMenu(); };
  function closeMenu() { const m = $('#menu'); if (m) m.remove(); removeEventListener('mousedown', outside); }

  // YouTube: the real YouTube in a webview (kept alive so a video keeps playing when you switch
  // views). Vellium's buttons sit above it, and "Add to playlist" only shows on a video page.
  let ytWeb = null, ytSpare = null, ytUpdate = () => {};
  const ytVideoId = url => { try { const u = new URL(url); if (u.hostname.endsWith('youtube.com')) return u.searchParams.get('v') || (u.pathname.match(/^\/shorts\/([\w-]{6,})/) || [])[1] || null; if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null; } catch (e) {} return null; };
  function ytPane() {
    const pane = $('#ytpane');
    if (!ytWeb) {
      pane.innerHTML = `<div class="ytbar"><button class="tb" id="ytmine" title="Back to my music">${ICON('music')}</button>
          <button class="tb" id="ytback" title="Back">${ICON('back')}</button><button class="tb" id="ytfwd" title="Forward">${ICON('fwd')}</button>
          <span class="yttitle" id="yttitle">YouTube</span><button class="btn metal" id="ytadd" hidden>${ICON('plus')}Add to playlist</button></div>
        <div class="ytweb" id="ytwebwrap"></div>`;
      const make = src => {
        const wv = document.createElement('webview');
        wv.setAttribute('src', src);
        wv.setAttribute('partition', 'persist:vellium');
        wv.setAttribute('allowpopups', '');
        wv.addEventListener('dom-ready', () => { wv.__ready = true; if (wv.__muteWanted != null) try { wv.setAudioMuted(wv.__muteWanted); } catch (e) {} }, { once: true });
        $('#ytwebwrap').appendChild(wv);
        return wv;
      };
      ytWeb = make('https://www.youtube.com');
      ytSpare = make('about:blank');
      ytSpare.classList.add('spare');
      const update = () => {
        let url = ''; try { url = ytWeb.getURL(); } catch (e) {}
        const id = ytVideoId(url);
        $('#ytadd').hidden = !id;
        $('#yttitle').textContent = id ? (ytWeb.getTitle() || '').replace(/ - YouTube$/, '') : 'YouTube';
      };
      ytUpdate = update;
      for (const wv of [ytWeb, ytSpare]) ['did-navigate', 'did-navigate-in-page', 'page-title-updated'].forEach(ev => wv.addEventListener(ev, () => { if (wv === ytWeb) update(); }));
      $('#ytmine').onclick = () => go({ kind: 'all' });
      $('#ytback').onclick = () => ytWeb.canGoBack() && ytWeb.goBack();
      $('#ytfwd').onclick = () => ytWeb.canGoForward() && ytWeb.goForward();
      $('#ytadd').onclick = () => {
        const id = ytVideoId(ytWeb.getURL()); if (!id) return;
        const r = $('#ytadd').getBoundingClientRect();
        menu(r.left - 60, r.bottom + 4, ytSong({ id, title: (ytWeb.getTitle() || 'YouTube song').replace(/ - YouTube$/, ''), channel: '', thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }), true);
      };
    }
  }
  const pauseYtWeb = () => { if (ytWeb) try { ytWeb.executeJavaScript("document.querySelectorAll('video').forEach(v => v.pause())"); } catch (e) {} };
  // a webview only accepts loadURL/setAudioMuted once it's ready; before that, set src / remember the mute
  const openIn = (wv, url) => { if (wv.__ready) wv.loadURL(url); else wv.setAttribute('src', url); };
  const muteWv = (wv, on) => { wv.__muteWanted = on; if (wv.__ready) try { wv.setAudioMuted(on); } catch (e) {} };
  const jsOn = (wv, code) => { try { return wv.executeJavaScript(code).catch(() => null); } catch (e) { return Promise.resolve(null); } };
  // Preload: the next YouTube song in the queue loads in the hidden spare player, muted and held
  // paused near the start, so when it's its turn the players swap and it starts instantly.
  let preloadTimer = null;
  function preloadNext(song) {
    let next = song;
    if (!next) {
      if (shuffle || idx < 0 || !queue.length) return;
      next = queue[(idx + 1) % queue.length];
      if (!next || next === cur()) return;
    }
    if (!next || !next.yt || (cur() && cur().yt === next.yt)) return;
    ytPane();
    if (ytSpare.preloadId === next.yt) return; // already preloading this one: leave its timer alone
    clearInterval(preloadTimer);
    muteWv(ytSpare, true); // can never be heard while it's the spare
    ytSpare.preloadId = next.yt;
    ytSpare.preloadReady = false;
    openIn(ytSpare, `https://www.youtube.com/watch?v=${next.yt}`);
    parkYt();
    let tries = 0;
    preloadTimer = setInterval(async () => {
      if (++tries > 60) return clearInterval(preloadTimer);
      // keep it muted + paused; let it buffer a few seconds first so it starts instantly later
      const r = await jsOn(ytSpare, `(() => { const v = ${YT_VIDEO}; if (!v) return 0; v.muted = true;
        const buffered = v.buffered.length ? v.buffered.end(0) : 0;
        if (!document.querySelector('.ad-showing') && v.readyState >= 3 && (v.currentTime > 0.3 || buffered > 3)) { v.pause(); v.currentTime = 0; return 2; }
        return 1; })()`);
      if (r === 2) { ytSpare.preloadReady = true; clearInterval(preloadTimer); }
    }, 500);
  }
  // the main process calls this when something in another Vellium window starts playing
  window.__velliumPause = () => { audio.pause(); pauseYtWeb(); yt.playing = false; playBtn(); };

  async function spotifyView() {
    const st = await api.spotify('status');
    if (view.kind !== 'spotify') return;
    if (!st || !st.installed) {
      $('#mview').innerHTML = `<p class="muted">Spotify isn't installed on this computer. Install the Spotify app and its controls show up here.</p><button class="btn" id="getsp">Get Spotify</button>`;
      $('#getsp').onclick = () => api.launch({ id: 'web:https://www.spotify.com/download', name: 'Spotify' });
      return;
    }
    $('#mview').innerHTML = `<div class="np" style="padding:6px 0"><div class="art">${st.art ? `<img src="${st.art}">` : ICON('music')}</div>
      <div class="meta"><b>${esc(st.track || 'Nothing playing')}</b><small>${esc(st.artist || (st.running ? 'Spotify' : 'Spotify isn\'t open. Press play to start it.'))}</small>
      <div class="ctl"><button class="cbtn" data-s="previous">${PLAYER.prev}</button><button class="cbtn big" data-s="playpause">${st.playing ? PLAYER.pause : PLAYER.play}</button><button class="cbtn" data-s="next">${PLAYER.next}</button></div></div></div>`;
    $('#mview').querySelectorAll('[data-s]').forEach(b => b.onclick = () => api.spotify(b.dataset.s).then(() => setTimeout(spotifyView, 400)));
  }

  // YouTube songs play through the real YouTube page (embeds refuse most music videos). The
  // page lives in the YouTube pane; when you're elsewhere the pane is parked off-screen, still playing.
  const yt = { playing: false, t: 0, d: 0, id: null, endedFor: null };
  const YT_VIDEO = "(document.querySelector('video.html5-main-video') || document.querySelector('video'))";
  const ytJs = code => { if (!ytWeb) return Promise.resolve(null); try { return ytWeb.executeJavaScript(code).catch(() => null); } catch (e) { return Promise.resolve(null); } };
  // Only one thing plays at a time inside Music. Every 0.7 s look at the YouTube page:
  //  - our YouTube song: keep the bottom bar in sync, go to the next song when it ends
  //  - you started a video yourself on the YouTube tab: that wins, your song pauses
  //  - anything else (YouTube autoplaying the next video, a leftover video): pause it
  setInterval(async () => {
    if (!ytWeb) return;
    const v = await ytJs(`(() => { const v = ${YT_VIDEO}; return v ? { t: v.currentTime, d: v.duration, p: v.paused, e: v.ended, ad: !!document.querySelector('.ad-showing') } : null; })()`);
    if (!v) return;
    let id = null; try { id = ytVideoId(ytWeb.getURL()); } catch (e) {}
    const ours = cur() && cur().yt && id === cur().yt;
    if (ours) {
      yt.playing = !v.p; yt.t = v.ad ? 0 : v.t; yt.d = v.ad ? 0 : (isFinite(v.d) ? v.d : 0);
      playBtn(); progress();
      // auto-play the next song: at the end, or in its last moment (polling can miss the exact end)
      const nearEnd = !v.ad && yt.d > 5 && yt.t >= yt.d - 0.8;
      if ((v.e || nearEnd) && yt.endedFor !== cur().yt) { yt.endedFor = cur().yt; step(1); }
      return;
    }
    // YouTube jumped to its own "up next" video after our song finished: play OUR next song instead
    if (cur() && cur().yt && yt.endedFor !== cur().yt && yt.d > 5 && yt.t >= yt.d - 10 && Date.now() - (yt.startedAt || 0) > 4000) {
      yt.endedFor = cur().yt; step(1); return;
    }
    if (v.p) return;
    if (Date.now() - (yt.startedAt || 0) < 4000) return pauseYtWeb(); // our song is still loading: whatever plays now is leftover
    if (view.kind === 'youtube') {
      // you picked this video on the YouTube tab: it wins, Vellium's queue steps out of the way
      if (!audio.paused) audio.pause();
      if (cur()) { queue = []; idx = -1; bar(); highlight(); }
      return;
    }
    pauseYtWeb();
  }, 700);
  function parkYt() {
    const pane = $('#ytpane'); if (!pane) return;
    const showing = view.kind === 'youtube';
    const needed = !!(cur() && cur().yt) || !!(ytSpare && ytSpare.preloadId);
    pane.style.display = showing || needed ? 'flex' : 'none';
    pane.classList.toggle('parked', !showing && needed);
  }
  const cur = () => queue[idx];
  const isPaused = () => (cur() && cur().yt ? !yt.playing : audio.paused);
  const curTime = () => (cur() && cur().yt ? yt.t : audio.currentTime);
  const curDur = () => (cur() && cur().yt ? yt.d : audio.duration);
  function startSong(s) {
    if (s.yt) {
      audio.pause();
      ytPane();
      yt.t = 0; yt.d = 0; yt.id = s.yt; yt.endedFor = null; yt.startedAt = Date.now();
      if (ytSpare && ytSpare.preloadId === s.yt) {
        // preloaded: swap players and play straight away
        clearInterval(preloadTimer);
        pauseYtWeb();
        [ytWeb, ytSpare] = [ytSpare, ytWeb];
        ytWeb.classList.remove('spare'); ytSpare.classList.add('spare');
        ytWeb.preloadId = null; ytSpare.preloadId = null;
        muteWv(ytWeb, false); muteWv(ytSpare, true);
        jsOn(ytWeb, `(() => { const v = ${YT_VIDEO}; if (v) { v.muted = false; v.currentTime = 0; v.play(); } })()`);
        yt.startedAt = 0; // nothing to wait for
        ytUpdate();
      } else { muteWv(ytWeb, false); openIn(ytWeb, `https://www.youtube.com/watch?v=${s.yt}`); }
    } else {
      pauseYtWeb();
      audio.src = s.url; audio.play();
    }
    parkYt();
    setTimeout(preloadNext, 800);
  }
  function togglePlay() {
    if (idx < 0) return playFrom(viewSongs().length ? viewSongs() : songs, 0);
    if (cur().yt) { ytJs(`(() => { const v = ${YT_VIDEO}; if (v) { v.paused ? v.play() : v.pause(); } })()`); yt.playing = !yt.playing; playBtn(); }
    else if (audio.paused) audio.play(); else audio.pause();
  }
  function playBtn() { const b = $('#bplay'); if (b) b.innerHTML = isPaused() ? PLAYER.play : PLAYER.pause; }

  // bottom bar: only this and the highlight change while music plays
  function bar() {
    const s = queue[idx];
    $('#mbar').innerHTML = `<div class="art">${s && s.thumb ? `<img src="${esc(s.thumb)}">` : ICON('music')}</div>
      <div class="t"><b>${esc(s ? s.name : 'Nothing playing')}</b><small>${esc(s ? s.folder : 'Pick a song')}</small></div>
      <div class="ctl"><button class="cbtn sh ${shuffle ? 'on' : ''}" id="bsh" title="Shuffle">${SHUF}</button><button class="cbtn" id="bprev">${PLAYER.prev}</button>
        <button class="cbtn big" id="bplay">${isPaused() ? PLAYER.play : PLAYER.pause}</button><button class="cbtn" id="bnext">${PLAYER.next}</button></div>
      <div class="seekrow"><span id="t0">${fmt(curTime())}</span><div class="seek" id="seek"><i id="pos"></i></div><span id="t1">${fmt(curDur())}</span></div>`;
    $('#bplay').onclick = togglePlay;
    $('#bnext').onclick = () => step(1);
    $('#bprev').onclick = () => (curTime() > 3 ? seekTo(0) : step(-1));
    $('#bsh').onclick = () => { shuffle = !shuffle; $('#bsh').classList.toggle('on', shuffle); };
    $('#seek').onclick = e => { if (curDur()) seekTo(e.offsetX / e.currentTarget.clientWidth * curDur()); };
    progress();
  }
  function seekTo(t) { if (cur() && cur().yt) { ytJs(`(() => { const v = ${YT_VIDEO}; if (v) v.currentTime = ${+t || 0}; })()`); yt.t = t; } else audio.currentTime = t; progress(); }
  function highlight() {
    const s = queue[idx];
    document.querySelectorAll('#mlist .srow').forEach(el => el.classList.toggle('on', !!s && el.dataset.url === s.url));
  }
  function progress() {
    const p = $('#pos'); if (!p) return;
    p.style.width = (curTime() / (curDur() || 1) * 100) + '%';
    $('#t0').textContent = fmt(curTime()); $('#t1').textContent = fmt(curDur());
  }
  function playFrom(listSongs, i) { if (!listSongs[i]) return; queue = listSongs.slice(); idx = i; startSong(queue[i]); bar(); highlight(); }
  function step(d) {
    if (!queue.length) return;
    idx = shuffle ? Math.floor(Math.random() * queue.length) : (idx + d + queue.length) % queue.length;
    startSong(queue[idx]); bar(); highlight();
  }
  audio.onplay = audio.onpause = playBtn;
  audio.onended = () => step(1);
  audio.ontimeupdate = () => { if (!cur() || !cur().yt) progress(); };
  audio.onloadedmetadata = audio.ontimeupdate;
  addEventListener('keydown', e => { if (e.key === ' ' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#bplay').click(); } });
  setInterval(() => { if (view.kind === 'spotify') spotifyView(); }, 4000);
  let saved;
  [songs, saved] = await Promise.all([api.getMusic(), api.getPlaylists ? api.getPlaylists() : []]);
  if (Array.isArray(saved)) lists = saved; else { lists = (saved && saved.lists) || []; ytMeta = (saved && saved.yt) || {}; }
  sidebar(); main(); bar();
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
      <input class="url" id="url" placeholder="Search or type a web address" spellcheck="false"><button class="shield" id="shield" title="Ad blocker: click to switch Block / Stealth / Off">${ICON('shield')}<span id="shieldtxt"></span></button></div>
    <div class="views" id="views"></div></div>`;
  const blocked = new Map(); // webContents id -> count
  function shield() {
    const m = settings.adblock || 'block', t = tabs[cur];
    let id = null; try { id = t && t.wv.getWebContentsId(); } catch (e) {}
    $('#shieldtxt').textContent = m === 'off' ? 'Off' : m === 'stealth' ? 'Stealth' : `${blocked.get(id) || 0} blocked`;
    $('#shield').classList.toggle('off', m === 'off');
  }
  if (api.onBlocked) api.onBlocked(d => { blocked.set(d.id, d.count); shield(); });
  $('#shield').onclick = () => {
    const next = { block: 'stealth', stealth: 'off', off: 'block' }[settings.adblock || 'block'];
    api.saveSettings({ adblock: next });
    toast({ block: 'Ad blocker: Block (ads never load)', stealth: 'Ad blocker: Stealth (ads load hidden, sites can’t tell)', off: 'Ad blocker: Off' }[next]);
    setTimeout(() => { tabs.forEach(t => { try { blocked.delete(t.wv.getWebContentsId()); } catch (e) {} t.wv.reload(); }); shield(); }, 300);
  };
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
    wv.addEventListener('did-navigate', e => { if (tabs[cur] === t) $('#url').value = e.url === NEWTAB ? '' : e.url; try { blocked.delete(wv.getWebContentsId()); } catch (er) {} shield(); });
    wv.addEventListener('did-navigate-in-page', e => { if (tabs[cur] === t && e.isMainFrame) $('#url').value = e.url; });
    select(tabs.length - 1);
    if (url === NEWTAB) setTimeout(() => $('#url').focus(), 50);
  }
  function select(i) {
    cur = i;
    tabs.forEach((t, j) => t.wv.classList.toggle('on', j === i));
    const u = tabs[i].wv.getAttribute('src');
    try { const now = tabs[i].wv.getURL(); $('#url').value = now === NEWTAB ? '' : now; } catch (e) { $('#url').value = u === NEWTAB ? '' : u; }
    renderTabs(); shield();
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
      <div class="row"><div class="st"><b>Ad blocker</b><small>Block: ads never load (fastest; YouTube can sometimes notice). Stealth: ads load but stay hidden, so sites can't tell. On YouTube they play muted behind a cover and get skipped the moment YouTube allows.</small></div>
        ${['block', 'stealth', 'off'].map(m => `<button class="tab ${(settings.adblock || 'block') === m ? 'on' : ''}" data-ab="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>
      <div class="h">OVERLAY</div>
      <div class="row"><div class="st"><b>Open the overlay</b><small>Click, then press the keys you want</small></div><button class="keycap" id="key">${keyLabel(settings.overlayKey)}</button></div>
      ${isMac() ? `<div class="h">VELLIUM ON THIS MAC</div>
      <div class="row"><div class="st"><b>OS mode</b><small>Home takes over the screen and blocks Cmd-Tab, like booting into Vellium. Emergency exit: ${keyLabel(state.escapeKey)}</small></div><button class="toggle ${settings.osMode ? 'on' : ''}" id="os"></button></div>` : ''}
      <div class="row"><div class="st"><b>Startup video</b><small>Play the VM video + jingle when Vellium starts</small></div><button class="toggle ${settings.startupVideo !== false ? 'on' : ''}" id="sv"></button></div>
    </div>`;
    $('#body').querySelectorAll('[data-th]').forEach(el => el.onclick = () => api.saveSettings({ theme: el.dataset.th }));
    $('#body').querySelectorAll('[data-ab]').forEach(el => el.onclick = () => api.saveSettings({ adblock: el.dataset.ab }));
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
