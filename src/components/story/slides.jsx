// The year story, one slide at a time. Slides with nothing to say are skipped.

import { useEffect, useState } from 'react';
import * as fmt from '../../lib/format.js';
import { BarChart, CalendarHeat, RankBars } from './charts.jsx';

const FOOT = 0.3048;
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** An element that rises in after `d` beats when its slide appears. */
function A({ d = 0, as: Tag = 'p', className = '', style, children }) {
  return (
    <Tag className={`a ${className}`} style={{ '--d': d, ...style }}>
      {children}
    </Tag>
  );
}

/** Counts up from zero when it mounts (i.e. when its slide is shown). */
function CountUp({ to, decimals = 0 }) {
  const [value, setValue] = useState(prefersReducedMotion() ? to : 0);
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    let raf;
    const t0 = performance.now() + 250;
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 1300));
      setValue(to * (1 - (1 - k) ** 4));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{fmt.formatNumber(value, decimals)}</>;
}

/** A huge headline number, sized by its final length so 12,345 fits as well as 42. */
function Mega({ d, value, decimals = 0, unit }) {
  const len = Math.max(3, fmt.formatNumber(value, decimals).length + (unit ? 1 : 0));
  return (
    <A d={d} as="h2" className="mega" style={{ '--len': len }}>
      <CountUp to={value} decimals={decimals} />
      {unit && <span className="unit">{unit}</span>}
    </A>
  );
}

const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);
const pct = (v) => `${Math.round(v * 100)}%`;

function change(now, before) {
  if (!before) return { text: 'new', up: true };
  const ch = (now - before) / before;
  return { text: `${ch >= 0 ? '+' : '−'}${Math.abs(Math.round(ch * 100))}%`, up: ch >= 0 };
}

function hourLabel(h) {
  if (h === 0) return '12 am';
  if (h === 12) return '12 pm';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

const longDate = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
};

/**
 * @returns {{ id: string, theme: string, color?: string, dur: number, content: JSX.Element }[]}
 */
