/* Builds the list of story slides from computed stats. Slides with nothing to say are skipped. */
(function (R) {
  'use strict';

  const esc = R.esc;
  const count = (v, dec = 0) =>
    `<span class="count" data-to="${v}" data-dec="${dec}">${R.num(v, dec)}</span>`;
  const a = (d, cls, html, tag = 'p') => `<${tag} class="a ${cls}" style="--d:${d}">${html}</${tag}>`;
  const plural = (n, one, many) => `${n === 1 ? one : (many || one + 's')}`;
  const pctStr = (v) => `${Math.round(v * 100)}%`;

  function changeStr(now, before) {
    if (!before) return { text: 'new', dir: 'up' };
    const ch = (now - before) / before;
    const dir = ch >= 0 ? 'up' : 'down';
    return { text: `${ch >= 0 ? '+' : '−'}${Math.abs(Math.round(ch * 100))}%`, dir };
  }

  R.buildSlides = (s) => {
    const slides = [];
    const push = (id, theme, html, dur) => slides.push({ id, theme, html, dur: dur || 6500 });
    const yearLabel = s.isCurrentYear ? `${s.year} so far` : String(s.year);
    const top = s.topSport;

    /* 1. Intro */
    push('intro', 't-violet', `
      ${a(0, 'kicker', 'Activity Recap')}
      ${a(1, 'mega', String(s.year), 'h2')}
      ${a(2, 'title', 'Your year<br>in motion.', 'p')}
      ${a(3, 'sub', s.isCurrentYear ? "The year's not over — but it's already a good story." : "Ready to relive it? Let's go.")}
      ${a(5, 'hint', 'Tap to continue →')}
      <div class="float-emoji" aria-hidden="true">${top ? top.sport.emoji : '🏅'}</div>`, 5500);

    /* 2. Count */
    const dayPct = s.activeDays / s.daysSoFar;
    push('count', 't-orange', `
      ${a(0, 'kicker', 'First things first')}
      ${a(1, 'lead', 'You showed up')}
      ${a(2, 'mega', count(s.count), 'h2')}
      ${a(3, 'lead', plural(s.count, 'time', 'times') + '.')}
      ${a(5, 'sub', `Across <b>${R.num(s.activeDays)}</b> different days — that's <b>${pctStr(dayPct)}</b> of ${s.isCurrentYear ? 'the year so far' : 'the year'}.`)}`);

    /* 3. Time */
    const hours = s.movingTime / 3600;
    const beats = s.heartbeatsCoverage >= 0.5 && s.heartbeats > 10000
      ? `<br>Your heart beat roughly <b>${R.num(Math.round(s.heartbeats / (s.heartbeatsCoverage || 1) / 1000) * 1000)}</b> times along the way.` : '';
    push('time', 't-teal', `
      ${a(0, 'kicker', 'Time well spent')}
      ${a(1, 'lead', 'You spent')}
      ${a(2, 'mega', count(hours, hours < 100 ? 1 : 0), 'h2')}
      ${a(3, 'lead', 'hours in motion.')}
      ${a(5, 'sub', `That's <b>${R.num(s.compare.days, 1)} full days</b>, or about ${R.num(Math.round(s.compare.movies))} movies back-to-back — just way more impressive.${beats}`)}`);

    /* 4. Distance */
    if (s.distance > 1000) {
      const d = R.dist(s.distance);
      const earth = s.compare.earth >= 1
        ? `You could have circled the Earth <b>${R.num(s.compare.earth, 1)}×</b>.`
        : `That's <b>${s.compare.earth >= 0.01 ? pctStr(s.compare.earth) : '<1%'}</b> of the way around the Earth.`;
      const mar = s.compare.marathons >= 1
        ? `Or <b>${R.num(s.compare.marathons, s.compare.marathons < 10 ? 1 : 0)} marathons</b>, end to end.` : '';
      push('distance', 't-blue', `
        ${a(0, 'kicker', 'The distance')}
        ${a(1, 'lead', 'You covered')}
        ${a(2, 'mega', count(d.value, d.value < 100 ? 1 : 0), 'h2')}
        ${a(3, 'lead', d.unit === 'km' ? 'kilometres.' : 'miles.')}
        ${a(5, 'sub', `${earth} ${mar}`)}`);
    }

    /* 5. Elevation */
    if (s.elevation >= 200) {
      const e = R.elev(s.elevation);
      const cmp = s.compare.everests >= 1
        ? `That's <b>Mount Everest ${R.num(s.compare.everests, 1)}×</b> over — from sea level.`
        : `That's <b>${R.num(s.compare.eiffels, s.compare.eiffels < 10 ? 1 : 0)} Eiffel Towers</b>, stacked.`;
      push('elevation', 't-lime', `
        ${a(0, 'kicker', 'Up, up and up')}
        ${a(1, 'lead', 'You climbed')}
        ${a(2, 'mega', count(e.value), 'h2')}
        ${a(3, 'lead', e.unit === 'm' ? 'metres.' : 'feet.')}
        ${a(5, 'sub', cmp)}
        <div class="mountain" aria-hidden="true"></div>`);
    }

    /* 6. Sports */
    if (top) {
      const share = s.movingTime ? top.time / s.movingTime : 1;
      let rows = s.bySport.slice(0, 5).map((b) => ({
        emoji: b.sport.emoji, label: b.sport.label, value: b.time,
        valueText: `${R.num(b.time / 3600, b.time < 36000 ? 1 : 0)} h`,
        tip: `${b.sport.label} · ${R.durStr(b.time)} · ${b.count} ${plural(b.count, 'session')}${b.distance > 0 && b.sport.distance ? ' · ' + R.distStr(b.distance) : ''}`,
      }));
      const rest = s.bySport.slice(5);
      if (rest.length) {
        const t = rest.reduce((x, b) => x + b.time, 0);
        const c = rest.reduce((x, b) => x + b.count, 0);
        rows.push({ emoji: '✨', label: 'Everything else', value: t, valueText: `${R.num(t / 3600, 1)} h`, tip: `${rest.length} other sports · ${R.durStr(t)} · ${c} sessions` });
      }
      const chart = rows.length > 1
        ? `<figure class="viz a" style="--d:4"><figcaption>Hours by sport</figcaption>${R.rankBars(rows)}</figure>` : '';
      push('sports', 't-magenta', `
        ${a(0, 'kicker', 'Your top sport')}
        ${a(1, 'big', `<span class="emo">${top.sport.emoji}</span> ${esc(top.sport.label)}`, 'h2')}
        ${a(2, 'sub', `<b>${R.durStr(top.time)}</b> over ${R.num(top.count)} ${plural(top.count, 'session')} — ${rows.length > 1 ? `${pctStr(share)} of all your time.` : 'loyal to the core.'}`)}
        ${chart}`, rows.length > 1 ? 8500 : 6000);
    }

    /* 7. Months */
    const bm = s.busiestMonth;
    push('months', 't-indigo', `
      ${a(0, 'kicker', 'Peak season')}
      ${a(1, 'big', esc(bm.name), 'h2')}
      ${a(2, 'sub', `was your biggest month: <b>${R.durStr(bm.time)}</b> across ${bm.count} ${plural(bm.count, 'session')}.`)}
      <figure class="viz a" style="--d:3"><figcaption>Hours per month</figcaption>
      ${R.barChart({
        values: s.byMonth.map((m) => m.time / 3600),
        labels: s.byMonth.map((m) => m.name[0]),
        tips: s.byMonth.map((m) => `${m.name} · ${R.durStr(m.time)} · ${m.count} ${plural(m.count, 'session')}${m.distance ? ' · ' + R.distStr(m.distance) : ''}`),
        highlight: bm.month,
        peakLabel: `${R.num(bm.time / 3600, 0)} h`,
        aria: `Hours per month. Busiest: ${bm.name}.`,
      })}</figure>`, 8500);

    /* 8. Calendar */
    push('calendar', 't-night', `
      ${a(0, 'kicker', 'Every day, accounted for')}
      ${a(1, 'big', `${count(s.activeDays)} active ${plural(s.activeDays, 'day')}`, 'h2')}
      <figure class="viz a" style="--d:2">${R.calendar(s)}</figure>`, 10000);

    /* 9. Rhythm */
    const fw = s.favWeekday; const ph = s.peakHour;
    push('rhythm', 't-cream', `
      ${a(0, 'kicker', 'Your rhythm')}
      ${a(1, 'big small', `A ${esc(fw.name)},<br>${R.hourStr(ph.hour)} kind of athlete.`, 'h2')}
      <figure class="viz a" style="--d:2"><figcaption>Sessions by weekday</figcaption>
      ${R.barChart({
        values: s.byWeekday.map((d) => d.count),
        labels: s.byWeekday.map((d) => d.name.slice(0, 3)),
        tips: s.byWeekday.map((d) => `${d.name} · ${d.count} ${plural(d.count, 'session')} · ${R.durStr(d.time)}`),
        highlight: fw.day, peakLabel: String(fw.count), height: 120,
        aria: `Sessions by weekday. Most: ${fw.name}.`,
      })}
      <figcaption>Sessions by start time</figcaption>
      ${R.barChart({
        values: s.byHour.map((h) => h.count),
        labels: s.byHour.map((h) => (h.hour % 6 === 0 ? R.hourStr(h.hour).replace(' ', '').toLowerCase() : '')),
        tips: s.byHour.map((h) => `${R.hourStr(h.hour)}–${R.hourStr((h.hour + 1) % 24)} · ${h.count} ${plural(h.count, 'session')}`),
        highlight: ph.hour, peakLabel: String(ph.count), height: 110, gap: 2,
        aria: `Sessions by start hour. Most: ${R.hourStr(ph.hour)}.`,
      })}</figure>`, 9500);

    /* 10. Streak */
    if (s.streak.length >= 3) {
      const st = s.streak;
      const quip = st.length >= 30 ? 'Absolutely relentless.' : st.length >= 14 ? "That's real commitment." : 'Momentum is a superpower.';
      push('streak', 't-orange', `
        ${a(0, 'kicker', 'Longest streak')}
        ${a(1, 'mega', count(st.length), 'h2')}
        ${a(2, 'lead', 'days in a row.')}
        ${a(4, 'sub', `From <b>${R.dateStr(st.start)}</b> to <b>${R.dateStr(st.end)}</b>, you didn't miss a single day. ${quip}`)}
        <div class="flames a" style="--d:3" aria-hidden="true">${'🔥'.repeat(Math.min(st.length, 7))}</div>`);
    }

    /* 11. Greatest hits */
    if (s.top.length >= 3) {
      const byDist = s.topBy === 'distance';
      push('top', 't-teal', `
        ${a(0, 'kicker', 'Your greatest hits')}
        ${a(1, 'big small', byDist ? 'Your 5 longest efforts' : 'Your 5 longest sessions', 'h2')}
        <ol class="hits">${s.top.map((act, i) => `
          <li class="a" style="--d:${2 + i * 0.6}">
            <span class="hit-n">${i + 1}</span>
            <span class="hit-body">
              <span class="hit-name">${esc(act.name || act.sport.label)}</span>
              <span class="hit-meta">${act.sport.emoji} ${R.dateStr(act.start)} · ${R.durStr(act.movingTime)}${act.elevation >= 50 ? ' · ↑' + R.elevStr(act.elevation) : ''}</span>
            </span>
            <span class="hit-val">${byDist ? R.distStr(act.distance) : R.durStr(act.movingTime)}</span>
          </li>`).join('')}</ol>`, 9000);
    }

    /* 12. Biggest climb */
    const bc = s.biggestClimb;
    if (bc && bc.elevation >= 400) {
      push('climb', 't-blue', `
        ${a(0, 'kicker', 'Your biggest climb')}
        ${a(1, 'big small', esc(bc.name || bc.sport.label), 'h2')}
        ${a(2, 'mega', `${count(R.elev(bc.elevation).value)}<span class="unit">${R.elev(1).unit}</span>`, 'p')}
        ${a(4, 'sub', `${bc.sport.emoji} ${R.dateStr(bc.start, { weekday: 'long', month: 'long', day: 'numeric' })}${bc.distance ? ' · ' + R.distStr(bc.distance) : ''} · ${R.durStr(bc.movingTime)}. Your legs still remember.`)}
        <div class="mountain" aria-hidden="true"></div>`);
    }

    /* 13. Gear */
    const g = s.gear[0];
    if (g && g.count >= 3) {
      const g2 = s.gear[1];
      push('gear', 't-magenta', `
        ${a(0, 'kicker', 'Ride or die')}
        ${a(1, 'lead', 'Your most loyal companion')}
        ${a(2, 'big', esc(g.name), 'h2')}
        ${a(4, 'sub', `<b>${g.distance ? R.distStr(g.distance) : R.durStr(g.time)}</b> together over ${g.count} ${plural(g.count, 'activity', 'activities')}.${g2 && g2.count >= 2 ? `<br>Honourable mention: ${esc(g2.name)} (${g2.distance ? R.distStr(g2.distance) : g2.count + ' sessions'}).` : ''}`)}`);
    }

    /* 14. Year over year */
    if (s.prev) {
      const p = s.prev;
      const rows = [
        ['Activities', R.num(p.count), R.num(s.count), changeStr(s.count, p.count)],
        ['Time', R.durStr(p.movingTime), R.durStr(s.movingTime), changeStr(s.movingTime, p.movingTime)],
      ];
      if (s.distance > 1000 || p.distance > 1000) rows.push(['Distance', R.distStr(p.distance), R.distStr(s.distance), changeStr(s.distance, p.distance)]);
      if (s.elevation >= 200 || p.elevation >= 200) rows.push(['Elevation', R.elevStr(p.elevation), R.elevStr(s.elevation), changeStr(s.elevation, p.elevation)]);
      const main = changeStr(s.movingTime, p.movingTime);
      const up = s.movingTime >= p.movingTime;
      push('yoy', 't-indigo', `
        ${a(0, 'kicker', `${s.year} vs ${s.year - 1}`)}
        ${a(1, 'big', up ? `${main.text} more time moving.` : (s.isCurrentYear ? 'The year isn’t done yet.' : 'Quality over quantity.'), 'h2')}
        ${a(2, 'sub', up ? 'You levelled up. Here is the tale of the tape:' : `You're at ${main.text} on time versus last year. Here's the tale of the tape:`)}
        <table class="yoy a" style="--d:3">
          <thead><tr><th></th><th>${s.year - 1}</th><th>${s.year}</th><th></th></tr></thead>
          <tbody>${rows.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td><td><b>${r[2]}</b></td><td class="chg ${r[3].dir}"><span aria-hidden="true">${r[3].dir === 'up' ? '▲' : '▼'}</span> ${r[3].text}</td></tr>`).join('')}</tbody>
        </table>`, 8500);
    }

    /* 15. Persona */
    const pm = s.persona.main;
    push('persona', 't-aurora', `
      ${a(0, 'kicker', 'Your activity personality is…')}
      <div class="persona-emoji a" style="--d:2" aria-hidden="true">${pm.emoji}</div>
      ${a(3, 'big', esc(pm.name), 'h2')}
      ${a(4, 'sub', esc(pm.line))}
      ${s.persona.badges.length ? a(6, 'badges', `<span class="badges-label">With hints of</span>${s.persona.badges.map((b) => `<span class="badge">${b.emoji} ${esc(b.name)}</span>`).join('')}`, 'div') : ''}`, 8000);

    /* 16. Summary */
    push('summary', 't-summary', R.summaryCardHTML(s, yearLabel), Infinity);

    return slides;
  };

  R.summaryCardHTML = (s, yearLabel) => {
    const top = s.topSport;
    const cells = [
      ['Activities', R.num(s.count)],
      ['Hours', R.num(s.movingTime / 3600, 0)],
      s.distance > 1000 ? ['Distance', R.distStr(s.distance, 0)] : ['Active days', R.num(s.activeDays)],
      s.elevation >= 200 ? ['Climbed', R.elevStr(s.elevation)] : ['Best streak', `${s.streak.length} d`],
      ['Top sport', top ? esc(top.sport.label) : '—'],
      ['Best month', esc(s.busiestMonth.name)],
    ];
    return `
      <div class="card a" style="--d:0">
        <div class="card-head"><span>Activity Recap</span><span>${esc(yearLabel)}</span></div>
        <div class="card-persona"><span class="card-emoji" aria-hidden="true">${s.persona.main.emoji}</span><span>${esc(s.persona.main.name)}</span></div>
        <dl class="card-grid">${cells.map((c) => `<div><dt>${c[0]}</dt><dd>${c[1]}</dd></div>`).join('')}</dl>
      </div>
      <div class="actions a" style="--d:2">
        <button type="button" class="btn primary" data-action="save">Save image</button>
        <button type="button" class="btn" data-action="share" hidden>Share</button>
        <button type="button" class="btn" data-action="replay">Replay</button>
        <button type="button" class="btn ghost" data-action="close">Pick another year</button>
      </div>`;
  };
})(window.Recap);
