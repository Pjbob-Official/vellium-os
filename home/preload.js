// Bridges the UI's window.vellium calls to the backend in the main process.
const { contextBridge, ipcRenderer } = require('electron');
const call = method => (...args) => ipcRenderer.invoke('vellium', method, args);
contextBridge.exposeInMainWorld('vellium', {
  getSystem: call('getSystem'), getLibrary: call('getLibrary'), getMade: call('getMade'), launch: call('launch'), getStats: call('getStats'),
  getPerf: call('getPerf'), setPerf: call('setPerf'), getSettings: call('getSettings'), saveSettings: call('saveSettings'),
  power: call('power'),
  onFocus: fn => ipcRenderer.on('vellium:focus', () => fn()),
});
