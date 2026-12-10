// Everything the year story needs, computed from normalized activities
// (see garmin.js for the shape). Pure functions: no DOM, easy to test.

import { categoryById } from './categories.js';
import * as stats from './stats.js';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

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
 * @param {number} year        the year to tell the story of
 * @param {string} dataEnd     newest date in the data ('YYYY-MM-DD')
 */
export function computeStory(all, year, dataEnd) {
  const list = stats.forYear(all, year);
  const summary = stats.summarize(list);
  const partial = Number(dataEnd.slice(0, 4)) === year && dataEnd.slice(5) < '12-31';
  const daysSoFar = stats.daysCovered(year, dataEnd);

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
  const byMonth = stats.byMonth(list).map((b) => ({ month: b.month, name: MONTHS[b.month - 1], ...b.total }));
  const byWeekday = WEEKDAYS.map((name, day) => ({ day, name, count: 0, durationS: 0 }));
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
  const activeWeeks = stats.byWeek(list).slice(0, totalWeeks).filter((w) => w.count > 0).length;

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
  const pct = (v) => Math.round(v * 100);
  const early = share((a) => hourOf(a) < 9);
  const night = share((a) => hourOf(a) >= 18);
  const lunch = share((a) => hourOf(a) >= 11 && hourOf(a) < 14);
  const weekend = share((a) => weekdayOf(a.date) >= 5);
  const distanceKm = s.bySport.filter((r) => r.cat.hasDistance).reduce((t, r) => t + r.distanceM, 0) / 1000;
  const climbPerKm = distanceKm > 50 ? s.elevationGainM / distanceKm : 0;
  const variety = s.bySport.filter((r) => r.count / n >= 0.05).length;
  const consistency = s.activeWeeks / s.totalWeeks;
  const avgMin = s.count ? s.durationS / s.count / 60 : 0;

  const all = [
    { id: 'early', emoji: '🌅', name: 'The Early Bird', score: early / 0.4,
      line: `${pct(early)}% of your sessions started before 9 am. While the world hit snooze, you hit start.` },
    { id: 'night', emoji: '🦉', name: 'The Night Owl', score: night / 0.4,
      line: `${pct(night)}% of your sessions started after 6 pm. Sunset is your starting gun.` },
    { id: 'lunch', emoji: '🥪', name: 'The Lunch Break Legend', score: lunch / 0.3,
      line: `${pct(lunch)}% of your sessions happened between 11 and 2. Who needs a sit-down lunch?` },
    { id: 'weekend', emoji: '⚔️', name: 'The Weekend Warrior', score: weekend / 0.5,
      line: `${pct(weekend)}% of everything you did landed on a Saturday or Sunday.` },
    { id: 'goat', emoji: '🐐', name: 'The Mountain Goat', score: climbPerKm / 15,
      line: `You climbed about ${Math.round(climbPerKm)} m for every kilometre. Flat routes? Never heard of them.` },
    { id: 'multi', emoji: '🧩', name: 'The Multisport Maverick', score: variety / 3.5,
      line: `${variety} different sports made up a real chunk of your year. Why pick just one?` },
    { id: 'metronome', emoji: '⏱️', name: 'The Metronome', score: consistency / 0.85,
      line: `You were active in ${s.activeWeeks} of ${s.totalWeeks} weeks. Rain or shine, you showed up.` },
    { id: 'endurance', emoji: '🔋', name: 'The Endurance Engine', score: avgMin / 80,
      line: `Your average session lasted ${Math.round(avgMin)} minutes. Warm-ups are for other people.` },
    { id: 'streak', emoji: '🔥', name: 'The Streak Keeper', score: s.streak.length / 21,
      line: `${s.streak.length} days in a row. Breaking the chain was not an option.` },
  ];
  const ranked = all.filter((p) => p.score >= 1).sort((a, b) => b.score - a.score);
  const main = ranked[0] ?? {
    id: 'steady',
    emoji: '🌱',
    name: 'The Steady Mover',
    score: 1,
    line: `${s.count} sessions over ${s.activeDays} active days. Not flashy, just quietly getting it done.`,
  };
  return { main, badges: ranked.slice(1, 4) };
}

/** Minutes-per-day bands for the calendar heatmap. */
export const CALENDAR_LEVELS = [
  { max: 0, label: 'Rest' },
  { max: 30 * 60, label: '<30m' },
  { max: 60 * 60, label: '30–60m' },
  { max: 120 * 60, label: '1–2h' },
  { max: Infinity, label: '2h+' },
];

export function calendarLevel(durationS) {
  if (!durationS) return 0;
  return Math.max(1, CALENDAR_LEVELS.findIndex((l) => durationS <= l.max));
}
