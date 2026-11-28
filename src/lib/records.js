// Personal records, computed from activity totals (see garmin.js for the shape).
//
// Garmin's summary exports have no splits, so a "best effort" here is the
// fastest average pace over a whole outdoor activity at least as long as the
// effort, given as a time for exactly that distance: a 10.4 km run at
// 4:30 /km counts as a 45:00 10K and a 22:30 5K. Strava and Garmin look for
// the fastest stretch inside each activity, so their times can be quicker.

import { CATEGORIES, categoryById } from './categories.js';
import { distanceValue } from './format.js';
import { addTo, dayIndex, emptyTotals, longestStreakRange } from './stats.js';

const DAY_MS = 86_400_000;

export const EFFORTS = {
  running: [
    { id: '5k', label: '5K', meters: 5000 },
    { id: '10k', label: '10K', meters: 10_000 },
    { id: 'half', label: 'Half marathon', meters: 21_097.5 },
    { id: 'marathon', label: 'Marathon', meters: 42_195 },
  ],
  cycling: [
    { id: '40k', label: '40 km', meters: 40_000 },
    { id: '100k', label: '100 km', meters: 100_000 },
    { id: '100mi', label: '100 miles', meters: 160_934.4 },
  ],
  swimming: [
    { id: '1000m', label: '1,000 m', meters: 1000 },
    { id: '1500m', label: '1,500 m', meters: 1500 },
    { id: '3800m', label: '3.8 km', meters: 3800 },
  ],
};

// GPS often measures a race a little short, so 4.96 km still counts as a 5K.
const GPS_TOLERANCE = 0.99;

// Averages faster than these (seconds per metre) are recording errors, such
// as a run left going in a car, and never count: 2:30 /km running, 70 km/h
// cycling, 0:50 /100 m swimming.
const FASTEST_PLAUSIBLE = { running: 0.15, cycling: 3.6 / 70, swimming: 0.5 };

// Treadmill and trainer distances come from a footpod or a virtual world.
const INDOOR = /treadmill|indoor|virtual/;

export function isIndoor(a) {
  return INDOOR.test(a.typeKey);
}

/** Average seconds per metre, or null without both distance and time. */
export function secondsPerMeter(a) {
  return a.distanceM > 0 && a.durationS > 0 ? a.durationS / a.distanceM : null;
}

/**
 * The activity with the highest (or lowest) positive value, and the same per
 * year, newest year first. Ties go to the earlier activity: `list` is sorted
 * oldest first, so a record belongs to whoever set it first.
 */
function bestOf(list, valueOf, { lower = false } = {}) {
  const better = (v, w) => (lower ? v < w : v > w);
  let best = null;
  const years = new Map();
  for (const a of list) {
    const value = valueOf(a);
    if (value == null || !(value > 0)) continue;
    const entry = { activity: a, value };
    if (!best || better(value, best.value)) best = entry;
    const y = years.get(a.year);
    if (!y || better(value, y.value)) years.set(a.year, entry);
  }
  if (!best) return null;
  const byYear = [...years.entries()].sort((x, y) => y[0] - x[0]).map(([year, e]) => ({ year, ...e }));
  return { best, byYear };
}

/**
 * Best efforts per sport. `value` is seconds per metre and `timeS` the time
 * that pace gives over the effort's distance.
 * @returns {{category, efforts: {id, label, meters, best, byYear}[]}[]}
 */
export function bestEfforts(activities) {
  const out = [];
  for (const [category, efforts] of Object.entries(EFFORTS)) {
    const pool = activities.filter(
      (a) => a.category === category && !isIndoor(a) && secondsPerMeter(a) >= FASTEST_PLAUSIBLE[category],
    );
    const rows = [];
    for (const effort of efforts) {
      const qualifying = pool.filter((a) => a.distanceM >= effort.meters * GPS_TOLERANCE);
      const r = bestOf(qualifying, secondsPerMeter, { lower: true });
      if (!r) continue;
      const withTime = (e) => ({ ...e, timeS: e.value * effort.meters });
      rows.push({ ...effort, category, best: withTime(r.best), byYear: r.byYear.map(withTime) });
    }
    if (rows.length) out.push({ category, efforts: rows });
  }
  return out;
}

/**
 * Longest (distance and time) and biggest climb per sport, in CATEGORIES order.
 * @returns {{category, records: {id: 'distance'|'duration'|'climb', best, byYear}[]}[]}
 */
