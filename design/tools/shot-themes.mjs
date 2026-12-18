// Screenshot each theme's home + picker mockups for a visual check.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const out = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-shot-')), args: ['--allow-file-access-from-files'] });
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
await p.setViewport({ width: 1860, height: 1100 });
await p.goto('file://' + path.resolve('../themes/themes.html'), { waitUntil: 'networkidle0' });
for (let i = 0; i < await p.evaluate("T.length"); i++) {
  await p.evaluate(i => apply(i), i);
  await new Promise(r => setTimeout(r, 150));
  await (await p.$('#f1')).screenshot({ path: `${out}/th${i + 1}.png` });
  if (i < 2 || i === 7) await (await p.$('#f2')).screenshot({ path: `${out}/pk${i + 1}.png` });
}
await b.close();
