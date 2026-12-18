// Headless check of the Apps page (mock backend): node shot-made.mjs <out.png>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-made-')) });
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
await p.setViewport({ width: 1920, height: 1080 });
await p.goto('http://localhost:4960/home/ui/?nointro', { waitUntil: 'networkidle0' });
await p.evaluate(() => navTo('made')); await new Promise(r => setTimeout(r, 600));
await p.screenshot({ path: process.argv[2] });
await b.close();
