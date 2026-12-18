// Runs inside every browser/YouTube webview page.
// Stealth mode: ads stay on the page (so adblock detectors are happy) but are moved off-screen.
// YouTube (block + stealth): video ads are muted, fast-forwarded to the end and skipped.
const { ipcRenderer } = require('electron');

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

function youtubeAds() {
  let wasMuted = null;
  setInterval(() => {
    const player = document.querySelector('.html5-video-player');
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    const inAd = player && player.classList.contains('ad-showing');
    if (inAd && video) {
      if (wasMuted === null) wasMuted = video.muted;
      video.muted = true;
      if (isFinite(video.duration) && video.duration > 0) video.currentTime = Math.max(0, video.duration - 0.1);
      video.playbackRate = 16;
      document.querySelectorAll('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern').forEach(b => b.click());
    } else if (wasMuted !== null && video) {
      video.muted = wasMuted;
      video.playbackRate = 1;
      wasMuted = null;
    }
  }, 250);
}

if (mode === 'stealth') stealth();
if (mode !== 'off' && /(^|\.)youtube\.com$/.test(location.hostname)) youtubeAds();
