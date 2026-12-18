// Screenshot a local design page: node shot-page.mjs <page.html> <out.png> [width]
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [page, out, w = '1400'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-shot-')), args: ['--allow-file-access-from-files'] });
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
await p.setViewport({ width: +w, height: 900 });
await p.goto('file://' + path.resolve(page), { waitUntil: 'networkidle0' });
await p.screenshot({ path: out, fullPage: true });
await b.close();