export function buildSlides(s, units, actions) {
  const slides = [];
  const push = (id, theme, content, dur = 6500, color) => slides.push({ id, theme, content, dur, color });
  const imperial = units === 'imperial';
  const top = s.topSport;
  const sportColor = (category) => `var(--cat-${category})`;

  /* 1. Intro */
  push(
    'intro',
    't-ink',
    <>
      <A d={0} className="kicker">
        activity recap
      </A>
      <A d={1} as="h2" className="mega" style={{ '--len': 4 }}>
        {s.year}
      </A>
      <A d={2} className="title">
        {s.partial ? (
          <>
            Your year
            <br />
            so far.
          </>
        ) : (
          <>
            Your year
            <br />
            in motion.
          </>
        )}
      </A>
      <A d={3} className="sub">
        {s.partial ? "The year isn't over, but it's already a good story." : "Ready to relive it? Let's go."}
      </A>
      <A d={5} className="hint">
        Tap to continue →
      </A>
      <div className="float-emoji" aria-hidden="true">
        {top ? top.cat.icon : '🏅'}
      </div>
    </>,
    5500,
  );

  /* 2. Count */
  push(
    'count',
    't-sport',
    <>
      <A d={0} className="kicker">
        First things first
      </A>
      <A d={1} className="lead">
        You showed up
      </A>
      <Mega d={2} value={s.count} />
      <A d={3} className="lead">
        {plural(s.count, 'time', 'times')}.
      </A>
      <A d={5} className="sub">
        Across <b>{fmt.formatNumber(s.activeDays)}</b> different days: <b>{pct(s.activeDays / s.daysSoFar)}</b> of{' '}
        {s.partial ? 'the year so far' : 'the year'}.
      </A>
    </>,
    6500,
    sportColor('running'),
  );

  /* 3. Time */
  const hours = s.durationS / 3600;
  const beats =
    s.heartbeatsCoverage >= 0.5 && s.heartbeats > 10_000
      ? Math.round(s.heartbeats / s.heartbeatsCoverage / 1000) * 1000
      : null;
  push(
    'time',
    't-sport',
    <>
      <A d={0} className="kicker">
        Time well spent
      </A>
      <A d={1} className="lead">
        You spent
      </A>
      <Mega d={2} value={hours} decimals={hours < 100 ? 1 : 0} />
      <A d={3} className="lead">
        hours on the move.
      </A>
      <A d={5} className="sub">
        That's <b>{fmt.formatNumber(s.compare.days, 1)} full days</b>, or about {fmt.formatNumber(Math.round(s.compare.movies))}{' '}
        films back to back.
        {beats && (
          <>
            {' '}
            Your heart beat roughly <b>{fmt.formatNumber(beats)}</b> times along the way.
          </>
        )}
      </A>
    </>,
    6500,
    sportColor('swimming'),
  );

  /* 4. Distance */
  if (s.distanceM > 1000) {
    const value = fmt.distanceValue(s.distanceM, units);
    const earth =
      s.compare.earth >= 1 ? (
        <>
          You could have circled the Earth <b>{fmt.formatNumber(s.compare.earth, 1)}×</b>.
        </>
      ) : (
        <>
          That's <b>{s.compare.earth >= 0.01 ? pct(s.compare.earth) : 'under 1%'}</b> of the way around the Earth.
        </>
      );
    push(
      'distance',
      't-blue',
      <>
        <A d={0} className="kicker">
          The distance
        </A>
        <A d={1} className="lead">
          You covered
        </A>
        <Mega d={2} value={value} decimals={value < 100 ? 1 : 0} />
        <A d={3} className="lead">
          {imperial ? 'miles.' : 'kilometres.'}
        </A>
        <A d={5} className="sub">
          {earth}
          {s.compare.marathons >= 1 && (
            <>
              {' '}
              Or <b>{fmt.formatNumber(s.compare.marathons, s.compare.marathons < 10 ? 1 : 0)} marathons</b>, end to end.
            </>
          )}
        </A>
      </>,
    );
  }

  /* 5. Elevation */
  if (s.elevationGainM >= 200) {
    push(
      'elevation',
      't-sport',
      <>
        <A d={0} className="kicker">
          Up, up and up
        </A>
        <A d={1} className="lead">
          You climbed
        </A>
        <Mega d={2} value={imperial ? s.elevationGainM / FOOT : s.elevationGainM} />
        <A d={3} className="lead">
          {imperial ? 'feet.' : 'metres.'}
        </A>
        <A d={5} className="sub">
          {s.compare.everests >= 1 ? (
            <>
              That's <b>Mount Everest {fmt.formatNumber(s.compare.everests, 1)}×</b>, from sea level.
            </>
          ) : (
            <>
              That's <b>{fmt.formatNumber(s.compare.eiffels, s.compare.eiffels < 10 ? 1 : 0)} Eiffel Towers</b>, stacked.
            </>
          )}
        </A>
        <div className="mountain" aria-hidden="true" />
      </>,
      6500,
      sportColor('walking'),
    );
  }

  /* 6. Top sport */
  if (top) {
    const rows = s.bySport.slice(0, 5).map((r) => ({
      key: r.category,
      icon: r.cat.icon,
      label: r.cat.label,
      value: r.durationS,
      valueText: `${fmt.formatNumber(r.durationS / 3600, r.durationS < 36_000 ? 1 : 0)} h`,
      color: sportColor(r.category),
    }));
    const rest = s.bySport.slice(5);
    if (rest.length) {
      const t = rest.reduce((acc, r) => acc + r.durationS, 0);
      rows.push({ key: 'rest', icon: '✨', label: 'Everything else', value: t, valueText: `${fmt.formatNumber(t / 3600, 1)} h`, color: 'var(--cat-other)' });
    }
    const share = s.durationS ? top.durationS / s.durationS : 1;
    push(
      'sports',
      't-sport',
      <>
        <A d={0} className="kicker">
          Your top sport
        </A>
        <A d={1} as="h2" className="big">
          <span aria-hidden="true">{top.cat.icon}</span> {top.cat.label}
        </A>
        <A d={2} className="sub">
          <b>{fmt.formatDuration(top.durationS)}</b> over {fmt.formatNumber(top.count)} {plural(top.count, 'session')}
          {rows.length > 1 ? `: ${pct(share)} of all your time.` : '. Loyal to the core.'}
        </A>
        {rows.length > 1 && (
          <A d={4} as="figure" className="viz">
            <figcaption>Hours by sport</figcaption>
            <RankBars rows={rows} />
          </A>
        )}
      </>,
      rows.length > 1 ? 8500 : 6000,
      sportColor(top.category),
    );
  }

  /* 7. Months */
  const bm = s.busiestMonth;
  push(
    'months',
    't-ink',
    <>
      <A d={0} className="kicker">
        Peak season
      </A>
      <A d={1} as="h2" className="big">
        {bm.name}
      </A>
      <A d={2} className="sub">
        was your biggest month: <b>{fmt.formatDuration(bm.durationS)}</b> across {bm.count} {plural(bm.count, 'session')}.
      </A>
      <A d={3} as="figure" className="viz">
        <figcaption>Hours per month</figcaption>
        <BarChart
          values={s.byMonth.map((m) => m.durationS / 3600)}
          labels={s.byMonth.map((m) => m.name[0])}
          highlight={bm.month - 1}
          peakLabel={`${fmt.formatNumber(bm.durationS / 3600)} h`}
          label={`Hours per month. Busiest: ${bm.name}.`}
        />
      </A>
    </>,
    8500,
  );

  /* 8. Calendar */
  push(
    'calendar',
    't-ink',
    <>
      <A d={0} className="kicker">
        Every day, accounted for
      </A>
      <A d={1} as="h2" className="big">
        <CountUp to={s.activeDays} /> active {plural(s.activeDays, 'day')}
      </A>
      <A d={2} as="figure" className="viz">
        <CalendarHeat story={s} />
      </A>
    </>,
    10_000,
  );

  /* 9. Rhythm */
  const fw = s.favWeekday;
  const ph = s.peakHour;
  push(
    'rhythm',
    't-light',
    <>
      <A d={0} className="kicker">
        Your rhythm
      </A>
      <A d={1} as="h2" className="big small">
        A {fw.name},
        <br />
        {hourLabel(ph.hour)} kind of athlete.
      </A>
      <A d={2} as="figure" className="viz">
        <figcaption>Sessions by weekday</figcaption>
        <BarChart
          values={s.byWeekday.map((d) => d.count)}
          labels={s.byWeekday.map((d) => d.name.slice(0, 3))}
          highlight={fw.day}
          peakLabel={String(fw.count)}
          height={120}
          label={`Sessions by weekday. Most: ${fw.name}.`}
        />
        <figcaption>Sessions by start time</figcaption>
        <BarChart
          values={s.byHour.map((h) => h.count)}
          labels={s.byHour.map((h) => (h.hour % 6 === 0 ? hourLabel(h.hour).replace(' ', '') : ''))}
          highlight={ph.hour}
          peakLabel={String(ph.count)}
          height={110}
          gap={2}
          label={`Sessions by start hour. Most: ${hourLabel(ph.hour)}.`}
        />
      </A>
    </>,
    9500,
  );

  /* 10. Streak */
  if (s.streak.length >= 3) {
    const st = s.streak;
    const quip = st.length >= 30 ? 'Absolutely relentless.' : st.length >= 14 ? "That's real commitment." : 'Momentum is a superpower.';
    push(
      'streak',
      't-sport',
      <>
        <A d={0} className="kicker">
          Longest streak
        </A>
        <Mega d={1} value={st.length} />
        <A d={2} className="lead">
          days in a row.
        </A>
        <A d={4} className="sub">
          From <b>{fmt.formatDate(st.start)}</b> to <b>{fmt.formatDate(st.end)}</b>, you didn't miss a single day. {quip}
        </A>
        <A d={3} as="div" className="flames">
          <span aria-hidden="true">{'🔥'.repeat(Math.min(st.length, 7))}</span>
        </A>
      </>,
      6500,
      sportColor('running'),
    );
  }

  /* 11. Greatest hits */
  if (s.top.length >= 3) {
    const byDistance = s.topBy === 'distance';
    push(
      'hits',
      't-sport',
      <>
        <A d={0} className="kicker">
          Your greatest hits
        </A>
        <A d={1} as="h2" className="big small">
          {byDistance ? 'Your 5 longest efforts' : 'Your 5 longest sessions'}
        </A>
        <ol className="hits">
          {s.top.map((a, i) => (
            <A key={a.id} d={2 + i * 0.6} as="li">
              <span className="hit-n">{i + 1}</span>
              <span className="hit-body">
                <span className="hit-name">{a.title}</span>
                <span className="hit-meta">
                  {fmt.formatDate(a.date)} · {fmt.formatDuration(a.durationS)}
                  {a.elevationGainM >= 50 ? ` · ↑ ${fmt.formatElevation(a.elevationGainM, units)}` : ''}
                </span>
              </span>
              <span className="hit-val">
                {byDistance ? fmt.formatCategoryDistance(a.distanceM, units, a.category) : fmt.formatDuration(a.durationS)}
              </span>
            </A>
          ))}
        </ol>
      </>,
      9000,
      sportColor('winter'),
    );
  }

  /* 12. Biggest climb */
  const bc = s.biggestClimb;
  if (bc && bc.elevationGainM >= 400) {
    push(
      'climb',
      't-blue',
      <>
        <A d={0} className="kicker">
          Your biggest climb
        </A>
        <A d={1} as="h2" className="big small">
          {bc.title}
        </A>
        <Mega d={2} value={imperial ? bc.elevationGainM / FOOT : bc.elevationGainM} unit={imperial ? 'ft' : 'm'} />
        <A d={4} className="sub">
          {longDate(bc.date)}
          {bc.distanceM ? ` · ${fmt.formatDistance(bc.distanceM, units)}` : ''} · {fmt.formatDuration(bc.durationS)}. Your legs still
          remember.
        </A>
        <div className="mountain" aria-hidden="true" />
      </>,
    );
  }

  /* 13. Year over year */
  if (s.previous) {
    const p = s.previous;
    const rows = [
      ['Activities', fmt.formatNumber(p.count), fmt.formatNumber(s.count), change(s.count, p.count)],
      ['Time', fmt.formatDuration(p.durationS), fmt.formatDuration(s.durationS), change(s.durationS, p.durationS)],
    ];
    if (s.distanceM > 1000 || p.distanceM > 1000) {
      rows.push(['Distance', fmt.formatDistance(p.distanceM, units), fmt.formatDistance(s.distanceM, units), change(s.distanceM, p.distanceM)]);
    }
    if (s.elevationGainM >= 200 || p.elevationGainM >= 200) {
      rows.push(['Climbing', fmt.formatElevation(p.elevationGainM, units), fmt.formatElevation(s.elevationGainM, units), change(s.elevationGainM, p.elevationGainM)]);
    }
    const main = change(s.durationS, p.durationS);
    push(
      'yoy',
      't-blue',
      <>
        <A d={0} className="kicker">
          {s.year} vs {p.year}
          {p.cutoff ? `, both up to ${fmt.formatMonthDay(p.cutoff)}` : ''}
        </A>
        <A d={1} as="h2" className="big small">
          {main.up ? `${main.text} more time on the move.` : s.partial ? 'Not quite there yet.' : 'Quality over quantity.'}
        </A>
        <A d={2} className="sub">
          {main.up ? 'You levelled up. The tale of the tape:' : `That's ${main.text} on time. The tale of the tape:`}
        </A>
        <A d={3} as="table" className="yoy">
          <thead>
            <tr>
              <th>
                <span className="sr-only">Measure</span>
              </th>
              <th>{p.year}</th>
              <th>{s.year}</th>
              <th>
                <span className="sr-only">Change</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, before, now, ch]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{before}</td>
                <td>
                  <b>{now}</b>
                </td>
                <td className="chg">
                  <span aria-hidden="true">{ch.up ? '▲' : '▼'}</span> {ch.text}
                </td>
              </tr>
            ))}
          </tbody>
        </A>
      </>,
      8500,
    );
  }

  /* 14. Personality */
  const pm = s.persona.main;
  push(
    'persona',
    't-peach',
    <>
      <A d={0} className="kicker">
        Your activity personality is…
      </A>
      <div className="persona-emoji" aria-hidden="true">
        {pm.emoji}
      </div>
      <A d={3} as="h2" className="big">
        {pm.name}
      </A>
      <A d={4} className="sub">
        {pm.line}
      </A>
      {s.persona.badges.length > 0 && (
        <A d={6} as="div" className="badges">
          <span className="badges-label">With hints of</span>
          {s.persona.badges.map((b) => (
            <span className="badge" key={b.id}>
              {b.emoji} {b.name}
            </span>
          ))}
        </A>
      )}
    </>,
    8000,
  );

  /* 15. Summary card */
  push('summary', 't-ink', <SummaryCard s={s} units={units} actions={actions} />, Infinity);

  return slides;
}

