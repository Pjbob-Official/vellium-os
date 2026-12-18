// Headless check of Vellium Home (mock backend): node shot-home.mjs <outdir>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const out = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-home-')) });
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
p.on('console', m => { if (m.type() === 'error') console.error('console:', m.text()); });
await p.setViewport({ width: 1920, height: 1080 });
await p.goto('http://localhost:4960/home/ui/?nointro', { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 2500));
await p.screenshot({ path: `${out}/h-home.png` });
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight');
console.log('focused after down,right:', await p.evaluate(() => document.querySelector('.f.focus')?.textContent.trim().slice(0, 40)));
await p.evaluate(() => navTo('library')); await new Promise(r => setTimeout(r, 400));
await p.screenshot({ path: `${out}/h-lib.png` });
await p.evaluate(() => navTo('settings')); await new Promise(r => setTimeout(r, 400));
await p.screenshot({ path: `${out}/h-set.png` });
await p.evaluate(() => setTheme('emerald')); await new Promise(r => setTimeout(r, 400));
await p.evaluate(() => navTo('home')); await new Promise(r => setTimeout(r, 600));
await p.screenshot({ path: `${out}/h-emerald.png` });
await p.evaluate(() => { setTheme('obsidian'); openPower(); }); await new Promise(r => setTimeout(r, 400));
await p.screenshot({ path: `${out}/h-power.png` });
await b.close();