export function sportRecords(activities) {
  const out = [];
  for (const cat of CATEGORIES) {
    const list = activities.filter((a) => a.category === cat.id);
    if (!list.length) continue;
    const records = [];
    const add = (id, r) => r && records.push({ id, ...r });
    if (cat.hasDistance) add('distance', bestOf(list, (a) => a.distanceM));
    add('duration', bestOf(list, (a) => a.durationS));
    add('climb', bestOf(list, (a) => a.elevationGainM));
    if (records.length) out.push({ category: cat.id, records });
  }
  return out;
}

/** Monday of the week `date` falls in, as 'YYYY-MM-DD'. */
export function weekStart(date) {
  const i = dayIndex(date);
  const fromMonday = (new Date(i * DAY_MS).getUTCDay() + 6) % 7;
  return new Date((i - fromMonday) * DAY_MS).toISOString().slice(0, 10);
}

/** Most consecutive Monday-to-Sunday weeks with at least one activity. */
export function longestWeekStreak(activities) {
  const weeks = [...new Set(activities.map((a) => weekStart(a.date)))].sort();
  let best = { length: 0, start: null, end: null };
  let first = 0;
  for (let i = 0; i < weeks.length; i++) {
    if (i > 0 && dayIndex(weeks[i]) !== dayIndex(weeks[i - 1]) + 7) first = i;
    if (i - first + 1 > best.length) best = { length: i - first + 1, start: weeks[first], end: weeks[i] };
  }
  return best;
}

/**
 * Biggest day, week (Monday start), month and year, ranked by
 * `rank(totals)`, plus the longest daily and weekly streaks. Ties go to the
 * earlier period.
 */
export function periodRecords(activities, rank) {
  const groups = { day: new Map(), week: new Map(), month: new Map(), year: new Map() };
  for (const a of activities) {
    const keys = { day: a.date, week: weekStart(a.date), month: a.date.slice(0, 7), year: String(a.year) };
    for (const [period, key] of Object.entries(keys)) {
      const map = groups[period];
      if (!map.has(key)) map.set(key, { ...emptyTotals(), days: new Set() });
      const t = map.get(key);
      addTo(t, a);
      t.days.add(a.date);
    }
  }
  const biggest = (map) => {
    let best = null;
    for (const [key, t] of map) {
      const value = rank(t);
      if (value > 0 && (!best || value > best.value)) best = { key, value, totals: t, activeDays: t.days.size };
    }
    return best;
  };
  return {
    day: biggest(groups.day),
    week: biggest(groups.week),
    month: biggest(groups.month),
    year: biggest(groups.year),
    streak: longestStreakRange(activities),
    weekStreak: longestWeekStreak(activities),
  };
}

/**
 * Eddington number: the largest E such that on E different days you covered
 * at least E (km or mi, per `units`). Distances on the same day add up.
 * `need` is how many more days of at least `next` it takes to reach `next`.
 */
export function eddington(activities, units) {
  const perDay = new Map();
  for (const a of activities) {
    if (a.distanceM > 0) perDay.set(a.date, (perDay.get(a.date) ?? 0) + distanceValue(a.distanceM, units));
  }
  const values = [...perDay.values()].sort((x, y) => y - x);
  let e = 0;
  while (e < values.length && values[e] >= e + 1) e++;
  const next = e + 1;
  const have = values.filter((v) => v >= next).length;
  return { e, next, have, need: next - have };
}

/**
 * Eddington numbers for each sport where it means something (distance
 * sports other than swimming, whose distances are too short), all time and
 * per year (newest first), highest number first.
 */
export function eddingtonBySport(activities, units) {
  const out = [];
  for (const cat of CATEGORIES) {
    if (!cat.hasDistance || cat.id === 'swimming') continue;
    const list = activities.filter((a) => a.category === cat.id);
    const all = eddington(list, units);
    if (all.e < 1) continue;
    const years = [...new Set(list.map((a) => a.year))].sort((a, b) => b - a);
    out.push({
      category: cat.id,
      label: categoryById(cat.id).label,
      ...all,
      byYear: years.map((year) => ({ year, e: eddington(list.filter((a) => a.year === year), units).e })),
    });
  }
  return out.sort((a, b) => b.e - a.e);
}
