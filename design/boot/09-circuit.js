// 09 Power On: icy pulses race along engraved traces from the screen edges into
// the emblem; it powers up from the bottom, the wordmark types on.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const outline = V.BLADE_OUTLINES.concat([V.GEM_OUTLINE]);
  const toPx = ([x, y]) => [L.ex + x * L.es, L.ey + (y - V.EMBLEM_CENTER_Y) * L.es];
  const traces = V.circuitTraces(L.ex, L.ey, L.es);

  return {
    duration: 6.0,
    render(ctx, t) {
      V.bg(ctx, { lift: 0.35 + 0.65 * seg(t, 2.6, 3.6) });
      const dim = 1 - 0.7 * seg(t, 3.4, 4.4);
      // engraved traces + via pads
      V.drawTraces(ctx, traces, dim);

      // pulses
      let arrived = 0;
      for (const tr of traces) {
        const p = ease.inCubic(seg(t, 0.3 + tr.delay, 0.3 + tr.delay + 1.6 / tr.speed));
        if (p >= 1) { arrived++; continue; }
        if (p > 0) V.drawPulse(ctx, tr, p * tr.len);
      }

      // emblem: outline charges as pulses land, then fills bottom-up
      const charge = arrived / traces.length;
      const pts = outline.map(o => o.map(toPx));
      ctx.save();
      ctx.shadowColor = V.accent.mid; ctx.shadowBlur = 24 * charge;
      ctx.strokeStyle = V.rgba(V.accent.hi, 0.25 + 0.7 * charge * (1 - seg(t, 3.6, 4.6)));
      ctx.lineWidth = 2;
      for (const p of pts) { ctx.beginPath(); V.polyPath(ctx, p); ctx.stroke(); }
      ctx.restore();
      const fill = ease.inOutCubic(seg(t, 2.6, 3.5));
      if (fill > 0) {
        const top = L.ey + 0.9 * L.es - fill * 1.9 * L.es;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, top, 1920, 1080); ctx.clip();
        V.drawEmblem(ctx, L.ex, L.ey, L.es, { gemGlow: ease.outExpo(seg(t, 3.4, 3.8)), seam: 0.8 });
        ctx.restore();
        if (fill < 1) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createLinearGradient(0, top - 10, 0, top + 10);
          g.addColorStop(0, V.rgba(V.accent.hi, 0)); g.addColorStop(0.5, V.rgba('#ffffff', 0.9)); g.addColorStop(1, V.rgba(V.accent.hi, 0));
          ctx.beginPath(); ctx.save(); ctx.translate(L.ex, L.ey - V.EMBLEM_CENTER_Y * L.es); ctx.scale(L.es, L.es); V.emblemPath(ctx); ctx.restore(); ctx.clip();
          ctx.fillStyle = g; ctx.fillRect(0, top - 10, 1920, 20);
          ctx.restore();
        }
      }
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 3.4, 3.6)) * (1 - 0.85 * seg(t, 3.6, 4.5)));

      // wordmark types on with a cursor block
      const n = 7, tp = seg(t, 3.8, 4.8);
      const shown = Math.floor(tp * n + 0.0001);
      const boxes = V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        letter: i => ({ a: i < shown ? 1 : 0 }), glow: 0,
      });
      if (tp > 0 && Math.floor(t * 4) % 2 === 0 && t < 5.3) {
        const b = boxes[Math.min(shown, n - 1)];
        const cx = shown >= n ? b.x + b.w + 18 : b.x;
        ctx.fillStyle = V.rgba(V.accent.hi, 0.9);
        ctx.fillRect(cx, L.wy - L.wh / 2, 6, L.wh);
      }
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
