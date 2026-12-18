// 02 Liquid Chrome: mercury droplets drift together, merge, and settle into the emblem.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const SW = 960, SH = 540; // goo is simulated at half res
  const mk = () => { const c = document.createElement('canvas'); c.width = SW; c.height = SH; return c; };
  const src = mk(), blur = mk(), mask = mk(), shade = mk(), tmp = mk();
  const rnd = V.rng(9);
  const drops = [];
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2, d = 380 + rnd() * 520;
    drops.push({ a, d, r: 34 + rnd() * 60, spin: (rnd() - 0.5) * 1.6, wob: rnd() * 6 });
  }

  function gooMask(t, morph) {
    const x = src.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#000'; x.fillRect(0, 0, SW, SH);
    x.fillStyle = '#fff';
    const pull = ease.inOutCubic(seg(t, 0.2, 2.6));
    for (const d of drops) {
      const dist = d.d * (1 - pull) + 20 * (1 - morph);
      const ang = d.a + d.spin * t;
      const px = L.ex + Math.cos(ang) * dist + Math.sin(t * 2 + d.wob) * 14;
      const py = L.ey + Math.sin(ang) * dist * 0.62 + Math.cos(t * 1.7 + d.wob) * 10;
      const r = d.r * (1 - 0.85 * morph) * (0.85 + 0.15 * Math.sin(t * 3 + d.wob));
      x.beginPath(); x.arc(px / 2, py / 2, Math.max(0.1, r / 2), 0, Math.PI * 2); x.fill();
    }
    // central pool grows, then becomes the emblem
    const pool = ease.outCubic(seg(t, 1.6, 2.8)) * (1 - morph);
    if (pool > 0) { x.beginPath(); x.ellipse(L.ex / 2, L.ey / 2, 70 * pool, 60 * pool, 0, 0, Math.PI * 2); x.fill(); }
    if (morph > 0.002) {
      x.save();
      x.translate(L.ex / 2, (L.ey - V.EMBLEM_CENTER_Y * L.es) / 2);
      x.scale(L.es / 2 * morph, L.es / 2 * (0.6 + 0.4 * morph));
      x.beginPath(); V.emblemPath(x); x.fill();
      x.lineJoin = 'round'; x.strokeStyle = '#fff';
      x.lineWidth = (0.05 + 0.2 * (1 - morph)) / morph;
      x.stroke();
      x.restore();
    }
    const b = blur.getContext('2d');
    b.filter = 'blur(9px)';
    b.clearRect(0, 0, SW, SH); b.drawImage(src, 0, 0); b.filter = 'none';
    const m = mask.getContext('2d');
    const img = b.getImageData(0, 0, SW, SH);
    const dd = img.data;
    for (let i = 0; i < dd.length; i += 4) {
      const v = dd[i];
      const a = V.clamp((v - 110) / 22) * 255; // soft threshold
      dd[i] = dd[i + 1] = dd[i + 2] = 255; dd[i + 3] = a;
    }
    m.putImageData(img, 0, 0);
    return mask;
  }

  return {
    duration: 6.0,
    render(ctx, t) {
      V.bg(ctx, { lift: 0.8 });
      const morph = Math.max(0.001, ease.inOutCubic(seg(t, 2.3, 3.5)));
      const crisp = ease.outCubic(seg(t, 3.5, 4.1));
      if (crisp < 1) {
        const m = gooMask(t, morph);
        // chrome fill: a moving environment reflection
        const s = shade.getContext('2d');
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, SW, SH);
        const off = Math.sin(t * 1.3) * 60;
        s.fillStyle = V.chromeGrad(s, 0, 120 + off, SW * 0.08, 420 + off, 1, V.accent.hi, 0.15);
        s.fillRect(0, 0, SW, SH);
        s.globalCompositeOperation = 'destination-in';
        s.drawImage(m, 0, 0);
        // rim light: mask minus a shifted copy
        const tx = tmp.getContext('2d');
        tx.globalCompositeOperation = 'source-over';
        tx.clearRect(0, 0, SW, SH); tx.drawImage(m, 0, 0);
        tx.globalCompositeOperation = 'destination-out'; tx.drawImage(m, 3, 4);
        s.globalCompositeOperation = 'lighter';
        s.globalAlpha = 0.9; s.drawImage(tmp, 0, 0);
        tx.globalCompositeOperation = 'source-over';
        tx.clearRect(0, 0, SW, SH); tx.drawImage(m, 0, 0);
        tx.globalCompositeOperation = 'destination-out'; tx.drawImage(m, -4, -5);
        tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#000'; tx.fillRect(0, 0, SW, SH);
        s.globalCompositeOperation = 'source-atop'; s.globalAlpha = 0.6; s.drawImage(tmp, 0, 0);
        s.globalAlpha = 1;
        ctx.save();
        ctx.globalAlpha = 1 - crisp;
        ctx.imageSmoothingQuality = 'high';
        ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14;
        ctx.drawImage(shade, 0, 0, 1920, 1080);
        ctx.restore();
      }
      if (crisp > 0) V.drawEmblem(ctx, L.ex, L.ey, L.es, {
        alpha: crisp, gemGlow: ease.outExpo(seg(t, 3.9, 4.4)),
        sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 4.0, 4.9))), sweepA: 0.6,
      });
      // ripple ring when it settles
      const rp = seg(t, 3.5, 4.4);
      if (rp > 0 && rp < 1) {
        ctx.save();
        ctx.strokeStyle = V.rgba(V.accent.hi, 0.35 * (1 - rp));
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(L.ex, L.ey + 10, 180 + 520 * ease.outCubic(rp), (180 + 520 * ease.outCubic(rp)) * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 3.9, 4.2)) * (1 - 0.85 * seg(t, 4.2, 5.0)));
      V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        letter: (i, n) => {
          const c = Math.abs(i - (n - 1) / 2);
          const p = ease.outQuint(seg(t, 4.3 + c * 0.08, 5.1 + c * 0.08));
          return { a: p, dy: (1 - p) * -18 };
        },
      });
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
