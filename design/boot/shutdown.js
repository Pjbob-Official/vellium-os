// Shutdown: Power On in reverse. The name un-types, power drains out of the V top-down,
// pulses flow back out to the screen edges, the gem goes out last.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const traces = V.circuitTraces(L.ex, L.ey, L.es);
  const outline = V.BLADE_OUTLINES.concat([V.GEM_OUTLINE]);
  const toPx = ([x, y]) => [L.ex + x * L.es, L.ey + (y - V.EMBLEM_CENTER_Y) * L.es];
  const opts = outline.map(o => o.map(toPx));
  const emblemClip = ctx => { ctx.save(); ctx.translate(L.ex, L.ey - V.EMBLEM_CENTER_Y * L.es); ctx.scale(L.es, L.es); V.emblemPath(ctx); ctx.restore(); };

  return {
    duration: 4.2,
    render(ctx, t) {
      const lightsOut = 1 - ease.inOutCubic(seg(t, 2.4, 3.3));
      V.bg(ctx, { lift: 0.35 + 0.65 * lightsOut });
      V.drawTraces(ctx, traces, 0.3 + 0.7 * seg(t, 1.0, 1.6) * lightsOut);

      // status caption
      const cap = ease.outCubic(seg(t, 0.1, 0.5)) * (1 - seg(t, 2.2, 2.7));
      V.caption(ctx, 'SHUTTING DOWN', L.ex, 880, { alpha: cap * (0.75 + 0.25 * Math.sin(t * 5)), size: 16 });

      // power drains from the top down; the outline glows where the power has left
      const drain = ease.inOutCubic(seg(t, 0.9, 2.0));
      const top = L.ey - 0.95 * L.es + drain * 1.95 * L.es;
      const gemOut = ease.inCubic(seg(t, 2.6, 3.4));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, top, 1920, 1080); ctx.clip();
      V.drawEmblem(ctx, L.ex, L.ey, L.es, { gemGlow: 0, seam: 0.8 * (1 - drain), rim: 0.55 });
      ctx.restore();
      if (drain > 0) {
        const og = (1 - seg(t, 2.0, 2.8)) * lightsOut;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, 1920, top); ctx.clip();
        ctx.shadowColor = V.accent.mid; ctx.shadowBlur = 18 * og;
        ctx.strokeStyle = V.rgba(V.accent.hi, 0.55 * og); ctx.lineWidth = 2;
        for (const p of V.BLADE_OUTLINES.map(o => o.map(toPx))) { ctx.beginPath(); V.polyPath(ctx, p); ctx.stroke(); }
        ctx.restore();
        if (drain < 1) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath(); emblemClip(ctx); ctx.clip();
          const g = ctx.createLinearGradient(0, top - 10, 0, top + 10);
          g.addColorStop(0, V.rgba(V.accent.hi, 0)); g.addColorStop(0.5, V.rgba('#ffffff', 0.9)); g.addColorStop(1, V.rgba(V.accent.hi, 0));
          ctx.fillStyle = g; ctx.fillRect(0, top - 10, 1920, 20);
          ctx.restore();
        }
      }
      // the gem keeps glowing until last, then shrinks to a point
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      if (gemOut < 1) {
        ctx.save();
        ctx.translate(gx, gy); ctx.scale(1 - gemOut, 1 - gemOut); ctx.translate(-gx, -gy);
        V.drawEmblem(ctx, L.ex, L.ey, L.es, { piece: i => ({ a: i >= V.EMBLEM_FACETS.length - 4 ? 1 : 0 }), gemGlow: 1 - 0.3 * gemOut, rim: 0 });
        ctx.restore();
      }
      const pinch = seg(t, 3.25, 3.5) * (1 - seg(t, 3.5, 3.9));
      if (pinch > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        V.glowDot(ctx, gx, gy, 60, V.accent.mid, pinch);
        ctx.fillStyle = V.rgba(V.accent.hi, 0.7 * pinch);
        ctx.fillRect(gx - 220 * (1 - pinch * 0.6), gy - 1, 440 * (1 - pinch * 0.6), 2);
        ctx.restore();
      }

      // pulses run back out along the traces
      for (const tr of traces) {
        const p = ease.inCubic(seg(t, 1.2 + tr.delay * 0.6, 1.2 + tr.delay * 0.6 + 1.1 / tr.speed));
        if (p <= 0 || p >= 1) continue;
        V.drawPulse(ctx, tr, (1 - p) * tr.len, 260, lightsOut, true);
      }

      // wordmark un-types right to left with the cursor
      const n = 7, tp = seg(t, 0.4, 1.2);
      const shown = n - Math.floor(tp * n + 0.0001);
      const boxes = V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, { letter: i => ({ a: i < shown ? 1 : 0 }) });
      if (t < 1.6 && Math.floor(t * 4) % 2 === 0) {
        const all = V.wordLayout('VELLIUM', L.ex, L.wy, L.wh);
        const b = all[Math.max(0, Math.min(shown, n) - 1)];
        const cx = shown <= 0 ? all[0].x : b.x + b.w + 18;
        ctx.fillStyle = V.rgba(V.accent.hi, 0.9);
        ctx.fillRect(cx, L.wy - L.wh / 2, 6, L.wh);
      }
      // final fade to true black
      const black = seg(t, 3.5, 4.0);
      if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, 1920, 1080); }
      V.vignette(ctx, 0.75);
      V.grain(ctx, t, 0.045 * (1 - black));
    },
  };
})();
