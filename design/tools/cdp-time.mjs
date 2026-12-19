import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const music = (await b.pages()).find(p => p.url().includes('type=music'));
const st = () => music.evaluate(async () => Promise.all([...document.querySelectorAll('webview')].map(async w => {
  let v = null; try { v = await w.executeJavaScript(`(() => { const v = document.querySelector('video.html5-main-video') || document.querySelector('video'); return v ? { t: +v.currentTime.toFixed(1), paused: v.paused, ad: !!document.querySelector('.ad-showing') } : null; })()`); } catch (e) {}
  return { url: (() => { try { return w.getURL().slice(24, 44); } catch (e) { return '?'; } })(), spare: w.classList.contains('spare'), muted: (() => { try { return w.isAudioMuted(); } catch (e) { return '?'; } })(), v };
})));
const audible = s => s.find(x => !x.spare && x.v && !x.v.paused && x.v.t > 0.15 && !x.v.ad && x.muted === false);
console.log('before:', JSON.stringify(await st()));
for (let n = 2; n <= 4; n++) {
  const t0 = Date.now();
  await music.evaluate(() => document.querySelector('#bnext').click());
  let done = false;
  for (let i = 0; i < 48 && !done; i++) { await sleep(250); const s = await st(); if (audible(s)) { console.log(`song ${n}: audible after ${Date.now() - t0} ms`); done = true; } }
  if (!done) console.log(`song ${n}: not audible in 12 s`, JSON.stringify(await st()));
  await sleep(6000);
  console.log('  6 s later:', JSON.stringify(await st()));
}
await music.evaluate(() => document.querySelector('#bplay').click());
await b.disconnect();
