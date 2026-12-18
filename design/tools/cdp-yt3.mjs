import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const yt = b.targets().find(t => t.type() === 'webview' && t.url().includes('youtube.com'));
const s = await yt.createCDPSession();
const r = await s.send('Runtime.evaluate', { expression: `JSON.stringify([...document.querySelectorAll('ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-banner-promo-renderer, #masthead-ad, ytd-promoted-sparkles-web-renderer, ytd-display-ad-renderer, #player-ads')].filter(e => e.offsetParent !== null).map(e => e.tagName + '#' + e.id + ' ' + e.getBoundingClientRect().width + 'x' + e.getBoundingClientRect().height))`, returnByValue: true });
console.log(r.result.value);
await b.disconnect();
