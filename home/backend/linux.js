// Vellium Home's Linux backend: finds games and apps, launches them, reads system stats,
// switches Performance Mode and handles power actions. Exposed to the UI over IPC.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile } = require('child_process');

const home = () => process.env.HOME || os.homedir();
const exists = p => { try { fs.accessSync(p); return true; } catch (e) { return false; } };
const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 4000 }, (err, out) => res(err ? null : String(out))));
const detach = (cmd, args) => { const p = spawn(cmd, args, { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); };

// ---------- Valve KeyValues (.vdf / .acf) ----------
function parseVdf(text) {
  const tok = [];
  const re = /"((?:[^"\\]|\\.)*)"|([{}])/g;
  let m;
  while ((m = re.exec(text))) tok.push(m[2] ? m[2] : { s: m[1].replace(/\\(.)/g, '$1') });
  let i = 0;
  const obj = () => {
    const o = {};
    while (i < tok.length) {
      const t = tok[i++];
      if (t === '}') return o;
      const key = t.s.toLowerCase();
      const v = tok[i++];
      o[key] = v === '{' ? obj() : v && v.s;
    }
    return o;
  };
  return obj();
}

// ---------- Steam ----------
function steamRoots() {
  const h = home();
  return [path.join(h, '.local/share/Steam'), path.join(h, '.steam/steam'),
    path.join(h, '.var/app/com.valvesoftware.Steam/.local/share/Steam')]
    .filter(p => exists(path.join(p, 'steamapps')))
    .filter((p, i, a) => a.findIndex(q => fs.realpathSync(q) === fs.realpathSync(p)) === i);
}
const NOT_GAMES = /^(Proton|Steam Linux Runtime|Steamworks Common|SteamVR|Steam Audio|Steam Controller Configs|VTube Studio|Wallpaper Engine|Soundpad|Blender)/i;
function findArt(root, appid, file) {
  const cache = path.join(root, 'appcache/librarycache');
  const flat = path.join(cache, `${appid}_${file}`);
  if (exists(flat)) return flat;
  const dir = path.join(cache, String(appid));
  if (!exists(dir)) return null;
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { const r = walk(p); if (r) return r; } else if (e.name === file) return p;
    }
    return null;
  };
  try { return walk(dir); } catch (e) { return null; }
}
const fileUrl = p => p ? 'file://' + p.split('/').map(encodeURIComponent).join('/') : null;
function steamGames(roots = steamRoots()) {
  const games = new Map();
  for (const root of roots) {
    const lf = parseVdf(read(path.join(root, 'steamapps/libraryfolders.vdf')) || '');
    const libs = new Set([path.join(root, 'steamapps')]);
    for (const v of Object.values(lf.libraryfolders || {})) if (v && v.path) libs.add(path.join(v.path, 'steamapps'));
    for (const lib of libs) {
      let files = [];
      try { files = fs.readdirSync(lib).filter(f => /^appmanifest_\d+\.acf$/.test(f)); } catch (e) { continue; }
      for (const f of files) {
        const st = (parseVdf(read(path.join(lib, f)) || '').appstate) || {};
        if (!st.appid || !st.name || NOT_GAMES.test(st.name) || games.has(st.appid)) continue;
        games.set(st.appid, {
          id: 'steam:' + st.appid, name: st.name, source: 'steam',
          lastPlayed: +st.lastplayed || 0,
          installDir: st.installdir ? path.join(lib, 'common', st.installdir) : null,
          art: { portrait: fileUrl(findArt(root, st.appid, 'library_600x900.jpg')), hero: fileUrl(findArt(root, st.appid, 'library_hero.jpg')) },
        });
      }
    }
  }
  return [...games.values()];
}

