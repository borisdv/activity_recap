// The year story, one slide at a time. Slides with nothing to say are skipped.

import { useEffect, useState } from 'react';
import { t } from '../../i18n/index.js';
import * as fmt from '../../lib/format.js';
import { dominant } from '../../lib/ring.js';
import { Rich } from '../ui.jsx';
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

const pct = (v) => fmt.formatPercent(v);
/** Dictionary text with **bold** parts. */
const rich = (text) => <Rich text={text} as="b" />;
const lines = ([first, second]) => (
  <>
    {first}
    <br />
    {second}
  </>
);

function change(now, before) {
  if (!before) return { text: t.ui.isNew, up: true, arrow: '▲' };
  const ratio = (now - before) / before;
  const flat = Math.round(ratio * 100) === 0;
  return { text: fmt.formatChange(ratio), up: ratio >= 0, arrow: flat ? '' : ratio > 0 ? '▲' : '▼' };
}

/**
 * @returns {{ id: string, theme: string, color?: string, dur: number, content: JSX.Element }[]}
 */
export function buildSlides(s, units, actions, places) {
  const slides = [];
  const push = (id, theme, content, dur = 6500, color) => slides.push({ id, theme, content, dur, color });
  const imperial = units === 'imperial';
  const top = s.topSport;
  const sportColor = (category) => `var(--cat-${category})`;
  const hour = (h) => t.format.hour(h);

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
        {lines(s.partial ? t.story.titleSoFar : t.story.title)}
      </A>
      <A d={3} className="sub">
        {s.partial ? t.story.introSoFar : t.story.intro}
      </A>
      <A d={5} className="hint">
        {t.story.tap}
      </A>
      <div className="float-emoji" aria-hidden="true">
        {top ? top.cat.icon : '🏅'}
      </div>
    </>,
    5500,
  );

  /** The common "big number" slide: kicker, lead, number, noun, a comparison. */
  const numberSlide = (id, theme, { kicker, lead, value, decimals = 0, after, sub, extra, color }) =>
    push(
      id,
      theme,
      <>
        <A d={0} className="kicker">
          {kicker}
        </A>
        <A d={1} className="lead">
          {lead}
        </A>
        <Mega d={2} value={value} decimals={decimals} />
        <A d={3} className="lead">
          {after}
        </A>
        <A d={5} className="sub">
          {sub}
        </A>
        {extra}
      </>,
      6500,
      color,
    );

  /* 2. Count */
  numberSlide('count', 't-sport', {
    kicker: t.story.countKicker,
    lead: t.story.countLead,
    value: s.count,
    after: t.story.countAfter(fmt.nounFor(s.count, 'activity')),
    sub: rich(t.story.countSub(fmt.formatNumber(s.activeDays), pct(s.activeDays / s.daysSoFar), s.partial)),
    color: sportColor('running'),
  });

  /* 3. Time */
  const hours = s.durationS / 3600;
  const hourDigits = hours < 100 ? 1 : 0;
  const beats =
    s.heartbeatsCoverage >= 0.5 && s.heartbeats > 10_000
      ? Math.round(s.heartbeats / s.heartbeatsCoverage / 1000) * 1000
      : null;
  numberSlide('time', 't-sport', {
    kicker: t.story.timeKicker,
    lead: t.story.timeLead,
    value: hours,
    decimals: hourDigits,
    after: t.story.timeAfter(fmt.nounFor(hours, 'hour', hourDigits)),
    sub: (
      <>
        {rich(t.story.timeSub(fmt.countOf(s.compare.days, 'day', 1), fmt.countOf(Math.round(s.compare.movies), 'film')))}
        {beats && <> {rich(t.story.beats(fmt.formatNumber(beats)))}</>}
      </>
    ),
    color: sportColor('swimming'),
  });

  /* 4. Distance */
  if (s.distanceM > 1000) {
    const value = fmt.distanceValue(s.distanceM, units);
    const digits = value < 100 ? 1 : 0;
    const { earth, marathons } = s.compare;
    numberSlide('distance', 't-blue', {
      kicker: t.story.distanceKicker,
      lead: t.story.distanceLead,
      value,
      decimals: digits,
      after: t.story.unitAfter(fmt.nounFor(value, imperial ? 'mile' : 'kilometre', digits)),
      sub: (
        <>
          {rich(earth >= 1 ? t.story.earthLaps(fmt.formatNumber(earth, 1)) : t.story.earthShare(earth >= 0.01 ? pct(earth) : t.story.under1))}
          {marathons >= 1 && <> {rich(t.story.marathons(fmt.countOf(marathons, 'marathon', marathons < 10 ? 1 : 0)))}</>}
        </>
      ),
    });
  }

  /* 5. Elevation */
  if (s.elevationGainM >= 200) {
    const value = Math.round(imperial ? s.elevationGainM / FOOT : s.elevationGainM);
    const { everests, eiffels } = s.compare;
    numberSlide('elevation', 't-sport', {
      kicker: t.story.climbKicker,
      lead: t.story.climbLead,
      value,
      after: t.story.unitAfter(fmt.nounFor(value, imperial ? 'foot' : 'metre')),
      sub: rich(everests >= 1 ? t.story.everest(fmt.formatNumber(everests, 1)) : t.story.eiffel(fmt.countOf(eiffels, 'eiffel', eiffels < 10 ? 1 : 0))),
      extra: <div className="mountain" aria-hidden="true" />,
      color: sportColor('walking'),
    });
  }

  /* 6. Top sport */
  if (top) {
    const hoursText = (sec) => `${fmt.formatNumber(sec / 3600, sec < 36_000 ? 1 : 0)} h`;
    const rows = s.bySport.slice(0, 5).map((r) => ({
      key: r.category,
      icon: r.cat.icon,
      label: r.cat.label,
      value: r.durationS,
      valueText: hoursText(r.durationS),
      color: sportColor(r.category),
    }));
    const rest = s.bySport.slice(5).reduce((acc, r) => acc + r.durationS, 0);
    if (rest) rows.push({ key: 'rest', icon: '✨', label: t.story.rest, value: rest, valueText: hoursText(rest), color: 'var(--cat-other)' });
    const time = fmt.formatDuration(top.durationS);
    const sessions = fmt.countOf(top.count, 'session');
    push(
      'sports',
      't-sport',
      <>
        <A d={0} className="kicker">
          {t.story.sportKicker}
        </A>
        <A d={1} as="h2" className="big">
          <span aria-hidden="true">{top.cat.icon}</span> {top.cat.label}
        </A>
        <A d={2} className="sub">
          {rich(rows.length > 1 ? t.story.sportSub(time, sessions, pct(s.durationS ? top.durationS / s.durationS : 1)) : t.story.sportLoyal(time, sessions))}
        </A>
        {rows.length > 1 && (
          <A d={4} as="figure" className="viz">
            <figcaption>{t.story.hoursBySport}</figcaption>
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
        {t.story.monthKicker}
      </A>
      <A d={1} as="h2" className="big">
        {fmt.capitalize(bm.name)}
      </A>
      <A d={2} className="sub">
        {rich(t.story.monthSub(fmt.formatDuration(bm.durationS), fmt.countOf(bm.count, 'session')))}
      </A>
      <A d={3} as="figure" className="viz">
        <figcaption>{t.story.hoursPerMonth}</figcaption>
        <BarChart
          values={s.byMonth.map((m) => m.durationS / 3600)}
          labels={s.byMonth.map((m) => fmt.monthLetter(m.month))}
          highlight={bm.month - 1}
          peakLabel={`${fmt.formatNumber(bm.durationS / 3600)} h`}
          label={`${t.story.hoursPerMonth}: ${bm.name}`}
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
        {t.story.calendarKicker}
      </A>
      <A d={1} as="h2" className="big">
        <CountUp to={s.activeDays} /> {fmt.nounFor(s.activeDays, 'activeDay')}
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
        {t.story.rhythmKicker}
      </A>
      <A d={1} as="h2" className="big small">
        {lines(t.story.rhythmTitle(fw.day, hour(ph.hour)))}
      </A>
      <A d={2} as="figure" className="viz">
        <figcaption>{t.story.byWeekday}</figcaption>
        <BarChart
          values={s.byWeekday.map((d) => d.count)}
          labels={t.weekdaysShort}
          highlight={fw.day}
          peakLabel={String(fw.count)}
          height={120}
          label={`${t.story.byWeekday}: ${fw.name}`}
        />
        <figcaption>{t.story.byHour}</figcaption>
        <BarChart
          values={s.byHour.map((h) => h.count)}
          labels={s.byHour.map((h) => (h.hour % 6 === 0 ? t.format.hourTick(h.hour) : ''))}
          highlight={ph.hour}
          peakLabel={String(ph.count)}
          height={110}
          gap={2}
          label={`${t.story.byHour}: ${hour(ph.hour)}`}
        />
      </A>
    </>,
    9500,
  );

  /* 10. Places, from the activity names */
  if (places?.length >= 2) {
    const [first] = places;
    const countries = new Set(places.map((p) => p.country).filter(Boolean)).size;
    push(
      'places',
      't-ink',
      <>
        <A d={0} className="kicker">
          {t.story.placesKicker}
        </A>
        <A d={1} className="lead">
          {t.story.placesLead}
        </A>
        <Mega d={2} value={places.length} />
        <A d={3} className="lead">
          {t.story.placesAfter(fmt.nounFor(places.length, 'placeIn'))}
        </A>
        {countries > 0 && (
          <A d={4} className="sub">
            {rich(t.story.placesSub(fmt.countOf(countries, 'countryIn'), first.name, first.count))}
          </A>
        )}
        <A d={5} as="figure" className="viz">
          <figcaption>{t.story.placesChart}</figcaption>
          <RankBars
            rows={places.slice(0, 5).map((p) => ({
              key: p.key,
              icon: '📍',
              label: p.name,
              value: p.count,
              valueText: `${p.count}×`,
              color: sportColor(dominant(p.cats)),
            }))}
          />
        </A>
      </>,
      8500,
    );
  }

  /* 11. Streak */
  if (s.streak.length >= 3) {
    const st = s.streak;
    push(
      'streak',
      't-sport',
      <>
        <A d={0} className="kicker">
          {t.story.streakKicker}
        </A>
        <Mega d={1} value={st.length} />
        <A d={2} className="lead">
          {t.story.streakAfter(fmt.nounFor(st.length, 'day'))}
        </A>
        <A d={4} className="sub">
          {rich(t.story.streakSub(fmt.formatDate(st.start), fmt.formatDate(st.end)))} {t.story.quips[st.length >= 30 ? 2 : st.length >= 14 ? 1 : 0]}
        </A>
        <A d={3} as="div" className="flames">
          <span aria-hidden="true">{'🔥'.repeat(Math.min(st.length, 7))}</span>
        </A>
      </>,
      6500,
      sportColor('running'),
    );
  }

  /* 12. Greatest hits */
  if (s.top.length >= 3) {
    const byDistance = s.topBy === 'distance';
    push(
      'hits',
      't-sport',
      <>
        <A d={0} className="kicker">
          {t.story.hitsKicker}
        </A>
        <A d={1} as="h2" className="big small">
          {byDistance ? t.story.hitsDistance(s.top.length) : t.story.hitsTime(s.top.length)}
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

  /* 13. Biggest climb */
  const bc = s.biggestClimb;
  if (bc && bc.elevationGainM >= 400) {
    push(
      'climb',
      't-blue',
      <>
        <A d={0} className="kicker">
          {t.story.bigClimbKicker}
        </A>
        <A d={1} as="h2" className="big small">
          {bc.title}
        </A>
        <Mega d={2} value={imperial ? bc.elevationGainM / FOOT : bc.elevationGainM} unit={imperial ? 'ft' : 'm'} />
        <A d={4} className="sub">
          {fmt.formatLongDate(bc.date)}
          {bc.distanceM ? ` · ${fmt.formatDistance(bc.distanceM, units)}` : ''} · {fmt.formatDuration(bc.durationS)}. {t.story.bigClimbTail}
        </A>
        <div className="mountain" aria-hidden="true" />
      </>,
    );
  }

  /* 14. Year over year */
  if (s.previous) {
    const p = s.previous;
    const rows = [
      [t.story.yoyRows.count, fmt.formatNumber(p.count), fmt.formatNumber(s.count), change(s.count, p.count)],
      [t.story.yoyRows.time, fmt.formatDuration(p.durationS), fmt.formatDuration(s.durationS), change(s.durationS, p.durationS)],
    ];
    if (s.distanceM > 1000 || p.distanceM > 1000) {
      rows.push([t.story.yoyRows.distance, fmt.formatDistance(p.distanceM, units), fmt.formatDistance(s.distanceM, units), change(s.distanceM, p.distanceM)]);
    }
    if (s.elevationGainM >= 200 || p.elevationGainM >= 200) {
      rows.push([t.story.yoyRows.climb, fmt.formatElevation(p.elevationGainM, units), fmt.formatElevation(s.elevationGainM, units), change(s.elevationGainM, p.elevationGainM)]);
    }
    const main = change(s.durationS, p.durationS);
    push(
      'yoy',
      't-blue',
      <>
        <A d={0} className="kicker">
          {t.story.yoyKicker(s.year, p.year, p.cutoff ? fmt.formatMonthDay(p.cutoff) : '')}
        </A>
        <A d={1} as="h2" className="big small">
          {main.up ? t.story.yoyUp(main.text) : s.partial ? t.story.yoyDownSoFar : t.story.yoyDown}
        </A>
        <A d={2} className="sub">
          {main.up ? t.story.yoySubUp : t.story.yoySubDown(main.text)}
        </A>
        <A d={3} as="table" className="yoy">
          <thead>
            <tr>
              <th>
                <span className="sr-only">{t.ui.measure}</span>
              </th>
              <th>{p.year}</th>
              <th>{s.year}</th>
              <th>
                <span className="sr-only">{t.story.change}</span>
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
                  <span aria-hidden="true">{ch.arrow}</span> {ch.text}
                </td>
              </tr>
            ))}
          </tbody>
        </A>
      </>,
      8500,
    );
  }

  /* 15. Personality */
  const pm = s.persona.main;
  push(
    'persona',
    't-peach',
    <>
      <A d={0} className="kicker">
        {t.story.personaKicker}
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
          <span className="badges-label">{t.story.hints}</span>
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

  /* 16. Summary card */
  push('summary', 't-ink', <SummaryCard s={s} units={units} actions={actions} />, Infinity);

  return slides;
}

export function summaryCells(s, units) {
  const c = t.story.cells;
  return [
    [c.count, fmt.formatNumber(s.count)],
    [c.hours, fmt.formatNumber(s.durationS / 3600)],
    s.distanceM > 1000 ? [c.distance, fmt.formatDistance(s.distanceM, units)] : [c.days, fmt.formatNumber(s.activeDays)],
    s.elevationGainM >= 200 ? [c.climb, fmt.formatElevation(s.elevationGainM, units)] : [c.streak, fmt.countOf(s.streak.length, 'day')],
    [c.sport, s.topSport ? s.topSport.cat.label : '–'],
    [c.month, fmt.capitalize(s.busiestMonth.name)],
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
          <span>{s.partial ? `${s.year} ${t.ui.soFar}` : s.year}</span>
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
              <dd className={v.length > 9 && /^\D+$/.test(v) ? 'long' : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
      </A>
      <A d={2} as="div" className="story-actions">
        <button type="button" className="story-btn primary" onClick={actions.save} disabled={actions.busy}>
          {actions.busy ? t.story.saving : t.story.save}
        </button>
        {actions.canShare && (
          <button type="button" className="story-btn" onClick={actions.share} disabled={actions.busy}>
            {t.story.share}
          </button>
        )}
        <button type="button" className="story-btn" onClick={actions.replay}>
          {t.story.replay}
        </button>
        <button type="button" className="story-btn ghost" onClick={actions.close}>
          {t.story.closeShort}
        </button>
      </A>
    </>
  );
}
