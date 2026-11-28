import { useMemo, useState } from 'react';
import { useElementWidth } from '../hooks/useElementWidth.js';
import * as goals from '../lib/goals.js';
import * as fmt from '../lib/format.js';
import { formatMeasure, formatTick, measureUnit, niceScale, ticksFor } from '../lib/measures.js';
import { splitUnit } from './SportsPanel.jsx';
import { Delta, Tooltip } from './ui.jsx';

const WHAT = { distance: 'Distance', time: 'Time', count: 'Activities' };

/**
 * Year-end forecast for the running year, and an optional goal (kept by the
 * parent, in canonical units) with a straight-line schedule to Dec 31.
 */
export default function GoalCard({ list, prevList, year, dataEnd, measure, units, sportLabel, goal, onGoal }) {
  const [editing, setEditing] = useState(false);
  const p = useMemo(
    () => goals.yearProgress({ list, year, asOf: dataEnd, measure, goal }),
    [list, year, dataEnd, measure, goal],
  );
  const prevTotal = useMemo(
    () => prevList.reduce((acc, a) => acc + goals.canonicalValue(a, measure), 0),
    [prevList, measure],
  );
  const show = (v) => formatMeasure(goals.toDisplay(v, measure, units), measure, units);
  const hasGoal = p.goal != null;

  return (
    <section className="card goal-card" aria-labelledby="goal-title">
      <div className="goal-info">
        <div className="section-head">
          <div>
            <h2 id="goal-title">{hasGoal ? `${year} goal` : `${year} forecast`}</h2>
            <p className="muted small subtitle">
              {WHAT[measure]} · {sportLabel ?? 'all sports'}
            </p>
          </div>
          {hasGoal && !editing && (
            <div className="goal-actions">
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing(true)}>
                Change
              </button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onGoal(null)}>
                Remove
              </button>
            </div>
          )}
        </div>

        {hasGoal && !editing ? (
          <GoalStatus p={p} show={show} />
        ) : (
          <>
            <Forecast p={p} show={show} prevTotal={prevTotal} year={year} />
            <GoalForm
              key={`${measure}|${units}`}
              year={year}
              measure={measure}
              units={units}
              p={p}
              prevTotal={prevTotal}
              initial={hasGoal ? goals.toDisplay(p.goal, measure, units) : null}
              onSet={(v) => {
                onGoal(v);
                setEditing(false);
              }}
              onCancel={editing ? () => setEditing(false) : null}
            />
          </>
        )}
      </div>
      <GoalChart p={p} year={year} measure={measure} units={units} />
    </section>
  );
}

function BigValue({ text }) {
  const [num, unit] = splitUnit(text);
  return (
    <span className="mc-value">
      {num}
      {unit && <small>{unit}</small>}
    </span>
  );
}

function Forecast({ p, show, prevTotal, year }) {
  return (
    <div className="goal-forecast">
      <p className="hl-label">On pace for</p>
      <p className="goal-big">
        <BigValue text={show(p.projected)} />
        {prevTotal > 0 && (
          <span className="goal-vs">
            <Delta current={p.projected} previous={prevTotal} /> vs {year - 1}
          </span>
        )}
      </p>
      <p className="muted small">
        Your average so far, {show(p.perWeek)} a week, carried on to Dec 31.
        {prevTotal > 0 && ` ${year - 1} finished on ${show(prevTotal)}.`}
      </p>
    </div>
  );
}

