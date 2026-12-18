// Game art. Real games use Steam's own cover art when it's on disk; anything without art
// gets an original generated cover (never copied game art). Hand-drawn scenes are used
// for the Mac preview's sample library.
(function () {
const R = V.rng(17);
const rect = (x, y, w, h, f, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`;
function svgArt(w, h, body, defs = '') { return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`; }
// blocky voxel landscape (hero + Minecraft tile)
function voxels(w, h, seed, sunset) {
  const r = V.rng(seed); let b = '';
  const sky = sunset ? ['#25407e', '#6d86c4', '#f0b27a', '#ffd9a0'] : ['#5b9cf0', '#8dc3ff', '#cfe8ff', '#e6f4ff'];
  const defs = `<linearGradient id="sk${seed}" x1="0" y1="0" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${i / 3}" stop-color="${c}"/>`).join('')}</linearGradient>
    <radialGradient id="sn${seed}"><stop offset="0" stop-color="#fff7d6"/><stop offset=".35" stop-color="${sunset ? '#ffcf7a' : '#fff3b0'}" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  b += rect(0, 0, w, h, `url(#sk${seed})`);
  b += `<circle cx="${w * .74}" cy="${h * .36}" r="${h * .32}" fill="url(#sn${seed})"/>` + rect(w * .74 - h * .05, h * .31, h * .1, h * .1, '#fffbe8');
  const B = Math.max(8, Math.round(h / 22));
  for (let c = 0; c < 5; c++) { // blocky clouds
    const cx = r() * w, cy = h * (.08 + r() * .25);
    for (let k = 0; k < 4; k++) b += rect(Math.round((cx + k * B * 1.6) / B) * B, Math.round((cy + (k % 2) * B * .6) / B) * B, B * 3, B, 'rgba(255,255,255,.85)');
  }
  const layers = [[.52, '#6f8fb8', '#5a7aa6', .5], [.6, '#4f7f4a', '#3d6a39', .8], [.7, '#5aa13c', '#3f7d2a', 1]];
  layers.forEach(([base, top, side, amp], li) => {
    let y = h * base;
    for (let x = 0; x < w; x += B) {
      y += (r() - .5) * B * 2 * amp; y = Math.min(h * (base + .1), Math.max(h * (base - .1), y));
      const yy = Math.round(y / B) * B;
      b += rect(x, yy, B + .5, h - yy, side);
      b += rect(x, yy, B + .5, B * .5, top);
      if (li === 2) { b += rect(x, yy + B * 1.5, B + .5, h, '#7a5530'); b += rect(x, yy + B * 3.5, B + .5, h, '#6b6b6b');
        if ((x / B) % 3 === 1) b += rect(x + B * .3, yy + B * 2.2, B * .35, B * .35, '#5c3f22'); 
        if (r() < .08) { b += rect(x + B * .4, yy - B * 3, B * .25, B * 3, '#6b4a2b'); b += rect(x - B * .5, yy - B * 5, B * 2, B * 2.2, '#2f6a22'); } }
    }
  });
  return svgArt(w, h, b, defs);
}
const ART = {
  'Minecraft': () => voxels(300, 400, 5, false),
  'Geometry Dash': () => { let b = rect(0, 0, 300, 400, 'url(#gd)'); for (let i = 0; i < 12; i++) b += `<line x1="${i * 30}" y1="290" x2="${(i - 6) * 70 + 150}" y2="400" stroke="rgba(255,255,255,.28)" stroke-width="2"/>`;
    b += rect(0, 288, 300, 4, '#bff3ff'); b += `<polygon points="200,288 222,248 244,288" fill="#0b0b18" stroke="#fff" stroke-width="3"/><polygon points="246,288 268,248 290,288" fill="#0b0b18" stroke="#fff" stroke-width="3"/>`;
    b += `<g transform="translate(70 200) rotate(-14 32 32)"><rect width="64" height="64" rx="4" fill="#ffd52e" stroke="#111" stroke-width="5"/><rect x="12" y="12" width="40" height="40" fill="#35e0ff" stroke="#111" stroke-width="4"/><rect x="20" y="22" width="9" height="9" fill="#111"/><rect x="35" y="22" width="9" height="9" fill="#111"/><rect x="20" y="38" width="24" height="6" fill="#111"/></g>`;
    for (let i = 0; i < 5; i++) b += rect(20 - i * 14, 228 + i * 3, 12, 12, `rgba(255,213,46,${.5 - i * .09})`);
    return svgArt(300, 400, b, `<linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1bd8"/><stop offset=".7" stop-color="#0d7cff"/><stop offset="1" stop-color="#0645b8"/></linearGradient>`); },
  'Roblox': () => { let b = rect(0, 0, 300, 400, 'url(#rb)'); b += `<g transform="translate(150 215) rotate(-12)">
      <rect x="-34" y="-110" width="68" height="62" rx="8" fill="#f5cd30"/><rect x="-14" y="-92" width="7" height="7" fill="#222"/><rect x="8" y="-92" width="7" height="7" fill="#222"/><path d="M-12 -70 q12 10 24 0" stroke="#222" stroke-width="4" fill="none"/>
      <rect x="-50" y="-44" width="100" height="96" rx="6" fill="#e2231a"/><rect x="-86" y="-44" width="34" height="90" rx="6" fill="#f5cd30"/><rect x="52" y="-44" width="34" height="90" rx="6" fill="#f5cd30"/>
      <rect x="-50" y="54" width="48" height="92" rx="5" fill="#2353b5"/><rect x="2" y="54" width="48" height="92" rx="5" fill="#2353b5"/></g>`;
    return svgArt(300, 400, b, `<linearGradient id="rb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3f4a"/><stop offset="1" stop-color="#14161b"/></linearGradient>`); },
  'Bloons TD 6': () => { let b = rect(0, 0, 300, 400, 'url(#bt)'); b += `<path d="M-10 300 C80 240 120 360 200 300 S320 260 320 260 L320 400 L-10 400Z" fill="#c9a66b"/><path d="M-10 312 C80 252 120 372 200 312 S320 272 320 272" stroke="#a6844d" stroke-width="3" fill="none"/>`;
    [['#ff3b5c', 90, 140, 46], ['#3fb7ff', 190, 110, 40], ['#ffd23f', 150, 200, 34], ['#6ee06e', 70, 230, 28]].forEach(([c, x, y, r]) => {
      b += `<line x1="${x}" y1="${y + r}" x2="${x + 6}" y2="${y + r + 40}" stroke="rgba(0,0,0,.35)" stroke-width="2"/><ellipse cx="${x}" cy="${y}" rx="${r * .86}" ry="${r}" fill="${c}"/><ellipse cx="${x - r * .3}" cy="${y - r * .35}" rx="${r * .2}" ry="${r * .3}" fill="rgba(255,255,255,.55)"/><polygon points="${x - 6},${y + r} ${x + 6},${y + r} ${x},${y + r + 8}" fill="${c}"/>`; });
    return svgArt(300, 400, b, `<linearGradient id="bt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd8ff"/><stop offset=".55" stop-color="#b6ecff"/><stop offset=".56" stop-color="#78c850"/><stop offset="1" stop-color="#3f8f2e"/></linearGradient>`); },
  'Terraria': () => { const r = V.rng(9); let b = rect(0, 0, 300, 400, 'url(#tr)');
    for (let i = 0; i < 40; i++) b += `<circle cx="${r() * 300}" cy="${r() * 200}" r="${r() * 1.6 + .4}" fill="#fff" opacity="${.4 + r() * .6}"/>`;
    b += `<circle cx="230" cy="70" r="26" fill="#f4f1d8"/><circle cx="240" cy="62" r="24" fill="#1d2a6b"/>`;
    for (let x = 0; x < 300; x += 12) { const y = 250 + Math.round(Math.sin(x * .05) * 2 + r() * 2) * 6; b += rect(x, y, 12.5, 6, '#4caf3a') + rect(x, y + 6, 12.5, 160, '#7a4a26') + (r() < .3 ? rect(x + 3, y + 30 + r() * 80, 6, 6, '#9a9a9a') : '');
      if (r() < .12) b += rect(x + 4, y - 60, 6, 60, '#5b3a1e') + `<circle cx="${x + 7}" cy="${y - 66}" r="18" fill="#2e7d32"/>`; }
    return svgArt(300, 400, b, `<linearGradient id="tr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1440"/><stop offset="1" stop-color="#3b56b0"/></linearGradient>`); },
  'Undertale': () => { const r = V.rng(3); let b = rect(0, 0, 300, 400, '#000');
    for (let i = 0; i < 30; i++) b += rect(r() * 300, r() * 400, 2, 2, '#fff', `opacity="${r() * .6}"`);
    b += `<rect x="40" y="290" width="220" height="60" fill="none" stroke="#fff" stroke-width="4"/><circle cx="150" cy="185" r="70" fill="url(#ug)"/>
      <path d="M150 215 L114 179 a20 20 0 0 1 36 -26 a20 20 0 0 1 36 26 Z" fill="#ff1f3d"/>`;
    ['FIGHT', 'ACT', 'ITEM', 'MERCY'].forEach((t, i) => b += `<text x="${48 + i * 54}" y="326" fill="#ff9d2e" font-family="monospace" font-size="13" font-weight="700">${t}</text>`);
    return svgArt(300, 400, b, `<radialGradient id="ug"><stop offset="0" stop-color="#ff1f3d" stop-opacity=".45"/><stop offset="1" stop-color="#ff1f3d" stop-opacity="0"/></radialGradient>`); },
};
function retroArt(c1, c2, i) {
  let b = `<rect width="400" height="120" fill="url(#rt${i})"/>`;
  for (let x = 0; x < 400; x += 8) for (let y = 0; y < 120; y += 8) if ((x * 7 + y * 3 + i * 11) % 23 === 0) b += rect(x, y, 8, 8, 'rgba(255,255,255,.12)');
  b += `<g transform="translate(300 60)" fill="rgba(255,255,255,.85)"><rect x="-30" y="-6" width="60" height="12" rx="6"/><rect x="-6" y="-30" width="12" height="60" rx="6"/></g>`;
  return svgArt(400, 120, b, `<linearGradient id="rt${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`);
}

  // generated cover: colours + pattern picked from a hash of the name, big initials
  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  let uid = 0;
  function genArt(name, w = 300, h = 400) {
    const gid = 'ga' + (uid++);
    const r = V.rng(hash(name));
    const hue = Math.floor(r() * 360), hue2 = (hue + 30 + Math.floor(r() * 90)) % 360;
    const c1 = `hsl(${hue},55%,${18 + r() * 10}%)`, c2 = `hsl(${hue2},65%,${38 + r() * 14}%)`;
    let b = `<rect width="${w}" height="${h}" fill="url(#${gid})"/>`;
    const kind = Math.floor(r() * 4);
    if (kind === 0) for (let i = 0; i < 7; i++) b += `<rect x="${-w + i * w * 0.42}" y="0" width="${w * 0.18}" height="${h * 2}" fill="rgba(255,255,255,${0.03 + r() * 0.06})" transform="rotate(28)"/>`;
    if (kind === 1) for (let i = 0; i < 6; i++) b += `<circle cx="${r() * w}" cy="${r() * h}" r="${20 + r() * 90}" fill="rgba(255,255,255,${0.04 + r() * 0.07})"/>`;
    if (kind === 2) { let y = h * 0.62; let p = `M0 ${h} L0 ${y}`; for (let x = 0; x <= w; x += w / 8) { y = h * (0.5 + r() * 0.2); p += ` L${x} ${y}`; } b += `<path d="${p} L${w} ${h} Z" fill="rgba(0,0,0,.35)"/>`; }
    if (kind === 3) for (let x = 0; x < w; x += 24) b += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="rgba(255,255,255,.05)"/>`;
    const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const ini = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
    b += `<text x="50%" y="46%" text-anchor="middle" dominant-baseline="middle" font-family="Sora,Inter,sans-serif" font-weight="700" font-size="${w * 0.34}" fill="rgba(255,255,255,.88)">${ini}</text>`;
    return svgArt(w, h, b, `<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`);
  }
  window.ART = { hand: ART, voxels, genArt, retroArt,
    cover(game) {
      if (game.art && game.art.portrait) return `<img src="${game.art.portrait}" alt="">`;
      if (game.icon) return genArt(game.name).replace(/<text[^]*?<\/text>/, '') + `<img class="appicon" src="${game.icon}" alt="">`;
      return ART[game.name] ? ART[game.name]() : genArt(game.name);
    },
    hero(game) { return game.art && game.art.hero ? `<img class="art" src="${game.art.hero}" alt="">` : voxels(1100, 300, hash(game.name) % 997, true).replace('<svg', '<svg class="art"'); },
  };
})();
