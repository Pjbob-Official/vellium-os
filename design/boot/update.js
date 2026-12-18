// Update screen: the V stays on, gem breathing; a progress bar built like one of the
// Power On traces fills with energy while pulses feed it from the screen edges.
// The preview runs 0 -> 100% then shows "restarting".
window.ANIM = (() => {
  const { ease, seg } = V;
  const EX = 960, EY = 380, ES = 105 * Math.min(1, 1.45 / V.LOGO_HALFW);
  const BAR = { x: 600, y: 700, w: 720 };
  const STEPS = ['Downloading update', 'Checking files', 'Installing system update', 'Updating drivers',
    'Updating game launcher', 'Optimising games', 'Finishing up'];
  // background traces that end on the bar instead of the emblem
  const rnd = V.rng(88);
  const traces = [];
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0;
    const tx = left ? BAR.x : BAR.x + BAR.w;
    const ty = BAR.y;
    const sy = 140 + rnd() * 800;
    const kneeX = tx + (left ? -1 : 1) * Math.abs(ty - sy);
    const sx = left ? -20 : 1940;
    const pts = [[sx, sy], [kneeX, sy], [tx, ty]];
    if ((left && kneeX < sx) || (!left && kneeX > sx)) pts.splice(1, 1);
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    traces.push({ pts, len, phase: rnd(), speed: 0.25 + rnd() * 0.2 });
  }
  // progress curve: uneven like a real install, holds at the end, then completes
  const progress = t => {
    const p = seg(t, 1.0, 11.0);
    const wobble = 0.03 * Math.sin(p * 17) * (1 - p);
    return V.clamp(ease.inOutSine(p) + wobble);
  };

  return {
    duration: 13.5,
    render(ctx, t) {
      const intro = ease.outCubic(seg(t, 0, 0.8));
      const done = seg(t, 11.2, 11.6);
      V.bg(ctx, { lift: 0.55 });
      V.drawTraces(ctx, traces, 0.6 * intro);
      for (const tr of traces) {
        const p = ((t * tr.speed + tr.phase) % 1);
        if (t < 0.8 || t > 11.2) continue;
        V.drawPulse(ctx, tr, ease.inCubic(p) * tr.len, 180, 0.7 * Math.sin(Math.PI * p));
      }

      const breathe = 0.7 + 0.3 * Math.sin(t * 1.6);
      V.drawEmblem(ctx, EX, EY, ES, { alpha: intro, gemGlow: done > 0 ? 1 : breathe, seam: 0.5 + 0.3 * breathe });
      if (done > 0) V.flare(ctx, ...V.gemPos(EX, EY, ES), ease.outExpo(done) * (1 - 0.8 * seg(t, 11.6, 12.6)));

      const P = progress(t);
      // title + step text
      const title = done > 0 ? 'UPDATE COMPLETE' : 'UPDATING VELLIUM';
      V.caption(ctx, title, 960, 600, { size: 26, weight: 600, color: '#e4ecf4', alpha: intro, spacing: 0.32 });
      const step = STEPS[Math.min(STEPS.length - 1, Math.floor(P * STEPS.length))];
      const stepNo = Math.min(STEPS.length, Math.floor(P * STEPS.length) + 1);
      const sub = done > 0 ? 'Restarting in a moment' : `${step}  ·  ${stepNo} of ${STEPS.length}`;
      V.caption(ctx, sub, 960, 645, { size: 16, weight: 500, spacing: 0.06, alpha: intro * 0.9 });

      // the bar: an engraved groove with an energy fill
      ctx.save();
      ctx.globalAlpha = intro;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(BAR.x + BAR.w, BAR.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(110,130,155,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y + 5.5); ctx.lineTo(BAR.x + BAR.w, BAR.y + 5.5); ctx.stroke();
      const fx = BAR.x + BAR.w * P;
      if (P > 0) {
        const g = ctx.createLinearGradient(BAR.x, 0, fx, 0);
        g.addColorStop(0, V.rgba(V.accent.deep, 0.9)); g.addColorStop(1, V.rgba(V.accent.hi, 1));
        ctx.shadowColor = V.accent.mid; ctx.shadowBlur = 16;
        ctx.strokeStyle = g; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(BAR.x, BAR.y); ctx.lineTo(fx, BAR.y); ctx.stroke();
        ctx.shadowBlur = 0;
        // shimmer travelling through the filled part
        const sh = BAR.x + ((t * 260) % (BAR.w + 200)) - 100;
        if (sh < fx) {
          ctx.globalCompositeOperation = 'lighter';
          const s = ctx.createLinearGradient(sh - 60, 0, sh + 60, 0);
          s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,255,255,0.7)'); s.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = s; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(Math.max(BAR.x, sh - 60), BAR.y); ctx.lineTo(Math.min(fx, sh + 60), BAR.y); ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }
        if (P < 1) { ctx.globalCompositeOperation = 'lighter'; V.glowDot(ctx, fx, BAR.y, 30, V.accent.mid, 1); V.glowDot(ctx, fx, BAR.y, 8, '#ffffff', 1); }
      }
      ctx.restore();
      // tick marks every 10%
      ctx.save(); ctx.globalAlpha = intro * 0.5; ctx.fillStyle = '#5d6b7c';
      for (let i = 0; i <= 10; i++) ctx.fillRect(BAR.x + BAR.w * i / 10 - 0.75, BAR.y + 14, 1.5, i % 5 === 0 ? 9 : 5);
      ctx.restore();
      V.caption(ctx, `${Math.round(P * 100)}%`, BAR.x + BAR.w + 46, BAR.y, { size: 18, weight: 600, color: '#dbe6f1', spacing: 0.05, align: 'left', alpha: intro });

      V.caption(ctx, "DON'T TURN OFF YOUR PC", 960, 960, { size: 13, weight: 600, spacing: 0.3, color: '#6f7f91', alpha: intro * (1 - done) });
      // fade out to the restart
      const out = seg(t, 12.6, 13.4);
      if (out > 0) { ctx.fillStyle = `rgba(0,0,0,${out})`; ctx.fillRect(0, 0, 1920, 1080); }
      V.vignette(ctx, 0.7);
      V.grain(ctx, t);
    },
  };
})();
