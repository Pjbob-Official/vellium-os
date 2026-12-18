// Render the Vellium app icon (VM logo on Obsidian) for the Linux icon theme: node icon.mjs <out.png> [size]
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const out = path.resolve(process.argv[2]); const size = +(process.argv[3] || 256);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vel-ic-')) });
const p = await b.newPage();
await p.addScriptTag({ path: path.resolve('../lib/vellium.js') });
const data = await p.evaluate(size => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), r = size * 0.22;
  x.beginPath(); x.roundRect(0, 0, size, size, r);
  const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#1c1c1f'); g.addColorStop(1, '#050505');
  x.fillStyle = g; x.fill();
  x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = size / 128; x.stroke();
  V.drawEmblem(x, size / 2, size / 2, size * 0.36 / V.LOGO_HALFW * 1.0, { gemGlow: 1, rim: 0.5, seam: 0.5 });
  return c.toDataURL('image/png').split(',')[1];
}, size);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(data, 'base64'));
await b.close();
