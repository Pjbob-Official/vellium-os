// Vellium Home (Electron main): one fullscreen window that is the whole session's shell.
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const backend = require(process.platform === 'darwin' ? './backend/mac' : './backend/linux');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // startup video + jingle
app.commandLine.appendSwitch('enable-features', 'GamepadButtonAxisEvents');

const API = ['getSystem', 'getLibrary', 'getMade', 'launch', 'getStats', 'getPerf', 'setPerf', 'getSettings', 'saveSettings', 'power'];
ipcMain.handle('vellium', async (_e, method, args) => {
  if (!API.includes(method)) throw new Error('unknown method ' + method);
  const r = await backend[method](...(args || []));
  if (r && r.quit) setTimeout(() => app.quit(), 150);
  return r;
});

app.whenReady().then(() => {
  const win = new BrowserWindow({
    // on a Mac, plain full screen (kiosk would block Cmd-Tab and trap you in Home)
    fullscreen: !process.env.VELLIUM_WINDOWED, kiosk: process.platform !== 'darwin' && !process.env.VELLIUM_WINDOWED, backgroundColor: '#000000', show: false, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // a game took over the screen; when Home gets focus back, refresh "recent"
  win.on('focus', () => win.webContents.send('vellium:focus'));
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => backend.stop && backend.stop());
