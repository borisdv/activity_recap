// Small charts drawn on story slides. Values that matter are also in the
// slide's text; the summary card and the dashboard carry the rest.

import { t } from '../../i18n/index.js';
import { countOf, formatDate, formatDuration, monthShort } from '../../lib/format.js';
import { calendarLabels, calendarLevel } from '../../lib/story.js';

function barPath(x, y, w, h, r) {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** One series of vertical bars; the highlighted bar is solid, the rest recede. */
export function BarChart({ values, labels, highlight, peakLabel, height = 150, gap = 3, label }) {
  const W = 300;
  const top = 24;
  const bottom = 20;
  const n = values.length;
  const bw = (W - gap * (n - 1)) / n;
  const max = Math.max(...values, 1e-9);
  const plotH = height - top - bottom;
  return (
    <svg className="story-chart" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
      <line className="baseline" x1="0" x2={W} y1={top + plotH + 0.5} y2={top + plotH + 0.5} />
      {values.map((v, i) => {
        const x = i * (bw + gap);
        const h = v > 0 ? Math.max(2, (v / max) * plotH) : 0;
        const y = top + plotH - h;
        const hi = i === highlight;
        return (
          <g key={i}>
            <path className={`bar${hi ? ' hi' : ''}`} style={{ '--i': i }} d={barPath(x, y, bw, h, Math.min(4, bw / 2))} />
            {hi && peakLabel && (
              <text className="peak" x={Math.min(Math.max(x + bw / 2, 24), W - 24)} y={y - 7} textAnchor="middle">
                {peakLabel}
              </text>
            )}
            {labels[i] && (
              <text className="tick" x={x + bw / 2} y={height - 5} textAnchor="middle">
                {labels[i]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Ranked horizontal bars with real text labels, coloured by sport. */
export function RankBars({ rows }) {
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  return (
    <ol className="rank">
      {rows.map((r, i) => (
        <li key={r.key} style={{ '--i': i, '--c': r.color }}>
          <span className="rank-label">
            <span aria-hidden="true">{r.icon}</span> {r.label}
          </span>
          <span className="rank-track" aria-hidden="true">
            <span className="rank-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="rank-val">{r.valueText}</span>
        </li>
      ))}
    </ol>
  );
}

const pad = (n) => String(n).padStart(2, '0');

/** The year as twelve mini month calendars, shaded by time moved each day. */
export function CalendarHeat({ story }) {
  const y = story.year;
  const months = [];
  for (let m = 0; m < 12; m++) {
    const offset = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < offset; i++) cells.push(<i key={`p${i}`} className="pad" />);
    for (let d = 1; d <= dim; d++) {
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const info = story.days.get(key);
      const future = key > story.dataEnd;
      const lv = info ? Math.max(1, calendarLevel(info.durationS)) : 0;
      cells.push(
        <i
          key={key}
          className={`c l${lv}${future ? ' future' : ''}`}
          title={info ? `${formatDate(key)} · ${formatDuration(info.durationS)}` : undefined}
        />,
      );
    }
    months.push(
      <div className="cal-m" key={m} style={{ '--i': m }}>
        <span className="cal-name">{monthShort(m + 1)}</span>
        <div className="cal-grid">{cells}</div>
      </div>,
    );
  }
  return (
    <>
      <div className="cal" role="img" aria-label={t.story.calendarLabel(y, countOf(story.activeDays, 'activeDay'))}>
        {months}
      </div>
      <div className="cal-legend" aria-hidden="true">
        {calendarLabels().map((label, i) => (
          <span key={label}>
            <i className={`c l${i}`} />
            {label}
          </span>
        ))}
      </div>
    </>
  );
}
