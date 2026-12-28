import { useMemo } from 'react';
import { t } from '../i18n/index.js';
import * as stats from '../lib/stats.js';
import * as fmt from '../lib/format.js';
import { buildInsight } from '../lib/insights.js';
import YearRing from './YearRing.jsx';
import SportsPanel, { splitUnit } from './SportsPanel.jsx';
import MonthlyChart from './MonthlyChart.jsx';
import Highlights from './Highlights.jsx';
import { DotMatrix, Sparkline, TickBars, WeekdayCircles } from './minis.jsx';
import { ArrowUpRight, Calendar, Clock, Mountain, Play, Pulse, Route, Sparkle } from './icons.jsx';
import { Delta } from './ui.jsx';
import YearStrip from './YearStrip.jsx';

const EVEREST_M = 8849;

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return t.dash.greeting[0];
  if (h >= 12 && h < 18) return t.dash.greeting[1];
  return t.dash.greeting[2];
}

function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function spanDays(first, last) {
  return Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1;
}

export default function DashboardView({ activities, years, year, onYear, dataEnd, sport, units, measure, filterBar, onCompare, onPlayStory }) {
  const list = useMemo(() => stats.forYear(activities, year), [activities, year]);
  const cmp = useMemo(() => stats.comparisonFor(activities, year, dataEnd), [activities, year, dataEnd]);
  const s = useMemo(() => stats.summarize(list), [list]);
  const p = useMemo(() => (cmp ? stats.summarize(cmp.activities) : null), [cmp]);

  const isAll = year === 'all';
  const storyYear = isAll ? years[0] : year;
  const days = isAll ? (s.firstDate ? spanDays(s.firstDate, s.lastDate) : 1) : stats.daysCovered(year, dataEnd);
  const weeksCovered = Math.max(1, Math.ceil(days / 7));
  const partial = !isAll && days < 365;
  const sportCount = new Set(list.map((a) => a.category)).size;

  const activityCount = fmt.countOf(s.count, 'activity');
  const sportsText = sport === 'all' ? fmt.countOf(sportCount, 'sport') : '';
  const summary = isAll
    ? t.dash.summaryAll(activityCount, fmt.countOf(years.length, 'year'))
    : partial
      ? t.dash.summarySoFar(year, activityCount, sportsText)
      : t.dash.summaryYear(year, activityCount, sportsText);

  const header = (
    <div className="page-head">
      <div>
        <h1>{t.dash.title}</h1>
        <p className="page-sub">
          {greeting()}. {summary}
        </p>
        <button type="button" className="story-cta" onClick={() => onPlayStory(storyYear)}>
          <span className="story-cta-icon" aria-hidden="true">
            <Play size={14} />
          </span>
          {t.dash.playStory(storyYear)}
        </button>
      </div>
      <YearStrip years={years} year={year} onYear={onYear} activities={activities} />
    </div>
  );

  if (!list.length) {
    return (
      <>
        {header}
        {filterBar}
        <section className="card empty">
          <p>{isAll ? t.ui.emptyAll : t.ui.empty(year)}</p>
        </section>
      </>
    );
  }

  return (
    <>
      {header}
      {filterBar}
      <DashboardBody
        list={list}
        cmp={cmp}
        s={s}
        p={p}
        year={year}
        days={days}
        weeksCovered={weeksCovered}
        dataEnd={dataEnd}
        sport={sport}
        units={units}
        measure={measure}
        onCompare={onCompare}
      />
    </>
  );
}

