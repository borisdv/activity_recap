import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as goals from '../src/lib/goals.js';

function run(date, km) {
  return {
    id: date,
    category: 'running',
    date,
    start: `${date}T08:00:00`,
    year: Number(date.slice(0, 4)),
    distanceM: km * 1000,
    durationS: km * 300,
  };
}

test('display and canonical units round-trip', () => {
  assert.equal(goals.fromDisplay(1000, 'distance', 'metric'), 1_000_000);
  assert.ok(Math.abs(goals.toDisplay(goals.fromDisplay(500, 'distance', 'imperial'), 'distance', 'imperial') - 500) < 1e-9);
  assert.equal(goals.fromDisplay(200, 'time', 'metric'), 720_000);
  assert.equal(goals.toDisplay(250, 'count', 'metric'), 250);
});

test('roundGoal picks a friendly number', () => {
  assert.equal(goals.roundGoal(1960), 1950);
  assert.equal(goals.roundGoal(2156), 2200);
  assert.equal(goals.roundGoal(433), 430);
  assert.equal(goals.roundGoal(47.2), 45);
  assert.equal(goals.roundGoal(0.4), 1);
  assert.equal(goals.roundGoal(0), 0);
});

test('dateOfDay and daysInYear', () => {
  assert.equal(goals.dateOfDay(2025, 1), '2025-01-01');
  assert.equal(goals.dateOfDay(2024, 366), '2024-12-31');
  assert.equal(goals.daysInYear(2024), 366);
  assert.equal(goals.daysInYear(2100), 365);
});

test('mid-year progress, forecast and what the goal still needs', () => {
  // 2025 is 365 days; data runs to Jul 2 (day 183): 730 km so far.
  const list = [run('2025-01-10', 330), run('2025-07-02', 400)];
  const p = goals.yearProgress({ list, year: 2025, asOf: '2025-07-02', measure: 'distance', goal: 1_200_000 });
  assert.equal(p.elapsed, 183);
  assert.equal(p.finished, false);
  assert.equal(p.done, 730_000);
  assert.ok(Math.abs(p.projected - (730_000 / 183) * 365) < 1e-6);
  assert.ok(Math.abs(p.expected - (1_200_000 * 183) / 365) < 1e-6);
  assert.ok(p.ahead > 0);
  assert.equal(p.onTrack, true);
  assert.equal(p.reachedOn, null);
  assert.equal(p.daysLeft, 182);
  assert.ok(Math.abs(p.neededPerWeek - 470_000 / 26) < 1e-6);
  // 1,200 km at 730 km per 183 days -> day 301 (Oct 28)
  assert.equal(p.etaDate, '2025-10-28');
});

test('a goal already reached reports the date and needs nothing more', () => {
  const list = [run('2025-02-01', 60), run('2025-03-01', 50)];
  const p = goals.yearProgress({ list, year: 2025, asOf: '2025-06-30', measure: 'distance', goal: 100_000 });
  assert.equal(p.reachedOn, '2025-03-01');
  assert.equal(p.neededPerWeek, 0);
  assert.equal(p.etaDate, null);
  assert.ok(p.share > 1);
});

test('a finished year has no forecast beyond its total', () => {
  const list = [run('2024-05-01', 10), run('2024-12-31', 5)];
  const p = goals.yearProgress({ list, year: 2024, asOf: '2025-03-01', measure: 'count', goal: 3 });
  assert.equal(p.finished, true);
  assert.equal(p.elapsed, 366);
  assert.equal(p.projected, 2);
  assert.equal(p.onTrack, false);
  assert.equal(p.neededPerWeek, 0);
  assert.equal(p.etaDate, null);
});

test('without a goal only the forecast is filled in', () => {
  const p = goals.yearProgress({ list: [run('2025-01-01', 10)], year: 2025, asOf: '2025-01-10', measure: 'time' });
  assert.equal(p.goal, null);
  assert.equal(p.done, 3000);
  assert.equal(p.share, undefined);
});
