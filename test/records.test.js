import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as records from '../src/lib/records.js';

let n = 0;
function act(start, category, { typeKey = category, distanceM = null, durationS = 3600, elevationGainM = null } = {}) {
  n++;
  return {
    id: `${start}|${category}|${n}`,
    title: `${category} ${n}`,
    typeKey,
    typeLabel: typeKey,
    category,
    start,
    date: start.slice(0, 10),
    year: Number(start.slice(0, 4)),
    month: Number(start.slice(5, 7)),
    distanceM,
    durationS,
    movingS: null,
    elevationGainM,
    calories: null,
    avgHr: null,
    maxHr: null,
  };
}

const run = (start, km, minutes, extra = {}) =>
  act(start, 'running', { distanceM: km * 1000, durationS: minutes * 60, ...extra });

test('best efforts use the fastest whole-run pace at or above each distance', () => {
  const list = [
    run('2024-03-01T08:00:00', 5.0, 25), // 5:00 /km
    run('2024-06-01T08:00:00', 10.4, 46.8), // 4:30 /km, also counts for 5K
    run('2025-04-01T08:00:00', 4.96, 21), // just under 5 km: inside GPS tolerance
    run('2025-05-01T08:00:00', 4.5, 18), // too short for a 5K
  ];
  const [running] = records.bestEfforts(list);
  assert.equal(running.category, 'running');
  const fiveK = running.efforts.find((e) => e.id === '5k');
  assert.equal(fiveK.best.activity, list[2]);
  assert.ok(Math.abs(fiveK.best.timeS - (21 * 60 * 5000) / 4960) < 1e-6);
  assert.deepEqual(
    fiveK.byYear.map((y) => [y.year, y.activity]),
    [
      [2025, list[2]],
      [2024, list[1]],
    ],
  );
  const tenK = running.efforts.find((e) => e.id === '10k');
  assert.equal(tenK.best.activity, list[1]);
  assert.equal(Math.round(tenK.best.timeS), 45 * 60);
  assert.equal(running.efforts.find((e) => e.id === 'half'), undefined, 'no run was long enough');
});

test('best efforts skip indoor activities and impossible paces', () => {
  const list = [
    run('2024-01-01T08:00:00', 10, 50),
    run('2024-01-02T08:00:00', 10, 30, { typeKey: 'treadmill_running' }),
    run('2024-01-03T08:00:00', 10, 20), // 2:00 /km: a GPS or car glitch
    act('2024-01-04T08:00:00', 'cycling', { typeKey: 'indoor_cycling', distanceM: 50_000, durationS: 3600 }),
  ];
  const result = records.bestEfforts(list);
  assert.equal(result.length, 1, 'only running has a qualifying activity');
  assert.equal(result[0].efforts.find((e) => e.id === '10k').best.activity, list[0]);
});

test('ties keep the activity that set the record first', () => {
  const list = [run('2024-01-01T08:00:00', 10, 50), run('2025-01-01T08:00:00', 10, 50)];
  const tenK = records.bestEfforts(list)[0].efforts.find((e) => e.id === '10k');
  assert.equal(tenK.best.activity, list[0]);
});

test('sport records: longest by distance and time, biggest climb', () => {
  const list = [
    run('2024-01-01T08:00:00', 21, 120, { elevationGainM: 300 }),
    run('2025-01-01T08:00:00', 15, 130, { elevationGainM: 500 }),
    act('2025-02-01T18:00:00', 'fitness', { durationS: 3000 }),
  ];
  const result = records.sportRecords(list);
  assert.deepEqual(
    result.map((r) => [r.category, r.records.map((x) => x.id)]),
    [
      ['running', ['distance', 'duration', 'climb']],
      ['fitness', ['duration']],
    ],
  );
  const [distance, duration, climb] = result[0].records;
  assert.equal(distance.best.activity, list[0]);
  assert.equal(duration.best.activity, list[1]);
  assert.equal(climb.best.value, 500);
});

test('weekStart is the Monday of the week', () => {
  assert.equal(records.weekStart('2025-11-24'), '2025-11-24'); // Monday
  assert.equal(records.weekStart('2025-11-30'), '2025-11-24'); // Sunday
  assert.equal(records.weekStart('2025-01-01'), '2024-12-30'); // across a year end
});

test('period records rank days, weeks, months and years and find streaks', () => {
  const list = [
    run('2025-03-03T08:00:00', 10, 60),
    run('2025-03-04T08:00:00', 10, 60),
    run('2025-03-04T18:00:00', 5, 30),
    run('2025-03-12T08:00:00', 12, 70),
    run('2025-03-19T08:00:00', 8, 40),
    run('2025-06-01T08:00:00', 30, 200),
  ];
  const byDistance = records.periodRecords(list, (t) => t.distanceM);
  assert.equal(byDistance.day.key, '2025-06-01');
  assert.equal(byDistance.week.key, '2025-05-26');
  assert.equal(byDistance.week.value, 30_000);
  assert.equal(byDistance.month.key, '2025-03');
  assert.equal(byDistance.month.activeDays, 4);
  assert.equal(byDistance.year.key, '2025');
  assert.equal(byDistance.streak.length, 2);
  assert.deepEqual(byDistance.weekStreak, { length: 3, start: '2025-03-03', end: '2025-03-17' });

  const byCount = records.periodRecords(list, (t) => t.count);
  assert.equal(byCount.day.key, '2025-03-04');
  assert.equal(byCount.week.key, '2025-03-03');
  assert.equal(byCount.week.value, 3);
});

test('Eddington number adds up each day and says what the next one takes', () => {
  // Daily totals: 12, 10, 8 (5 + 3 on one day), 4, 3 km -> E = 4
  const list = [
    run('2025-01-01T08:00:00', 12, 60),
    run('2025-01-02T08:00:00', 10, 60),
    run('2025-01-03T08:00:00', 5, 30),
    run('2025-01-03T18:00:00', 3, 20),
    run('2025-01-04T08:00:00', 4, 25),
    run('2025-01-05T08:00:00', 3, 20),
  ];
  assert.deepEqual(records.eddington(list, 'metric'), { e: 4, next: 5, have: 3, need: 2 });
  assert.equal(records.eddington([], 'metric').e, 0);
  // In miles the same days are 7.5, 6.2, 5.0, 2.5, 1.9 -> E = 3
  assert.equal(records.eddington(list, 'imperial').e, 3);
});

test('Eddington by sport leaves out swimming and gives yearly numbers', () => {
  const list = [
    run('2024-01-01T08:00:00', 3, 20),
    run('2024-01-02T08:00:00', 3, 20),
    run('2025-01-01T08:00:00', 2, 15),
    act('2025-01-01T19:00:00', 'swimming', { distanceM: 3000, durationS: 3600 }),
  ];
  const result = records.eddingtonBySport(list, 'metric');
  assert.deepEqual(
    result.map((r) => [r.category, r.e, r.byYear]),
    [
      [
        'running',
        2, // days of 3, 3 and 2 km
        [
          { year: 2025, e: 1 },
          { year: 2024, e: 2 },
        ],
      ],
    ],
  );
});
