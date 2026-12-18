// Render the Vellium desktop wallpaper (Obsidian, VM logo) at 4K: node wallpaper.mjs <out.png>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const out = path.resolve(process.argv[2]);
const lib = path.resolve('../lib/vellium.js');
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-wp-')), args: ['--allow-file-access-from-files'] });
const p = await b.newPage();
p.on('pageerror', e => console.error('page error:', e.message));
await p.goto('file://' + path.resolve('../boot/anim.html') + '?name=none&render');
await p.addScriptTag({ path: lib });
const data = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 3840; c.height = 2160;
  const x = c.getContext('2d'); x.scale(2, 2);
  V.bg(x, { lift: 0.55 });
  V.drawTraces(x, V.circuitTraces(960, 470, V.LOCK.es), 0.55);
  V.drawEmblem(x, 960, 470, V.LOCK.es, { gemGlow: 0.85, seam: 0.5, sweep: 0.9, sweepA: 0.18 });
  V.drawWordmark(x, 'VELLIUM', 960, 760, 54, { alpha: 0.9 });
  V.vignette(x, 0.8); V.grain(x, 0, 0.03);
  return c.toDataURL('image/png').split(',')[1];
});
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(data, 'base64'));
await b.close();
console.log('wallpaper ->', out);
