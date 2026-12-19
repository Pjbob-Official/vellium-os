// Vellium (Electron main): Home, the overlay (Option+Tab), and on the Mac the Vellium desktop:
// a blank Vellium layer behind apps on every monitor, the macOS Dock + menu bar hidden, and the
// Vellium Dock that slides in from the middle of the left/right screen edge.
const { app, BrowserWindow, ipcMain, globalShortcut, screen, session, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const backend = require(process.platform === 'darwin' ? './backend/mac' : './backend/linux');
const adblock = require('./adblock');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // startup video + jingle
app.commandLine.appendSwitch('enable-features', 'GamepadButtonAxisEvents');

const isMac = process.platform === 'darwin';
const WINDOWED = !!process.env.VELLIUM_WINDOWED;
const ESCAPE_KEY = 'Control+Alt+Command+Q'; // emergency exit on the Mac, always works
// overlayLayout = widget positions/open/pinned (not 'overlay': that's Home's in-game FPS overlay switch)
const DEFAULTS = { osMode: true, overlayKey: isMac ? 'Alt+Tab' : 'Super+Tab', overlayLayout: {}, adblock: 'block' };
let settings = {};
let home = null;

// errors only, to ~/Library/Logs/Vellium/main.log (Mac) or ~/.local/state/vellium/main.log
const LOG = isMac ? path.join(app.getPath('home'), 'Library/Logs/Vellium/main.log') : path.join(app.getPath('home'), '.local/state/vellium/main.log');
function logError(where, e) {
  try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, `${new Date().toISOString()} ${where}: ${e && e.stack || e}\n`); } catch (_) {}
}
process.on('uncaughtException', e => logError('uncaught', e));
ipcMain.on('vellium:adlog', (_e, msg) => logError('adblock', msg)); // one line per page at most
// Ghostery's YouTube scriptlets are refused by YouTube's Trusted Types; harmless (our preload does that job)
process.on('unhandledRejection', e => { if (!/Script failed to execute/.test(String(e && e.message))) logError('unhandled', e); });

// ---------- settings (main process owns them; every window gets changes) ----------
async function loadSettings() {
  settings = Object.assign({}, DEFAULTS, await backend.getSettings());
  if (!settings.overlayLayout || typeof settings.overlayLayout !== 'object') settings.overlayLayout = {};
}
let saveT;
function saveSettings() { clearTimeout(saveT); saveT = setTimeout(() => backend.saveSettings(settings), 300); }
function broadcast() { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('vellium:settings', settings); }
function mergeSettings(s) {
  const before = { osMode: settings.osMode, overlayKey: settings.overlayKey, adblock: settings.adblock };
  settings = Object.assign({}, settings, s, { overlayLayout: settings.overlayLayout }); // layout is main's alone
  saveSettings();
  broadcast();
  if (before.osMode !== settings.osMode) applyDesktopMode();
  if (before.overlayKey !== settings.overlayKey) registerOverlayKey();
  if (before.adblock !== settings.adblock) adblock.setMode(settings.adblock).catch(e => logError('adblock', e));
}
const webPrefs = extra => Object.assign({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false }, extra);
const desktopMode = () => isMac && !WINDOWED && settings.osMode !== false;

// ---------- Home ----------
// Linux: Home is the kiosk shell. Mac desktop mode: Home is a page you open from the Vellium
// Dock (no side menu; the Dock replaces it), covering the main monitor over the desktop layer.
function createHome() {
  home = new BrowserWindow({
    show: false, backgroundColor: '#000000', autoHideMenuBar: true,
    frame: !desktopMode(), fullscreen: !isMac && !WINDOWED, kiosk: !isMac && !WINDOWED,
    webPreferences: webPrefs({ plugins: true }), // plugins: PDF previews in Files
  });
  home.loadFile(path.join(__dirname, 'ui', 'index.html'), { query: { desktop: desktopMode() ? '1' : '0' } });
  home.once('ready-to-show', () => showHome());
  // a game took over the screen; when Home gets focus back, refresh "recent"
  home.on('focus', () => home.webContents.send('vellium:focus'));
  home.on('close', e => { if (!quitting) { e.preventDefault(); home.hide(); } });
}
function showHome(page) {
  if (!home) return;
  if (isMac && !WINDOWED) {
    const d = screen.getPrimaryDisplay();
    if (desktopMode()) home.setBounds(d.bounds); else home.setFullScreen(true);
  }
  home.show();
  home.focus();
  if (page) home.webContents.send('vellium:nav', page);
  home.webContents.send('vellium:focus');
}
// a game or app is starting: step aside so it gets the screen
function stepAside() { if (home && isMac) home.hide(); }

