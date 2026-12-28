import { useState } from 'react';
import { t } from '../i18n/index.js';
import { useElementWidth } from '../hooks/useElementWidth.js';
import { CATEGORIES, categoryById } from '../lib/categories.js';
import { CALENDAR_DAYS } from '../lib/stats.js';
import * as fmt from '../lib/format.js';
import { MONTH_STARTS, dayAngle, onCircle, spokes } from '../lib/ring.js';
import { calendarLabel } from './CumulativeChart.jsx';
import { DotMatrix } from './minis.jsx';

/**
 * The year as a ring: one spoke per calendar day, length = time trained that
 * day, colour = the day's main sport. Hover or tap a spoke to read the day.
 */
export default function YearRing({ days, title, subtitle, units, consistency }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);

  const size = Math.max(0, Math.min(width, 430));
  const c = size / 2;
  const rOuter = c - 20;
  const rInner = rOuter * 0.6;
  const angle = dayAngle;
  const at = (r, a) => onCircle(c, c, r, a);

  const onPointer = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - box.left - c;
    const dy = e.clientY - box.top - c;
    const dist = Math.hypot(dx, dy);
    if (dist < rInner * 0.75 || dist > rOuter + 16) {
      if (e.pointerType === 'mouse') setHover(null);
      return;
    }
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    setHover(Math.min(CALENDAR_DAYS - 1, Math.floor((deg / 360) * CALENDAR_DAYS)));
  };

  const day = hover != null ? days[hover] : null;
  const dayCats = day
    ? CATEGORIES.filter((cat) => day.cats[cat.id]).sort((a, b) => day.cats[b.id] - day.cats[a.id])
    : [];

  return (
    <div className="ring-wrap" ref={ref}>
      {size > 0 && (
        <div className="ring" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            role="img"
            aria-label={t.dash.ringLabel(title)}
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          >
            <circle cx={c} cy={c} r={rInner} className="ring-track" />
            <circle cx={c} cy={c} r={rOuter + 4} className="ring-outer" />
            {MONTH_STARTS.map((start, m) => {
              const [x1, y1] = at(rInner - 5, angle(start - 0.5));
              const [x2, y2] = at(rInner, angle(start - 0.5));
              const [lx, ly] = at(rOuter + 13, angle(start + 15));
              return (
                <g key={start}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} className="ring-month-tick" />
                  <text x={lx} y={ly} dy="0.35em" textAnchor="middle" className="ring-month">
                    {fmt.monthLetter(m + 1)}
                  </text>
                </g>
              );
            })}
            {spokes(days, c, c, rInner, rOuter).map(({ i, category, from, to }) => (
              <line
                key={i}
                x1={from[0]}
                y1={from[1]}
                x2={to[0]}
                y2={to[1]}
                className={`ring-spoke${hover === i ? ' active' : ''}`}
                style={{ stroke: `var(--cat-${category})` }}
              />
            ))}
            {hover != null && (
              <line
                className="ring-cursor"
                x1={at(rInner - 6, angle(hover))[0]}
                y1={at(rInner - 6, angle(hover))[1]}
                x2={at(rOuter + 4, angle(hover))[0]}
                y2={at(rOuter + 4, angle(hover))[1]}
              />
            )}
          </svg>

          <div className="ring-center" style={{ width: rInner * 1.5 }}>
            {day ? (
              <>
                <span className="ring-center-date">{calendarLabel(hover)}</span>
                {day.count ? (
                  <>
                    <span className="ring-center-value">{fmt.formatDuration(day.durationS)}</span>
                    {day.distanceM > 0 && <span className="ring-center-sub">{fmt.formatDistance(day.distanceM, units)}</span>}
                    <span className="ring-center-cats">
                      {dayCats.map((cat) => (
                        <span key={cat.id}>
                          <i className="key key-rect" style={{ background: `var(--cat-${cat.id})` }} />
                          {categoryById(cat.id).label}
                        </span>
                      ))}
                    </span>
                  </>
                ) : (
                  <span className="ring-center-sub">{t.dash.restDay}</span>
                )}
              </>
            ) : (
              <>
                <span className="ring-center-title">{title}</span>
                <span className="ring-center-sub">{subtitle}</span>
              </>
            )}
          </div>
        </div>
      )}

      {consistency && (
        <div className="glass-card">
          <div className="glass-head">
            <span>{t.dash.consistency}</span>
            <strong>
              {fmt.formatNumber(consistency.share * 100)}
              <small>%</small>
            </strong>
          </div>
          <DotMatrix cells={consistency.cells} cols={12} size={8} />
          <span className="glass-foot">{consistency.caption}</span>
        </div>
      )}
    </div>
  );
}
