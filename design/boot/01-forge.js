// 01 Forge: a molten line traces the emblem, it floods white-hot, cools to chrome.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const rnd = V.rng(42);
  // sparks spawned along the trace, precomputed so every frame agrees
  const sparks = [];
  for (let i = 0; i < 420; i++) {
    const outline = i % 3; // 0,1 blades, 2 gem
    const born = 0.25 + rnd() * 1.95;
    sparks.push({ outline, born, f: 0, vx: (rnd() - 0.5) * 520, vy: -120 - rnd() * 520, life: 0.5 + rnd() * 0.9, r: 1 + rnd() * 2.2 });
  }
  const outlines = [...V.BLADE_OUTLINES, V.GEM_OUTLINE];
  const traceStart = [0.25, 0.25, 1.1], traceEnd = [2.0, 2.0, 2.2];
  const toPx = ([x, y]) => [L.ex + x * L.es, L.ey + (y - V.EMBLEM_CENTER_Y) * L.es];
  sparks.forEach(s => { s.f = V.clamp((s.born - traceStart[s.outline]) / (traceEnd[s.outline] - traceStart[s.outline])); });

  return {
    duration: 6.2,
    render(ctx, t) {
      const heat = 1 - ease.inOutSine(seg(t, 2.6, 4.3));
      const fill = ease.outCubic(seg(t, 1.9, 2.5));
      V.bg(ctx, { lift: 0.5 + 0.5 * fill, glowColor: V.mix('#1a2230', '#3a1406', heat * fill) });

      // ember glow on the floor of the frame while hot
      if (fill > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(L.ex, L.ey, 0, L.ex, L.ey, 520);
        g.addColorStop(0, `rgba(255,120,40,${0.28 * heat * fill})`);
        g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 1920, 1080);
        ctx.restore();
      }

      // the cooled body
      if (fill > 0) V.drawEmblem(ctx, L.ex, L.ey, L.es, {
        alpha: fill, heat, gemGlow: ease.outExpo(seg(t, 4.0, 4.5)), seam: 0.6 * seg(t, 4.2, 4.8),
        sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 4.4, 5.3))), sweepA: 0.7 * (1 - heat),
      });

      // molten trace lines
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      outlines.forEach((ol, k) => {
        const p = ease.inOutSine(seg(t, traceStart[k], traceEnd[k]));
        if (p <= 0) return;
        const pts = ol.map(toPx);
        const len = V.polyLen(pts);
        const fade = 1 - seg(t, 2.3, 3.2);
        if (fade <= 0) return;
        ctx.setLineDash([len * p, len]);
        ctx.shadowColor = 'rgba(255,140,40,1)';
        ctx.shadowBlur = 28;
        ctx.strokeStyle = `rgba(255,170,70,${0.9 * fade})`;
        ctx.lineWidth = 7;
        ctx.beginPath(); V.polyPath(ctx, pts); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(255,248,225,${fade})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // trace head
        if (p < 1) {
          const [hx, hy] = V.polyPoint(pts, p);
          ctx.globalCompositeOperation = 'lighter';
          V.glowDot(ctx, hx, hy, 46, '#ff9a3c', 1);
          V.glowDot(ctx, hx, hy, 12, '#fff4d6', 1);
          ctx.globalCompositeOperation = 'source-over';
        }
      });
      ctx.restore();

      // sparks with gravity + streaks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sparks) {
        const age = t - s.born;
        if (age < 0 || age > s.life) continue;
        const ol = outlines[s.outline].map(toPx);
        const [x0, y0] = V.polyPoint(ol, ease.inOutSine(s.f));
        const x = x0 + s.vx * age, y = y0 + s.vy * age + 0.5 * 1400 * age * age;
        const vx = s.vx, vy = s.vy + 1400 * age;
        const k = 1 - age / s.life;
        ctx.strokeStyle = `rgba(255,${Math.round(150 + 100 * k)},${Math.round(60 + 140 * k)},${k})`;
        ctx.lineWidth = s.r;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vx * 0.022, y - vy * 0.022); ctx.stroke();
      }
      ctx.restore();

      // heat shimmer flash on fill
      const flash = seg(t, 1.9, 2.05) * (1 - seg(t, 2.05, 2.7));
      if (flash > 0) { ctx.fillStyle = `rgba(255,220,180,${0.22 * flash})`; ctx.fillRect(0, 0, 1920, 1080); }

      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 4.0, 4.3)) * (1 - 0.85 * seg(t, 4.3, 5.2)));

      V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        alpha: ease.outCubic(seg(t, 4.5, 5.3)),
        letter: (i) => { const p = ease.outQuint(seg(t, 4.5 + i * 0.05, 5.2 + i * 0.05)); return { a: p, s: V.lerp(1.12, 1, p) }; },
      });
      V.vignette(ctx, 0.7);
      V.grain(ctx, t);
    },
  };
})();