// ---------- Mac desktop: layer behind apps + hidden Dock/menu bar ----------
const layers = new Map(); // display id -> window
function makeLayer(d) {
  const w = new BrowserWindow({
    ...d.bounds, frame: false, show: false, focusable: false, skipTaskbar: true, hasShadow: false,
    resizable: false, movable: false, enableLargerThanScreen: true, backgroundColor: '#000000',
    webPreferences: webPrefs(),
  });
  // just above the Finder desktop (icons hidden) and below every app window
  w.setAlwaysOnTop(true, 'normal', -1);
  w.setVisibleOnAllWorkspaces(true);
  w.loadFile(path.join(__dirname, 'ui', 'desktop.html'));
  w.once('ready-to-show', () => w.showInactive());
  w.on('closed', () => layers.delete(d.id));
  return w;
}
function syncLayers() {
  if (!desktopMode()) { for (const w of layers.values()) w.destroy(); layers.clear(); return; }
  const ids = new Set();
  for (const d of screen.getAllDisplays()) {
    ids.add(d.id);
    if (layers.has(d.id)) layers.get(d.id).setBounds(d.bounds); else layers.set(d.id, makeLayer(d));
  }
  for (const [id, w] of layers) if (!ids.has(id)) w.destroy();
}
let chromeHidden = false;
async function applyDesktopMode() {
  syncLayers();
  if (!isMac || WINDOWED) return;
  try {
    if (desktopMode() && !chromeHidden) { await backend.hideMacChrome(); chromeHidden = true; }
    if (!desktopMode() && chromeHidden) { backend.restoreMacChrome(); chromeHidden = false; }
  } catch (e) { logError('desktopMode', e); }
  if (home) {
    home.webContents.send('vellium:desktop', desktopMode());
    if (!desktopMode()) home.setFullScreen(true);
  }
}

// ---------- Vellium Dock (Mac desktop mode) ----------
let dock = null, dockSide = null, dockHideAt = 0, dockEntered = false;
const DOCK_W = 96, DOCK_HOLD_MS = 10000;
function dockBounds(d, side) {
  const h = Math.min(Math.round(d.bounds.height * 0.72), 780);
  return { width: DOCK_W, height: h, y: Math.round(d.bounds.y + (d.bounds.height - h) / 2),
    x: side === 'left' ? d.bounds.x + 10 : d.bounds.x + d.bounds.width - DOCK_W - 10 };
}
function makeDock() {
  dock = new BrowserWindow({
    width: DOCK_W, height: 600, frame: false, transparent: true, show: false, skipTaskbar: true, resizable: false,
    hasShadow: false, focusable: false, backgroundColor: '#00000000', webPreferences: webPrefs(),
  });
  dock.setAlwaysOnTop(true, 'floating');
  dock.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  dock.loadFile(path.join(__dirname, 'ui', 'dock.html'));
  dock.on('closed', () => { dock = null; });
}
function showDock(d, side) {
  if (!dock) makeDock();
  dock.setBounds(dockBounds(d, side));
  dockSide = side;
  dockEntered = false;
  dockHideAt = Date.now() + DOCK_HOLD_MS;
  const go = () => { dock.showInactive(); dock.webContents.send('vellium:dock', { side, show: true }); };
  if (dock.webContents.isLoading()) dock.webContents.once('did-finish-load', go); else go();
}
function hideDock() {
  if (!dock || !dockSide) return;
  dockSide = null;
  dock.webContents.send('vellium:dock', { show: false });
  setTimeout(() => { if (dock && !dockSide) dock.hide(); }, 220);
}
// watch the mouse: middle part of the left/right edge opens the Dock. Once the mouse has been on
// the Dock, it hides the moment the mouse leaves; if the mouse never goes onto it, after 10 s.
function watchEdges() {
  setInterval(() => {
    if (!desktopMode()) { if (dockSide) hideDock(); return; }
    const p = screen.getCursorScreenPoint(), d = screen.getDisplayNearestPoint(p), b = d.bounds;
    const midY = p.y > b.y + b.height * 0.3 && p.y < b.y + b.height * 0.7;
    const side = p.x <= b.x + 1 ? 'left' : p.x >= b.x + b.width - 2 ? 'right' : null;
    if (side && midY) {
      const db = dockBounds(d, side);
      if (!dockSide || !dock || dock.getBounds().x !== db.x || dock.getBounds().y !== db.y) showDock(d, side);
      dockHideAt = Date.now() + DOCK_HOLD_MS;
    }
    if (dockSide && dock) {
      const db = dock.getBounds();
      const over = p.x >= db.x - 12 && p.x <= db.x + db.width + 12 && p.y >= db.y && p.y <= db.y + db.height;
      const atEdge = side && midY;
      if (over) { dockEntered = true; dockHideAt = Date.now() + DOCK_HOLD_MS; }
      if (dockEntered && !over && !atEdge) hideDock();
      else if (Date.now() > dockHideAt) hideDock();
    }
  }, 120);
}