function DashboardBody({ list, cmp, s, p, year, days, weeksCovered, dataEnd, sport, units, measure, onCompare }) {
  const isAll = year === 'all';
  const vs = cmp ? t.ui.vs(cmp.year) : null;

  const buckets = useMemo(() => (isAll ? stats.byYearBuckets(list) : stats.byMonth(list)), [list, isAll]);
  const weeks = useMemo(() => stats.byWeek(list), [list]);
  const ringDays = useMemo(() => stats.byCalendarDay(list), [list]);
  const insight = useMemo(() => buildInsight({ list, cmp, units, sport }), [list, cmp, units, sport]);

  // Mini-chart inputs
  const distanceSeries = buckets.map((b) => b.total.distanceM);
  const elevationSeries = buckets.map((b) => b.total.elevationGainM);
  const timeTicks = isAll
    ? buckets.map((b) => b.total.durationS)
    : Array.from({ length: 27 }, (_, i) => weeks[2 * i].durationS + (weeks[2 * i + 1]?.durationS ?? 0));

  let activeCells;
  let activeCols;
  let activeCaption;
  if (isAll) {
    const months = new Set(list.map((a) => a.date.slice(0, 7)));
    const firstYear = list[0] ? Math.min(...list.map((a) => a.year)) : 0;
    const lastYear = Math.max(...list.map((a) => a.year));
    activeCells = [];
    for (let y = firstYear; y <= lastYear; y++) {
      for (let m = 1; m <= 12; m++) activeCells.push(months.has(`${y}-${String(m).padStart(2, '0')}`));
    }
    activeCols = 12;
    activeCaption = fmt.countOf(months.size, 'activeMonth');
  } else {
    activeCells = weeks.slice(0, 52).map((w) => w.count > 0);
    activeCols = 13;
    const activeWeeks = weeks.filter((w) => w.count > 0).length;
    activeCaption = t.dash.weeksActive(activeWeeks, Math.min(52, weeksCovered));
  }

  // Consistency card on the ring: active share of days plus the last 12 weeks.
  const activeDates = new Set(list.map((a) => a.date));
  const endDate = isAll ? s.lastDate : Number(dataEnd.slice(0, 4)) === year ? dataEnd : `${year}-12-31`;
  const gridStart = addDays(endDate, -83);
  const consistencyCells = [];
  for (let r = 0; r < 7; r++) for (let w = 0; w < 12; w++) consistencyCells.push(activeDates.has(addDays(gridStart, w * 7 + r)));
  const consistency = {
    share: s.activeDays / days,
    cells: consistencyCells,
    caption: t.dash.consistencyCaption,
  };

  const perWeek = (v) => v / weeksCovered;
  const streak = stats.longestStreakRange(list);
  const cmpDays = cmp ? (cmp.cutoff ? stats.dayOfYear(`${cmp.year}-${cmp.cutoff}`) : stats.daysCovered(cmp.year, dataEnd)) : null;

  const cards = [
    s.distanceM > 0 && {
      key: 'distance',
      icon: <Route />,
      title: t.dash.distance,
      delta: [s.distanceM, p?.distanceM],
      extra: t.dash.perWeek(fmt.formatDistance(perWeek(s.distanceM), units)),
      value: fmt.formatDistance(s.distanceM, units),
      viz: <Sparkline values={distanceSeries} />,
      open: () => onCompare('distance'),
    },
    {
      key: 'time',
      icon: <Clock />,
      title: t.dash.time,
      delta: [s.durationS, p?.durationS],
      extra: t.dash.perWeek(fmt.formatDuration(perWeek(s.durationS))),
      value: `${fmt.formatNumber(Math.round(s.durationS / 3600))} h`,
      viz: <TickBars values={timeTicks} />,
      open: () => onCompare('time'),
    },
    {
      key: 'count',
      icon: <Pulse />,
      title: t.dash.activities,
      delta: [s.count, p?.count],
      extra: activeCaption,
      value: fmt.formatNumber(s.count),
      viz: <DotMatrix cells={activeCells} cols={activeCols} />,
      open: () => onCompare('count'),
    },
    s.elevationGainM > 0 && {
      key: 'elevation',
      icon: <Mountain />,
      title: t.dash.elevation,
      delta: [s.elevationGainM, p?.elevationGainM],
      extra: t.dash.everest(fmt.formatNumber(s.elevationGainM / EVEREST_M, 1)),
      value: fmt.formatElevation(s.elevationGainM, units),
      viz: <Sparkline values={elevationSeries} />,
      open: () => onCompare(null),
    },
    {
      key: 'days',
      icon: <Calendar />,
      title: t.dash.activeDays,
      delta: [s.activeDays, p?.activeDays],
      extra: streak.length > 1 ? t.dash.streak(fmt.countOf(streak.length, 'day')) : null,
      value: fmt.formatNumber(s.activeDays),
      viz: <WeekdayCircles counts={stats.weekdayCounts(list)} />,
      open: () => onCompare(null),
    },
  ].filter(Boolean);

  const rhythm = {
    value: s.count / (days / 7),
    previous: p && cmpDays ? p.count / (cmpDays / 7) : null,
    previousLabel: cmp ? String(cmp.year) : '',
  };

  const columns = buckets.map((b) =>
    isAll
      ? { key: b.year, label: String(b.year), shortLabel: `’${String(b.year).slice(2)}`, detailLabel: String(b.year), cats: b.cats, total: b.total }
      : {
          key: b.month,
          label: fmt.monthShort(b.month),
          shortLabel: fmt.monthLetter(b.month),
          detailLabel: `${fmt.capitalize(fmt.monthLong(b.month))} ${year}`,
          cats: b.cats,
          total: b.total,
        },
  );

  return (
    <>
      <div className="dash-grid">
        <YearRing
          days={ringDays}
          title={isAll ? t.ui.allYears : String(year)}
          subtitle={fmt.countOf(s.activeDays, 'activeDay')}
          units={units}
          consistency={consistency}
        />
        <div className="cards-grid">
          <article className="metric-card insight-card">
            <div className="mc-top">
              <span className="icon-ring glass">
                <Sparkle />
              </span>
              <button type="button" className="arrow-btn light" aria-label={t.dash.compareYears} onClick={() => onCompare(measure)}>
                <ArrowUpRight />
              </button>
            </div>
            <h3 className="mc-title">{t.dash.insight}</h3>
            <p className="mc-sub">{!cmp ? t.dash.insightNone : cmp.cutoff ? t.dash.insightSame(cmp.year) : t.dash.insightYear(cmp.year)}</p>
            <div className="insight-text">
              {insight.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </article>
          {cards.map((c) => {
            const [num, unit] = splitUnit(c.value);
            return (
              <article className="metric-card" key={c.key}>
                <div className="mc-top">
                  <span className="icon-ring">{c.icon}</span>
                  <button type="button" className="arrow-btn" aria-label={t.dash.compareCard(c.title)} onClick={c.open}>
                    <ArrowUpRight />
                  </button>
                </div>
                <h3 className="mc-title">{c.title}</h3>
                <p className="mc-sub">
                  {vs && c.delta[1] ? (
                    <>
                      <Delta current={c.delta[0]} previous={c.delta[1]} /> {vs}
                      {c.extra ? ' · ' : ''}
                    </>
                  ) : null}
                  {c.extra}
                </p>
                <div className="mc-bottom">
                  <span className="mc-value">
                    {num}
                    {unit && <small>{unit}</small>}
                  </span>
                  <span className="mc-viz">{c.viz}</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <SportsPanel list={list} cmp={cmp} sport={sport} units={units} rhythm={rhythm} year={year} />

      <MonthlyChart title={isAll ? t.dash.yearByYear : t.dash.monthByMonth} columns={columns} measure={measure} units={units} />

      <Highlights list={list} year={year} units={units} />
    </>
  );
}
