// Render boot animations frame-by-frame in headless Chrome -> ffmpeg mp4.
// usage: node render.mjs [name ...]   (no names = every boot/NN-*.js)
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bootDir = path.join(here, '..', 'boot');
const outDir = path.join(here, '..', 'out');
const FPS = 30;
const args = process.argv.slice(2);
const quick = args.includes('--quick'); // half-res, for checking
const names = args.filter(a => !a.startsWith('--'));
const list = names.length ? names : fs.readdirSync(bootDir).filter(f => /^\d\d-.*\.js$/.test(f)).map(f => f.replace(/\.js$/, '')).sort();

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vellium-render-')),
  args: ['--allow-file-access-from-files', '--disable-gpu-vsync'],
});

for (const name of list) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  page.on('pageerror', e => console.error(`[${name}] page error:`, e.message));
  await page.goto('file://' + path.join(bootDir, 'anim.html') + `?name=${name}&render`);
  await page.waitForFunction('window.__ready === true');
  const dur = await page.evaluate('ANIM.duration');
  const frames = Math.round(dur * FPS);
  const out = path.join(outDir, `${name}${quick ? '-quick' : ''}.mp4`);
  const scale = quick ? ['-vf', 'scale=960:540'] : [];
  const ff = spawn('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    ...scale, '-c:v', 'libx264', '-preset', 'slow', '-crf', quick ? '26' : '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
  const t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    const t = f / FPS;
    const b64 = await page.evaluate(t => { window.__render(t); return document.getElementById('c').toDataURL('image/jpeg', 0.95).split(',')[1]; }, t);
    const buf = Buffer.from(b64, 'base64');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f === frames - 1) fs.writeFileSync(path.join(outDir, `${name}.jpg`), buf);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log(`${name}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${path.basename(out)}`);
  await page.close();
}
await browser.close();
