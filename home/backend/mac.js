// Vellium Home's macOS backend: Mac Steam games, Windows games through Patchwork, Mac apps,
// system stats, and power actions. Same API as backend/linux.js.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFile, execFileSync } = require('child_process');
const linux = require('./linux'); // shared Steam manifest + art parsing

const home = () => process.env.HOME || os.homedir();
const exists = p => { try { fs.accessSync(p); return true; } catch (e) { return false; } };
const read = p => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 4000 }, (err, out) => res(err ? null : String(out))));
const detach = (cmd, args) => { const p = spawn(cmd, args, { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); return p; };
const appSupport = (...p) => path.join(home(), 'Library/Application Support', ...p);

// ---------- Patchwork (Windows games on the Mac) ----------
function patchworkApps() {
  try {
    const list = JSON.parse(read(appSupport('Patchwork/apps.json')) || '[]');
    return (Array.isArray(list) ? list : []).filter(a => a && a.app && a.name);
  } catch (e) { return []; }
}
const PATCHWORK_APP = ['/Applications/Patchwork.app', path.join(home(), 'Applications/Patchwork.app'), path.join(home(), 'patchwork/Patchwork.app')];

// does this Steam install folder hold a native Mac game?
function isMacNative(dir) {
  if (!dir || !exists(dir)) return false;
  const walk = (d, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return false; }
    for (const e of entries) {
      if (e.isDirectory() && e.name.endsWith('.app')) return true;
      if (e.isDirectory() && depth > 0 && walk(path.join(d, e.name), depth - 1)) return true;
    }
    return false;
  };
  return walk(dir, 2);
}

// ---------- Mac apps ----------
const plistCache = new Map();
function plist(appPath) {
  if (plistCache.has(appPath)) return plistCache.get(appPath);
  let info = {};
  try { info = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path.join(appPath, 'Contents/Info.plist')], { timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) {}
  plistCache.set(appPath, info);
  return info;
}
// the app's own icon as a PNG (cached), shown on its game tile
function appIcon(appPath) {
  const info = plist(appPath);
  let file = info.CFBundleIconFile || '';
  if (!file) return null;
  if (!file.endsWith('.icns')) file += '.icns';
  const src = path.join(appPath, 'Contents/Resources', file);
  if (!exists(src)) return null;
  const out = path.join(home(), 'Library/Caches/Vellium/icons', path.basename(appPath, '.app') + '.png');
  try {
    if (!exists(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      execFileSync('sips', ['-s', 'format', 'png', '-Z', '256', src, '--out', out], { timeout: 4000, stdio: 'ignore' });
    }
    return linux.fileUrl(out);
  } catch (e) { return null; }
}
// every app on the Mac (for the Apps page), icons converted in parallel and cached
async function iconFor(appPath) {
  const info = plist(appPath);
  let file = info.CFBundleIconFile || '';
  if (!file) return null;
  if (!file.endsWith('.icns')) file += '.icns';
  const src = path.join(appPath, 'Contents/Resources', file);
  if (!exists(src)) return null;
  const out = path.join(home(), 'Library/Caches/Vellium/icons', path.basename(appPath, '.app') + '.png');
  try {
    if (!exists(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await run('sips', ['-s', 'format', 'png', '-Z', '256', src, '--out', out]);
    }
    return exists(out) ? linux.fileUrl(out) : null;
  } catch (e) { return null; }
}
// Behind-the-scenes stuff hidden from the Apps page unless "Show all apps" is on
const APPLE_EXTRAS = new Set(['Automator', 'Font Book', 'Image Capture', 'Mission Control', 'Time Machine', 'Tips', 'Siri', 'Siri AI', 'Stickies',
  'Apps', 'Print Center', 'Screen Sharing', 'Image Playground', 'iPhone Mirroring']);
const CLUTTER = /^(Install|Uninstall)\b|Uninstaller|Installer|URL Handler|Helper|Updater|Crash ?Reporter|Agent$|Shortcut$|Bootstrapper|Setup Assistant/i;
async function allApps(all = false) {
  const found = new Map();
  const scan = (dir, depth) => {
    let list = [];
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of list) {
      const full = path.join(dir, e.name);
      if (e.name.endsWith('.app')) {
        const name = e.name.replace(/\.app$/, '');
        const hidden = name === 'Vellium Home' || (!all && (CLAUDE_INTERNAL.test(name) || CLUTTER.test(name) || (full.startsWith('/System/') && APPLE_EXTRAS.has(name))));
        if (!found.has(name) && !hidden) found.set(name, full);
      } else if (e.isDirectory() && depth > 0 && !e.name.startsWith('.')) {
        // Apple's Utilities folder and Chrome's web-app shortcuts are clutter on the Apps page
        if (!all && e.name === 'Utilities') { const t = path.join(full, 'Terminal.app'); if (fs.existsSync(t) && !found.has('Terminal')) found.set('Terminal', t); continue; }
        if (!all && e.name.endsWith('.localized')) continue;
        scan(full, depth - 1);
      }
    }
  };
  for (const [d, depth] of [['/Applications', 1], [path.join(home(), 'Applications'), 1], ['/System/Applications', 1]]) scan(d, depth);
  const entries = [...found.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }));
  const out = new Array(entries.length);
  let next = 0;
  const worker = async () => { while (next < entries.length) { const i = next++; const [name, full] = entries[i]; out[i] = { id: 'app:' + full, name, icon: await iconFor(full) }; } };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}
