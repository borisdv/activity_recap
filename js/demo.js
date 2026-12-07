/* Deterministic, plausible-looking sample data (a runner who also rides, swims and lifts). */
(function (R) {
  'use strict';

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const partOfDay = (h) => (h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night');

  function makeYear(year, scale, seed) {
    const r = rng(seed);
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const between = (a, b) => a + (b - a) * r();
    const acts = [];
    let id = year * 1000;

    const add = (date, h, m, type, km, minutes, elev, name, gear) => {
      const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m, Math.floor(r() * 60));
      acts.push({
        id: String(id++), name: name || `${partOfDay(h)} ${type === 'Weight Training' ? 'Weight Training' : type}`,
        rawType: type, start, distance: km * 1000, movingTime: minutes * 60,
        elapsedTime: minutes * 60 * between(1.02, 1.15), elevation: elev,
        avgHr: type === 'Yoga' ? null : Math.round(between(128, 158)), maxHr: null, calories: null,
        gear: gear || null, commute: false,
      });
    };

    const special = new Map();
    const sunday = (month, nth) => {
      const d = new Date(year, month, 1);
      while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
      d.setDate(d.getDate() + 7 * (nth - 1));
      return R.dayKey(d);
    };
    special.set(sunday(9, 2), 'marathon');
    special.set(sunday(6, 3), 'century');
    special.set(sunday(7, 2), 'mountain');
    special.set(sunday(3, 3), 'half');

    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      if (year === new Date().getFullYear() && d > new Date()) break;
      const key = R.dayKey(d);
      const wd = d.getDay();
      const month = d.getMonth();
      const summer = Math.sin(((month + 0.5) / 12) * Math.PI); // 0 in winter, 1 in summer
      const sp = special.get(key);

      if (sp === 'marathon') { add(d, 8, 30, 'Run', 42.6, 222, 160, 'City Marathon — done! 🏅', 'Race-day flyers'); continue; }
      if (sp === 'half') { add(d, 9, 0, 'Run', 21.3, 101, 90, 'Spring Half Marathon', 'Race-day flyers'); continue; }
      if (sp === 'century') { add(d, 6, 40, 'Ride', 163.4, 392, 1890, 'The big summer century', 'Gravel bike'); continue; }
      if (sp === 'mountain') { add(d, 5, 50, 'Hike', 24.1, 468, 1640, 'Sunrise summit hike ⛰️', null); continue; }

      // January run streak.
      if (month === 0 && d.getDate() <= 26) {
        add(d, wd === 0 || wd === 6 ? 8 : 6, Math.floor(r() * 50), 'Run', between(5, 9), between(28, 50), between(20, 70), d.getDate() === 1 ? 'New year, first miles' : null, 'Daily trainers');
        continue;
      }

      const p = (wd === 0 || wd === 6 ? 0.78 : 0.62) * scale * (0.75 + 0.35 * summer);
      if (r() > p) continue;

      const roll = r();
      if (wd === 0) {
        const km = between(14, 24) * (month >= 7 && month <= 9 ? 1.25 : 1);
        add(d, 8, Math.floor(r() * 50), 'Run', km, km * between(5.2, 5.8), between(80, 260), pick(['Sunday long run', 'Long run', null]), 'Daily trainers');
      } else if (wd === 6 && summer > 0.45 && roll < 0.7) {
        const km = between(55, 105);
        add(d, 7, Math.floor(r() * 50), 'Ride', km, km * between(2.1, 2.5), km * between(6, 14), pick(['Saturday coffee ride', null, 'Hills with the crew']), 'Gravel bike');
      } else if (roll < 0.5) {
        const km = between(6, 12);
        const lunch = r() < 0.2;
        add(d, lunch ? 12 : 6, Math.floor(r() * 59), 'Run', km, km * between(4.8, 5.9), between(20, 120),
          pick([null, null, 'Tempo Tuesday', 'Easy miles', 'Hill repeats', 'Intervals']), r() < 0.25 ? 'Trail shoes' : 'Daily trainers');
      } else if (roll < 0.62) {
        add(d, 18, Math.floor(r() * 59), 'Weight Training', 0, between(40, 65), 0, pick([null, 'Leg day', 'Strength circuit']));
      } else if (roll < 0.74) {
        const km = between(1.8, 3.2);
        add(d, 7, Math.floor(r() * 30), 'Swim', km, km * between(19, 23), 0, pick([null, 'Lap swim', 'Pool session']));
      } else if (roll < 0.84 && summer > 0.3) {
        const km = between(25, 45);
        add(d, 17, 30 + Math.floor(r() * 29), 'Ride', km, km * between(2.2, 2.6), km * between(5, 10), null, 'Gravel bike');
      } else if (roll < 0.92) {
        add(d, 19, Math.floor(r() * 59), 'Yoga', 0, between(25, 45), 0, pick([null, 'Recovery flow', 'Stretch it out']));
      } else {
        const km = between(3, 6);
        add(d, 12, Math.floor(r() * 59), 'Walk', km, km * between(11, 13), between(10, 40), 'Lunch walk');
      }
    }
    return acts;
  }

  R.demoActivities = (year) => {
    const raw = makeYear(year - 1, 0.82, 7).concat(makeYear(year, 1, 42));
    return raw.map((a) => Object.assign(a, { sport: R.sportFor(a.rawType) }));
  };
})(window.Recap);