// ---------- .desktop apps (native + Flatpak) ----------
function desktopDirs() {
  const h = home();
  return ['/usr/share/applications', '/usr/local/share/applications', path.join(h, '.local/share/applications'),
    '/var/lib/flatpak/exports/share/applications', path.join(h, '.local/share/flatpak/exports/share/applications')];
}
function parseDesktop(text) {
  const e = {};
  let inMain = false;
  for (const line of text.split('\n')) {
    if (/^\[/.test(line)) { inMain = line.trim() === '[Desktop Entry]'; continue; }
    if (!inMain) continue;
    const m = line.match(/^([A-Za-z]+)=(.*)$/);
    if (m && !(m[1] in e)) e[m[1]] = m[2].trim();
  }
  return e;
}
const QUICK = [[/steam$/i, 'Steam', ['#1b2838', '#2a475e']], [/discord/i, 'Discord', ['#5865f2', '#404eed']],
  [/obs/i, 'OBS', ['#302e31', '#151416']], [/firefox|chromium|brave|google-chrome/i, 'Browser', ['#ff7139', '#a8329e']]];
const EMU = /retroarch|dolphin|pcsx2|duckstation|ppsspp|rpcs3|cemu|ryujinx|melonds|mgba|snes9x|es-de|emulationstation|xemu|flycast|azahar|lime3ds/i;
const EMU_COLORS = [['#8bac0f', '#306230'], ['#6a4bd8', '#2b1b6b'], ['#e0a020', '#7a3e00'], ['#5b6b80', '#1d2430'], ['#d84b6a', '#5c1426'], ['#2fb6a0', '#0d4a42']];
function desktopApps() {
  const seen = new Set();
  const games = [], apps = [];
  for (const dir of desktopDirs()) {
    let files = [];
    try { files = fs.readdirSync(dir).filter(f => f.endsWith('.desktop')); } catch (e) { continue; }
    for (const f of files) {
      const id = f.replace(/\.desktop$/, '');
      if (seen.has(id)) continue;
      const d = parseDesktop(read(path.join(dir, f)) || '');
      if (d.Type !== 'Application' || d.NoDisplay === 'true' || d.Hidden === 'true' || !d.Name) continue;
      seen.add(id);
      const cats = (d.Categories || '').split(';');
      if (/steam:\/\/rungameid/.test(d.Exec || '')) continue; // Steam's own shortcuts; listed from manifests
      const q = QUICK.find(([re]) => re.test(id));
      if (q) { apps.push({ id: 'app:' + id, name: q[1], kind: 'quick', color: q[2] }); continue; }
      if (cats.includes('Emulator') || EMU.test(id)) {
        apps.push({ id: 'app:' + id, name: d.Name, kind: 'emulator', color: EMU_COLORS[apps.filter(a => a.kind === 'emulator').length % EMU_COLORS.length] });
        continue;
      }
      if (cats.includes('Game')) {
        const name = /prismlauncher|minecraft/i.test(id) ? 'Minecraft' : /sober/i.test(id) ? 'Roblox' : d.Name;
        games.push({ id: 'app:' + id, name, source: 'app', note: name !== d.Name ? d.Name : 'App', lastPlayed: 0, art: null });
        continue;
      }
      apps.push({ id: 'app:' + id, name: d.Name, kind: 'app' });
    }
  }
  return { games, apps };
}

// ---------- stats ----------
let lastCpu = null;
function cpuUsage() {
  const l = (read('/proc/stat') || '').split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
  if (!l.length) return 0;
  const idle = l[3] + (l[4] || 0), total = l.reduce((a, b) => a + b, 0);
  let pct = 0;
  if (lastCpu) pct = 100 * (1 - (idle - lastCpu.idle) / Math.max(1, total - lastCpu.total));
  lastCpu = { idle, total };
  return Math.max(0, Math.min(100, pct));
}
function hwmonTemps() {
  const out = {};
  const base = '/sys/class/hwmon';
  let list = [];
  try { list = fs.readdirSync(base); } catch (e) { return out; }
  for (const h of list) {
    const name = (read(path.join(base, h, 'name')) || '').trim();
    const t = +(read(path.join(base, h, 'temp1_input')) || NaN) / 1000;
    if (isNaN(t)) continue;
    if (/k10temp|coretemp|zenpower|cpu_thermal/.test(name) && out.cpu == null) out.cpu = t;
    if (/amdgpu|nouveau|i915|xe/.test(name) && out.gpu == null) out.gpu = t;
  }
  return out;
}
async function gpuInfo() {
  let drm = [];
  try { drm = fs.readdirSync('/sys/class/drm').filter(d => /^card\d+$/.test(d)); } catch (e) {}
  for (const c of drm) {
    const busy = read(`/sys/class/drm/${c}/device/gpu_busy_percent`);
    if (busy != null) return { util: +busy, name: (read(`/sys/class/drm/${c}/device/product_name`) || 'AMD GPU').trim() };
  }
  const nv = await run('nvidia-smi', ['--query-gpu=utilization.gpu,temperature.gpu,name', '--format=csv,noheader,nounits']);
  if (nv) { const [u, t, n] = nv.split('\n')[0].split(',').map(s => s.trim()); return { util: +u, temp: +t, name: n }; }
  return { util: null, name: '' };
}
function meminfo() {
  const m = {};
  for (const l of (read('/proc/meminfo') || '').split('\n')) { const x = l.match(/^(\w+):\s+(\d+)/); if (x) m[x[1]] = +x[2] * 1024; }
  return { total: m.MemTotal || os.totalmem(), used: (m.MemTotal || os.totalmem()) - (m.MemAvailable || os.freemem()) };
}
function disk() {
  try { const s = fs.statfsSync(home()); return { total: s.blocks * s.bsize, used: (s.blocks - s.bavail) * s.bsize }; } catch (e) { return null; }
}


// ---------- music files ----------
const AUDIO = /\.(mp3|m4a|aac|wav|flac|ogg)$/i;
function findMusic(dirs) {
  const out = [], seen = new Set();
  const walk = (d, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      if (out.length >= 500 || e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth > 0) walk(p, depth - 1);
      else if (e.isFile() && AUDIO.test(e.name) && !seen.has(e.name.toLowerCase())) {
        seen.add(e.name.toLowerCase()); // same song saved in two folders shows once
        out.push({ name: e.name.replace(AUDIO, ''), folder: path.basename(d), url: fileUrl(p), mtime: fs.statSync(p).mtimeMs });
      }
    }
  };
  for (const [d, depth] of dirs) walk(d, depth);
  return out.sort((a, b) => b.mtime - a.mtime);
}