const CLAUDE_INTERNAL = /^Claude Code URL Handler$/;
const QUICK = [[/^Steam$/i, 'Steam', ['#1b2838', '#2a475e']], [/^Discord$/i, 'Discord', ['#5865f2', '#404eed']],
  [/^OBS$/i, 'OBS', ['#302e31', '#151416']], [/^(Google Chrome|Firefox|Arc|Brave Browser|Safari)$/i, 'Browser', ['#ff7139', '#a8329e']],
  [/^Patchwork$/i, 'Patchwork', ['#1f8f8a', '#0b3b39']]];
const EMU = /^(OpenEmu|RetroArch|Dolphin|PPSSPP|DuckStation|PCSX2|Ryujinx|melonDS|mGBA|Cemu|RPCS3|Azahar)$/i;
const EMU_COLORS = [['#8bac0f', '#306230'], ['#6a4bd8', '#2b1b6b'], ['#e0a020', '#7a3e00'], ['#5b6b80', '#1d2430']];
const GAME_NAMES = /^(Minecraft|Prism Launcher|Roblox|Geometry Dash|League of Legends|Among Us|Balatro|Hollow Knight|Celeste)$/i;
function macApps(skip) {
  const out = { games: [], apps: [] };
  const seen = new Set();
  for (const dir of ['/Applications', path.join(home(), 'Applications'), '/Applications/Games']) {
    let list = [];
    try { list = fs.readdirSync(dir).filter(f => f.endsWith('.app')); } catch (e) { continue; }
    for (const f of list) {
      const full = path.join(dir, f), name = f.replace(/\.app$/, '');
      if (seen.has(name) || skip.has(full)) continue;
      seen.add(name);
      const q = QUICK.find(([re]) => re.test(name));
      if (q) {
        // the browser slot goes to whichever browser we see first (Chrome before Safari)
        if (q[1] === 'Browser' && out.apps.some(a => a.name === 'Browser')) continue;
        out.apps.push({ id: 'app:' + full, name: q[1], kind: 'quick', color: q[2] });
        continue;
      }
      if (EMU.test(name)) { out.apps.push({ id: 'app:' + full, name, kind: 'emulator', color: EMU_COLORS[out.apps.filter(a => a.kind === 'emulator').length % 4] }); continue; }
      const cat = plist(full).LSApplicationCategoryType || '';
      if (/games/.test(cat) || GAME_NAMES.test(name)) out.games.push({ id: 'app:' + full, name, source: 'app', note: 'Mac app', lastPlayed: 0, art: null, icon: appIcon(full) });
    }
  }
  return out;
}

