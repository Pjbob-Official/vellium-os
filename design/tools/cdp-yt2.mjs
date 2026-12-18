// Debug: load popular videos + the YouTube homepage in the open browser widget and watch for ads.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const find = () => b.targets().find(t => t.type() === 'webview' && t.url().includes('youtube.com'));
const yt = find();
if (!yt) { console.log('no youtube webview'); process.exit(0); }
const s = await yt.createCDPSession();
const ev = async e => (await s.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
for (const url of ['https://www.youtube.com/watch?v=kJQP7kiw5Fk', 'https://www.youtube.com/watch?v=RgKAFK5djSk', 'https://www.youtube.com/']) {
  await s.send('Page.navigate', { url });
  let seen = { ad: 0, samples: 0 };
  for (let i = 0; i < 16; i++) {
    await new Promise(r => setTimeout(r, 1000));
    const v = await ev(`JSON.stringify({ ad: !!document.querySelector('.html5-video-player.ad-showing'), prune: !!window.__velliumYt,
      adRenderers: [...document.querySelectorAll('ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer, #masthead-ad, ytd-promoted-sparkles-web-renderer, ytd-display-ad-renderer, #player-ads')].filter(e => e.offsetParent !== null).length,
      t: (document.querySelector('video') || {}).currentTime })`);
    const o = JSON.parse(v || '{}'); seen.samples++; if (o.ad) seen.ad++; seen.last = o;
  }
  console.log(url.slice(24), JSON.stringify(seen));
}
await b.disconnect();