export function summaryCells(s, units) {
  return [
    ['Activities', fmt.formatNumber(s.count)],
    ['Hours', fmt.formatNumber(s.durationS / 3600)],
    s.distanceM > 1000 ? ['Distance', fmt.formatDistance(s.distanceM, units)] : ['Active days', fmt.formatNumber(s.activeDays)],
    s.elevationGainM >= 200 ? ['Climbed', fmt.formatElevation(s.elevationGainM, units)] : ['Best streak', `${s.streak.length} d`],
    ['Top sport', s.topSport ? s.topSport.cat.label : '–'],
    ['Best month', s.busiestMonth.name],
  ];
}

function SummaryCard({ s, units, actions }) {
  return (
    <>
      <A d={0} as="div" className="summary-card">
        <div className="card-head">
          <span>
            activity <span className="light">recap</span>
          </span>
          <span>{s.partial ? `${s.year} so far` : s.year}</span>
        </div>
        <div className="card-persona">
          <span className="card-emoji" aria-hidden="true">
            {s.persona.main.emoji}
          </span>
          <span>{s.persona.main.name}</span>
        </div>
        <dl className="card-grid">
          {summaryCells(s, units).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </A>
      <A d={2} as="div" className="story-actions">
        <button type="button" className="story-btn primary" onClick={actions.save} disabled={actions.busy}>
          {actions.busy ? 'Saving…' : 'Save image'}
        </button>
        {actions.canShare && (
          <button type="button" className="story-btn" onClick={actions.share} disabled={actions.busy}>
            Share
          </button>
        )}
        <button type="button" className="story-btn" onClick={actions.replay}>
          Replay
        </button>
        <button type="button" className="story-btn ghost" onClick={actions.close}>
          Close
        </button>
      </A>
    </>
  );
}