// ---------- stats ----------
let lastCpu = null;
function cpuUsage() {
  const t = os.cpus().reduce((a, c) => { const s = c.times; a.idle += s.idle; a.total += s.user + s.nice + s.sys + s.idle + s.irq; return a; }, { idle: 0, total: 0 });
  let pct = 0;
  if (lastCpu) pct = 100 * (1 - (t.idle - lastCpu.idle) / Math.max(1, t.total - lastCpu.total));
  lastCpu = t;
  return Math.max(0, Math.min(100, pct));
}
async function gpuUtil() {
  const o = await run('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator']);
  const m = o && o.match(/"Device Utilization %"=(\d+)/);
  return m ? +m[1] : null;
}
async function memory() {
  const o = await run('vm_stat', []);
  const total = os.totalmem();
  if (!o) return { total, used: total - os.freemem() };
  const page = +((o.match(/page size of (\d+)/) || [])[1] || 16384);
  const n = k => +((o.match(new RegExp(k + ':\\s+(\\d+)')) || [])[1] || 0);
  return { total, used: (n('Pages active') + n('Pages wired down') + n('Pages occupied by compressor')) * page };
}
let chipName = null;
function chip() {
  if (chipName == null) { try { chipName = execFileSync('sysctl', ['-n', 'machdep.cpu.brand_string']).toString().trim(); } catch (e) { chipName = 'Mac'; } }
  return chipName;
}

// Performance Mode on a Mac: no sleep / no idle throttling while it's on (macOS Game Mode
// already switches on by itself for full-screen games).
let caffeinate = null;

const settingsFile = () => appSupport('Vellium/settings.json');

// Spotify (Mac app) through AppleScript
const SPOTIFY = ['/Applications/Spotify.app', path.join(home(), 'Applications/Spotify.app')];
const osa = script => run('osascript', ['-e', script]);

