// 05 Shards: chrome fragments fly in from the dark and lock together with a hit.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const rnd = V.rng(77);
  const pieces = V.EMBLEM_FACETS.map((f, i) => {
    const a = rnd() * Math.PI * 2;
    return { dx: Math.cos(a) * (2.2 + rnd() * 1.6), dy: Math.sin(a) * (1.4 + rnd() * 1.2), rot: (rnd() - 0.5) * 5, delay: i * 0.09 + rnd() * 0.15 };
  });
  // loose debris triangles that overshoot past the centre and fade
  const debris = Array.from({ length: 70 }, () => {
    const a = rnd() * Math.PI * 2;
    return { a, d0: 900 + rnd() * 500, size: 4 + rnd() * 16, spin: (rnd() - 0.5) * 8, delay: rnd() * 0.9, k: 0.4 + rnd() * 0.6 };
  });
  const LOCK_T = 2.15;

  return {
    duration: 5.6,
    render(ctx, t) {
      // camera shake after the lock
      const hit = seg(t, LOCK_T, LOCK_T + 0.6);
      const shake = hit > 0 && hit < 1 ? (1 - hit) * 9 : 0;
      ctx.save();
      ctx.translate(Math.sin(t * 91) * shake, Math.cos(t * 77) * shake);
      V.bg(ctx, { lift: 0.55 + 0.45 * seg(t, LOCK_T, LOCK_T + 0.4) });

      // debris
      ctx.save();
      for (const d of debris) {
        const p = seg(t, 0.2 + d.delay, LOCK_T + 0.15);
        if (p <= 0 || p >= 1) continue;
        const e = ease.inCubic(p);
        const r = d.d0 * (1 - e) + 30;
        const x = L.ex + Math.cos(d.a) * r, y = L.ey + Math.sin(d.a) * r * 0.65;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(d.spin * t);
        ctx.fillStyle = V.chromeGrad(ctx, -d.size, -d.size, d.size, d.size, d.k, V.accent.hi);
        ctx.globalAlpha = Math.min(1, p * 4) * (1 - seg(p, 0.85, 1));
        ctx.beginPath(); ctx.moveTo(0, -d.size); ctx.lineTo(d.size * 0.8, d.size * 0.6); ctx.lineTo(-d.size * 0.6, d.size * 0.4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // main pieces
      const locked = t >= LOCK_T;
      V.drawEmblem(ctx, L.ex, L.ey, L.es, {
        gemGlow: locked ? 0.6 + 0.4 * ease.outExpo(seg(t, LOCK_T, LOCK_T + 0.5)) : 0.25,
        seam: locked ? 0.7 : 0,
        piece: locked ? null : (i) => {
          const pc = pieces[i];
          const p = ease.outQuint(seg(t, 0.15 + pc.delay, LOCK_T));
          const q = 1 - p;
          return { dx: pc.dx * q, dy: pc.dy * q, rot: pc.rot * q, s: 1 + q * 0.8, a: Math.min(1, seg(t, pc.delay, pc.delay + 0.5)) };
        },
        sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, LOCK_T + 0.6, LOCK_T + 1.5))), sweepA: 0.75,
      });

      // impact: flash, shockwave rings, sparks
      if (t >= LOCK_T) {
        const f = seg(t, LOCK_T, LOCK_T + 0.35);
        ctx.fillStyle = `rgba(230,245,255,${0.45 * (1 - f)})`;
        ctx.fillRect(-20, -20, 1960, 1120);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let r = 0; r < 2; r++) {
          const s = seg(t, LOCK_T + r * 0.12, LOCK_T + 1.1 + r * 0.12);
          if (s <= 0 || s >= 1) continue;
          const R = 120 + 1100 * ease.outCubic(s);
          ctx.strokeStyle = V.rgba(V.accent.hi, 0.55 * (1 - s));
          ctx.lineWidth = 10 * (1 - s) + 1;
          ctx.beginPath(); ctx.ellipse(L.ex, L.ey, R, R * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, LOCK_T, LOCK_T + 0.15)) * (1 - 0.85 * seg(t, LOCK_T + 0.15, LOCK_T + 1.2)));

      // wordmark slices in from both sides
      V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        letter: (i, n) => {
          const side = i < (n - 1) / 2 ? -1 : i > (n - 1) / 2 ? 1 : 0;
          const p = ease.outQuint(seg(t, LOCK_T + 0.7 + Math.abs(i - 3) * 0.05, LOCK_T + 1.5 + Math.abs(i - 3) * 0.05));
          return { a: p, dx: side * (1 - p) * 140 };
        },
      });
      ctx.restore();
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