// ---------- overlay (Option+Tab) ----------
const WIDGETS = {
  performance: { w: 380, h: 330, x: 0.06, y: 0.14 },
  launch: { w: 460, h: 560, x: 0.06, y: 0.5 },
  music: { w: 620, h: 480, x: 0.62, y: 0.12 },
  browser: { w: 1040, h: 700, x: 0.28, y: 0.2 },
  settings: { w: 440, h: 520, x: 0.72, y: 0.48 },
  power: { w: 360, h: 380, x: 0.4, y: 0.3 },
};
const DEFAULT_OPEN = ['performance', 'launch', 'music'];
const backdrops = new Map(); // display id -> window
const widgets = new Map(); // type -> window
let overlayOpen = false;

const wstate = type => {
  const L = settings.overlayLayout;
  L.widgets = L.widgets || {};
  return L.widgets[type] || (L.widgets[type] = { open: DEFAULT_OPEN.includes(type), pinned: false });
};
// keep overlay windows above everything, full-screen games included
function topmost(w, level = 0) {
  w.setAlwaysOnTop(true, 'screen-saver', level);
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
}
function makeBackdrop(d) {
  const w = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    frame: false, transparent: true, hasShadow: false, resizable: false, movable: false, show: false,
    skipTaskbar: true, focusable: true, enableLargerThanScreen: true,
    vibrancy: isMac ? 'fullscreen-ui' : undefined, visualEffectState: 'active',
    webPreferences: webPrefs(),
  });
  topmost(w, 0);
  w.loadFile(path.join(__dirname, 'ui', 'overlay', 'backdrop.html'), { query: { primary: d.id === screen.getPrimaryDisplay().id ? '1' : '0' } });
  w.on('closed', () => backdrops.delete(d.id));
  return w;
}
function defaultBounds(type) {
  const spec = WIDGETS[type], wa = screen.getPrimaryDisplay().workArea;
  return { width: spec.w, height: spec.h, x: Math.round(wa.x + wa.width * spec.x), y: Math.round(wa.y + wa.height * spec.y) };
}
function boundsOnScreen(b) {
  return screen.getAllDisplays().some(d => b.x + 60 > d.bounds.x && b.x < d.bounds.x + d.bounds.width - 60 && b.y >= d.bounds.y - 10 && b.y < d.bounds.y + d.bounds.height - 60);
}
function makeWidget(type) {
  const st = wstate(type);
  const b = st.bounds && boundsOnScreen(st.bounds) ? st.bounds : defaultBounds(type);
  const w = new BrowserWindow({
    ...b, minWidth: 300, minHeight: 200, frame: false, transparent: true, hasShadow: true, show: false, skipTaskbar: true,
    backgroundColor: '#00000000', roundedCorners: true,
    webPreferences: webPrefs({ webviewTag: type === 'browser' || type === 'music', backgroundThrottling: type !== 'music' }),
  });
  topmost(w, 1);
  w.loadFile(path.join(__dirname, 'ui', 'overlay', 'widget.html'), { query: { type } });
  const remember = () => { if (!w.isDestroyed()) { wstate(type).bounds = w.getBounds(); saveSettings(); } };
  w.on('moved', remember); w.on('resized', remember);
  w.on('closed', () => widgets.delete(type));
  widgets.set(type, w);
  return w;
}
const widget = type => widgets.get(type) || makeWidget(type);
function showWidget(type) {
  const w = widget(type);
  if (w.webContents.isLoading()) w.once('ready-to-show', () => w.showInactive()); else w.showInactive();
}
function openOverlay(focusType) {
  overlayOpen = true;
  hideDock();
  for (const d of screen.getAllDisplays()) {
    const b = backdrops.get(d.id) || backdrops.set(d.id, makeBackdrop(d)).get(d.id);
    b.setBounds(d.bounds);
    if (b.webContents.isLoading()) b.once('ready-to-show', () => overlayOpen && b.show()); else b.show();
  }
  if (focusType) wstate(focusType).open = true;
  for (const type of Object.keys(WIDGETS)) if (wstate(type).open) showWidget(type);
  app.focus({ steal: true });
  const primary = backdrops.get(screen.getPrimaryDisplay().id);
  if (primary) primary.focus();
  if (focusType) widget(focusType).focus();
  broadcastOverlay();
}
function closeOverlay() {
  overlayOpen = false;
  for (const b of backdrops.values()) b.hide();
  for (const [type, w] of widgets) if (!wstate(type).pinned) w.hide();
  broadcastOverlay();
}
function toggleOverlay() { try { overlayOpen ? closeOverlay() : openOverlay(); } catch (e) { logError('toggleOverlay', e); } }
function overlayState() {
  const ws = {};
  for (const type of Object.keys(WIDGETS)) ws[type] = { open: wstate(type).open, pinned: wstate(type).pinned };
  return { open: overlayOpen, widgets: ws, key: settings.overlayKey, escapeKey: isMac ? ESCAPE_KEY : null, platform: isMac ? 'mac' : 'linux' };
}
function broadcastOverlay() { const s = overlayState(); for (const w of BrowserWindow.getAllWindows()) w.webContents.send('vellium:overlay', s); }
function registerOverlayKey() {
  globalShortcut.unregisterAll();
  let ok = false;
  try { ok = globalShortcut.register(settings.overlayKey, toggleOverlay); } catch (e) { ok = false; }
  if (!ok) logError('overlayKey', `could not register ${settings.overlayKey}`);
  if (!ok && settings.overlayKey !== DEFAULTS.overlayKey) { settings.overlayKey = DEFAULTS.overlayKey; try { globalShortcut.register(settings.overlayKey, toggleOverlay); } catch (e) {} }
  if (isMac) globalShortcut.register(ESCAPE_KEY, () => app.quit());
  return ok;
}

