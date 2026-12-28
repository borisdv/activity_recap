// Geometry of the year ring: one spoke per active day around the circle.

import { CALENDAR_DAYS } from './stats.js';

export const MONTH_STARTS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

/** The category with the largest value in { id: value }. */
export function dominant(cats) {
  let best = null;
  for (const [id, v] of Object.entries(cats)) if (!best || v > cats[best]) best = id;
  return best ?? 'other';
}

export const dayAngle = (i) => ((-90 + ((i + 0.5) / CALENDAR_DAYS) * 360) * Math.PI) / 180;

export const onCircle = (cx, cy, r, angle) => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];

/** Spokes for days with activities: length grows with the square root of time. */
export function spokes(days, cx, cy, rInner, rOuter) {
  const max = Math.max(1, ...days.map((d) => d.durationS));
  return days.flatMap((d, i) => {
    if (!d.count) return [];
    const len = 3 + (rOuter - rInner - 6) * Math.sqrt(d.durationS / max);
    return [{ i, category: dominant(d.cats), from: onCircle(cx, cy, rInner + 3, dayAngle(i)), to: onCircle(cx, cy, rInner + 3 + len, dayAngle(i)) }];
  });
}