function GoalStatus({ p, show }) {
  const pct = Math.min(1, p.share);
  const lines = [];
  if (p.reachedOn) {
    lines.push(<>Goal reached on {fmt.formatDate(p.reachedOn)}.</>);
  } else {
    const ahead = p.ahead >= 0;
    lines.push(
      <>
        <span className={`delta ${ahead ? 'up' : 'down'}`}>
          <span aria-hidden="true">{ahead ? '▲' : '▼'}</span> {show(Math.abs(p.ahead))}
        </span>{' '}
        {ahead ? 'ahead of' : 'behind'} schedule
      </>,
    );
    if (p.neededPerWeek > 0) {
      const weeks = Math.max(1, Math.round(p.daysLeft / 7));
      lines.push(
        <>
          Needs {show(p.neededPerWeek)} a week for the last {weeks} {weeks === 1 ? 'week' : 'weeks'}; you've averaged{' '}
          {show(p.perWeek)}.
        </>,
      );
    }
    lines.push(
      p.etaDate ? (
        <>At that average you'd get there on {fmt.formatDate(p.etaDate)}.</>
      ) : (
        <>
          At that average you'd finish on {show(p.projected)} ({fmt.formatPercent(p.projected / p.goal)} of the goal).
        </>
      ),
    );
  }

  return (
    <div className="goal-status">
      <p className="goal-big">
        <BigValue text={show(p.done)} />
        <span className="goal-vs">of {show(p.goal)}</span>
      </p>
      <div
        className="goal-bar"
        role="meter"
        aria-label="Share of the goal done"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
      >
        <span className="goal-fill" style={{ width: `${(pct * 100).toFixed(1)}%` }} />
        {!p.finished && <i className="goal-mark" style={{ left: `${(p.yearShare * 100).toFixed(1)}%` }} aria-hidden="true" />}
      </div>
      <p className="goal-bar-caption muted small">
        <span>{fmt.formatPercent(p.share)} done</span>
        <span>{fmt.formatPercent(p.yearShare)} of the year gone</span>
      </p>
      <ul className="goal-lines">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function GoalForm({ year, measure, units, p, prevTotal, initial, onSet, onCancel }) {
  const [draft, setDraft] = useState(initial != null ? String(Math.round(initial * 10) / 10) : '');
  const unit = measureUnit(measure, units);
  const toCanonical = (v) => goals.fromDisplay(v, measure, units);

  const picks = [];
  const add = (label, displayValue) => {
    const value = goals.roundGoal(displayValue);
    if (value > 0 && !picks.some((x) => x.value === value)) picks.push({ label, value });
  };
  if (prevTotal > 0) {
    const prev = goals.toDisplay(prevTotal, measure, units);
    add(`Match ${year - 1}`, prev);
    add(`${year - 1} + 10%`, prev * 1.1);
  }
  if (!p.finished && p.projected > 0) add('Forecast', goals.toDisplay(p.projected, measure, units));

  const submit = (e) => {
    e.preventDefault();
    const v = Number(String(draft).replace(',', '.'));
    if (v > 0) onSet(toCanonical(v));
  };

  return (
    <form className="goal-form" onSubmit={submit}>
      <label htmlFor="goal-input" className="hl-label">
        {initial != null ? 'Change the goal' : `Set a goal for ${year}`}
      </label>
      <div className="goal-input-row">
        <span className="goal-input">
          <input
            id="goal-input"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={draft}
            placeholder={picks[0] ? String(picks[0].value) : ''}
            onChange={(e) => setDraft(e.target.value)}
          />
          <span className="goal-unit">{unit}</span>
        </span>
        <button type="submit" className="btn" disabled={!(Number(draft) > 0)}>
          Set goal
        </button>
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {picks.length > 0 && (
        <div className="chips goal-picks" role="group" aria-label="Suggested goals">
          {picks.map((x) => (
            <button key={x.label} type="button" className="chip" onClick={() => onSet(toCanonical(x.value))}>
              {x.label} · {formatMeasure(x.value, measure, units)}
            </button>
          ))}
        </div>
      )}
      <p className="muted small">Goals live in this tab only, like your data.</p>
    </form>
  );
}

/** Running total so far, the goal's straight-line pace and the forecast. */
function GoalChart({ p, year, measure, units }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const v = (x) => goals.toDisplay(x, measure, units);

  const height = 210;
  const m = { top: 12, right: 12, bottom: 26, left: 44 };
  const plotW = Math.max(10, width - m.left - m.right);
  const plotH = height - m.top - m.bottom;
  const last = p.totalDays - 1;
  const end = p.elapsed - 1;
  const scale = niceScale(Math.max(v(p.done), v(p.projected), p.goal ? v(p.goal) : 0), { integer: measure === 'count' });
  const x = (i) => m.left + (i / last) * plotW;
  const y = (value) => m.top + plotH - (value / scale.top) * plotH;

  let actual = '';
  for (let i = 0; i <= end; i++) actual += `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v(p.cumulative[i])).toFixed(1)}`;
  const monthStarts = Array.from({ length: 12 }, (_, i) => dayOfMonthStart(year, i));
  const scheduleAt = (i) => (p.goal * (i + 1)) / p.totalDays;
  const forecastAt = (i) => (i <= end ? null : p.done + ((p.projected - p.done) * (i - end)) / (last - end || 1));

  const onPointer = (e) => {
    const px = e.clientX - e.currentTarget.ownerSVGElement.getBoundingClientRect().left;
    setHover(Math.max(0, Math.min(last, Math.round(((px - m.left) / plotW) * last))));
  };

  const rows = [];
  if (hover != null) {
    if (hover <= end) rows.push({ key: 'done', color: 'var(--text)', value: formatMeasure(v(p.cumulative[hover]), measure, units), label: 'so far' });
    else if (!p.finished) rows.push({ key: 'fc', color: 'var(--text-2)', value: formatMeasure(v(forecastAt(hover)), measure, units), label: 'forecast' });
    if (p.goal) rows.push({ key: 'goal', color: 'var(--year-2)', value: formatMeasure(v(scheduleAt(hover)), measure, units), label: 'goal pace' });
  }

  const label = `${year} running total${p.goal ? ' against the goal pace' : ''}, with the forecast to Dec 31`;
  return (
    <div className="goal-chart">
      <div className="legend" aria-hidden="true">
        <span className="legend-item">
          <i className="key key-line" style={{ background: 'var(--text)' }} /> So far
        </span>
        {!p.finished && (
          <span className="legend-item">
            <i className="key key-line key-dotted" /> Forecast
          </span>
        )}
        {p.goal && (
          <span className="legend-item">
            <i className="key key-line key-dashed" /> Goal pace
          </span>
        )}
      </div>
      <div className="chart-wrap" ref={ref}>
        <div className="chart-focus" role="img" aria-label={label}>
          <svg width={width} height={height} className="chart-svg" aria-hidden="true">
            {ticksFor(scale).map((t) => (
              <g key={t}>
                <line className={t === 0 ? 'axis' : 'grid'} x1={m.left} x2={m.left + plotW} y1={y(t)} y2={y(t)} />
                <text className="tick" x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                  {formatTick(t)}
                </text>
              </g>
            ))}
            {monthStarts.map((start, i) => (
              <text key={i} className="tick" x={x(start + 14)} y={height - 7} textAnchor="middle">
                {width < 420 ? fmt.monthShort(i + 1)[0] : fmt.monthShort(i + 1)}
              </text>
            ))}
            {p.goal && <line className="goal-line" x1={x(0)} y1={y(0)} x2={x(last)} y2={y(v(p.goal))} />}
            {!p.finished && (
              <line className="forecast-line" x1={x(end)} y1={y(v(p.done))} x2={x(last)} y2={y(v(p.projected))} />
            )}
            <path d={actual} className="line" style={{ stroke: 'var(--text)' }} />
            {hover != null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + plotH} />}
            <circle className="dot" cx={x(end)} cy={y(v(p.done))} r="4" style={{ fill: 'var(--text)' }} />
            <rect
              className="hit"
              x={m.left}
              y={0}
              width={plotW}
              height={height}
              onPointerMove={onPointer}
              onPointerDown={onPointer}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            />
          </svg>
        </div>
        {hover != null && rows.length > 0 && (
          <Tooltip
            x={x(hover)}
            y={m.top}
            width={width}
            title={`Jan 1 – ${fmt.formatMonthDay(goals.dateOfDay(year, hover + 1).slice(5))}`}
            rows={rows}
          />
        )}
      </div>
    </div>
  );
}

/** 0-based day of the year on which month `i` (0-11) starts. */
function dayOfMonthStart(year, i) {
  return Math.round((Date.UTC(year, i, 1) - Date.UTC(year, 0, 1)) / 86_400_000);
}
