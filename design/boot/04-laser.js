// 04 Laser Etch: a laser burns the outline into brushed metal, the emblem
// rises out of the plate, a scan line etches the wordmark.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const outlines = [...V.BLADE_OUTLINES, V.GEM_OUTLINE];
  const toPx = ([x, y]) => [L.ex + x * L.es, L.ey + (y - V.EMBLEM_CENTER_Y) * L.es];
  const pts = outlines.map(o => o.map(toPx));
  const lens = pts.map(p => V.polyLen(p));
  const total = lens.reduce((a, b) => a + b, 0);
  // laser visits outlines one after another
  function laserAt(p) {
    let d = p * total;
    for (let k = 0; k < pts.length; k++) {
      if (d <= lens[k]) return { k, f: d / lens[k] };
      d -= lens[k];
    }
    return { k: pts.length - 1, f: 1 };
  }
  const rnd = V.rng(5);
  const smoke = Array.from({ length: 160 }, () => ({ p: rnd(), dx: (rnd() - 0.5) * 60, rise: 60 + rnd() * 120, life: 0.8 + rnd() * 0.8, r: 8 + rnd() * 18 }));

  return {
    duration: 6.4,
    render(ctx, t) {
      const light = 0.55 + 0.45 * ease.outCubic(seg(t, 0, 0.8));
      V.brushedPlate(ctx, { light });
      const P = ease.inOutSine(seg(t, 0.4, 2.9));
      const rise = ease.outQuint(seg(t, 3.0, 3.8));

      // etched groove (dark cut + lit lower lip) cooling from glowing to dark
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      let acc = 0;
      pts.forEach((pp, k) => {
        const start = acc / total, span = lens[k] / total; acc += lens[k];
        const p = V.clamp((P - start) / span);
        if (p <= 0) return;
        ctx.setLineDash([lens[k] * p, lens[k] * 2]);
        ctx.beginPath(); V.polyPath(ctx, pp);
        ctx.strokeStyle = `rgba(0,0,0,${0.85 * (1 - rise)})`; ctx.lineWidth = 5; ctx.stroke();
        ctx.translate(0, 2);
        ctx.strokeStyle = `rgba(200,215,230,${0.35 * (1 - rise)})`; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.translate(0, -2);
        // still-hot section just behind the laser
        const hot = 1 - seg(t, 2.9, 3.4);
        ctx.shadowColor = V.accent.mid; ctx.shadowBlur = 18;
        ctx.strokeStyle = V.rgba(V.accent.hi, 0.75 * hot);
        ctx.lineWidth = 2.5; ctx.stroke();
        ctx.shadowBlur = 0;
      });
      ctx.restore();

      // emblem rising out of the plate
      if (rise > 0) {
        V.drawEmblem(ctx, L.ex, L.ey - rise * 6, L.es * V.lerp(0.985, 1, rise), {
          alpha: rise, shadow: 10 + 30 * rise, gemGlow: ease.outExpo(seg(t, 3.6, 4.1)),
          sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 3.8, 4.6))), sweepA: 0.7,
        });
      }

      // laser head + smoke
      if (P > 0 && P < 1) {
        const { k, f } = laserAt(P);
        const [x, y] = V.polyPoint(pts[k], f);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // beam from above
        const bg = ctx.createLinearGradient(x, 0, x, y);
        bg.addColorStop(0, V.rgba(V.accent.mid, 0));
        bg.addColorStop(1, V.rgba(V.accent.hi, 0.35));
        ctx.strokeStyle = bg; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x - (x - 960) * 0.25, 0); ctx.lineTo(x, y); ctx.stroke();
        V.glowDot(ctx, x, y, 70, V.accent.mid, 0.9);
        V.glowDot(ctx, x, y, 14, '#ffffff', 1);
        ctx.restore();
      }
      ctx.save();
      for (const s of smoke) {
        const born = 0.4 + s.p * 2.5, age = t - born;
        if (age < 0 || age > s.life) continue;
        const { k, f } = laserAt(s.p);
        const [x, y] = V.polyPoint(pts[k], f);
        const a = (1 - age / s.life) * 0.07;
        const g = ctx.createRadialGradient(x + s.dx * age, y - s.rise * age, 0, x + s.dx * age, y - s.rise * age, s.r * (1 + age * 2));
        g.addColorStop(0, `rgba(190,205,220,${a})`); g.addColorStop(1, 'rgba(190,205,220,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + s.dx * age - 80, y - s.rise * age - 80, 160, 160);
      }
      ctx.restore();

      // wordmark: horizontal raster scan etches it in
      const scan = seg(t, 4.2, 5.2);
      if (scan > 0) {
        const boxes = V.wordLayout('VELLIUM', L.ex, L.wy, L.wh);
        const x0 = boxes[0].x - 20, x1 = boxes[boxes.length - 1].x + boxes[boxes.length - 1].w + 20;
        const sx = V.lerp(x0, x1, ease.inOutSine(scan));
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, sx, 1080); ctx.clip();
        V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {});
        ctx.restore();
        if (scan < 1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createLinearGradient(sx - 40, 0, sx + 4, 0);
          g.addColorStop(0, V.rgba(V.accent.mid, 0)); g.addColorStop(1, V.rgba(V.accent.hi, 0.9));
          ctx.fillStyle = g; ctx.fillRect(sx - 40, L.wy - L.wh, 44, L.wh * 2);
          ctx.fillStyle = '#fff'; ctx.fillRect(sx, L.wy - L.wh * 0.9, 2, L.wh * 1.8);
          ctx.restore();
        }
      }
      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 3.6, 3.9)) * (1 - 0.88 * seg(t, 3.9, 4.8)));
      V.vignette(ctx, 0.8);
      V.grain(ctx, t, 0.035);
    },
  };
})();
