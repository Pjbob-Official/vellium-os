// Vellium ad blocker for the browser + YouTube webviews (session 'persist:vellium').
//   block   - Ghostery engine (EasyList-style ads + tracking lists): ads never load
//   stealth - nothing is blocked on the network, so sites' adblock detectors see their ads load;
//             webview-preload.js moves the ads off-screen instead (keeping their size)
//   off     - nothing
// On YouTube, video ads are muted + skipped in both block and stealth (webview-preload.js).
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const { app, session, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const PARTITION = 'persist:vellium';
let blocker = null, blocking = false, mode = 'block';
const blockedBy = new Map(); // webContents id -> count

async function load() {
  if (blocker) return blocker;
  const cache = path.join(app.getPath('userData'), 'adblock-engine.bin');
  blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
    path: cache,
    read: fs.promises.readFile,
    write: fs.promises.writeFile,
  });
  blocker.on('request-blocked', req => {
    const id = req.tabId;
    if (id == null || id < 0) return;
    blockedBy.set(id, (blockedBy.get(id) || 0) + 1);
    if (onBlocked) onBlocked(id, blockedBy.get(id));
  });
  return blocker;
}
let onBlocked = null;

async function setMode(m) {
  mode = ['block', 'stealth', 'off'].includes(m) ? m : 'block';
  const ses = session.fromPartition(PARTITION);
  if (mode === 'block' && !blocking) { await load(); blocker.enableBlockingInSession(ses); blocking = true; }
  if (mode !== 'block' && blocking) { blocker.disableBlockingInSession(ses); blocking = false; }
}

// webview preloads ask which mode is on
ipcMain.on('vellium:adblock-mode', e => { e.returnValue = mode; });

module.exports = {
  PARTITION,
  setMode,
  mode: () => mode,
  blockedCount: id => blockedBy.get(id) || 0,
  onBlocked: fn => { onBlocked = fn; },
  resetCount: id => blockedBy.delete(id),
};
