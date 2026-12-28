// Everything the year story needs, computed from normalized activities
// (see garmin.js for the shape). Pure functions: no DOM, easy to test.

import { t } from '../i18n/index.js';
import { categoryById } from './categories.js';
import { countOf, formatNumber, formatPercent } from './format.js';
import * as stats from './stats.js';

const MARATHON_KM = 42.195;
const EARTH_KM = 40_075;
const EVEREST_M = 8849;
const EIFFEL_M = 330;

const hourOf = (a) => Number(a.start.slice(11, 13));

/** Monday = 0 ... Sunday = 6 */
export function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

const argmax = (arr, f) => arr.reduce((best, x, i) => (f(x) > f(arr[best]) ? i : best), 0);

/**
 * @param {object[]} all       every loaded activity (all years, all sports)
 * @param {number|'all'} year  the year to tell the story of, or everything (poster)
 * @param {string} dataEnd     newest date in the data ('YYYY-MM-DD')
 */
export function computeStory(all, year, dataEnd) {
  const list = stats.forYear(all, year);
  const summary = stats.summarize(list);
  const partial = Number(dataEnd.slice(0, 4)) === year && dataEnd.slice(5) < '12-31';
  const isAll = year === 'all';
  const firstDay = isAll && list.length ? stats.dayNumber(summary.firstDate) : 0;
  const daysSoFar = isAll ? stats.dayNumber(summary.lastDate) - firstDay + 1 : stats.daysCovered(year, dataEnd);

  // Per day, for the calendar
  const days = new Map();
  for (const a of list) {
    const d = days.get(a.date) ?? { durationS: 0, count: 0, cats: new Set() };
    d.durationS += a.durationS ?? 0;
    d.count += 1;
    d.cats.add(a.category);
    days.set(a.date, d);
  }

  // Sports, months, weekdays, hours
  const bySport = stats.byCategory(list).map((r) => ({ ...r, cat: categoryById(r.category) }));
  const byMonth = stats.byMonth(list).map((b) => ({ month: b.month, name: t.months[b.month - 1], ...b.total }));
  const byWeekday = t.weekdays.map((name, day) => ({ day, name, count: 0, durationS: 0 }));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  for (const a of list) {
    const wd = byWeekday[weekdayOf(a.date)];
    wd.count += 1;
    wd.durationS += a.durationS ?? 0;
    byHour[hourOf(a)].count += 1;
  }
  const busiestMonth = byMonth[argmax(byMonth, (m) => m.durationS)];
  const favWeekday = byWeekday[argmax(byWeekday, (d) => d.count)];
  const peakHour = byHour[argmax(byHour, (h) => h.count)];

  // Weeks with at least one activity, out of the weeks covered so far
  const totalWeeks = Math.max(1, Math.ceil(daysSoFar / 7));
  const activeWeeks = isAll
    ? new Set(list.map((a) => Math.floor((stats.dayNumber(a.date) - firstDay) / 7))).size
    : stats.byWeek(list).slice(0, totalWeeks).filter((w) => w.count > 0).length;

  // Standout activities
  const withDistance = list.filter((a) => categoryById(a.category).hasDistance && a.distanceM > 0);
  const topBy = withDistance.length >= 3 ? 'distance' : 'time';
  const top = (topBy === 'distance'
    ? [...withDistance].sort((a, b) => b.distanceM - a.distanceM)
    : [...list].sort((a, b) => (b.durationS ?? 0) - (a.durationS ?? 0))
  ).slice(0, 5);
  const biggestClimb = list.reduce((best, a) => ((a.elevationGainM ?? 0) > (best?.elevationGainM ?? 0) ? a : best), null);

  // Heartbeats, estimated from average heart rate x duration
  const withHr = list.filter((a) => a.avgHr && a.durationS);
  const heartbeats = withHr.reduce((sum, a) => sum + a.avgHr * (a.durationS / 60), 0);
  const heartbeatsCoverage = list.length ? withHr.length / list.length : 0;

  // Year over year, on the same dates when the year is still running
  const cmp = stats.comparisonFor(all, year, dataEnd);
  const previous = cmp && cmp.activities.length >= 5 ? { year: cmp.year, cutoff: cmp.cutoff, ...stats.summarize(cmp.activities) } : null;

  const km = summary.distanceM / 1000;
  const hours = summary.durationS / 3600;
  const story = {
    year,
    partial,
    dataEnd,
    daysSoFar,
    ...summary,
    streak: stats.longestStreakRange(list),
    days,
    bySport,
    topSport: bySport[0] ?? null,
    byMonth,
    busiestMonth,
    byWeekday,
    favWeekday,
    byHour,
    peakHour,
    activeWeeks,
    totalWeeks,
    top,
    topBy,
    biggestClimb,
    heartbeats,
    heartbeatsCoverage,
    previous,
    compare: {
      marathons: km / MARATHON_KM,
      earth: km / EARTH_KM,
      everests: summary.elevationGainM / EVEREST_M,
      eiffels: summary.elevationGainM / EIFFEL_M,
      days: hours / 24,
      movies: hours / 2,
    },
  };
  story.persona = persona(story, list);
  return story;
}