// ---------- IPC ----------
const API = ['getSystem', 'getLibrary', 'getMade', 'getAllApps', 'files', 'getMusic', 'getPlaylists', 'savePlaylists', 'getRunning', 'focusApp', 'ytSearch', 'spotify', 'launch', 'getStats', 'getPerf', 'setPerf', 'power'];
ipcMain.handle('vellium', async (_e, method, args) => {
  if (method === 'getSettings') return settings;
  if (method === 'saveSettings') { mergeSettings(args[0] || {}); return true; }
  if (!API.includes(method) || !backend[method]) throw new Error('unknown method ' + method);
  const r = await backend[method](...(args || []));
  if (r && r.quit) setTimeout(() => app.quit(), 150);
  if ((method === 'launch' || method === 'focusApp') && r && r.ok && !String((args[0] || {}).id).startsWith('web:')) { closeOverlay(); stepAside(); }
  return r;
});
ipcMain.handle('overlay', async (e, cmd, arg, val) => {
  if (cmd === 'state') return overlayState();
  if (cmd === 'close') closeOverlay();
  if (cmd === 'toggle') toggleOverlay();
  if (cmd === 'open') openOverlay(arg);
  if (cmd === 'home') { closeOverlay(); showHome(arg); }
  if (cmd === 'hideHome') { if (home) home.hide(); }
  if (cmd === 'hideDock') hideDock();
  if (cmd === 'toggleWidget') {
    const st = wstate(arg);
    st.open = !st.open || !(widgets.get(arg) && widgets.get(arg).isVisible());
    if (st.open) { showWidget(arg); widget(arg).focus(); } else if (widgets.get(arg)) widgets.get(arg).hide();
    saveSettings(); broadcastOverlay();
  }
  if (cmd === 'closeWidget') { wstate(arg).open = false; wstate(arg).pinned = false; if (widgets.get(arg)) widgets.get(arg).hide(); saveSettings(); broadcastOverlay(); }
  if (cmd === 'pin') { wstate(arg).pinned = !!val; saveSettings(); broadcastOverlay(); }
  if (cmd === 'setKey') { const old = settings.overlayKey; settings.overlayKey = arg; const ok = registerOverlayKey(); if (!ok) { settings.overlayKey = old; registerOverlayKey(); } saveSettings(); broadcast(); return ok; }
  return overlayState();
});

