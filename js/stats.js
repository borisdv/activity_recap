/* Crunches a list of activities into everything the recap story needs. */
(function (R) {
  'use strict';

  R.yearsIn = (activities) => {
    const counts = {};
    activities.forEach((a) => { const y = a.start.getFullYear(); counts[y] = (counts[y] || 0) + 1; });
    return Object.keys(counts).map(Number).sort((a, b) => b - a).map((y) => ({ year: y, count: counts[y] }));
  };

  function totals(list) {
    return list.reduce((t, a) => {
      t.count++;
      t.distance += a.distance;
      t.movingTime += a.movingTime;
      t.elevation += a.elevation;
      return t;
    }, { count: 0, distance: 0, movingTime: 0, elevation: 0 });
  }

  function daysInYear(y) { return (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000; }

  R.computeStats = (all, year) => {
    const list = all.filter((a) => a.start.getFullYear() === year);
    const prevList = all.filter((a) => a.start.getFullYear() === year - 1);
    const t = totals(list);
    const s = Object.assign({ year }, t);

    // Days covered so far: the whole year, or up to today for the current year.
    const now = new Date();
    const yearDays = daysInYear(year);
    s.daysSoFar = now.getFullYear() === year
      ? R.dayIndex(now) - R.dayIndex(new Date(year, 0, 1)) + 1
      : yearDays;
    s.isCurrentYear = now.getFullYear() === year;

    /* --- per day --- */
    const days = new Map();
    list.forEach((a) => {
      const k = R.dayKey(a.start);
      const d = days.get(k) || { time: 0, count: 0, distance: 0, elevation: 0, sports: new Set() };
      d.time += a.movingTime; d.count++; d.distance += a.distance; d.elevation += a.elevation;
      d.sports.add(a.sport.label);
      days.set(k, d);
    });
    s.days = days;
    s.activeDays = days.size;

    /* --- streak --- */
    const idxs = Array.from(new Set(list.map((a) => R.dayIndex(a.start)))).sort((a, b) => a - b);
    let best = { length: 0, start: null, end: null };
    let runStart = 0;
    for (let i = 0; i < idxs.length; i++) {
      if (i > 0 && idxs[i] !== idxs[i - 1] + 1) runStart = i;
      const len = i - runStart + 1;
      if (len > best.length) best = { length: len, start: idxs[runStart], end: idxs[i] };
    }
    const fromIdx = (i) => { const d = new Date(i * 86400000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
    if (best.length) { best.start = fromIdx(best.start); best.end = fromIdx(best.end); }
    s.streak = best;

    /* --- weeks --- */
    const weekOf = (d) => Math.floor((R.dayIndex(d) + 3) / 7); // Monday-based week number
    const weeks = new Set(list.map((a) => weekOf(a.start)));
    const lastDay = s.isCurrentYear ? now : new Date(year, 11, 31);
    s.totalWeeks = weekOf(lastDay) - weekOf(new Date(year, 0, 1)) + 1;
    s.activeWeeks = weeks.size;

    /* --- by sport --- */
    const bySport = {};
    list.forEach((a) => {
      const k = a.sport.key;
      const b = bySport[k] || (bySport[k] = { sport: a.sport, count: 0, distance: 0, time: 0, elevation: 0 });
      b.count++; b.distance += a.distance; b.time += a.movingTime; b.elevation += a.elevation;
    });
    s.bySport = Object.values(bySport).sort((a, b) => b.time - a.time || b.count - a.count);
    s.topSport = s.bySport[0] || null;

    /* --- by month / weekday / hour --- */
    s.byMonth = R.MONTHS.map((name, i) => ({ month: i, name, time: 0, distance: 0, count: 0 }));
    s.byWeekday = R.WEEKDAYS.map((name, i) => ({ day: i, name, count: 0, time: 0 }));
    s.byHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
    list.forEach((a) => {
      const m = s.byMonth[a.start.getMonth()];
      m.time += a.movingTime; m.distance += a.distance; m.count++;
      const wd = s.byWeekday[(a.start.getDay() + 6) % 7];
      wd.count++; wd.time += a.movingTime;
      s.byHour[a.start.getHours()].count++;
    });
    const argmax = (arr, f) => arr.reduce((bi, x, i) => (f(x) > f(arr[bi]) ? i : bi), 0);
    s.busiestMonth = s.byMonth[argmax(s.byMonth, (m) => m.time)];
    s.favWeekday = s.byWeekday[argmax(s.byWeekday, (d) => d.count)];
    s.peakHour = s.byHour[argmax(s.byHour, (h) => h.count)];

    /* --- standout activities --- */
    const distanceActs = list.filter((a) => a.sport.distance && a.distance > 0);
    s.top = (distanceActs.length >= 3
      ? distanceActs.slice().sort((a, b) => b.distance - a.distance)
      : list.slice().sort((a, b) => b.movingTime - a.movingTime)).slice(0, 5);
    s.topBy = distanceActs.length >= 3 ? 'distance' : 'time';
    s.longestTime = list.reduce((b, a) => (!b || a.movingTime > b.movingTime ? a : b), null);
    s.biggestClimb = list.reduce((b, a) => (!b || a.elevation > b.elevation ? a : b), null);
    s.first = list[0] || null;

    let bigDay = null;
    days.forEach((d, k) => { if (!bigDay || d.time > bigDay.time) bigDay = Object.assign({ key: k }, d); });
    s.bigDay = bigDay;

    /* --- gear --- */
    const gear = {};
    list.forEach((a) => {
      if (!a.gear) return;
      const g = gear[a.gear] || (gear[a.gear] = { name: a.gear, distance: 0, count: 0, time: 0, sports: {} });
      g.distance += a.distance; g.count++; g.time += a.movingTime;
      g.sports[a.sport.key] = (g.sports[a.sport.key] || 0) + 1;
    });
    s.gear = Object.values(gear).sort((a, b) => b.distance - a.distance || b.count - a.count);

    /* --- heart --- */
    const hr = list.filter((a) => a.avgHr && a.movingTime);
    s.heartbeats = hr.reduce((sum, a) => sum + a.avgHr * (a.movingTime / 60), 0);
    s.heartbeatsCoverage = list.length ? hr.length / list.length : 0;

    /* --- year over year --- */
    const p = totals(prevList);
    s.prev = p.count >= 5 ? p : null;

    /* --- comparisons --- */
    const km = s.distance / 1000;
    const hours = s.movingTime / 3600;
    s.compare = {
      marathons: km / 42.195,
      earth: km / 40075,
      everests: s.elevation / 8849,
      eiffels: s.elevation / 330,
      days: hours / 24,
      movies: hours / 2,
    };

    s.persona = persona(s, list);
    return s;
  };

  /* ---------- personality ---------- */

  function persona(s, list) {
    const n = list.length || 1;
    const share = (f) => list.filter(f).length / n;
    const pct = (v) => Math.round(v * 100);
    const early = share((a) => a.start.getHours() < 9);
    const night = share((a) => a.start.getHours() >= 18);
    const lunch = share((a) => { const h = a.start.getHours(); return h >= 11 && h < 14; });
    const weekend = share((a) => a.start.getDay() === 0 || a.start.getDay() === 6);
    const distSports = s.bySport.filter((b) => b.sport.distance);
    const distKm = distSports.reduce((t, b) => t + b.distance, 0) / 1000;
    const climbRate = distKm > 50 ? s.elevation / distKm : 0;
    const variety = s.bySport.filter((b) => b.count / n >= 0.05).length;
    const consistency = s.totalWeeks ? s.activeWeeks / s.totalWeeks : 0;
    const avgMin = s.count ? s.movingTime / s.count / 60 : 0;
    const commute = share((a) => a.commute);
    const u = R.elev(1000).unit === 'ft' ? `${R.num(climbRate * 5.28)} ft per mile` : `${R.num(climbRate)} m per km`;

    const all = [
      { id: 'early', emoji: '🌅', name: 'The Early Bird', score: early / 0.4,
        line: `${pct(early)}% of your sessions started before 9 AM. While the world hit snooze, you hit start.` },
      { id: 'night', emoji: '🦉', name: 'The Night Owl', score: night / 0.4,
        line: `${pct(night)}% of your sessions kicked off after 6 PM. Sunsets are your starting gun.` },
      { id: 'lunch', emoji: '🥪', name: 'The Lunch Break Legend', score: lunch / 0.3,
        line: `${pct(lunch)}% of your sessions happened between 11 and 2. Who needs a sit-down lunch?` },
      { id: 'weekend', emoji: '⚔️', name: 'The Weekend Warrior', score: weekend / 0.5,
        line: `${pct(weekend)}% of everything you did landed on a Saturday or Sunday. Weekends are for sending it.` },
      { id: 'goat', emoji: '🐐', name: 'The Mountain Goat', score: climbRate / 15,
        line: `You averaged ${u} of climbing. Flat routes? Never heard of them.` },
      { id: 'multi', emoji: '🧩', name: 'The Multisport Maverick', score: variety / 3.5,
        line: `${variety} different sports made up a real chunk of your year. Why pick just one?` },
      { id: 'metronome', emoji: '⏱️', name: 'The Metronome', score: consistency / 0.85,
        line: `You were active in ${s.activeWeeks} of ${s.totalWeeks} weeks. Rain or shine, you showed up.` },
      { id: 'endurance', emoji: '🔋', name: 'The Endurance Engine', score: avgMin / 80,
        line: `Your average session lasted ${R.durStr(avgMin * 60)}. Warm-ups are for other people.` },
      { id: 'streak', emoji: '🔥', name: 'The Streak Keeper', score: s.streak.length / 21,
        line: `${s.streak.length} days in a row. Breaking the chain was simply not an option.` },
      { id: 'commuter', emoji: '🚲', name: 'The Commute Crusher', score: commute / 0.3,
        line: `${pct(commute)}% of your activities were commutes. Traffic who?` },
    ];
    const ranked = all.filter((p) => p.score >= 1).sort((a, b) => b.score - a.score);
    const main = ranked[0] || {
      id: 'steady', emoji: '🌱', name: 'The Steady Mover', score: 1,
      line: `${s.count} sessions, ${s.activeDays} active days. Not flashy — just quietly getting it done.`,
    };
    return { main, badges: ranked.slice(1, 4) };
  }
})(window.Recap);
