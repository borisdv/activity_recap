// Year goals and the year-end forecast.
//
// Values are kept in canonical units (metres, seconds or a count) so a goal
// means the same thing after switching between km and mi. The schedule is a
// straight line from Jan 1 to Dec 31, as in most training apps.

import { distanceValue } from './format.js';
import { dayIndex, dayOfYear, daysCovered } from './stats.js';

const MILE = 1609.344;
const DAY_MS = 86_400_000;

export function canonicalValue(a, measure) {
  if (measure === 'distance') return a.distanceM ?? 0;
  if (measure === 'time') return a.durationS ?? 0;
  return 1;
}

/** Canonical value -> display units (km or mi, hours, count). */
export function toDisplay(value, measure, units) {
  if (measure === 'distance') return distanceValue(value, units);
  if (measure === 'time') return value / 3600;
  return value;
}

/** Display units -> canonical value. */
export function fromDisplay(value, measure, units) {
  if (measure === 'distance') return value * (units === 'imperial' ? MILE : 1000);
  if (measure === 'time') return value * 3600;
  return value;
}

export function daysInYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

/** 1-based day of `year` -> 'YYYY-MM-DD'. */
export function dateOfDay(year, day) {
  return new Date((dayIndex(`${year}-01-01`) + day - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** A friendly round target near `value` (display units): 1,960 -> 1,950, 433 -> 430. */
export function roundGoal(value) {
  if (!(value > 0)) return 0;
  const step = value >= 2000 ? 100 : value >= 500 ? 50 : value >= 100 ? 10 : value >= 20 ? 5 : 1;
  return Math.max(step, Math.round(value / step) * step);
}

/**
 * Where a year stands against a straight-line schedule.
 *
 * @param {object} p
 * @param {object[]} p.list   the year's activities (already filtered by sport)
 * @param {number} p.year
 * @param {string} p.asOf     'YYYY-MM-DD' the data runs to; later days are still to come
 * @param {'distance'|'time'|'count'} p.measure
 * @param {number|null} p.goal  canonical target, or null for the forecast only
 */
export function yearProgress({ list, year, asOf, measure, goal = null }) {
  const totalDays = daysInYear(year);
  const elapsed = daysCovered(year, asOf);
  const cumulative = new Array(totalDays).fill(0);
  for (const a of list) if (a.year === year) cumulative[dayOfYear(a.date) - 1] += canonicalValue(a, measure);
  for (let i = 1; i < totalDays; i++) cumulative[i] += cumulative[i - 1];

  const done = cumulative[elapsed - 1];
  const finished = elapsed >= totalDays;
  const perDay = done / elapsed;
  const result = {
    year,
    totalDays,
    elapsed,
    yearShare: elapsed / totalDays,
    finished,
    done,
    perWeek: perDay * 7,
    projected: finished ? done : perDay * totalDays,
    cumulative,
    goal: null,
  };
  if (!(goal > 0)) return result;

  const expected = (goal * elapsed) / totalDays;
  const reached = cumulative.findIndex((v, i) => i < elapsed && v >= goal);
  const daysLeft = totalDays - elapsed;
  // The day the current average would reach the goal, if it's still this year.
  const etaDay = perDay > 0 ? Math.ceil(goal / perDay) : null;
  return {
    ...result,
    goal,
    share: done / goal,
    expected,
    ahead: done - expected,
    reachedOn: reached >= 0 ? dateOfDay(year, reached + 1) : null,
    daysLeft,
    neededPerWeek: daysLeft > 0 && done < goal ? (goal - done) / (daysLeft / 7) : 0,
    onTrack: result.projected >= goal,
    etaDate: reached < 0 && etaDay != null && etaDay <= totalDays ? dateOfDay(year, etaDay) : null,
  };
}
