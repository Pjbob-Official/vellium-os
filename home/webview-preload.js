// Runs inside every browser/YouTube webview page.
// Stealth mode: ads stay on the page (so adblock detectors are happy) but are moved off-screen.
// YouTube: Block strips the ads out of the player data and fast-skips any left; Stealth lets ads
// really play (so YouTube's ad check-ins happen) but mutes + covers them and presses Skip when offered.
const { ipcRenderer, webFrame } = require('electron');

let mode = 'block';
try { mode = ipcRenderer.sendSync('vellium:adblock-mode'); } catch (e) {}

// common ad containers across the web + YouTube's own ad slots
const AD_SELECTORS = [
  'ins.adsbygoogle', '.adsbygoogle', '[id^="google_ads_iframe"]', '[id^="div-gpt-ad"]', '[data-ad-slot]', '[data-google-query-id]',
  'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication"]', 'iframe[id*="google_ads"]',
  '[id*="taboola"]', '.taboola', '[id*="outbrain"]', '.OUTBRAIN', '[class*="sponsored-ad"]', '[aria-label="Advertisement"]',
  'ytd-ad-slot-renderer', 'ytd-in-feed-ad-layout-renderer', '#player-ads', 'ytd-banner-promo-renderer', '#masthead-ad',
  '.ytp-ad-overlay-container', 'ytd-promoted-sparkles-web-renderer', 'ytd-display-ad-renderer', 'ytd-companion-slot-renderer',
  'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]',
];

// Block mode on YouTube: hide its ad boxes outright (sponsored results, banners, overlays, promos)
const YT_AD_BOXES = ['ytd-ad-slot-renderer', 'ytd-in-feed-ad-layout-renderer', 'ytd-banner-promo-renderer', '#masthead-ad', 'ytd-promoted-sparkles-web-renderer',
  'ytd-display-ad-renderer', 'ytd-companion-slot-renderer', '#player-ads', '.ytp-ad-overlay-container', '.ytp-ad-message-container', 'ytd-statement-banner-renderer',
  'ytd-primetime-promo-renderer', 'tp-yt-paper-dialog:has(ytd-mealbar-promo-renderer)', 'ytd-mealbar-promo-renderer', 'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
  'ytd-search-pyv-renderer', 'ytd-promoted-video-renderer', 'ytd-reel-video-renderer:has(.ytd-ad-slot-renderer)'];
function hideYtBoxes() {
  const add = () => {
    if (document.getElementById('vellium-ytads')) return;
    const st = document.createElement('style');
    st.id = 'vellium-ytads';
    st.textContent = `${YT_AD_BOXES.join(',\n')} { display: none !important; }`;
    (document.head || document.documentElement).appendChild(st);
  };
  if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
}

function stealth() {
  // off-screen, not hidden: width/height stay real, so "is the ad visible / zero-sized?" checks pass
  const css = `${AD_SELECTORS.join(',\n')} { position: absolute !important; left: -100000px !important; top: -100000px !important; pointer-events: none !important; }`;
  const add = () => {
    if (document.getElementById('vellium-stealth')) return;
    const st = document.createElement('style');
    st.id = 'vellium-stealth';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  };
  if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
}

function youtubeAds(fast) {
  let wasMuted = null, cover = null;
  const showCover = (player, left) => {
    if (!cover) {
      cover = document.createElement('div');
      cover.id = 'vellium-ad-cover';
      cover.style.cssText = 'position:absolute;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:radial-gradient(600px 300px at 50% 40%,#1a1a1c,#000);color:#eef1f4;font:600 15px -apple-system,Inter,sans-serif;letter-spacing:.04em;pointer-events:none';
    }
    if (cover.parentNode !== player) player.appendChild(cover);
    cover.innerHTML = `<div style="font-size:12px;letter-spacing:.24em;color:#8d8f94">VELLIUM</div><div>Ad hidden${left > 0 ? ` · back in ${Math.ceil(left)}s` : ''}</div>`;
  };
  setInterval(() => {
    const player = document.querySelector('.html5-video-player');
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    const inAd = player && player.classList.contains('ad-showing');
    if (inAd && video) {
      if (wasMuted === null) { wasMuted = video.muted; report(`youtube ad showed (${fast ? 'block' : 'stealth'}): ${location.pathname}`); }
      video.muted = true;
      if (fast) {
        if (isFinite(video.duration) && video.duration > 0) video.currentTime = Math.max(0, video.duration - 0.1);
        video.playbackRate = 16;
      } else {
        showCover(player, (video.duration || 0) - (video.currentTime || 0));
      }
      // pressing Skip is what a normal viewer does, so it's fine in both modes
      document.querySelectorAll('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern').forEach(btn => { if (btn.offsetParent !== null) btn.click(); });
    } else if (wasMuted !== null && video) {
      video.muted = wasMuted;
      video.playbackRate = 1;
      wasMuted = null;
      if (cover && cover.parentNode) cover.remove();
    }
  }, 250);
}

// YouTube serves ads from the same servers as videos, so network blocking can't catch them.
// Instead (like uBlock), strip the ad list out of YouTube's player data before the player reads it.
// Runs in the page's own world (webFrame bypasses YouTube's script policy), before YouTube's scripts.
const YT_PRUNE = `(() => {
  if (window.__velliumYt) return; window.__velliumYt = true;
  const KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams', 'adSignalsInfo'];
  const prune = o => {
    if (!o || typeof o !== 'object') return o;
    for (const k of KEYS) if (k in o) { try { delete o[k]; } catch (e) {} }
    if (o.playerResponse) prune(o.playerResponse);
    if (Array.isArray(o)) o.forEach(x => x && x.playerResponse && prune(x.playerResponse));
    return o;
  };
  // the first page load hands the player its data in a global
  for (const name of ['ytInitialPlayerResponse', 'playerResponse']) {
    let v;
    try { Object.defineProperty(window, name, { configurable: true, get: () => v, set: x => { v = prune(x); } }); } catch (e) {}
  }
  // later videos arrive as JSON (fetch + JSON.parse)
  const parse = JSON.parse;
  JSON.parse = function () { const r = parse.apply(this, arguments); try { if (r && typeof r === 'object' && (r.adPlacements || r.playerAds || r.adSlots || (r.playerResponse && r.playerResponse.adPlacements))) prune(r); } catch (e) {} return r; };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.apply(this, arguments).then(r => { try { prune(r); } catch (e) {} return r; }); };
  const fetch0 = window.fetch;
  window.fetch = function (input) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const p = fetch0.apply(this, arguments);
    if (!/\\/youtubei\\/v1\\/(player|next)/.test(url)) return p;
    return p.then(res => res.clone().text().then(t => {
      try { const o = parse(t); prune(o); return new Response(JSON.stringify(o), { status: res.status, statusText: res.statusText, headers: res.headers }); } catch (e) { return res; }
    }).catch(() => res));
  };
})();`;

let reported = false;
function report(msg) { if (reported) return; reported = true; try { ipcRenderer.send('vellium:adlog', msg); } catch (e) {} }

if (mode === 'stealth') stealth();
if (mode !== 'off' && /(^|\.)youtube\.com$/.test(location.hostname)) {
  // Block: remove the ads (fast, but YouTube can notice). Stealth: ads really play, muted + covered.
  if (mode === 'block') { try { webFrame.executeJavaScript(YT_PRUNE); } catch (e) { report('prune inject failed: ' + e.message); } hideYtBoxes(); }
  youtubeAds(mode === 'block');
}
