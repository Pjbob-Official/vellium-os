// 08 Aperture: a chrome iris spins open on a lit core, revealing the emblem;
// the housing ring retracts and the wordmark rises.
window.ANIM = (() => {
  const { ease, seg, LOCK: L } = V;
  const NB = 9, R = 330;
  const cx = L.ex, cy = L.ey;

  function housing(ctx, alpha, scale, rot) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.rotate(rot);
    // thick bevelled ring
    ctx.beginPath(); ctx.arc(0, 0, R + 46, 0, Math.PI * 2); ctx.arc(0, 0, R - 2, 0, Math.PI * 2, true);
    ctx.fillStyle = V.chromeGrad(ctx, -R, -R - 40, R * 0.3, R + 40, 0.8, V.accent.hi);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, R + 46, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    // engraved ticks
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, l = i % 6 === 0 ? 18 : 8;
      ctx.strokeStyle = i % 6 === 0 ? 'rgba(10,14,20,0.8)' : 'rgba(10,14,20,0.45)';
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R + 40), Math.sin(a) * (R + 40)); ctx.lineTo(Math.cos(a) * (R + 40 - l), Math.sin(a) * (R + 40 - l)); ctx.stroke();
    }
    ctx.restore();
  }
  // iris blades: area between an opening polygon (radius r, twisted) and the ring
  function blades(ctx, open, t) {
    const r = V.lerp(0, R + 10, open);
    const tw = open * 1.1 + t * 0.15;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.clip();
    for (let i = 0; i < NB; i++) {
      const a0 = i / NB * Math.PI * 2 + tw, a1 = (i + 1) / NB * Math.PI * 2 + tw;
      const p0 = [Math.cos(a0) * r, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, Math.sin(a1) * r];
      // blade edge runs tangentially from opening vertex out past the ring
      const ext = (p, a) => [p[0] + Math.cos(a + Math.PI / 2) * R * 2.2, p[1] + Math.sin(a + Math.PI / 2) * R * 2.2];
      const q0 = ext(p0, a0), q1 = ext(p1, a1);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]); ctx.lineTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(p1[0], p1[1]); ctx.closePath();
      const mid = (a0 + a1) / 2;
      const k = 0.35 + 0.3 * (0.5 + 0.5 * Math.cos(mid - 2.3));
      ctx.fillStyle = V.chromeGrad(ctx, Math.cos(mid) * R, Math.sin(mid) * R, Math.cos(mid + 2) * R * 0.5, Math.sin(mid + 2) * R * 0.5, k, V.accent.hi);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(q0[0], q0[1]); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p0[0] + 2, p0[1] + 2); ctx.lineTo(q0[0] + 2, q0[1] + 2); ctx.stroke();
    }
    ctx.restore();
  }

  return {
    duration: 5.8,
    render(ctx, t) {
      const intro = ease.outCubic(seg(t, 0, 0.8));
      const open = ease.inOutCubic(seg(t, 1.0, 2.4));
      const retract = ease.inOutCubic(seg(t, 2.6, 3.5));
      V.bg(ctx, { lift: 0.4 + 0.6 * open });

      // glowing core behind the iris
      const coreGlow = open * (1 - 0.6 * retract);
      if (coreGlow > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        V.glowDot(ctx, cx, cy, R * 1.25, V.accent.mid, 0.55 * coreGlow);
        ctx.restore();
      }
      V.drawEmblem(ctx, L.ex, L.ey, L.es * V.lerp(0.86, 1, ease.outCubic(seg(t, 1.6, 3.2))), {
        alpha: seg(t, 1.0, 1.6), gemGlow: 0.5 + 0.5 * ease.outExpo(seg(t, 2.2, 2.7)), seam: open * 0.7,
        sweep: V.lerp(-2, 2, ease.inOutCubic(seg(t, 3.3, 4.2))), sweepA: 0.7,
      });
      if (open < 1) blades(ctx, open, t);
      housing(ctx, intro * (1 - retract), V.lerp(1, 1.35, retract) * V.lerp(0.9, 1, intro), (1 - intro) * -0.6 + open * 0.5 + retract * 0.4);
      // opening glint
      const gl = seg(t, 2.3, 2.5) * (1 - seg(t, 2.5, 3.2));
      if (gl > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = V.rgba(V.accent.hi, 0.8 * gl); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }

      const [gx, gy] = V.gemPos(L.ex, L.ey, L.es);
      V.flare(ctx, gx, gy, ease.outExpo(seg(t, 2.2, 2.45)) * (1 - 0.85 * seg(t, 2.45, 3.4)));
      V.drawWordmark(ctx, 'VELLIUM', L.ex, L.wy, L.wh, {
        letter: (i) => { const p = ease.outQuint(seg(t, 3.3 + i * 0.06, 4.1 + i * 0.06)); return { a: p, dy: (1 - p) * 30 }; },
      });
      V.vignette(ctx, 0.75);
      V.grain(ctx, t);
    },
  };
})();
