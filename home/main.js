// Vellium (Electron main): the Home window (the session's shell), the overlay (a blurred
// backdrop on every monitor + floating widget windows) and "OS mode" on the Mac.
const { app, BrowserWindow, ipcMain, globalShortcut, screen } = require('electron');
const path = require('path');
const backend = require(process.platform === 'darwin' ? './backend/mac' : './backend/linux');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // startup video + jingle
app.commandLine.appendSwitch('enable-features', 'GamepadButtonAxisEvents');

const isMac = process.platform === 'darwin';
const WINDOWED = !!process.env.VELLIUM_WINDOWED;
const ESCAPE_KEY = 'Control+Alt+Command+Q'; // emergency exit on the Mac, always works
// overlayLayout = widget positions/open/pinned (not 'overlay': that's Home's in-game FPS overlay switch)
const DEFAULTS = { osMode: true, overlayKey: isMac ? 'Alt+Tab' : 'Super+Tab', overlayLayout: {} };
let settings = {};
let home = null;

// ---------- settings (main process owns them; every window gets changes) ----------
async function loadSettings() {
  settings = Object.assign({}, DEFAULTS, await backend.getSettings());
  if (!settings.overlayLayout || typeof settings.overlayLayout !== 'object') settings.overlayLayout = {};
}
let saveT;
function saveSettings() { clearTimeout(saveT); saveT = setTimeout(() => backend.saveSettings(settings), 300); }
function broadcast() { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('vellium:settings', settings); }
function mergeSettings(s) {
  const before = { osMode: settings.osMode, overlayKey: settings.overlayKey };
  settings = Object.assign({}, settings, s, { overlayLayout: settings.overlayLayout }); // layout is main's alone
  saveSettings();
  broadcast();
  if (before.osMode !== settings.osMode) applyOsMode();
  if (before.overlayKey !== settings.overlayKey) registerOverlayKey();
}

// ---------- Home + OS mode ----------
const webPrefs = extra => Object.assign({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false }, extra);
// OS mode (Mac): Home takes the whole screen like an OS. Kiosk hides the Dock and menu bar and
// blocks Cmd-Tab while Home is in front. Linux always runs Home as the kiosk shell.
function applyOsMode() {
  if (!home || WINDOWED) return;
  if (!isMac) { home.setKiosk(true); return; }
  if (home.isVisible()) home.setKiosk(!!settings.osMode);
}
function showHome() {
  if (!home) return;
  home.show();
  if (!WINDOWED) { if (isMac && settings.osMode) home.setKiosk(true); else home.setFullScreen(true); }
  home.focus();
  home.webContents.send('vellium:focus');
}
// a game is starting: step aside so it gets the screen (Option+Tab brings Vellium back)
function stepAside() {
  if (!home || !isMac) return;
  home.setKiosk(false);
  home.hide();
}
function createHome() {
  home = new BrowserWindow({
    fullscreen: !WINDOWED, backgroundColor: '#000000', show: false, autoHideMenuBar: true,
    webPreferences: webPrefs(),
  });
  home.loadFile(path.join(__dirname, 'ui', 'index.html'));
  home.once('ready-to-show', () => { home.show(); applyOsMode(); });
  // a game took over the screen; when Home gets focus back, refresh "recent"
  home.on('focus', () => home.webContents.send('vellium:focus'));
  home.on('close', () => { home = null; });
}

// ---------- overlay ----------
const WIDGETS = {
  performance: { w: 380, h: 330, x: 0.06, y: 0.14 },
  launch: { w: 460, h: 560, x: 0.06, y: 0.5 },
  music: { w: 440, h: 320, x: 0.72, y: 0.14 },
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
    webPreferences: webPrefs({ webviewTag: type === 'browser', backgroundThrottling: type !== 'music' }),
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
function openOverlay() {
  overlayOpen = true;
  for (const d of screen.getAllDisplays()) {
    const b = backdrops.get(d.id) || backdrops.set(d.id, makeBackdrop(d)).get(d.id);
    b.setBounds(d.bounds);
    if (b.webContents.isLoading()) b.once('ready-to-show', () => overlayOpen && b.show()); else b.show();
  }
  for (const type of Object.keys(WIDGETS)) if (wstate(type).open) showWidget(type);
  app.focus({ steal: true });
  const primary = backdrops.get(screen.getPrimaryDisplay().id);
  if (primary) primary.focus();
  broadcastOverlay();
}
function closeOverlay() {
  overlayOpen = false;
  for (const b of backdrops.values()) b.hide();
  for (const [type, w] of widgets) if (!wstate(type).pinned) w.hide();
  broadcastOverlay();
}
const toggleOverlay = () => (overlayOpen ? closeOverlay() : openOverlay());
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
  if (!ok && settings.overlayKey !== DEFAULTS.overlayKey) { settings.overlayKey = DEFAULTS.overlayKey; try { globalShortcut.register(settings.overlayKey, toggleOverlay); } catch (e) {} }
  if (isMac) globalShortcut.register(ESCAPE_KEY, () => app.quit());
  return ok;
}

// ---------- IPC ----------
const API = ['getSystem', 'getLibrary', 'getMade', 'getMusic', 'spotify', 'launch', 'getStats', 'getPerf', 'setPerf', 'power'];
ipcMain.handle('vellium', async (_e, method, args) => {
  if (method === 'getSettings') return settings;
  if (method === 'saveSettings') { mergeSettings(args[0] || {}); return true; }
  if (!API.includes(method)) throw new Error('unknown method ' + method);
  const r = await backend[method](...(args || []));
  if (r && r.quit) setTimeout(() => app.quit(), 150);
  if (method === 'launch' && r && r.ok && !String((args[0] || {}).id).startsWith('web:')) { closeOverlay(); stepAside(); }
  return r;
});
ipcMain.handle('overlay', async (e, cmd, arg, val) => {
  if (cmd === 'state') return overlayState();
  if (cmd === 'close') closeOverlay();
  if (cmd === 'toggle') toggleOverlay();
  if (cmd === 'home') { closeOverlay(); showHome(); }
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

// browser widget: links that open a new window become a new tab in the same browser
app.on('web-contents-created', (_e, wc) => {
  if (wc.getType() !== 'webview') return;
  wc.setWindowOpenHandler(({ url }) => {
    if (wc.hostWebContents) wc.hostWebContents.send('vellium:newtab', url);
    return { action: 'deny' };
  });
});

// ---------- start ----------
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showHome());
app.whenReady().then(async () => {
  await loadSettings();
  createHome();
  registerOverlayKey();
  screen.on('display-added', () => { if (overlayOpen) openOverlay(); });
  screen.on('display-removed', (_e, d) => { const b = backdrops.get(d.id); if (b) b.destroy(); });
});
app.on('activate', () => showHome());
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => backend.stop && backend.stop());