/** Picks the strongest of a set of playful "activity personalities". */
export function persona(s, list) {
  const n = list.length || 1;
  const share = (f) => list.filter(f).length / n;
  const early = share((a) => hourOf(a) < 9);
  const night = share((a) => hourOf(a) >= 18);
  const lunch = share((a) => hourOf(a) >= 11 && hourOf(a) < 14);
  const weekend = share((a) => weekdayOf(a.date) >= 5);
  const distanceKm = s.bySport.filter((r) => r.cat.hasDistance).reduce((sum, r) => sum + r.distanceM, 0) / 1000;
  const climbPerKm = distanceKm > 50 ? s.elevationGainM / distanceKm : 0;
  const variety = s.bySport.filter((r) => r.count / n >= 0.05).length;
  const consistency = s.activeWeeks / s.totalWeeks;
  const avgMin = s.count ? s.durationS / s.count / 60 : 0;

  const describe = (id, emoji, score, ...args) => ({ id, emoji, score, name: t.persona[id].name, line: t.persona[id].line(...args) });
  const ranked = [
    describe('early', '🌅', early / 0.4, formatPercent(early)),
    describe('night', '🦉', night / 0.4, formatPercent(night)),
    describe('lunch', '🥪', lunch / 0.3, formatPercent(lunch)),
    describe('weekend', '⚔️', weekend / 0.5, formatPercent(weekend)),
    describe('goat', '🐐', climbPerKm / 15, formatNumber(climbPerKm)),
    describe('multi', '🧩', variety / 3.5, variety),
    describe('metronome', '⏱️', consistency / 0.85, s.activeWeeks, s.totalWeeks),
    describe('endurance', '🔋', avgMin / 80, formatNumber(avgMin)),
    describe('streak', '🔥', s.streak.length / 21, countOf(s.streak.length, 'day')),
  ]
    .filter((p) => p.score >= 1)
    .sort((a, b) => b.score - a.score);
  const steady = describe('steady', '🌱', 1, countOf(s.count, 'session'), countOf(s.activeDays, 'activeDay'));
  return { main: ranked[0] ?? steady, badges: ranked.slice(1, 4) };
}

/** Upper bounds (seconds a day) of the calendar heatmap's bands, after "rest". */
const CALENDAR_BANDS = [30 * 60, 60 * 60, 120 * 60, Infinity];

/** 0 for a rest day, 1-4 for how long you moved that day. */
export function calendarLevel(durationS) {
  if (!durationS) return 0;
  return CALENDAR_BANDS.findIndex((max) => durationS <= max) + 1;
}

export const calendarLabels = () => [t.story.calendarRest, ...t.story.calendarBands];