// Only one thing plays at a time across Vellium: when a window or webview starts playing,
// pause every other one that's playing (a window's own webviews are left to that window).
const playing = new Set();
function pauseOthers(src) {
  const { webContents } = require('electron');
  for (const id of [...playing]) {
    if (id === src.id) continue;
    const o = webContents.fromId(id);
    if (!o || o.isDestroyed()) { playing.delete(id); continue; }
    // a window and its own webviews (e.g. Music's player + its preload player) sort themselves out
    // (compare ids: Electron hands out a new wrapper object each time, so === never matches)
    const oh = o.hostWebContents && o.hostWebContents.id, sh = src.hostWebContents && src.hostWebContents.id;
    if (oh === src.id || sh === o.id || (oh && oh === sh)) continue;
    o.executeJavaScript("window.__velliumPause ? window.__velliumPause() : document.querySelectorAll('video, audio').forEach(m => m.pause())").catch(() => {});
  }
}
app.on('web-contents-created', (_e, wc) => {
  wc.on('media-started-playing', () => { playing.add(wc.id); pauseOthers(wc); });
  wc.on('media-paused', () => playing.delete(wc.id));
  wc.on('destroyed', () => playing.delete(wc.id));
});

// Vellium Files: drag files out into other apps (a real macOS/Linux file drag)
ipcMain.on('vellium:startDrag', (e, paths) => {
  const list = (Array.isArray(paths) ? paths : []).filter(p => typeof p === 'string' && fs.existsSync(p));
  if (!list.length) return;
  e.sender.startDrag({ file: list[0], files: list, icon: nativeImage.createFromPath(path.join(__dirname, 'ui', 'media', 'drag.png')) });
});

// browser widget: links that open a new window become a new tab in the same browser
app.on('web-contents-created', (_e, wc) => {
  // every webview gets the ad-blocking preload (stealth + YouTube ad skipping)
  wc.on('will-attach-webview', (_ev, prefs) => {
    prefs.preload = path.join(__dirname, 'webview-preload.js');
    prefs.contextIsolation = true;
    prefs.nodeIntegration = false;
  });
  if (wc.getType() !== 'webview') return;
  wc.setWindowOpenHandler(({ url }) => {
    if (wc.hostWebContents) wc.hostWebContents.send('vellium:newtab', url);
    return { action: 'deny' };
  });
});

// ---------- start / quit ----------
let quitting = false;
if (!app.requestSingleInstanceLock()) app.quit();
// `open -n -a "Vellium Home" --args --toggle-overlay` toggles the overlay (handy for testing)
app.on('second-instance', (_e, argv) => (argv.includes('--toggle-overlay') ? toggleOverlay() : showHome()));
app.whenReady().then(async () => {
  // YouTube's embedded player refuses pages without a referrer (ours are file://), so give it one
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/embed/*'] }, (d, cb) => {
    d.requestHeaders.Referer = 'https://www.youtube.com/';
    cb({ requestHeaders: d.requestHeaders });
  });
  await loadSettings();
  adblock.onBlocked((id, count) => {
    const { webContents } = require('electron');
    const wc = webContents.fromId(id);
    if (wc && wc.hostWebContents) wc.hostWebContents.send('vellium:blocked', { id, count });
  });
  adblock.setMode(settings.adblock).catch(e => logError('adblock', e)); // first run downloads the filter lists
  await applyDesktopMode();
  createHome();
  registerOverlayKey();
  watchEdges();
  screen.on('display-added', () => { syncLayers(); if (overlayOpen) openOverlay(); });
  screen.on('display-removed', (_e, d) => { const b = backdrops.get(d.id); if (b) b.destroy(); syncLayers(); });
  screen.on('display-metrics-changed', () => syncLayers());
});
app.on('activate', () => showHome());
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
// closing Vellium always gives the Mac its Dock and menu bar back
app.on('before-quit', () => {
  quitting = true;
  if (isMac) backend.restoreMacChrome();
  if (backend.stop) backend.stop();
});
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { if (isMac) backend.restoreMacChrome(); app.exit(0); });