// ---------- hide the macOS Dock + menu bar while Vellium runs (backed up, restored on quit) ----------
const BACKUP = () => appSupport('Vellium/macos-dock-backup.json');
// tell running apps the accent/highlight colour changed (what System Settings does), no permissions needed
const COLORS_JXA = "ObjC.import('Foundation'); const c = $.NSDistributedNotificationCenter.defaultCenter; ['AppleColorPreferencesChangedNotification','AppleAquaColorVariantChanged'].forEach(n => c.postNotificationNameObjectUserInfoDeliverImmediately(n, $(), $(), true));";
const colorsChanged = () => run('osascript', ['-l', 'JavaScript', '-e', COLORS_JXA]);
const sysEvents = what => `tell application "System Events" to tell dock preferences to ${what}`;
async function hideMacChrome() {
  if (!exists(BACKUP())) {
    // first time (or after a clean restore): remember how things were
    const autohide = ((await run('defaults', ['read', 'com.apple.dock', 'autohide'])) || '0').trim() === '1';
    const delayRaw = await run('defaults', ['read', 'com.apple.dock', 'autohide-delay']);
    const menu = ((await osa(sysEvents('get autohide menu bar'))) || 'false').trim() === 'true';
    fs.mkdirSync(path.dirname(BACKUP()), { recursive: true });
    await run('defaults', ['export', 'com.apple.dock', appSupport('Vellium/com.apple.dock.backup.plist')]);
    fs.writeFileSync(BACKUP(), JSON.stringify({ autohide, delay: delayRaw ? delayRaw.trim() : null, menu, saved: new Date().toISOString() }, null, 2));
  }
  // accent + highlight colour: remember the originals (null = macOS default), then Graphite
  const b = JSON.parse(read(BACKUP()) || '{}');
  if (!('accent' in b)) {
    const acc = await run('defaults', ['read', '-g', 'AppleAccentColor']);
    const hi = await run('defaults', ['read', '-g', 'AppleHighlightColor']);
    b.accent = acc ? acc.trim() : null; b.highlight = hi ? hi.trim() : null;
    fs.writeFileSync(BACKUP(), JSON.stringify(b, null, 2));
  }
  await run('defaults', ['write', '-g', 'AppleAccentColor', '-int', '-1']);
  await run('defaults', ['write', '-g', 'AppleHighlightColor', '-string', '0.847059 0.847059 0.862745 Graphite']);
  colorsChanged();
  await run('defaults', ['write', 'com.apple.dock', 'autohide-delay', '-float', '1000']);
  await osa(sysEvents('set autohide to true'));
  await run('killall', ['Dock']);
  await osa(sysEvents('set autohide menu bar to true'));
}
// synchronous so it finishes before the app exits
function restoreMacChrome() {
  let b;
  try { b = JSON.parse(fs.readFileSync(BACKUP(), 'utf8')); } catch (e) { return; }
  const sh = (cmd, args) => { try { execFileSync(cmd, args, { timeout: 5000, stdio: 'ignore' }); } catch (e) {} };
  sh('osascript', ['-e', sysEvents(`set autohide menu bar to ${b.menu}`)]);
  if (b.delay == null) sh('defaults', ['delete', 'com.apple.dock', 'autohide-delay']);
  else sh('defaults', ['write', 'com.apple.dock', 'autohide-delay', '-float', b.delay]);
  sh('osascript', ['-e', sysEvents(`set autohide to ${b.autohide}`)]);
  sh('killall', ['Dock']);
  if ('accent' in b) {
    if (b.accent == null) sh('defaults', ['delete', '-g', 'AppleAccentColor']); else sh('defaults', ['write', '-g', 'AppleAccentColor', '-int', b.accent]);
    if (b.highlight == null) sh('defaults', ['delete', '-g', 'AppleHighlightColor']); else sh('defaults', ['write', '-g', 'AppleHighlightColor', '-string', b.highlight]);
    try { execFileSync('osascript', ['-l', 'JavaScript', '-e', COLORS_JXA], { timeout: 5000, stdio: 'ignore' }); } catch (e) {}
  }
  try { fs.unlinkSync(BACKUP()); } catch (e) {}
}

// apps that are open right now (for the Vellium Dock), no permissions needed
async function runningApps() {
  const list = (await run('lsappinfo', ['visibleProcessList'])) || '';
  const asns = list.match(/ASN:[0-9a-fx-]+/gi) || [];
  const out = [];
  for (const asn of asns.slice(0, 24)) {
    const info = (await run('lsappinfo', ['info', '-only', 'name', '-only', 'bundlepath', '-only', 'pid', asn])) || '';
    const name = (info.match(/"LSDisplayName"="([^"]*)"/) || info.match(/^"([^"]+)"/m) || [])[1];
    const bundle = (info.match(/"LSBundlePath"="([^"]*)"/) || info.match(/bundle path="([^"]*)"/) || [])[1];
    if (!bundle || /Vellium Home\.app/.test(bundle)) continue;
    const pid = +((info.match(/"pid"\s*=\s*(\d+)/i) || info.match(/pid\s*=\s*(\d+)/i) || [])[1] || 0);
    out.push({ id: 'app:' + bundle, name: name || path.basename(bundle, '.app'), icon: appIcon(bundle), pid });
  }
  return out;
}

// Jump to an open app: bring it to the front (macOS switches to its Space/monitor), then put the
// mouse in the middle of its window so you're right there. Window positions come from
// CGWindowListCopyWindowInfo (no permissions needed); the mouse move is CGWarpMouseCursorPosition.
const FIND_WINDOW = pid => `ObjC.import('CoreGraphics');
  const arr = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0))) || [];
  const w = arr.find(x => x.kCGWindowOwnerPID == ${pid} && x.kCGWindowLayer == 0 && x.kCGWindowBounds.Width > 80 && x.kCGWindowBounds.Height > 60);
  w ? JSON.stringify(w.kCGWindowBounds) : ''`;
