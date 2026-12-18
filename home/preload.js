// Bridges the UI's window.vellium calls to the main process (backend, settings, overlay).
const { contextBridge, ipcRenderer } = require('electron');
const call = method => (...args) => ipcRenderer.invoke('vellium', method, args);
contextBridge.exposeInMainWorld('vellium', {
  getSystem: call('getSystem'), getLibrary: call('getLibrary'), getMade: call('getMade'), getMusic: call('getMusic'),
  spotify: call('spotify'), launch: call('launch'), getStats: call('getStats'),
  getPerf: call('getPerf'), setPerf: call('setPerf'), getSettings: call('getSettings'), saveSettings: call('saveSettings'),
  power: call('power'),
  onFocus: fn => ipcRenderer.on('vellium:focus', () => fn()),
  onSettings: fn => ipcRenderer.on('vellium:settings', (_e, s) => fn(s)),
  onNewTab: fn => ipcRenderer.on('vellium:newtab', (_e, url) => fn(url)),
  overlay: {
    state: () => ipcRenderer.invoke('overlay', 'state'),
    close: () => ipcRenderer.invoke('overlay', 'close'),
    home: () => ipcRenderer.invoke('overlay', 'home'),
    toggleWidget: type => ipcRenderer.invoke('overlay', 'toggleWidget', type),
    closeWidget: type => ipcRenderer.invoke('overlay', 'closeWidget', type),
    pin: (type, on) => ipcRenderer.invoke('overlay', 'pin', type, on),
    setKey: accel => ipcRenderer.invoke('overlay', 'setKey', accel),
    onState: fn => ipcRenderer.on('vellium:overlay', (_e, s) => fn(s)),
  },
});
