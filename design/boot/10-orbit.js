// 10 Orbit: three chrome rings spin on tilted orbits, tighten, and collapse into
// a point of light that bursts out as the emblem.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const COLLAPSE = 2.5;
  const rings = [
    { tilt: 0.28, rot: -0.35, speed: 1.4, r: 420, w: 7 },
    { tilt: 0.42, rot: 0.55, speed: -1.1, r: 360, w: 5 },
    { tilt: 0.18, rot: 1.35, speed: 1.8, r: 300, w: 4 },
  ];
  const [gx0, gy0] = V.gemPos(L.ex, L.ey, L.es);

  // a ring is drawn as many short arcs so the near half can sit in front
  function ring(ctx, rg, t, shrink, half) {
    const R = rg.r * shrink;
    if (R < 2) return;
    const ph = rg.speed * t * (1 + 1.5 * seg(t, 1.2, COLLAPSE));
    ctx.save();
    ctx.translate(gx0, gy0 + 120 * shrink);
    ctx.rotate(rg.rot);
    const steps = 90;
    for (let i = 0; i < steps; i++) {
      const a0 = i / steps * Math.PI * 2, a1 = (i + 1.2) / steps * Math.PI * 2;
      const front = Math.sin(a0) > 0;
      if ((half === 'front') !== front) continue;
      const light = 0.5 + 0.5 * Math.cos(a0 + ph);
      ctx.strokeStyle = `rgba(${Math.round(110 + 145 * light)},${Math.round(125 + 130 * light)},${Math.round(145 + 110 * light)},${front ? 1 : 0.55})`;
      ctx.lineWidth = rg.w * (front ? 1 : 0.7);
      ctx.beginPath(); ctx.ellipse(0, 0, R, R * rg.tilt, 0, a0, a1); ctx.stroke();
    }
    // glint riding the ring
    const ga = ph % (Math.PI * 2);
    const gp = [Math.cos(ga) * R, Math.sin(ga) * R * rg.tilt];
    if ((Math.sin(ga) > 0) === (half === 'front')) {
      ctx.globalCompositeOperation = 'lighter';
      V.glowDot(ctx, gp[0], gp[1], 26, V.accent.hi, 0.8);
    }
    ctx.restore();
  }

  return {
    duration: 5.6,
    render(ctx, t) {
      const shrink = 1 - ease.inExpo(seg(t, 1.0, COLLAPSE));
      const intro = ease.outCubic(seg(t, 0, 0.9));
      V.bg(ctx, { lift: 0.45 + 0.55 * seg(t, COLLAPSE, COLLAPSE + 0.5) });
      ctx.save(); ctx.globalAlpha = intro;
      for (const rg of rings) ring(ctx, rg, t, shrink * V.lerp(1.4, 1, intro), 'back');
      ctx.restore();

      // charging point
      const charge = seg(t, 0.6, COLLAPSE);
      if (t < COLLAPSE + 0.1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; V.glowDot(ctx, gx0, gy0, 40 + 120 * charge, V.accent.mid, 0.4 + 0.6 * charge); ctx.restore(); }

      if (t >= COLLAPSE) {
        const b = seg(t, COLLAPSE, COLLAPSE + 0.7);
        const s = ease.outBack(b, 1.4);
        V.drawEmblem(ctx, L.ex, L.ey, L.es * Math.max(0.01, s), {
          alpha: Math.min(1, b * 3), gemGlow: 1, seam: 0.7,
          sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, COLLAPSE + 0.8, COLLAPSE + 1.7))), sweepA: 0.7,
        });
        const f = seg(t, COLLAPSE, COLLAPSE + 0.3);
        ctx.fillStyle = `rgba(235,247,255,${0.5 * (1 - f)})`; ctx.fillRect(0, 0, 1920, 1080);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const sw = seg(t, COLLAPSE, COLLAPSE + 1.2);
        if (sw < 1) {
          const R = 60 + 1300 * ease.outCubic(sw);
          ctx.strokeStyle = V.rgba(V.accent.hi, 0.6 * (1 - sw)); ctx.lineWidth = 14 * (1 - sw) + 1;
          ctx.beginPath(); ctx.ellipse(gx0, gy0, R, R * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.save(); ctx.globalAlpha = intro;
      for (const rg of rings) ring(ctx, rg, t, shrink * V.lerp(1.4, 1, intro), 'front');
      ctx.restore();

      V.flare(ctx, gx0, gy0, ease.outExpo(seg(t, COLLAPSE - 0.1, COLLAPSE + 0.1)) * (1 - 0.85 * seg(t, COLLAPSE + 0.1, COLLAPSE + 1.2)));
      V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        letter: (i, n) => {
          const c = Math.abs(i - (n - 1) / 2);
          const p = ease.outQuint(seg(t, COLLAPSE + 0.8 + c * 0.07, COLLAPSE + 1.6 + c * 0.07));
          return { a: p, s: V.lerp(0.6, 1, p) };
        },
      });
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
