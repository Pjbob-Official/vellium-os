// 07 Coalesce: a vortex of silver dust spirals inward and condenses into the logo.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const N = 7000;
  let parts = null;
  // sample target points from a rasterised lock-up, once
  function build() {
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.save(); x.translate(L.ex, L.ey - V.EMBLEM_CENTER_Y * L.es); x.scale(L.es, L.es);
    x.beginPath(); V.emblemPath(x); x.fill(); x.restore();
    V.drawWordmark(x, 'VELLIUM', L.ex, L.wy, L.wh, { fill: '#fff' });
    const d = x.getImageData(0, 0, 1920, 1080).data;
    const pts = [];
    for (let y = 0; y < 1080; y += 2) for (let xx = 0; xx < 1920; xx += 2) if (d[(y * 1920 + xx) * 4] > 128) pts.push([xx, y]);
    const r = V.rng(123);
    parts = [];
    for (let i = 0; i < N; i++) {
      const tgt = pts[Math.floor(r() * pts.length)];
      parts.push({
        tx: tgt[0], ty: tgt[1],
        a0: r() * Math.PI * 2, r0: 250 + Math.pow(r(), 0.6) * 900, w: 0.5 + r() * 0.9,
        delay: (tgt[1] > 680 ? 0.5 : 0) + r() * 0.7, size: 0.7 + r() * 1.6, tw: r() * 10,
        word: tgt[1] > 680,
      });
    }
  }
  function pos(p, t) {
    const arrive = ease.inOutCubic(seg(t, 0.6 + p.delay, 2.9 + p.delay));
    const spin = p.a0 + t * p.w * 1.6 + arrive * 2.2;
    const r = p.r0 * (1 - 0.35 * seg(t, 0, 1.5));
    const vx = L.ex + Math.cos(spin) * r, vy = 540 + Math.sin(spin) * r * 0.45;
    return [V.lerp(vx, p.tx, arrive), V.lerp(vy, p.ty, arrive), arrive];
  }

  return {
    duration: 6.0,
    render(ctx, t) {
      if (!parts) build();
      V.bg(ctx, { lift: 0.5 + 0.5 * seg(t, 2.5, 4) });
      const solid = ease.inOutCubic(seg(t, 3.5, 4.4));
      const wsolid = ease.inOutCubic(seg(t, 4.0, 4.8));
      if (solid > 0) V.drawEmblem(ctx, L.ex, L.ey, L.es, {
        alpha: solid, gemGlow: ease.outExpo(seg(t, 4.1, 4.6)),
        sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 4.3, 5.2))), sweepA: 0.7,
      });
      if (wsolid > 0) V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, { alpha: wsolid });

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fade = 1 - seg(t, 3.9, 5.0);
      if (fade > 0) for (const p of parts) {
        const [x, y, arr] = pos(p, t);
        const [px, py] = pos(p, t - 1 / 30);
        const tw = 0.55 + 0.45 * Math.sin(t * 6 + p.tw);
        const a = fade * tw * (p.word ? 0.8 : 0.9) * Math.min(1, t * 2);
        const hot = arr > 0.97 ? 1 : 0.6;
        ctx.strokeStyle = `rgba(${Math.round(200 * hot + 40)},${Math.round(225 * hot + 25)},255,${a})`;
        ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x + 0.01, y); ctx.stroke();
      }
      ctx.restore();
      // core glow while condensing
      const core = seg(t, 1.5, 3.2) * (1 - seg(t, 3.6, 4.4));
      if (core > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; V.glowDot(ctx, L.ex, L.ey, 420, V.accent.mid, 0.25 * core); ctx.restore(); }
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 4.1, 4.35)) * (1 - 0.85 * seg(t, 4.35, 5.2)));
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