// ---------- settings ----------
const settingsFile = () => path.join(home(), '.config/vellium/settings.json');

// ---------- API ----------
module.exports = {
  async getAllApps() {
    const d = desktopApps();
    return [...d.apps, ...d.games].map(a => ({ id: a.id, name: a.name, icon: null })).sort((a, b) => a.name.localeCompare(b.name));
  },
  parseVdf, parseDesktop, steamGames, fileUrl, findMusic,
  async getMusic() { return findMusic([[path.join(home(), 'Music'), 3], [path.join(home(), 'Desktop'), 1]]); },
  async spotify(cmd) {
    // MPRIS through playerctl (Spotify's Linux app supports it)
    if (cmd !== 'status') { await run('playerctl', ['-p', 'spotify', { playpause: 'play-pause', next: 'next', previous: 'previous' }[cmd] || 'status']); return { ok: true }; }
    const st = (await run('playerctl', ['-p', 'spotify', 'metadata', '--format', '{{status}}\t{{title}}\t{{artist}}\t{{mpris:artUrl}}'])) || '';
    const installed = !!(await run('sh', ['-c', 'command -v spotify || flatpak info com.spotify.Client']));
    const [status, track, artist, art] = st.trim().split('\t');
    return { installed, running: !!st, playing: status === 'Playing', track, artist, art };
  },
  async getSystem() {
    const pkg = JSON.parse(read(path.join(__dirname, '..', 'package.json')) || '{}');
    return { user: os.userInfo().username, hostname: os.hostname(), version: pkg.version || '0.0.0' };
  },
  async getLibrary() {
    const d = desktopApps();
    return { games: [...steamGames(), ...d.games], apps: d.apps };
  },
  async getMade() {
    // Linux can open the web ones; Mac apps are listed by the Mac version only
    const list = JSON.parse(read(path.join(__dirname, 'made.json')) || '{"apps":[]}').apps;
    return list.filter(a => a.web).map(a => ({ id: 'web:' + a.web, name: a.name, blurb: a.blurb, color: a.color, type: 'web', installed: true, icon: null }));
  },
  async launch(item) {
    const id = item.id || '';
    if (id.startsWith('web:')) { detach('xdg-open', [id.slice(4)]); return { ok: true }; }
    if (id === 'steam:store') { detach('xdg-open', ['steam://store']); return { ok: true }; }
    if (id.startsWith('steam:')) { detach('xdg-open', ['steam://rungameid/' + id.slice(6)]); return { ok: true }; }
    if (id.startsWith('app:')) { detach('gtk-launch', [id.slice(4)]); return { ok: true }; }
    return { ok: false, msg: `Don't know how to start ${item.name}` };
  },
  async getStats() {
    const t = hwmonTemps();
    const g = await gpuInfo();
    const cpuName = ((read('/proc/cpuinfo') || '').match(/model name\s*:\s*(.*)/) || [])[1] || '';
    return { cpu: cpuUsage(), gpu: g.util, cpuTemp: t.cpu, gpuTemp: g.temp != null ? g.temp : t.gpu, ram: meminfo(), disk: disk(),
      uptime: +((read('/proc/uptime') || '0').split(' ')[0]), gpuName: g.name, cpuName };
  },
  async getPerf() { return ((await run('powerprofilesctl', ['get'])) || '').trim() === 'performance'; },
  async setPerf(on) {
    await run('powerprofilesctl', ['set', on ? 'performance' : 'balanced']);
    return this.getPerf();
  },
  ytSearch: q => require('./youtube').ytSearch(q),
  files: (op, ...args) => require('./files').files(op, ...args),
  async getPlaylists() { try { return JSON.parse(read(path.join(home(), '.config/vellium/playlists.json'))) || []; } catch (e) { return []; } },
  async savePlaylists(list) {
    fs.mkdirSync(path.dirname(path.join(home(), '.config/vellium/playlists.json')), { recursive: true });
    fs.writeFileSync(path.join(home(), '.config/vellium/playlists.json'), JSON.stringify(list, null, 2));
    return true;
  },
  async getSettings() { try { return JSON.parse(read(settingsFile())) || {}; } catch (e) { return {}; } },
  async saveSettings(s) {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
    return true;
  },
  async power(action) {
    if (action === 'desktop') return { ok: true, quit: true }; // main process closes Home
    if (action === 'shutdown') detach('systemctl', ['poweroff']);
    else if (action === 'restart') detach('systemctl', ['reboot']);
    else if (action === 'sleep') detach('systemctl', ['suspend']);
    else if (action === 'windows') {
      // the image ships this helper (+ a polkit rule) to set a one-time boot into Windows
      const helper = '/usr/libexec/vellium/reboot-to-windows';
      if (exists(helper)) { detach('pkexec', [helper]); return { ok: true }; }
      const list = await run('efibootmgr', []);
      const m = list && list.match(/Boot([0-9A-F]{4})\*?\s+Windows Boot Manager/i);
      if (!m) return { ok: false, msg: "Couldn't find Windows on this PC" };
      detach('sh', ['-c', `pkexec efibootmgr --bootnext ${m[1]} && systemctl reboot`]);
    }
    return { ok: true };
  },
};
