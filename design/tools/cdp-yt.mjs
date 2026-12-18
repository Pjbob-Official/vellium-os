// Debug: open the browser widget on a YouTube video inside the running Vellium (port 9223)
// and report whether our ad script is active in the YouTube page.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9223', defaultViewport: null });
const pages = await b.pages();
const home = pages.find(p => p.url().includes('/ui/index.html'));
await home.evaluate(() => window.vellium.overlay.open('browser'));
await new Promise(r => setTimeout(r, 2500));
await home.evaluate(() => localStorage.setItem('vellium-open-url', JSON.stringify({ url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', t: Date.now() })));
await new Promise(r => setTimeout(r, 9000));
const targets = await b.targets();
console.log(targets.map(t => t.type() + ' | ' + t.url().slice(0, 80)).join('\n'));
const yt = targets.find(t => t.url().includes('youtube.com/watch'));
if (!yt) { console.log('NO YOUTUBE TARGET'); process.exit(0); }
const s = await yt.createCDPSession();
const r = await s.send('Runtime.evaluate', { expression: `JSON.stringify({ pruneActive: !!window.__velliumYt, hasStealthCss: !!document.getElementById('vellium-stealth'), adShowing: !!document.querySelector('.ad-showing'), hasAdPlacements: !!(window.ytInitialPlayerResponse && window.ytInitialPlayerResponse.adPlacements), ua: navigator.userAgent.slice(0, 80) })`, returnByValue: true });
console.log('YT PAGE:', r.result.value);
await b.disconnect();
