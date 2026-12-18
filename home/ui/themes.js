// The 7 Vellium themes. Obsidian is the default; no light mode, ever.
// accent = key into V.ACCENTS in the brand kit (gem + glow colours for the VM logo).
window.THEMES = [
  { id: 'obsidian', name: 'Obsidian Chrome', blurb: 'Pure black glass, white chrome', font: 'Sora', accentKey: 'obsidian',
    wall: 'radial-gradient(1000px 600px at 50% -10%,#1a1a1c 0%,#060607 55%,#000 100%)', wallSolid: '#050505',
    texture: 'none', texOp: 0,
    panel: 'linear-gradient(180deg,rgba(30,30,32,.7),rgba(10,10,11,.8))', edge: 'rgba(255,255,255,.1)', hiEdge: 'rgba(255,255,255,.12)',
    well: 'rgba(0,0,0,.6)', well2: 'rgba(255,255,255,.12)', text: '#f5f5f6', dim: '#8d8f94',
    accent: '#f2f4f7', metal: 'linear-gradient(180deg,#ffffff 0%,#d9dcdf 40%,#7b7f85 52%,#e6e8ea 100%)', metalText: '#050505', metalEdge: '#9ca0a6', r: 18, ok: '#ffffff' },
  { id: 'cobalt', name: 'Cobalt', blurb: 'Blued steel, electric blue', font: 'Exo 2', accentKey: 'cobalt',
    wall: 'radial-gradient(1200px 700px at 80% 10%,#0f2a66 0%,#08142f 40%,#040814 100%)', wallSolid: '#060c1c',
    texture: 'repeating-linear-gradient(135deg,rgba(120,160,255,.025) 0 2px,transparent 2px 6px)', texOp: 1,
    panel: 'linear-gradient(180deg,rgba(22,40,84,.62),rgba(8,16,38,.72))', edge: 'rgba(110,160,255,.18)', hiEdge: 'rgba(180,210,255,.1)',
    well: 'rgba(2,6,18,.6)', well2: 'rgba(80,130,255,.18)', text: '#e7efff', dim: '#8193bb',
    accent: '#4f95ff', metal: 'linear-gradient(180deg,#eef3ff 0%,#b9c8e6 45%,#6f84ad 55%,#cbd7ef 100%)', metalText: '#06102a', metalEdge: '#8396bd', r: 12, ok: '#4fffd0' },
  { id: 'emerald', name: 'Anodized Emerald', blurb: 'Green anodized aluminium', font: 'Inter', accentKey: 'emerald',
    wall: 'radial-gradient(1100px 650px at 65% 0%,#0f3326 0%,#08170f 45%,#040a07 100%)', wallSolid: '#06100b',
    texture: 'repeating-linear-gradient(0deg,rgba(160,255,210,.02) 0 1px,transparent 1px 3px)', texOp: 1,
    panel: 'linear-gradient(180deg,rgba(18,48,36,.66),rgba(8,22,16,.76))', edge: 'rgba(120,240,180,.15)', hiEdge: 'rgba(200,255,230,.08)',
    well: 'rgba(2,8,5,.6)', well2: 'rgba(60,220,150,.16)', text: '#e8fbf2', dim: '#83a597',
    accent: '#45e0a0', metal: 'linear-gradient(180deg,#eefbf5 0%,#bcd6ca 45%,#6f9585 55%,#d2e8de 100%)', metalText: '#04140d', metalEdge: '#86a89a', r: 14, ok: '#45e0a0' },
  { id: 'plasma', name: 'Violet Plasma', blurb: 'Black chrome charged with purple', font: 'Chakra Petch', accentKey: 'plasma',
    wall: 'radial-gradient(900px 600px at 20% 100%,#3a0f5e 0%,#14081f 45%,#07040b 100%)', wallSolid: '#0c0612',
    texture: 'radial-gradient(circle at 1px 1px,rgba(200,150,255,.06) 1px,transparent 1.5px) 0 0/22px 22px', texOp: 1,
    panel: 'linear-gradient(180deg,rgba(40,22,60,.66),rgba(16,9,26,.76))', edge: 'rgba(190,130,255,.18)', hiEdge: 'rgba(230,200,255,.09)',
    well: 'rgba(6,2,12,.6)', well2: 'rgba(170,100,255,.18)', text: '#f2eaff', dim: '#9887b3',
    accent: '#b77bff', metal: 'linear-gradient(180deg,#f3ecfb 0%,#c6b9d9 45%,#7f6f98 55%,#dcd0ea 100%)', metalText: '#140a22', metalEdge: '#95839f', r: 8, ok: '#7dffcf' },
  { id: 'gold', name: 'Vault Gold', blurb: 'Black vault, polished gold trim', font: 'Manrope', accentKey: 'gold',
    wall: 'radial-gradient(1100px 650px at 50% -10%,#2a2210 0%,#0e0c07 50%,#060504 100%)', wallSolid: '#0b0906',
    texture: 'none', texOp: 0,
    panel: 'linear-gradient(180deg,rgba(34,30,22,.74),rgba(14,12,9,.82))', edge: 'rgba(255,215,120,.15)', hiEdge: 'rgba(255,240,200,.08)',
    well: 'rgba(6,5,3,.6)', well2: 'rgba(240,190,80,.16)', text: '#f7f1e3', dim: '#a89d84',
    accent: '#f0c45a', metal: 'linear-gradient(180deg,#fff6d8 0%,#e7c977 45%,#a07a24 55%,#f3dc9a 100%)', metalText: '#1c1303', metalEdge: '#b99a4a', r: 10, ok: '#9be38b' },
  { id: 'crimson', name: 'Carbon Crimson', blurb: 'Carbon fibre and race-car red', font: 'Rajdhani', fsize: 1.08, accentKey: 'crimson',
    wall: 'radial-gradient(1000px 600px at 50% 0%,#2a0a0e 0%,#0e0809 50%,#060506 100%)', wallSolid: '#0a0708',
    texture: 'repeating-linear-gradient(45deg,rgba(255,255,255,.035) 0 4px,rgba(0,0,0,.25) 4px 8px),repeating-linear-gradient(-45deg,rgba(255,255,255,.02) 0 4px,rgba(0,0,0,.2) 4px 8px)', texOp: .9,
    panel: 'linear-gradient(180deg,rgba(34,26,28,.82),rgba(14,11,12,.86))', edge: 'rgba(255,90,100,.16)', hiEdge: 'rgba(255,220,220,.07)',
    well: 'rgba(6,3,4,.65)', well2: 'rgba(255,60,70,.16)', text: '#f6eeee', dim: '#a38f91',
    accent: '#ff3b4a', metal: 'linear-gradient(180deg,#f2efef 0%,#c4bcbd 45%,#7b7172 55%,#dad3d4 100%)', metalText: '#1a0507', metalEdge: '#8d8384', r: 4, ok: '#ffd23f' },
  { id: 'glacier', name: 'Glacier Titanium', blurb: 'Gunmetal and icy blue', font: 'Inter', accentKey: 'glacier',
    wall: 'radial-gradient(1100px 650px at 70% 0%,#1b2533 0%,#0b1017 45%,#06080c 100%)', wallSolid: '#0a0e14',
    texture: 'repeating-linear-gradient(0deg,rgba(255,255,255,.018) 0 1px,transparent 1px 3px)', texOp: 1,
    panel: 'linear-gradient(180deg,rgba(28,36,48,.72),rgba(14,19,26,.72))', edge: 'rgba(150,180,215,.14)', hiEdge: 'rgba(255,255,255,.08)',
    well: 'rgba(5,8,12,.55)', well2: 'rgba(120,150,180,.16)', text: '#e8eff6', dim: '#8796a8',
    accent: '#8fd6ff', metal: 'linear-gradient(180deg,#f4f8fc 0%,#c9d3de 45%,#8e9bab 55%,#d6dfe8 100%)', metalText: '#0b1118', metalEdge: '#9eacbb', r: 14, ok: '#6ee7a8' },
];

window.applyTheme = id => {
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const vars = {
    '--font': `"${t.font}",Inter,sans-serif`, '--wall': t.wall, '--wallSolid': t.wallSolid, '--texture': t.texture, '--texOp': t.texOp,
    '--panel': t.panel, '--edge': t.edge, '--hiEdge': t.hiEdge, '--well': t.well, '--well2': t.well2, '--text': t.text, '--dim': t.dim,
    '--accent': t.accent, '--accentSoft': hexA(t.accent, 0.12), '--accentEdge': hexA(t.accent, 0.4), '--accentGlow': hexA(t.accent, 0.3),
    '--metal': t.metal, '--metalText': t.metalText, '--metalEdge': t.metalEdge, '--r': t.r + 'px', '--ok': t.ok,
  };
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.fontSize = (t.fsize || 1) * 16 + 'px';
  V.setAccent(t.accentKey);
  return t;
};
