// Vellium brand kit: faceted chrome V emblem, gem, custom wordmark, backgrounds.
// All geometry is in unit space; callers pass a center + size in pixels.
(function (root) {
  const V = {};
  V.W = 1920; V.H = 1080;

  // ---------- math ----------
  V.clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  V.seg = (t, a, b) => V.clamp((t - a) / (b - a));
  V.lerp = (a, b, t) => a + (b - a) * t;
  V.ease = {
    inCubic: t => t * t * t,
    outCubic: t => 1 - Math.pow(1 - t, 3),
    outQuint: t => 1 - Math.pow(1 - t, 5),
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inExpo: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
    outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  };
  V.rng = seed => {
    let s = (seed >>> 0) % 2147483646 + 1;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  };

  // ---------- color ----------
  // Theme colour sets (the 7 themes). gem: core/hi/mid/deep; stage = background lift
  // colour; trace = engraved circuit line rgb; text = caption colour. Obsidian is default.
  V.ACCENTS = {
    obsidian: { core: '#ffffff', hi: '#eef1f4', mid: '#b8c2cc', deep: '#4a525b', stage: '#1c1d20', trace: '112,116,124', text: '#a9afb7' },
    cobalt: { core: '#e8f1ff', hi: '#8fb8ff', mid: '#2f7bff', deep: '#0b2f86', stage: '#0f1d3d', trace: '80,105,160', text: '#93a6cc' },
    emerald: { core: '#ecfff6', hi: '#a6f5cf', mid: '#2fd38a', deep: '#0b5e3a', stage: '#0f2a20', trace: '80,130,108', text: '#8fb3a4' },
    plasma: { core: '#f7eeff', hi: '#d6b0ff', mid: '#a45cff', deep: '#4a138c', stage: '#22113a', trace: '120,95,150', text: '#a796c2' },
    gold: { core: '#fffbe8', hi: '#ffe08a', mid: '#e8b23a', deep: '#6e4a06', stage: '#241d0e', trace: '135,120,85', text: '#b5a888' },
    crimson: { core: '#fff0f0', hi: '#ff9d9d', mid: '#ff3040', deep: '#7a0710', stage: '#260b0f', trace: '140,95,100', text: '#b39698' },
    glacier: { core: '#f2fbff', hi: '#bfe6ff', mid: '#6cc4ff', deep: '#1e5d92', stage: '#1a2230', trace: '90,110,135', text: '#9fb0c2' },
  };
  V.accent = Object.assign({}, V.ACCENTS.obsidian);
  V.setAccent = a => { V.accent = Object.assign({}, V.accent, typeof a === 'string' ? V.ACCENTS[a] : a); };
  const hex = h => {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  V.hex = hex;
  V.rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
  V.mix = (h1, h2, t) => {
    const a = hex(h1), b = hex(h2);
    return '#' + a.map((v, i) => Math.round(V.lerp(v, b[i], t)).toString(16).padStart(2, '0')).join('');
  };
  // Chrome = a mirror of sky / horizon / ground. k darkens, tint pushes toward a colour.
  const CHROME = [[0, '#f6f9fc'], [0.18, '#d7dee7'], [0.36, '#97a3b1'], [0.47, '#3a434e'],
    [0.53, '#151a21'], [0.6, '#5e6a78'], [0.74, '#c7d1dc'], [0.88, '#eef3f8'], [1, '#7a8695']];
  V.chromeGrad = (ctx, x0, y0, x1, y1, k = 1, tint = null, tintAmt = 0.12) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [p, c] of CHROME) {
      let col = c;
      if (tint) col = V.mix(col, tint, tintAmt);
      const [r, gg, b] = hex(col);
      g.addColorStop(p, `rgb(${Math.round(r * k)},${Math.round(gg * k)},${Math.round(b * k)})`);
    }
    return g;
  };

  // ---------- emblem geometry ----------
  // A logo is a set of faceted chrome "blades" (each split lengthwise into a lit and a
  // shaded face), plus the gem. V.useLogo(name) swaps which logo every drawing uses.
  const G = 0.035; // seam half-gap
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const mirrorAt = (poly, cx = 0) => poly.map(([x, y]) => [2 * cx - x, y]);
  // blade A(outer top) B(inner top) C(inner bottom) D(outer bottom)
  const blade = (A, B, C, D, kOut, kIn, dOut, dIn) => {
    const M1 = mid(A, B), M2 = mid(C, D);
    return {
      facets: [{ poly: [A, M1, M2, D], k: kOut, dir: dOut, kind: 'blade' }, { poly: [M1, B, C, M2], k: kIn, dir: dIn, kind: 'blade' }],
      outline: [A, B, C, D], ridge: [M1, M2],
    };
  };
  const mirrorBlade = (bl, cx, kOut, kIn, dOut, dIn) => blade(...mirrorAt(bl.outline, cx), kOut, kIn, dOut, dIn);
  const gemAt = (cx, cy = -0.49, w = 0.165, h = 0.3) => {
    const c = [cx, cy], T = [cx, cy - h], R = [cx + w, cy], B = [cx, cy + h * 0.97], L = [cx - w, cy];
    return { c, outline: [T, R, B, L], facets: [
      { poly: [T, R, c], k: 1.0, kind: 'gem' }, { poly: [R, B, c], k: 0.55, kind: 'gem' },
      { poly: [B, L, c], k: 0.35, kind: 'gem' }, { poly: [L, T, c], k: 0.8, kind: 'gem' }] };
  };
  const vBlades = (sx = 1, dx = 0) => {
    const P = ([x, y]) => [x * sx + dx, y];
    const left = blade(P([-1, -0.78]), P([-0.6, -0.78]), P([-G, 0.5]), P([-G, 0.98]), 1.0, 0.46, [-0.2, -1, 0.3, 1], [0.4, -1, -0.2, 1]);
    const right = mirrorBlade(left, dx, 0.62, 0.9, [0.2, -1, -0.3, 1], [-0.4, -1, 0.2, 1]);
    return [left, right];
  };
  const LOGOS = {
    // the original V
    V: () => ({ blades: vBlades(), gem: gemAt(0), seams: [[0, 0.42, 1]] }),
    // V inside an M: the V is the M's middle, two stems close it in  |\/|
    'VM-frame': () => {
      const st = blade([-1.4, -0.6], [-1.06, -0.78], [-1.06, 0.98], [-1.4, 0.98], 0.95, 0.5, [-1, 0, 1, 0.2], [-1, 0, 1, 0.2]);
      return { blades: [st, ...vBlades(), mirrorBlade(st, 0, 0.55, 0.85, [1, 0, -1, 0.2], [1, 0, -1, 0.2])], gem: gemAt(0), seams: [[0, 0.42, 1]] };
    },
    // same idea, but the M's stems rise above the V and lean out like a crest
    'VM-crest': () => {
      const st = blade([-1.5, -0.86], [-1.12, -1.1], [-1.04, 0.98], [-1.34, 0.98], 0.95, 0.5, [-1, -0.3, 1, 0.3], [-1, -0.3, 1, 0.3]);
      return { blades: [st, ...vBlades(), mirrorBlade(st, 0, 0.55, 0.85, [1, -0.3, -1, 0.3], [1, -0.3, -1, 0.3])], gem: gemAt(0), seams: [[0, 0.42, 1]] };
    },
    // V and M side by side, sharing the same blade style
    'VM-pair': () => {
      const vb = vBlades(0.8, -0.9);
      const mx = 0.9;
      const st = blade([0.1, -0.78], [0.36, -0.78], [0.36, 0.98], [0.1, 0.98], 0.95, 0.5, [-1, 0, 1, 0.2], [-1, 0, 1, 0.2]);
      const dg = blade([0.42, -0.78], [0.68, -0.78], [mx - G, 0.05], [mx - G, 0.46], 1.0, 0.46, [-0.2, -1, 0.3, 1], [0.4, -1, -0.2, 1]);
      return { blades: [...vb, st, dg, mirrorBlade(dg, mx, 0.62, 0.9, [0.2, -1, -0.3, 1], [-0.4, -1, 0.2, 1]), mirrorBlade(st, mx, 0.55, 0.85, [1, 0, -1, 0.2], [1, 0, -1, 0.2])],
        gem: gemAt(-0.9), seams: [[-0.9, 0.42, 1], [mx, 0.02, 0.48]] };
    },
  };
  V.LOGO_NAMES = Object.keys(LOGOS);
  V.useLogo = name => {
    const L = LOGOS[name]();
    V.LOGO = name;
    V.EMBLEM_FACETS = [...L.blades.flatMap(b => b.facets), ...L.gem.facets];
    V.BLADE_OUTLINES = L.blades.map(b => b.outline);
    V.RIDGES = L.blades.map(b => b.ridge);
    V.GEM_OUTLINE = L.gem.outline;
    V.GEM_C = L.gem.c;
    V.SEAMS = L.seams;
    const ys = V.BLADE_OUTLINES.flat().map(p => p[1]), xs = V.BLADE_OUTLINES.flat().map(p => p[0]);
    V.EMBLEM_CENTER_Y = (Math.min(...ys) + Math.max(...ys)) / 2;
    V.LOGO_HALFW = Math.max(...xs.map(Math.abs));
    if (V.LOCK) V.LOCK.es = 150 * Math.min(1, 1.45 / V.LOGO_HALFW); // wide logos shrink to fit
  };
  V.useLogo('V');

  V.polyPath = (ctx, poly, close = true) => {
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
    if (close) ctx.closePath();
  };
  V.polyLen = poly => {
    let L = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      L += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    return L;
  };
  // point at fraction f along a closed polygon
  V.polyPoint = (poly, f) => {
    const L = V.polyLen(poly);
    let d = ((f % 1) + 1) % 1 * L;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const s = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d <= s) return [p[0] + (q[0] - p[0]) * d / s, p[1] + (q[1] - p[1]) * d / s];
      d -= s;
    }
    return poly[0];
  };
  V.centroid = poly => {
    let x = 0, y = 0;
    for (const p of poly) { x += p[0]; y += p[1]; }
    return [x / poly.length, y / poly.length];
  };
  V.emblemPath = ctx => {
    for (const o of V.BLADE_OUTLINES) V.polyPath(ctx, o);
    V.polyPath(ctx, V.GEM_OUTLINE);
  };

  // Draw the emblem. cx,cy = centre of bounding box in px, size = half-width in px.
  // o: alpha, sweep (x in unit space, null = none), sweepW, heat (0..1 molten), gemGlow,
  //    material ('chrome'|'plate'|'dark'), piece(i, centroid) -> {dx,dy,rot,s,a},
  //    rim (edge highlight strength), seam (centre seam glow), shadow (drop shadow px)
  V.drawEmblem = (ctx, cx, cy, size, o = {}) => {
    const alpha = o.alpha == null ? 1 : o.alpha;
    if (alpha <= 0) return;
    const tint = o.tint || V.accent.hi;
    ctx.save();
    ctx.translate(cx, cy - V.EMBLEM_CENTER_Y * size);
    ctx.scale(size, size);
    ctx.globalAlpha = alpha;
    const facets = V.EMBLEM_FACETS;
    const px = 1 / size;
    const only = o.sweepOnly;

    if (o.shadow && !only) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = o.shadow;
      ctx.shadowOffsetY = o.shadow * 0.35;
      ctx.fillStyle = '#000';
      ctx.beginPath(); V.emblemPath(ctx); ctx.fill();
      ctx.restore();
    }

    if (!only) facets.forEach((f, i) => {
      const tr = o.piece ? o.piece(i, V.centroid(f.poly)) : null;
      if (tr && tr.a === 0) return;
      ctx.save();
      if (tr) {
        const c = V.centroid(f.poly);
        ctx.translate(c[0] + (tr.dx || 0), c[1] + (tr.dy || 0));
        ctx.rotate(tr.rot || 0);
        ctx.scale(tr.s == null ? 1 : tr.s, tr.s == null ? 1 : tr.s);
        ctx.translate(-c[0], -c[1]);
        ctx.globalAlpha = alpha * (tr.a == null ? 1 : tr.a);
      }
      ctx.beginPath(); V.polyPath(ctx, f.poly);
      if (f.kind === 'blade') {
        const d = f.dir;
        if (o.material === 'plate') {
          const pk = 0.32 + 0.5 * f.k;
          const g = ctx.createLinearGradient(d[0], d[1], d[2], d[3]);
          g.addColorStop(0, V.mix('#2a2f36', '#c9d0d8', pk));
          g.addColorStop(1, V.mix('#15181c', '#8d96a1', pk));
          ctx.fillStyle = g;
        } else if (o.material === 'dark') {
          const g = ctx.createLinearGradient(d[0], d[1], d[2], d[3]);
          g.addColorStop(0, V.mix('#07090c', '#2c333c', f.k));
          g.addColorStop(1, '#050608');
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = V.chromeGrad(ctx, d[0], d[1], d[2], d[3], 0.35 + 0.65 * f.k, tint, 0.14);
        }
        ctx.fill();
        if (o.heat > 0) {
          const h = o.heat;
          const hot = h > 0.66 ? V.mix('#ff9a3c', '#fff4d6', (h - 0.66) / 0.34)
            : h > 0.33 ? V.mix('#c8320c', '#ff9a3c', (h - 0.33) / 0.33)
              : V.mix('#3a0d06', '#c8320c', h / 0.33);
          ctx.globalAlpha = (tr && tr.a != null ? tr.a : 1) * alpha * Math.min(1, h * 1.6) * (0.75 + 0.25 * f.k);
          ctx.fillStyle = hot;
          ctx.fill();
        }
      } else {
        const gc = o.gemColor || V.accent;
        const gg = ctx.createLinearGradient(0, -0.8, 0, -0.2);
        const k = 0.25 + 0.75 * f.k;
        gg.addColorStop(0, V.mix('#000000', gc.core, k));
        gg.addColorStop(0.5, V.mix('#000000', gc.mid, k));
        gg.addColorStop(1, V.mix('#000000', gc.deep, k));
        const glow = o.gemGlow == null ? 1 : o.gemGlow;
        ctx.globalAlpha *= V.clamp(0.25 + glow, 0, 1);
        ctx.fillStyle = gg;
        ctx.fill();
      }
      ctx.restore();
    });

    // specular rims on facet edges
    const rim = o.rim == null ? 0.55 : o.rim;
    if (rim > 0 && !o.piece && !only) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 1.6 * px;
      for (const ol of V.BLADE_OUTLINES) {
        const g = ctx.createLinearGradient(-1, -0.8, 1, 1);
        g.addColorStop(0, `rgba(255,255,255,${rim})`);
        g.addColorStop(0.45, `rgba(255,255,255,${rim * 0.15})`);
        g.addColorStop(1, `rgba(255,255,255,${rim * 0.5})`);
        ctx.strokeStyle = g;
        ctx.beginPath(); V.polyPath(ctx, ol); ctx.stroke();
      }
      // facet ridge lines
      ctx.strokeStyle = `rgba(255,255,255,${rim * 0.35})`;
      ctx.lineWidth = 1 * px;
      ctx.beginPath();
      for (const [p, q] of V.RIDGES) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }

    // gem glow halo
    const glow = o.gemGlow == null ? 1 : o.gemGlow;
    if (glow > 0 && !only) {
      const gc = o.gemColor || V.accent;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = 0.55 + 0.25 * glow;
      const [gcx, gcy] = V.GEM_C;
      const hg = ctx.createRadialGradient(gcx, gcy, 0, gcx, gcy, r);
      hg.addColorStop(0, V.rgba(gc.hi, 0.42 * glow));
      hg.addColorStop(0.35, V.rgba(gc.mid, 0.16 * glow));
      hg.addColorStop(1, V.rgba(gc.mid, 0));
      ctx.fillStyle = hg;
      ctx.fillRect(gcx - r, gcy - r, r * 2, r * 2);
      ctx.beginPath(); V.polyPath(ctx, V.GEM_OUTLINE);
      ctx.lineWidth = 1.4 * px;
      ctx.strokeStyle = V.rgba(gc.core, 0.7 * glow);
      ctx.stroke();
      ctx.restore();
    }

    // centre seam light
    if (o.seam > 0 && !only) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [sx, y0, y1] of V.SEAMS) {
        const sg = ctx.createLinearGradient(0, y0, 0, y1);
        sg.addColorStop(0, V.rgba(V.accent.hi, 0));
        sg.addColorStop(0.5, V.rgba(V.accent.hi, 0.9 * o.seam));
        sg.addColorStop(1, V.rgba(V.accent.core, 0.6 * o.seam));
        ctx.fillStyle = sg;
        ctx.fillRect(sx - G * 0.6, y0, G * 1.2, y1 - y0);
      }
      ctx.restore();
    }

    // light sweep, clipped to the emblem
    if (o.sweep != null) {
      ctx.save();
      ctx.beginPath(); V.emblemPath(ctx); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const w = o.sweepW || 0.32, s = o.sweep;
      ctx.transform(1, 0, -0.35, 1, 0, 0);
      const sg = ctx.createLinearGradient(s - w, 0, s + w, 0);
      const sa = o.sweepA == null ? 0.85 : o.sweepA;
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.42, `rgba(220,240,255,${sa * 0.35})`);
      sg.addColorStop(0.5, `rgba(255,255,255,${sa})`);
      sg.addColorStop(0.58, `rgba(220,240,255,${sa * 0.35})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }
    ctx.restore();
  };

  // ---------- wordmark: custom extended letterforms ----------
  // Each letter: width + polygons in a 1-unit-tall box (y down).
  const S = 0.15; // stroke
  const LETTERS = {
    V: { w: 0.96, polys: [[[0, 0], [S * 1.25, 0], [0.48, 0.8], [0.96 - S * 1.25, 0], [0.96, 0], [0.48 + S * 0.62, 1], [0.48 - S * 0.62, 1]]] },
    E: { w: 0.74, polys: [
      [[0.1, 0], [0.74, 0], [0.74, S], [S, S], [S, 1 - S], [0.74, 1 - S], [0.74, 1], [0.1, 1], [0, 0.9], [0, 0.1]],
      [[S + 0.09, 0.5 - S / 2], [0.62, 0.5 - S / 2], [0.62, 0.5 + S / 2], [S + 0.09, 0.5 + S / 2]]] },
    L: { w: 0.68, polys: [[[0, 0], [S, 0], [S, 1 - S], [0.68, 1 - S], [0.68, 1], [0.1, 1], [0, 0.9]]] },
    I: { w: S, polys: [[[0, 0], [S, 0], [S, 1], [0, 1]]] },
    U: { w: 0.84, polys: [[[0, 0], [S, 0], [S, 1 - S], [0.84 - S, 1 - S], [0.84 - S, 0], [0.84, 0], [0.84, 0.86], [0.7, 1], [0.14, 1], [0, 0.86]]] },
    M: { w: 1.02, polys: [[[0, 1], [0, 0.1], [0.1, 0], [S + 0.05, 0], [0.51, 0.56], [1.02 - S - 0.05, 0], [0.92, 0], [1.02, 0.1], [1.02, 1], [1.02 - S, 1], [1.02 - S, 0.3], [0.56, 0.8], [0.46, 0.8], [S, 0.3], [S, 1]]] },
    O: { w: 0.9, polys: [[[0.14, 0], [0.76, 0], [0.9, 0.14], [0.9, 0.86], [0.76, 1], [0.14, 1], [0, 0.86], [0, 0.14]]], holes: [[[S, S], [S, 1 - S], [0.9 - S, 1 - S], [0.9 - S, S]]] },
    S: { w: 0.8, polys: [[[0.12, 0], [0.8, 0], [0.8, S], [S, S], [S, 0.5 - S / 2], [0.68, 0.5 - S / 2], [0.8, 0.62], [0.8, 0.88], [0.68, 1], [0, 1], [0, 1 - S], [0.8 - S, 1 - S], [0.8 - S, 0.5 + S / 2], [0.12, 0.5 + S / 2], [0, 0.38], [0, 0.12]]] },
  };
  V.LETTERS = LETTERS;
  V.wordWidth = (text, tracking = 0.34) => {
    let w = 0;
    [...text].forEach((ch, i) => { if (ch === ' ') { w += 0.5; return; } w += LETTERS[ch].w + (i < text.length - 1 ? tracking : 0); });
    return w;
  };
  // returns per-letter boxes so animations can stagger
  V.wordLayout = (text, cx, cy, h, tracking = 0.34) => {
    const w = V.wordWidth(text, tracking) * h;
    let x = cx - w / 2;
    const out = [];
    for (const ch of text) {
      if (ch === ' ') { x += 0.5 * h; continue; }
      const L = LETTERS[ch];
      out.push({ ch, x, y: cy - h / 2, w: L.w * h, h, L });
      x += (L.w + tracking) * h;
    }
    return out;
  };
  V.letterPath = (ctx, box) => {
    const { L, x, y, h } = box;
    for (const p of L.polys) V.polyPath(ctx, p.map(([a, b]) => [x + a * h, y + b * h]));
    if (L.holes) for (const p of L.holes) V.polyPath(ctx, p.map(([a, b]) => [x + a * h, y + b * h]));
  };
  // o: alpha, letter(i, n) -> {a, dy, dx, s}, sweep (px x), fill ('chrome'|css colour), glow
  V.drawWordmark = (ctx, text, cx, cy, h, o = {}) => {
    const alpha = o.alpha == null ? 1 : o.alpha;
    if (alpha <= 0) return;
    const boxes = V.wordLayout(text, cx, cy, h, o.tracking);
    const n = boxes.length;
    ctx.save();
    ctx.globalAlpha = alpha;
    const fill = o.fill || 'chrome';
    const drawn = [];
    boxes.forEach((b, i) => {
      const tr = o.letter ? o.letter(i, n) : null;
      const a = tr && tr.a != null ? tr.a : 1;
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha * a;
      if (tr) {
        const bx = b.x + b.w / 2, by = b.y + b.h / 2;
        ctx.translate(bx + (tr.dx || 0), by + (tr.dy || 0));
        const s = tr.s == null ? 1 : tr.s;
        ctx.scale(s, s);
        ctx.translate(-bx, -by);
      }
      ctx.beginPath(); V.letterPath(ctx, b);
      if (fill === 'chrome') ctx.fillStyle = V.chromeGrad(ctx, 0, b.y - h * 0.1, 0, b.y + h * 1.1, 1, V.accent.hi, 0.12);
      else ctx.fillStyle = fill;
      if (o.glow) { ctx.shadowColor = V.rgba(V.accent.mid, 0.9); ctx.shadowBlur = o.glow; }
      ctx.fill('evenodd');
      ctx.restore();
      drawn.push(b);
    });
    if (o.sweep != null && drawn.length) {
      ctx.save();
      ctx.beginPath();
      drawn.forEach(b => V.letterPath(ctx, b));
      ctx.clip('evenodd');
      ctx.globalCompositeOperation = 'lighter';
      const sw = (o.sweepW || 1.2) * h;
      const g = ctx.createLinearGradient(o.sweep - sw, 0, o.sweep + sw, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${o.sweepA == null ? 0.9 : o.sweepA})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(o.sweep - sw, cy - h, sw * 2, h * 2);
      ctx.restore();
    }
    ctx.restore();
    return boxes;
  };

  // ---------- backgrounds / texture ----------
  const texCache = {};
  V.noiseTex = (kind = 'grain', size = 512, seed = 7) => {
    const key = kind + size + seed;
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const img = x.createImageData(size, size);
    const r = V.rng(seed);
    if (kind === 'grain') {
      for (let i = 0; i < size * size; i++) {
        const v = r() * 255;
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
      }
    } else { // brushed: horizontal streaks
      const rows = new Float32Array(size);
      for (let y = 0; y < size; y++) rows[y] = r();
      for (let y = 0; y < size; y++) {
        let v = rows[y];
        for (let xx = 0; xx < size; xx++) {
          v = v * 0.985 + r() * 0.015;
          const k = (v * 0.7 + r() * 0.3) * 255;
          const i = (y * size + xx) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = k;
          img.data[i + 3] = 255;
        }
      }
    }
    x.putImageData(img, 0, 0);
    texCache[key] = c;
    return c;
  };
  // dark gunmetal stage with soft top light and vignette
  V.bg = (ctx, o = {}) => {
    const W = V.W, H = V.H;
    ctx.fillStyle = o.base || '#050608';
    ctx.fillRect(0, 0, W, H);
    const lift = o.lift == null ? 1 : o.lift;
    if (lift > 0) {
      const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.45, W * 0.62);
      g.addColorStop(0, V.rgba(o.glowColor || V.accent.stage, 0.95 * lift));
      g.addColorStop(0.45, V.rgba('#0b0f15', 0.8 * lift));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  };
  V.brushedPlate = (ctx, o = {}) => {
    const W = V.W, H = V.H;
    const light = o.light == null ? 1 : o.light;
    ctx.fillStyle = '#0d1013';
    ctx.fillRect(0, 0, W, H);
    const tex = V.noiseTex('brushed', 512, 11);
    ctx.save();
    ctx.globalAlpha = 0.16 * light;
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < H; y += 512) for (let x = 0; x < W; x += 1024) ctx.drawImage(tex, x, y, 1024, 512);
    ctx.restore();
    const g = ctx.createRadialGradient(W * 0.5, H * 0.3, 0, W * 0.5, H * 0.45, W * 0.7);
    g.addColorStop(0, `rgba(120,140,165,${0.28 * light})`);
    g.addColorStop(0.5, `rgba(40,50,62,${0.25 * light})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  V.vignette = (ctx, amt = 0.7) => {
    const W = V.W, H = V.H;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${amt})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  // animated film grain; frame picks a random tile offset so it shimmers
  V.grain = (ctx, t, amt = 0.045) => {
    const tex = V.noiseTex('grain', 512, 3);
    const f = Math.floor(t * 30);
    const r = V.rng(f * 7919 + 1);
    const ox = -Math.floor(r() * 512), oy = -Math.floor(r() * 512);
    ctx.save();
    ctx.globalAlpha = amt;
    ctx.globalCompositeOperation = 'overlay';
    for (let y = oy; y < V.H; y += 512) for (let x = ox; x < V.W; x += 512) ctx.drawImage(tex, x, y);
    ctx.restore();
  };
  // horizontal anamorphic flare
  V.flare = (ctx, x, y, strength, color) => {
    if (strength <= 0) return;
    const c = color || V.accent.hi;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const w = 900 * strength + 200, h = 10 + 26 * strength;
    const g = ctx.createRadialGradient(x, y, 0, x, y, w);
    g.addColorStop(0, V.rgba('#ffffff', 0.9 * strength));
    g.addColorStop(0.08, V.rgba(c, 0.55 * strength));
    g.addColorStop(1, V.rgba(c, 0));
    ctx.translate(x, y); ctx.scale(1, h / w); ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, y - w, w * 2, w * 2);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = 120 * strength + 20;
    const g2 = ctx.createRadialGradient(x, y, 0, x, y, r);
    g2.addColorStop(0, V.rgba('#ffffff', strength));
    g2.addColorStop(0.3, V.rgba(c, 0.5 * strength));
    g2.addColorStop(1, V.rgba(c, 0));
    ctx.fillStyle = g2;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  };
  V.glowDot = (ctx, x, y, r, color, a = 1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, V.rgba('#ffffff', a));
    g.addColorStop(0.25, V.rgba(color, a * 0.8));
    g.addColorStop(1, V.rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // Power On circuit traces: edge -> horizontal run -> 45deg run -> a point on the emblem.
  // Same seed + placement as boot 09 so boot, shutdown and update screens match.
  V.circuitTraces = (ex, ey, es, seed = 2024, count = 26) => {
    const rnd = V.rng(seed);
    const toPx = ([x, y]) => [ex + x * es, ey + (y - V.EMBLEM_CENTER_Y) * es];
    const lefts = V.BLADE_OUTLINES.filter(o => V.centroid(o)[0] < V.GEM_C[0]);
    const rights = V.BLADE_OUTLINES.filter(o => V.centroid(o)[0] >= V.GEM_C[0]);
    const traces = [];
    for (let i = 0; i < count; i++) {
      const left = i % 2 === 0;
      const side = left ? lefts : rights;
      const ol = (i % 3 === 2 ? V.GEM_OUTLINE : side[(i >> 1) % side.length]).map(toPx);
      const [tx, ty] = V.polyPoint(ol, rnd());
      const sy = 120 + rnd() * 840;
      const kneeX = tx + (left ? -1 : 1) * Math.abs(ty - sy);
      const sx = left ? -20 : 1940;
      const pts = [[sx, sy], [kneeX, sy], [tx, ty]];
      if ((left && kneeX < sx) || (!left && kneeX > sx)) pts.splice(1, 1);
      let len = 0;
      for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      traces.push({ pts, len, delay: rnd() * 0.9, speed: 0.9 + rnd() * 0.5 });
    }
    return traces;
  };
  V.traceAt = (tr, d) => {
    for (let k = 1; k < tr.pts.length; k++) {
      const a = tr.pts[k - 1], b = tr.pts[k];
      const s = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= s) return [a[0] + (b[0] - a[0]) * d / s, a[1] + (b[1] - a[1]) * d / s];
      d -= s;
    }
    return tr.pts[tr.pts.length - 1];
  };
  V.drawTraces = (ctx, traces, dim = 1) => {
    ctx.save();
    ctx.lineJoin = 'round';
    for (const tr of traces) {
      ctx.beginPath(); V.polyPath(ctx, tr.pts, false);
      ctx.strokeStyle = `rgba(0,0,0,${0.7 * dim})`; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = `rgba(${V.accent.trace},${0.22 * dim})`; ctx.lineWidth = 1.5; ctx.stroke();
      if (tr.pts.length > 2) {
        const k = tr.pts[1];
        ctx.fillStyle = `rgba(${V.accent.trace},${0.3 * dim})`;
        ctx.beginPath(); ctx.arc(k[0], k[1], 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  };
  // an energy pulse whose head is at distance d along a trace (tail trails behind it)
  V.drawPulse = (ctx, tr, d, tail = 260, a = 1, reverse = false) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let s = 0; s < 14; s++) {
      const off0 = tail * s / 14, off1 = tail * (s + 1) / 14;
      const d0 = V.clamp(reverse ? d + off0 : d - off0, 0, tr.len), d1 = V.clamp(reverse ? d + off1 : d - off1, 0, tr.len);
      const [x0, y0] = V.traceAt(tr, d0), [x1, y1] = V.traceAt(tr, d1);
      ctx.strokeStyle = V.rgba(V.accent.hi, 0.9 * a * (1 - s / 14));
      ctx.lineWidth = 3 * (1 - s / 14) + 0.5;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    const [hx, hy] = V.traceAt(tr, d);
    V.glowDot(ctx, hx, hy, 22, V.accent.mid, 0.9 * a);
    ctx.restore();
  };
  // small UI caption text (real OS will ship its own font; this is for the mockups)
  V.caption = (ctx, text, x, y, o = {}) => {
    ctx.save();
    ctx.font = `${o.weight || 600} ${o.size || 18}px "Helvetica Neue", Arial, sans-serif`;
    ctx.letterSpacing = (o.spacing == null ? 0.28 : o.spacing) * (o.size || 18) + 'px';
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.fillStyle = o.color || V.accent.text;
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  // standard final lock-up positions
  V.LOCK = { ex: 960, ey: 470, es: 150, wy: 760, wh: 54 };
  // Picked 2026-12-17: VM side by side is THE Vellium logo
  V.useLogo('VM-pair');
  // gem centre in px for a given emblem placement
  V.gemPos = (cx, cy, size) => [cx + V.GEM_C[0] * size, cy + (V.GEM_C[1] - V.EMBLEM_CENTER_Y) * size];

  root.V = V;
})(typeof window !== 'undefined' ? window : globalThis);
