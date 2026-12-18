// 06 Die Stamp: a press shadow closes in, SLAM - the emblem is embossed into a steel
// sheet with dust; a second lighter hit stamps the wordmark, then the gem powers on.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const HIT1 = 1.45, HIT2 = 2.75;
  const rnd = V.rng(31);
  const dust = Array.from({ length: 260 }, () => {
    const a = rnd() * Math.PI * 2;
    return { a, sp: 200 + rnd() * 900, r: 1 + rnd() * 3, life: 0.6 + rnd() * 1.1, up: rnd() * 120, hit: rnd() < 0.72 ? 1 : 2 };
  });
  function shake(t, at, amt) {
    const s = seg(t, at, at + 0.5);
    return s > 0 && s < 1 ? (1 - s) * (1 - s) * amt : 0;
  }
  function pressShadow(ctx, t, at, cx, cy, w, h) {
    const p = seg(t, at - 0.9, at);
    if (p <= 0 || t > at + 0.05) return;
    const e = ease.inExpo(p);
    const sc = V.lerp(2.4, 1, e);
    ctx.save();
    ctx.globalAlpha = 0.45 * p;
    ctx.fillStyle = '#000';
    ctx.filter = `blur(${V.lerp(70, 22, e)}px)`;
    ctx.fillRect(cx - w * sc / 2, cy - h * sc / 2, w * sc, h * sc);
    ctx.restore();
  }

  return {
    duration: 5.8,
    render(ctx, t) {
      const sh = shake(t, HIT1, 16) + shake(t, HIT2, 7);
      ctx.save();
      ctx.translate(Math.sin(t * 97) * sh, Math.cos(t * 83) * sh);
      V.brushedPlate(ctx, { light: 0.75 + 0.25 * seg(t, HIT1, HIT1 + 0.2) });

      pressShadow(ctx, t, HIT1, L.ex, L.ey, 420, 400);
      if (t >= HIT1) {
        const settle = ease.outCubic(seg(t, HIT1, HIT1 + 0.25));
        const chrome = ease.inOutCubic(seg(t, 3.4, 4.3));
        // embossed in the plate's own steel
        V.drawEmblem(ctx, L.ex, L.ey, L.es * V.lerp(1.04, 1, settle), { material: 'plate', shadow: 18, rim: 0.4, gemGlow: 0 });
        if (chrome > 0) V.drawEmblem(ctx, L.ex, L.ey, L.es, {
          alpha: chrome, gemGlow: ease.outExpo(seg(t, 3.9, 4.4)), seam: 0.6 * chrome,
          sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 3.4, 4.4))), sweepA: 0.8,
        });
      }
      pressShadow(ctx, t, HIT2, L.ex, L.wy, 720, 110);
      if (t >= HIT2) {
        const settle = ease.outCubic(seg(t, HIT2, HIT2 + 0.2));
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
        V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh * V.lerp(1.05, 1, settle), { fill: '#8f9aa6' });
        ctx.restore();
        const chrome = ease.inOutCubic(seg(t, 3.6, 4.5));
        V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, { alpha: chrome });
      }

      // impact flashes
      for (const at of [HIT1, HIT2]) {
        const f = seg(t, at, at + 0.25);
        if (f > 0 && f < 1) { ctx.fillStyle = `rgba(255,255,255,${(at === HIT1 ? 0.35 : 0.18) * (1 - f)})`; ctx.fillRect(-30, -30, 1980, 1140); }
      }
      // dust bursting outward along the plate
      ctx.save();
      for (const d of dust) {
        const at = d.hit === 1 ? HIT1 : HIT2, age = t - at;
        if (age < 0 || age > d.life) continue;
        const k = 1 - age / d.life;
        const travel = d.sp * (1 - Math.exp(-age * 3)) / 3;
        const cy = d.hit === 1 ? L.ey + 40 : L.wy;
        const x = L.ex + Math.cos(d.a) * (d.hit === 1 ? 160 : 360) + Math.cos(d.a) * travel;
        const y = cy + Math.sin(d.a) * (d.hit === 1 ? 110 : 30) + Math.sin(d.a) * travel * 0.4 - d.up * age;
        ctx.fillStyle = `rgba(205,215,228,${0.5 * k})`;
        ctx.beginPath(); ctx.arc(x, y, d.r * (1 + age), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      ctx.restore();

      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 3.9, 4.15)) * (1 - 0.85 * seg(t, 4.15, 5.0)));
      V.vignette(ctx, 0.8);
      V.grain(ctx, t, 0.035);
    },
  };
})();
