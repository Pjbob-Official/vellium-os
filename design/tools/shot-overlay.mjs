// Headless check of the overlay widgets with a stub backend: node shot-overlay.mjs <outdir>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const out = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-ov-')) });
const stub = () => {
  const st = { open: true, key: 'Alt+Tab', escapeKey: 'Control+Alt+Command+Q', platform: 'mac',
    widgets: Object.fromEntries(['performance', 'launch', 'music', 'browser', 'settings', 'power'].map(k => [k, { open: ['performance', 'launch', 'music'].includes(k), pinned: k === 'music' }])) };
  window.__stub = true;
  const songs = ['Checkmate (Teto)', 'Teto Beat', 'No More v4.1', 'Dueling Winds (breakcore)', 'Touch Move (Teto)'].map((n, i) => ({ name: n, folder: i < 2 ? 'Desktop' : 'song-remixes', url: '' }));
  window.vellium = {
    getSettings: async () => ({ theme: 'obsidian', overlayKey: 'Alt+Tab', osMode: true }), saveSettings: async () => true,
    getSystem: async () => ({ platform: 'mac' }), getPerf: async () => true, setPerf: async v => v,
    getStats: async () => ({ cpu: 20 + Math.random() * 40, gpu: 50, ram: { used: 9e9, total: 16e9 } }),
    getLibrary: async () => ({ games: ['Geometry Dash', 'Undertale', 'Bloons TD 6', 'FPS Chess', 'Minecraft', 'Half-Life 2', 'Roblox', 'Among Us'].map((n, i) => ({ id: 'x' + i, name: n, lastPlayed: 10 - i })), apps: [] }),
    getMade: async () => [], getMusic: async () => songs, getPlaylists: async () => [{ id: 'a', name: 'Hype', songs: [] }, { id: 'b', name: 'Teto', songs: [] }], savePlaylists: async () => true,
    ytSearch: async q => [['Ghost Train', 'TRAP CHICK', '2:34'], ['Jealous Of My Best Friend', 'HOSHINOHA', '2:39'], ['Teto Territory', 'Kasane Teto', '3:10']].map(([t, c, d], i) => ({ id: 'abc' + i, title: t, channel: c, duration: d, thumb: '' })),
    getRunning: async () => [{ id: 'app:x', name: 'Chrome', icon: null }, { id: 'app:y', name: 'Discord', icon: null }, { id: 'app:z', name: 'Steam', icon: null }],
    onDock(fn) { setTimeout(() => fn({ side: 'left', show: true }), 150); }, spotify: async () => ({ installed: false }), launch: async () => ({ ok: true }), power: async () => ({ ok: true }),
    onSettings() {}, onNewTab() {},
    overlay: { state: async () => st, onState() {}, close() {}, home() {}, toggleWidget() {}, closeWidget() {}, pin() {}, setKey: async () => true },
  };
};
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
await p.evaluateOnNewDocument(stub);
const shots = [['dock', '../dock.html', 96, 700], ['desktop', '../desktop.html', 1600, 900], ['backdrop', 'backdrop.html?primary=1', 1600, 900], ...[['performance', 380, 330], ['launch', 460, 560], ['music', 620, 480], ['settings', 440, 520], ['power', 360, 380]].map(([t, w, h]) => [t, `widget.html?type=${t}`, w, h])];
for (const [name, url, w, h] of shots) {
  await p.setViewport({ width: w, height: h });
  await p.goto('http://localhost:4960/home/ui/overlay/' + url, { waitUntil: 'networkidle0' });
  if (name === 'backdrop') await p.evaluate(() => { document.body.style.background = 'url(/system_files/usr/share/wallpapers/Vellium/contents/images/3840x2160.png) center/cover'; });
  await new Promise(r => setTimeout(r, 1800));
  await p.screenshot({ path: `${out}/ov-${name}.png` });
  if (name === 'music') {
    await p.evaluate(() => document.querySelector('[data-v="youtube"]').click());
    await new Promise(r => setTimeout(r, 300));
    await p.type('#ytq', 'kasane teto'); await p.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 500));
    await p.evaluate(() => document.querySelector('[data-add="0"]').click());
    await new Promise(r => setTimeout(r, 300));
    await p.screenshot({ path: `${out}/ov-music-yt.png` });
  }
}
await b.close();
