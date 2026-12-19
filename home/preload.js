// Bridges the UI's window.vellium calls to the main process (backend, settings, overlay).
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = method => (...args) => ipcRenderer.invoke('vellium', method, args);
contextBridge.exposeInMainWorld('vellium', {
  getSystem: call('getSystem'), getLibrary: call('getLibrary'), getMade: call('getMade'), getAllApps: call('getAllApps'), files: call('files'), getMusic: call('getMusic'),
  spotify: call('spotify'), launch: call('launch'), getStats: call('getStats'), getRunning: call('getRunning'), focusApp: call('focusApp'),
  getPlaylists: call('getPlaylists'), savePlaylists: call('savePlaylists'), ytSearch: call('ytSearch'),
  getPerf: call('getPerf'), setPerf: call('setPerf'), getSettings: call('getSettings'), saveSettings: call('saveSettings'),
  power: call('power'),
  startDrag: paths => ipcRenderer.send('vellium:startDrag', paths),
  pathForFile: f => { try { return webUtils.getPathForFile(f); } catch (e) { return ''; } },
  onFocus: fn => ipcRenderer.on('vellium:focus', () => fn()),
  onSettings: fn => ipcRenderer.on('vellium:settings', (_e, s) => fn(s)),
  onNewTab: fn => ipcRenderer.on('vellium:newtab', (_e, url) => fn(url)),
  onBlocked: fn => ipcRenderer.on('vellium:blocked', (_e, d) => fn(d)),
  onNav: fn => ipcRenderer.on('vellium:nav', (_e, page) => fn(page)),
  onDesktop: fn => ipcRenderer.on('vellium:desktop', (_e, on) => fn(on)),
  onDock: fn => ipcRenderer.on('vellium:dock', (_e, d) => fn(d)),
  overlay: {
    state: () => ipcRenderer.invoke('overlay', 'state'),
    close: () => ipcRenderer.invoke('overlay', 'close'),
    home: page => ipcRenderer.invoke('overlay', 'home', page),
    open: type => ipcRenderer.invoke('overlay', 'open', type),
    hideHome: () => ipcRenderer.invoke('overlay', 'hideHome'),
    hideDock: () => ipcRenderer.invoke('overlay', 'hideDock'),
    toggleWidget: type => ipcRenderer.invoke('overlay', 'toggleWidget', type),
    closeWidget: type => ipcRenderer.invoke('overlay', 'closeWidget', type),
    pin: (type, on) => ipcRenderer.invoke('overlay', 'pin', type, on),
    setKey: accel => ipcRenderer.invoke('overlay', 'setKey', accel),
    onState: fn => ipcRenderer.on('vellium:overlay', (_e, s) => fn(s)),
  },
});
