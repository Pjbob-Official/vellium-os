// Debug: time YouTube playback/preload in Music (Vellium running with --remote-debugging-port=9223)
import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const home = (await b.pages()).find(p => p.url().includes('/ui/index.html'));
await home.evaluate(() => window.vellium.overlay.open('music'));
await sleep(2500);
const music = (await b.pages()).find(p => p.url().includes('type=music'));
const evalIn = async (t, expr) => { try { const s = await t.createCDPSession(); const r = await s.send('Runtime.evaluate', { expression: expr, returnByValue: true }); await s.detach(); return r.result.value; } catch (e) { return 'ERR ' + e.message; } };
const ytViews = () => b.targets().filter(t => t.type() === 'webview' && /youtube\.com|about:blank/.test(t.url()));
const state = async () => Promise.all(ytViews().map(async t => ({ url: t.url().replace('https://www.youtube.com', '').slice(0, 30), v: await evalIn(t, `(() => { const v = document.querySelector('video.html5-main-video') || document.querySelector('video'); return v ? { t: +v.currentTime.toFixed(1), paused: v.paused, muted: v.muted, ready: v.readyState, ad: !!document.querySelector('.ad-showing') } : null; })()`) })));
await music.evaluate(() => { const el = document.querySelector('.mi[data-v="list"]'); el && el.click(); });
console.log('opened playlist'); await sleep(6000);
console.log('after 6s (preload of first song?):', JSON.stringify(await state()));
const t0 = Date.now();
await music.evaluate(() => document.querySelector('#pplay').click());
for (let i = 0; i < 40; i++) {
  await sleep(250);
  const st = await state();
  const playing = st.find(x => x.v && x.v.paused === false && x.v.t > 0.2 && !x.v.muted && !x.v.ad);
  if (playing) { console.log(`song 1 audible after ${Date.now() - t0} ms`, JSON.stringify(st)); break; }
  if (i === 39) console.log('song 1 not playing after 10 s', JSON.stringify(st));
}
await sleep(7000);
console.log('7s into song 1 (next preloaded?):', JSON.stringify(await state()));
const t1 = Date.now();
await music.evaluate(() => document.querySelector('#bnext').click());
for (let i = 0; i < 40; i++) {
  await sleep(250);
  const st = await state();
  const playing = st.find(x => x.v && x.v.paused === false && x.v.t > 0.2 && !x.v.muted && !x.v.ad);
  if (playing) { console.log(`song 2 audible after ${Date.now() - t1} ms`, JSON.stringify(st)); break; }
  if (i === 39) console.log('song 2 not playing after 10 s', JSON.stringify(st));
}
await music.evaluate(() => document.querySelector('#bplay').click());
await b.disconnect();
