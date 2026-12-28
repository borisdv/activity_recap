import { t } from '../i18n/index.js';
import * as stats from '../lib/stats.js';
import * as fmt from '../lib/format.js';
import { collectPlaces } from '../lib/places.js';
import { Calendar, Clock, Mountain, Pin, Route, Sparkle } from './icons.jsx';

export default function Highlights({ list, year, units }) {
  const h = stats.highlights(list);
  const about = (a) => `${a.title} · ${fmt.formatDate(a.date)}`;
  const cards = [];

  for (const r of stats.byCategory(list)) {
    const label = t.highlights.longest[r.category];
    if (!label || !r.longest?.distanceM) continue;
    const a = r.longest;
    cards.push({
      key: `longest-${r.category}`,
      cat: r.category,
      icon: <Route />,
      label,
      value: fmt.formatCategoryDistance(a.distanceM, units, a.category),
      sub: `${about(a)}${a.durationS ? ` · ${fmt.formatDuration(a.durationS)}` : ''}`,
    });
  }
  if (h.longestDuration) {
    const a = h.longestDuration;
    cards.push({ key: 'session', cat: a.category, icon: <Clock />, label: t.highlights.session, value: fmt.formatDuration(a.durationS), sub: about(a) });
  }
  if (h.biggestClimb) {
    const a = h.biggestClimb;
    cards.push({ key: 'climb', cat: a.category, icon: <Mountain />, label: t.highlights.climb, value: fmt.formatElevation(a.elevationGainM, units), sub: about(a) });
  }
  const [topPlace] = collectPlaces(list).places;
  if (topPlace) {
    cards.push({
      key: 'place',
      icon: <Pin />,
      label: t.highlights.place,
      value: topPlace.name,
      sub: `${fmt.countOf(topPlace.count, 'activity')}${topPlace.distanceM ? ` · ${fmt.formatDistance(topPlace.distanceM, units)}` : ''}`,
    });
  }
  if (h.busiestMonth) {
    const [y, mo] = h.busiestMonth.key.split('-').map(Number);
    cards.push({
      key: 'month',
      icon: <Calendar />,
      label: t.highlights.month,
      value: `${fmt.capitalize(fmt.monthLong(mo))}${year === 'all' ? ` ${y}` : ''}`,
      sub: `${fmt.formatDuration(h.busiestMonth.durationS)} · ${fmt.countOf(h.busiestMonth.count, 'activity')}`,
    });
  }
  if (h.favouriteWeekday) {
    cards.push({
      key: 'weekday',
      icon: <Calendar />,
      label: t.highlights.weekday,
      value: fmt.capitalize(t.weekdays[h.favouriteWeekday.day]),
      sub: fmt.countOf(h.favouriteWeekday.count, 'activity'),
    });
  }
  if (h.morningShare != null) {
    const early = h.morningShare >= 0.5;
    cards.push({
      key: 'clock',
      icon: <Sparkle />,
      label: early ? t.highlights.early : t.highlights.late,
      value: fmt.formatPercent(early ? h.morningShare : 1 - h.morningShare),
      sub: early ? t.highlights.earlySub : t.highlights.lateSub,
    });
  }

  return (
    <section aria-labelledby="highlights-title">
      <div className="section-title">
        <h2 id="highlights-title">{t.highlights.title}</h2>
      </div>
      <div className="highlight-grid">
        {cards.map((c) => (
          <div className="card highlight" key={c.key} style={c.cat ? { '--c': `var(--cat-${c.cat})` } : undefined}>
            <span className="icon-ring">{c.icon}</span>
            <span className="hl-label">{c.label}</span>
            <span className="hl-value">{c.value}</span>
            <span className="hl-sub">{c.sub}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
