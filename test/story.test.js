import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarLevel, computeStory, weekdayOf } from '../src/lib/story.js';

let n = 0;
function act(start, category, { km = null, min = 60, elev = null, hr = null } = {}) {
  n++;
  return {
    id: `${start}|${category}|${n}`,
    title: `${category} ${n}`,
    typeKey: category,
    typeLabel: category,
    category,
    start,
    date: start.slice(0, 10),
    year: Number(start.slice(0, 4)),
    month: Number(start.slice(5, 7)),
    distanceM: km ? km * 1000 : null,
    durationS: min * 60,
    movingS: null,
    elevationGainM: elev,
    calories: null,
    avgHr: hr,
    maxHr: null,
  };
}

// 2025: early-morning runs; 2026: a partial year (data ends Mar 10)
const data = [
  act('2025-01-06T07:00:00', 'running', { km: 10, min: 50 }),
  act('2025-01-07T07:00:00', 'running', { km: 12, min: 60 }),
  act('2025-02-03T07:30:00', 'running', { km: 8, min: 40 }),
  act('2025-02-04T06:45:00', 'cycling', { km: 40, min: 90, elev: 500 }),
  act('2025-07-01T07:00:00', 'running', { km: 21, min: 110 }),
  act('2025-07-02T07:00:00', 'running', { km: 5, min: 25 }),
  act('2026-01-05T06:30:00', 'running', { km: 10, min: 50, hr: 150 }),
  act('2026-01-06T06:30:00', 'running', { km: 11, min: 55, hr: 150 }),
  act('2026-01-07T06:30:00', 'running', { km: 9, min: 45, hr: 150 }),
  act('2026-02-14T09:30:00', 'cycling', { km: 60, min: 120, elev: 700, hr: 130 }),
  act('2026-03-10T06:30:00', 'running', { km: 12, min: 60, hr: 150 }),
];

test('weekdayOf is Monday-first', () => {
  assert.equal(weekdayOf('2025-11-24'), 0); // Monday
  assert.equal(weekdayOf('2025-11-30'), 6); // Sunday
});

test('computeStory totals, months, rhythm and standouts for a partial year', () => {
  const s = computeStory(data, 2026, '2026-03-10');
  assert.equal(s.partial, true);
  assert.equal(s.daysSoFar, 69);
  assert.equal(s.count, 5);
  assert.equal(s.distanceM, 102_000);
  assert.equal(s.activeDays, 5);
  assert.equal(s.streak.length, 3);
  assert.equal(s.streak.start, '2026-01-05');
  assert.equal(s.busiestMonth.name, 'January'); // 150 min vs 120 in February
  assert.equal(s.favWeekday.name, 'Tuesday'); // Jan 6 and Mar 10
  assert.equal(s.peakHour.hour, 6);
  assert.equal(s.topSport.category, 'running');
  assert.equal(s.topBy, 'distance');
  assert.equal(s.top[0].distanceM, 60_000);
  assert.equal(s.biggestClimb.elevationGainM, 700);
  assert.equal(s.heartbeatsCoverage, 1);
  assert.equal(Math.round(s.heartbeats), 150 * (50 + 55 + 45 + 60) + 130 * 120);
  assert.ok(Math.abs(s.compare.marathons - 102 / 42.195) < 1e-9);
  assert.equal(s.days.get('2026-02-14').count, 1);
});

test('the year-over-year comparison uses the same dates when the year is partial', () => {
  const s = computeStory(data, 2026, '2026-03-10');
  // 2025 up to Mar 10 has 4 activities: fewer than 5, so no comparison
  assert.equal(s.previous, null);
  const more = [...data, act('2025-03-01T07:00:00', 'running', { km: 5, min: 30 }), act('2025-12-30T07:00:00', 'running', { km: 5 })];
  const s2 = computeStory(more, 2026, '2026-03-10');
  assert.equal(s2.previous.year, 2025);
  assert.equal(s2.previous.cutoff, '03-10');
  assert.equal(s2.previous.count, 5);
});

test('persona picks the strongest trait', () => {
  const s = computeStory(data, 2026, '2026-03-10');
  assert.equal(s.persona.main.id, 'early'); // 4 of 5 start before 9 am
  assert.match(s.persona.main.line, /^80% of your sessions started before 9 am/);
});

test('a quiet year falls back to the steady mover', () => {
  const quiet = [act('2025-03-05T15:00:00', 'fitness', { min: 30 }), act('2025-06-11T16:00:00', 'fitness', { min: 30 })];
  const s = computeStory(quiet, 2025, '2025-12-31');
  assert.equal(s.partial, false);
  assert.equal(s.persona.main.id, 'steady');
  assert.equal(s.topBy, 'time');
});

test('calendar levels', () => {
  assert.equal(calendarLevel(0), 0);
  assert.equal(calendarLevel(10 * 60), 1);
  assert.equal(calendarLevel(45 * 60), 2);
  assert.equal(calendarLevel(90 * 60), 3);
  assert.equal(calendarLevel(3 * 3600), 4);
});
