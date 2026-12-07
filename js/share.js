/* Draws a 1080×1920 share image (Instagram/WhatsApp story size) on a canvas. */
(function (R) {
  'use strict';

  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const W = 1080; const H = 1920;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxW, weight, size, min) {
    let s = size;
    do { ctx.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > min);
  }

  function blob(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  R.renderShareImage = (s) => new Promise((resolve) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(0, 0, W, H);
    blob(ctx, 980, 160, 760, 'rgba(106,76,226,0.85)');
    blob(ctx, 60, 1180, 720, 'rgba(244,114,48,0.55)');
    blob(ctx, 900, 1850, 620, 'rgba(0,184,148,0.45)');

    const X = 84;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText('ACTIVITY RECAP', X, 150);

    ctx.fillStyle = '#fff';
    ctx.font = `900 300px ${FONT}`;
    ctx.fillText(String(s.year), X - 12, 420);
    if (s.isCurrentYear) {
      ctx.font = `600 40px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('so far', X, 480);
    }

    // Persona
    const p = s.persona.main;
    ctx.font = `140px ${FONT}`;
    ctx.fillText(p.emoji, X - 6, 680);
    ctx.fillStyle = '#fff';
    fitText(ctx, p.name, W - X * 2 - 190, 800, 76, 44);
    ctx.fillText(p.name, X + 186, 650);
    ctx.font = `600 34px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('My activity personality', X + 188, 598);

    // Stat grid
    const top = s.topSport;
    const cells = [
      ['ACTIVITIES', R.num(s.count)],
      ['HOURS', R.num(s.movingTime / 3600, 0)],
      s.distance > 1000 ? ['DISTANCE', R.distStr(s.distance, 0)] : ['ACTIVE DAYS', R.num(s.activeDays)],
      s.elevation >= 200 ? ['CLIMBED', R.elevStr(s.elevation)] : ['BEST STREAK', `${s.streak.length} days`],
      ['TOP SPORT', top ? `${top.sport.emoji} ${top.sport.label}` : '—'],
      ['BEST STREAK', `${s.streak.length} ${s.streak.length === 1 ? 'day' : 'days'}`],
    ];
    if (cells[3][0] === 'BEST STREAK') cells[5] = ['BEST MONTH', s.busiestMonth.name];
    const gx = X; const gy = 790; const gap = 24;
    const cw = (W - X * 2 - gap) / 2; const ch = 200;
    cells.forEach((cell, i) => {
      const x = gx + (i % 2) * (cw + gap);
      const y = gy + Math.floor(i / 2) * (ch + gap);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, x, y, cw, ch, 32); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `700 28px ${FONT}`;
      ctx.fillText(cell[0], x + 36, y + 62);
      ctx.fillStyle = '#fff';
      fitText(ctx, cell[1], cw - 72, 800, 80, 36);
      ctx.fillText(cell[1], x + 36, y + 158);
    });

    // Months mini chart (single hue, peak highlighted).
    const cy = gy + 3 * (ch + gap) + 40;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText('HOURS PER MONTH', X, cy + 10);
    const chartTop = cy + 40; const chartH = 190;
    const max = Math.max(...s.byMonth.map((m) => m.time), 1);
    const bw = (W - X * 2 - 11 * 14) / 12;
    s.byMonth.forEach((m, i) => {
      const h = m.time ? Math.max(6, (m.time / max) * chartH) : 0;
      const x = X + i * (bw + 14);
      ctx.fillStyle = m === s.busiestMonth ? '#338ced' : 'rgba(255,255,255,0.28)';
      if (h) { roundRect(ctx, x, chartTop + chartH - h, bw, h + 0.01, Math.min(10, h / 2, bw / 2)); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `700 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(m.name[0], x + bw / 2, chartTop + chartH + 44);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(`${R.num(s.activeDays)} active days · longest streak ${s.streak.length}`, X, H - 58);

    c.toBlob((b) => resolve(b), 'image/png');
  });

  R.saveShareImage = async (s) => {
    const b = await R.renderShareImage(s);
    const url = URL.createObjectURL(b);
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-recap-${s.year}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  R.canShareFiles = () => {
    try {
      return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }));
    } catch (e) { return false; }
  };

  R.shareImage = async (s) => {
    const b = await R.renderShareImage(s);
    const file = new File([b], `activity-recap-${s.year}.png`, { type: 'image/png' });
    try {
      await navigator.share({ files: [file], title: `My ${s.year} in motion`, text: `My ${s.year} in motion 🏅` });
    } catch (e) { /* user cancelled */ }
  };
})(window.Recap);
