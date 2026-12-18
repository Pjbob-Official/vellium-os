// 03 Light Sweep: emblem rises from darkness, a specular band turns it to chrome,
// the gem ignites with a flare, wordmark settles in.
window.ANIM = {
  duration: 5.2,
  render(ctx, t) {
    const { ease, seg, LOCK: L } = V;
    V.bg(ctx, { lift: 0.6 + 0.4 * ease.outCubic(seg(t, 1.2, 2.6)) });

    // rim-lit silhouette fades up, then chrome takes over behind the sweep
    const sil = ease.outCubic(seg(t, 0.15, 1.3));
    const sweepT = seg(t, 1.0, 2.25);
    const sweepX = V.lerp(-1.9, 1.9, ease.inOutCubic(sweepT));
    const chrome = ease.outCubic(seg(t, 1.25, 2.4));
    const gem = ease.outExpo(seg(t, 2.05, 2.6));
    const scale = V.lerp(0.94, 1, ease.outQuint(seg(t, 0, 2.6)));
    const es = L.es * scale;

    V.drawEmblem(ctx, L.ex, L.ey, es, { material: 'dark', alpha: sil, rim: 0.8 * sil, gemGlow: 0 });
    if (chrome > 0) {
      // chrome is revealed left-to-right just behind the sweep band
      ctx.save();
      const edge = L.ex + (sweepX - 0.25) * es * 1.1;
      ctx.beginPath();
      ctx.moveTo(-2000, 0); ctx.lineTo(edge + 350, 0); ctx.lineTo(edge - 350, 1080); ctx.lineTo(-2000, 1080); ctx.closePath();
      if (sweepT < 1) ctx.clip();
      V.drawEmblem(ctx, L.ex, L.ey, es, { alpha: chrome, gemGlow: gem * (0.85 + 0.15 * Math.sin(t * 3)), seam: gem * 0.8 });
      ctx.restore();
    }
    if (sweepT > 0 && sweepT < 1) V.drawEmblem(ctx, L.ex, L.ey, es, { sweepOnly: true, sweep: sweepX, sweepA: 0.9 });

    const [gx, gy] = V.gemPos(L.ex, L.ey, es);
    const fl = gem * (1 - ease.outCubic(seg(t, 2.45, 3.6))) + gem * 0.12;
    V.flare(ctx, gx, gy, fl);

    // wordmark: letters rise in, staggered, then a sweep crosses them
    V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
      letter: (i, n) => {
        const p = ease.outQuint(seg(t, 2.55 + i * 0.07, 3.35 + i * 0.07));
        return { a: p, dy: (1 - p) * 26 };
      },
      sweep: V.lerp(500, 1420, ease.inOutCubic(seg(t, 3.45, 4.4))),
      sweepA: 0.8 * (seg(t, 3.45, 3.6) - seg(t, 4.25, 4.4)),
    });
    V.vignette(ctx, 0.75);
    V.grain(ctx, t);
  },
};