async function focusApp(item) {
  const bundle = String(item.id || '').replace(/^app:/, '');
  await run('open', ['-a', bundle]); // also un-minimizes / reopens a window if it has none showing
  if (!item.pid) return { ok: true };
  for (let i = 0; i < 8; i++) { // its windows appear once macOS has switched Space
    await new Promise(r => setTimeout(r, 150));
    const b = JSON.parse((await run('osascript', ['-l', 'JavaScript', '-e', FIND_WINDOW(+item.pid)])) || 'null');
    if (b) {
      const x = Math.round(b.X + b.Width / 2), y = Math.round(b.Y + Math.min(b.Height / 2, 120));
      await run('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('CoreGraphics'); $.CGWarpMouseCursorPosition({ x: ${x}, y: ${y} }); $.CGAssociateMouseAndMouseCursorPosition(true); ''`]);
      return { ok: true };
    }
  }
  return { ok: true };
}

module.exports = {
  hideMacChrome, restoreMacChrome,
  focusApp,
  getAllApps: (all) => allApps(!!all),
  async getRunning() { return runningApps(); },
  async getSystem() {
    const pkg = JSON.parse(read(path.join(__dirname, '..', 'package.json')) || '{}');
    return { platform: 'mac', user: os.userInfo().username, hostname: os.hostname().replace(/\.local$/, ''), version: (pkg.version || '0.0.0') + ' for Mac' };
  },
  async getMusic() {
    return linux.findMusic([[path.join(home(), 'Music'), 3], [path.join(home(), 'Desktop'), 1], [path.join(home(), 'song-remixes'), 2],
      [path.join(home(), 'Documents/forsaken-lms-music'), 2], [path.join(home(), 'Downloads'), 1]]);
  },
  async spotify(cmd) {
    if (!SPOTIFY.some(exists)) return { installed: false };
    if (cmd !== 'status') {
      await osa(`tell application "Spotify" to ${{ playpause: 'playpause', next: 'next track', previous: 'previous track' }[cmd] || 'playpause'}`);
      return { ok: true };
    }
    const running = ((await osa('application "Spotify" is running')) || '').trim() === 'true';
    if (!running) return { installed: true, running: false };
    const out = (await osa('tell application "Spotify" to return (player state as string) & "\t" & name of current track & "\t" & artist of current track & "\t" & artwork url of current track')) || '';
    const [state, track, artist, art] = out.trim().split('\t');
    return { installed: true, running: true, playing: state === 'playing', track, artist, art };
  },
  async getLibrary() {
    const pw = patchworkApps();
    const pwBySteam = new Map(pw.filter(a => a.steamAppId).map(a => [String(a.steamAppId), a]));
    const pwPaths = new Set(pw.map(a => a.app));
    const games = [];
    for (const g of linux.steamGames([appSupport('Steam')])) {
      const appid = g.id.slice(6);
      const viaPw = pwBySteam.get(appid);
      if (viaPw) games.push({ ...g, id: 'pw:' + viaPw.app, source: 'patchwork', note: 'Windows · Patchwork', icon: appIcon(viaPw.app) });
      else if (isMacNative(g.installDir)) games.push({ ...g, note: 'Steam' });
      else games.push({ ...g, id: 'needspw:' + appid, source: 'windows', note: 'Windows only · add it in Patchwork' });
    }
    for (const a of pw) if (!a.steamAppId) games.push({ id: 'pw:' + a.app, name: a.name, source: 'patchwork', note: 'Windows · Patchwork', lastPlayed: 0, art: null, icon: appIcon(a.app) });
    const mac = macApps(pwPaths);
    const names = new Set(games.map(g => g.name.toLowerCase()));
    for (const g of mac.games) if (!names.has(g.name.toLowerCase())) games.push(g);
    for (const g of games) delete g.installDir;
    return { games, apps: mac.apps };
  },
  async getMade() {
    const list = JSON.parse(read(path.join(__dirname, 'made.json')) || '{"apps":[]}').apps;
    return list.map(a => {
      const mac = a.mac && a.mac.replace(/^~/, home());
      const installed = mac ? exists(mac) : true;
      return { id: mac ? 'app:' + mac : 'web:' + a.web, name: a.name, blurb: a.blurb, color: a.color,
        type: mac ? 'mac' : 'web', installed, icon: mac && installed ? appIcon(mac) : null };
    });
  },
  async launch(item) {
    const id = item.id || '';
    if (id.startsWith('web:')) {
      const chrome = '/Applications/Google Chrome.app';
      detach('open', exists(chrome) ? ['-a', chrome, id.slice(4)] : [id.slice(4)]);
      return { ok: true };
    }
    if (id === 'steam:store') { detach('open', ['steam://store']); return { ok: true }; }
    if (id.startsWith('steam:')) { detach('open', ['steam://rungameid/' + id.slice(6)]); return { ok: true }; }
    if (id.startsWith('pw:') || id.startsWith('app:')) { detach('open', ['-a', id.slice(id.indexOf(':') + 1)]); return { ok: true }; }
    if (id.startsWith('needspw:')) {
      const p = PATCHWORK_APP.find(exists);
      if (p) detach('open', ['-a', p]);
      return { ok: true, msg: `${item.name} is a Windows game. Add it in Patchwork to play it here.` };
    }
    return { ok: false, msg: `Don't know how to start ${item.name}` };
  },
  async getStats() {
    let disk = null;
    try { const s = fs.statfsSync('/'); disk = { total: s.blocks * s.bsize, used: (s.blocks - s.bavail) * s.bsize }; } catch (e) {}
    return { cpu: cpuUsage(), gpu: await gpuUtil(), cpuTemp: null, gpuTemp: null, ram: await memory(), disk,
      uptime: os.uptime(), gpuName: chip(), cpuName: chip() };
  },
  async getPerf() { return !!caffeinate; },
  async setPerf(on) {
    if (on && !caffeinate) { caffeinate = spawn('caffeinate', ['-dis'], { stdio: 'ignore' }); caffeinate.on('exit', () => { caffeinate = null; }); }
    if (!on && caffeinate) { caffeinate.kill(); caffeinate = null; }
    return !!caffeinate;
  },
  ytSearch: q => require('./youtube').ytSearch(q),
  files: (op, ...args) => require('./files').files(op, ...args),
  async getPlaylists() { try { return JSON.parse(read(appSupport('Vellium/playlists.json'))) || []; } catch (e) { return []; } },
  async savePlaylists(list) {
    fs.mkdirSync(path.dirname(appSupport('Vellium/playlists.json')), { recursive: true });
    fs.writeFileSync(appSupport('Vellium/playlists.json'), JSON.stringify(list, null, 2));
    return true;
  },
  async getSettings() { try { return JSON.parse(read(settingsFile())) || {}; } catch (e) { return {}; } },
  async saveSettings(s) {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
    return true;
  },
  async power(action) {
    if (action === 'desktop') return { ok: true, quit: true };
    // System Events asks apps to save first, like the Apple menu does
    if (action === 'shutdown') detach('osascript', ['-e', 'tell application "System Events" to shut down']);
    else if (action === 'restart') detach('osascript', ['-e', 'tell application "System Events" to restart']);
    else if (action === 'sleep') detach('pmset', ['sleepnow']);
    else return { ok: false, msg: 'Not available on Mac' };
    return { ok: true };
  },
  stop() { if (caffeinate) caffeinate.kill(); },
};
