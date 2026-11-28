import { useMemo } from 'react';
import { categoryById } from '../lib/categories.js';
import * as records from '../lib/records.js';
import * as stats from '../lib/stats.js';
import * as fmt from '../lib/format.js';
import { MEASURES, formatMeasure, totalsValue } from '../lib/measures.js';
import { LONGEST_LABEL } from './Highlights.jsx';
import { Calendar, Clock, Mountain, Pulse, Route, Stopwatch, Trophy } from './icons.jsx';

const YEARS_SHOWN = 4;

export default function RecordsView({ activities, years, measure, units, filterBar }) {
  const latestYear = years[0];
  const multiYear = years.length > 1;
  const sports = useMemo(() => stats.byCategory(activities).map((r) => r.category), [activities]);
  const efforts = useMemo(() => new Map(records.bestEfforts(activities).map((r) => [r.category, r.efforts])), [activities]);
  const longest = useMemo(() => new Map(records.sportRecords(activities).map((r) => [r.category, r.records])), [activities]);
  const periods = useMemo(
    () => records.periodRecords(activities, (t) => totalsValue(t, measure, units)),
    [activities, measure, units],
  );
  const edd = useMemo(() => records.eddingtonBySport(activities, units), [activities, units]);
  const anyEfforts = efforts.size > 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Records</h1>
          <p className="page-sub">
            Your all-time bests{multiYear ? ', with the best of each year underneath' : ''}.
            {anyEfforts && ' Best efforts come from whole-activity averages, so they can be a little slower than Garmin or Strava show.'}
          </p>
        </div>
      </div>
      {filterBar}
      {!activities.length ? (
        <section className="card empty">
          <p>No activities for this selection.</p>
        </section>
      ) : (
        <>
          {sports.map((cat) => (
            <SportSection
              key={cat}
              category={cat}
              efforts={efforts.get(cat) ?? []}
              records={longest.get(cat) ?? []}
              units={units}
              latestYear={multiYear ? latestYear : null}
            />
          ))}
          <PeriodSection periods={periods} measure={measure} units={units} />
          {edd.length > 0 && <EddingtonSection rows={edd} units={units} />}
          {anyEfforts && (
            <p className="muted small note">
              How best efforts work: Garmin's summary export has no splits, so each one is the fastest average pace
              over a whole outdoor activity at least that long, given as a time for exactly that distance. A 10.4 km
              run at 4:30 /km counts as a 45:00 10K and a 22:30 5K. Treadmill, trainer and virtual activities are left
              out, and so are averages too fast to be real.
            </p>
          )}
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------ sport sections

function SportSection({ category, efforts, records: recs, units, latestYear }) {
  const cat = categoryById(category);
  const cards = [];

  for (const e of efforts) {
    const a = e.best.activity;
    const longer = a.distanceM > e.meters * 1.015;
    cards.push({
      key: e.id,
      icon: <Stopwatch />,
      label: e.label,
      value: fmt.formatClock(e.best.timeS),
      sub: [
        `${fmt.formatPace(e.best.value, units, category)}${longer ? ` · from ${fmt.formatCategoryDistance(a.distanceM, units, category)}` : ''}`,
        `${a.title} · ${fmt.formatDate(a.date)}`,
      ],
      isNew: latestYear != null && a.year === latestYear && e.byYear.length > 1,
      years: yearRows(e.byYear, a.year, (y) => fmt.formatClock(y.timeS), (cur, older) => timeChange(cur.timeS, older.timeS)),
    });
  }

  const LABEL = {
    distance: LONGEST_LABEL[category] ?? `Longest ${cat.label.toLowerCase()}`,
    duration: 'Longest by time',
    climb: 'Biggest climb',
  };
  const ICON = { distance: <Route />, duration: <Clock />, climb: <Mountain /> };
  const VALUE = {
    distance: (v) => fmt.formatCategoryDistance(v, units, category),
    duration: (v) => fmt.formatDuration(v),
    climb: (v) => fmt.formatElevation(v, units),
  };
  for (const r of recs) {
    const a = r.best.activity;
    const extra = r.id === 'distance' && a.durationS ? ` · ${fmt.formatDuration(a.durationS)}` : r.id !== 'distance' && a.distanceM ? ` · ${fmt.formatCategoryDistance(a.distanceM, units, category)}` : '';
    cards.push({
      key: r.id,
      icon: ICON[r.id],
      label: LABEL[r.id],
      value: VALUE[r.id](r.best.value),
      sub: [`${a.title} · ${fmt.formatDate(a.date)}${extra}`],
      isNew: latestYear != null && a.year === latestYear && r.byYear.length > 1,
      years: yearRows(r.byYear, a.year, (y) => VALUE[r.id](y.value), (cur, older) => percentChange(cur.value, older.value)),
    });
  }
  if (!cards.length) return null;

  return (
    <section aria-labelledby={`rec-${category}`}>
      <div className="section-title">
        <h2 id={`rec-${category}`}>
          <span aria-hidden="true">{cat.icon}</span> {cat.label}
        </h2>
      </div>
      <div className="highlight-grid record-grid">
        {cards.map((c) => (
          <RecordCard key={c.key} cat={category} latestYear={latestYear} {...c} />
        ))}
      </div>
    </section>
  );
}

/** Newest years first; each compared with the next older year that has one. */
function yearRows(byYear, bestYear, format, compare) {
  if (byYear.length < 2) return [];
  return byYear.slice(0, YEARS_SHOWN).map((y, i) => ({
    year: y.year,
    value: format(y),
    change: byYear[i + 1] ? compare(y, byYear[i + 1]) : null,
    best: y.year === bestYear,
  }));
}

function timeChange(cur, older) {
  const diff = older - cur;
  if (Math.abs(diff) < 1) return { text: 'same', better: null };
  return { text: `${fmt.formatClock(Math.abs(diff))} ${diff > 0 ? 'faster' : 'slower'}`, better: diff > 0 };
}

function percentChange(cur, older) {
  const ratio = stats.change(cur, older);
  if (ratio == null || Math.round(ratio * 100) === 0) return { text: 'same', better: null };
  return { text: fmt.formatChange(ratio), better: ratio > 0 };
}

function RecordCard({ cat, icon, label, value, sub, years, isNew, latestYear }) {
  return (
    <article className="card highlight record" style={cat ? { '--c': `var(--cat-${cat})` } : undefined}>
      <div className="rc-head">
        <span className="icon-ring">{icon}</span>
        {isNew && (
          <span className="badge badge-new">
            <Trophy size={13} /> New in {latestYear}
          </span>
        )}
      </div>
      <span className="hl-label">{label}</span>
      <span className="hl-value">{value}</span>
      {sub.map((line) => (
        <span className="hl-sub" key={line}>
          {line}
        </span>
      ))}
      {years?.length > 0 && (
        <ol className="rc-years" aria-label="Best of each year">
          {years.map((y) => (
            <li key={y.year} className={y.best ? 'is-best' : undefined}>
              <span className="rc-year">{y.year}</span>
              <span className="rc-val">
                {y.value}
                {y.best && <span className="sr-only"> (best year)</span>}
              </span>
              {y.change && (
                <span className={`rc-change${y.change.better === true ? ' up' : y.change.better === false ? ' down' : ''}`}>
                  {y.change.text}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

// ------------------------------------------------------------ periods

function formatRange(start, end) {
  if (start === end) return fmt.formatDate(start);
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (sy !== ey) return `${fmt.formatDate(start)} – ${fmt.formatDate(end)}`;
  if (sm === em) return `${fmt.monthShort(sm)} ${sd} – ${ed}, ${sy}`;
  return `${fmt.monthShort(sm)} ${sd} – ${fmt.monthShort(em)} ${ed}, ${sy}`;
}

function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function PeriodSection({ periods, measure, units }) {
  const what = MEASURES[measure].label.toLowerCase();
  const show = (value) => formatMeasure(value, measure, units);
  const count = (t) => `${fmt.formatNumber(t.count)} ${t.count === 1 ? 'activity' : 'activities'}`;
  // A second figure, so a "biggest" period by distance still says how long it took.
  const other = (t) => (measure === 'time' ? (t.distanceM > 0 ? fmt.formatDistance(t.distanceM, units) : null) : fmt.formatDuration(t.durationS));
  const detail = (t, ...more) => [count(t), measure === 'count' ? fmt.formatDuration(t.durationS) : other(t), ...more].filter(Boolean).join(' · ');

  const cards = [];
  const { day, week, month, year, streak, weekStreak } = periods;
  if (day) cards.push({ key: 'day', icon: <Calendar />, label: 'Biggest day', value: show(day.value), sub: [fmt.formatDate(day.key), detail(day.totals)] });
  if (week) {
    cards.push({
      key: 'week',
      icon: <Calendar />,
      label: 'Biggest week',
      value: show(week.value),
      sub: [formatRange(week.key, addDays(week.key, 6)), detail(week.totals, `${week.activeDays} active days`)],
    });
  }
  if (month) {
    const [y, m] = month.key.split('-').map(Number);
    cards.push({
      key: 'month',
      icon: <Calendar />,
      label: 'Biggest month',
      value: show(month.value),
      sub: [`${fmt.monthLong(m)} ${y}`, detail(month.totals, `${month.activeDays} active days`)],
    });
  }
  if (year) cards.push({ key: 'year', icon: <Calendar />, label: 'Biggest year', value: show(year.value), sub: [year.key, detail(year.totals, `${year.activeDays} active days`)] });
  if (streak.length > 1) {
    cards.push({ key: 'streak', icon: <Pulse />, label: 'Longest streak', value: `${fmt.formatNumber(streak.length)} days`, sub: ['in a row with an activity', formatRange(streak.start, streak.end)] });
  }
  if (weekStreak.length > 1) {
    cards.push({
      key: 'weeks',
      icon: <Pulse />,
      label: 'Longest weekly streak',
      value: `${fmt.formatNumber(weekStreak.length)} weeks`,
      sub: ['in a row with at least one activity', formatRange(weekStreak.start, addDays(weekStreak.end, 6))],
    });
  }
  if (!cards.length) return null;

  return (
    <section aria-labelledby="rec-periods">
      <div className="section-title">
        <h2 id="rec-periods">Biggest days, weeks and months</h2>
        <p className="muted small subtitle">Ranked by {what}; weeks run Monday to Sunday</p>
      </div>
      <div className="highlight-grid record-grid">
        {cards.map((c) => (
          <RecordCard key={c.key} {...c} />
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ Eddington

function EddingtonSection({ rows, units }) {
  const unit = fmt.distanceUnit(units);
  return (
    <section aria-labelledby="rec-eddington">
      <div className="section-title">
        <h2 id="rec-eddington">Eddington number</h2>
        <p className="muted small subtitle">
          The biggest number E for which you've covered at least E {unit} on E different days. It grows slowly, so
          every step up is a milestone. Same-day activities add up.
        </p>
      </div>
      <div className="highlight-grid record-grid">
        {rows.map((r) => {
          const cat = categoryById(r.category);
          const share = Math.min(1, r.have / r.next);
          return (
            <article className="card highlight record" key={r.category} style={{ '--c': `var(--cat-${cat.id})` }}>
              <div className="rc-head">
                <span className="icon-ring" aria-hidden="true">
                  {cat.icon}
                </span>
              </div>
              <span className="hl-label">{cat.label}</span>
              <span className="hl-value">
                {fmt.formatNumber(r.e)}
                <small className="hl-unit"> {unit}</small>
              </span>
              <span className="hl-sub">
                {fmt.formatNumber(r.e)} days of {fmt.formatNumber(r.e)} {unit} or more
              </span>
              <div
                className="edd-bar"
                role="meter"
                aria-label={`Progress to ${r.next}`}
                aria-valuemin={0}
                aria-valuemax={r.next}
                aria-valuenow={r.have}
              >
                <span style={{ width: `${(share * 100).toFixed(1)}%` }} />
              </div>
              <span className="hl-sub">
                {fmt.formatNumber(r.need)} more {r.need === 1 ? 'day' : 'days'} of {fmt.formatNumber(r.next)} {unit}+ to
                reach {fmt.formatNumber(r.next)}
              </span>
              {r.byYear.length > 1 && (
                <ol className="rc-years" aria-label="Eddington number of each year">
                  {r.byYear.slice(0, YEARS_SHOWN).map((y) => (
                    <li key={y.year}>
                      <span className="rc-year">{y.year}</span>
                      <span className="rc-val">{fmt.formatNumber(y.e)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
