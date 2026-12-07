/*
 * Small, dependency-free chart builders. They render on a dark chart panel
 * (see .viz in style.css) so they read the same on every slide colour.
 * Every mark carries a data-tip for the hover/focus tooltip.
 */
(function (R) {
  'use strict';

  const esc = R.esc;

  function barPath(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  /**
   * Vertical bars, one series. The highlighted bar takes the accent colour,
   * the rest stay neutral (emphasis, not a rainbow).
   *   opts: { values, labels, tips, highlight, peakLabel, height, gap }
   */
  R.barChart = (opts) => {
    const W = 300;
    const H = opts.height || 150;
    const top = 24; const bottom = 20;
    const n = opts.values.length;
    const gap = opts.gap == null ? 3 : opts.gap;
    const bw = (W - gap * (n - 1)) / n;
    const max = Math.max(...opts.values, 1e-9);
    const plotH = H - top - bottom;
    let marks = '';
    let hits = '';
    let axis = '';
    opts.values.forEach((v, i) => {
      const x = i * (bw + gap);
      const h = v > 0 ? Math.max(2, (v / max) * plotH) : 0;
      const y = top + plotH - h;
      const hi = i === opts.highlight;
      marks += `<path class="bar${hi ? ' hi' : ''}" style="--i:${i}" d="${barPath(x, y, bw, h, Math.min(4, bw / 2))}"/>`;
      if (hi && opts.peakLabel) {
        const cx = Math.min(Math.max(x + bw / 2, 24), W - 24);
        marks += `<text class="peak" x="${cx}" y="${y - 7}" text-anchor="middle">${esc(opts.peakLabel)}</text>`;
      }
      if (opts.labels[i]) {
        axis += `<text class="tick" x="${x + bw / 2}" y="${H - 5}" text-anchor="middle">${esc(opts.labels[i])}</text>`;
      }
      hits += `<rect class="hit" x="${x - gap / 2}" y="0" width="${bw + gap}" height="${H - bottom}" data-tip="${esc(opts.tips[i])}" tabindex="-1"/>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || '')}">
      <line class="baseline" x1="0" x2="${W}" y1="${top + plotH + 0.5}" y2="${top + plotH + 0.5}"/>
      ${marks}${axis}${hits}</svg>`;
  };

  /** Ranked horizontal bars as an HTML list (labels are real text, so they wrap and scale). */
  R.rankBars = (rows) => {
    const max = Math.max(...rows.map((r) => r.value), 1e-9);
    return `<ol class="rank">${rows.map((r, i) => `
      <li style="--i:${i}" data-tip="${esc(r.tip)}">
        <span class="rank-label"><span class="emo" aria-hidden="true">${r.emoji || ''}</span>${esc(r.label)}</span>
        <span class="rank-track"><span class="rank-fill" style="--w:${(r.value / max) * 100}%"></span></span>
        <span class="rank-val">${esc(r.valueText)}</span>
      </li>`).join('')}</ol>`;
  };

  // Sequential, single hue (blue), stepped for the dark panel: more = brighter.
  const LEVELS = [
    { max: 0, label: 'Rest' },
    { max: 30 * 60, label: '<30m' },
    { max: 60 * 60, label: '30–60m' },
    { max: 120 * 60, label: '1–2h' },
    { max: Infinity, label: '2h+' },
  ];
  const level = (sec) => LEVELS.findIndex((l) => sec <= l.max);

  /** A year as 12 mini month calendars, coloured by minutes moved each day. */
  R.calendar = (stats) => {
    const y = stats.year;
    const today = new Date();
    let html = '<div class="cal">';
    for (let m = 0; m < 12; m++) {
      const first = new Date(y, m, 1);
      const offset = (first.getDay() + 6) % 7;
      const dim = new Date(y, m + 1, 0).getDate();
      let cells = '';
      for (let i = 0; i < offset; i++) cells += '<i class="pad"></i>';
      for (let d = 1; d <= dim; d++) {
        const date = new Date(y, m, d);
        const k = R.dayKey(date);
        const info = stats.days.get(k);
        const future = date > today;
        const lv = info ? Math.max(1, level(info.time)) : 0;
        const label = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        const tip = future ? `${label} · still to come`
          : info ? `${label} · ${R.durStr(info.time)} · ${Array.from(info.sports).join(', ')}`
            : `${label} · rest day`;
        cells += `<i class="c l${lv}${future ? ' future' : ''}" data-tip="${esc(tip)}"></i>`;
      }
      html += `<div class="cal-m" style="--i:${m}"><span class="cal-name">${R.MONTHS_SHORT[m]}</span><div class="cal-grid">${cells}</div></div>`;
    }
    html += '</div><div class="legend" aria-label="Minutes moved per day">'
      + LEVELS.map((l, i) => `<span><i class="c l${i}"></i>${l.label}</span>`).join('')
      + '</div>';
    return html;
  };
})(window.Recap);
