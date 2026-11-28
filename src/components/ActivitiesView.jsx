import { useEffect, useMemo, useState } from 'react';
import * as stats from '../lib/stats.js';
import * as fmt from '../lib/format.js';
import { secondsPerMeter } from '../lib/records.js';
import YearStrip from './YearStrip.jsx';
import { Search } from './icons.jsx';

const PAGE = 100;

// `value` is what the column sorts by; empty values always sort last.
const COLUMNS = [
  { key: 'date', label: 'Date', value: (a) => a.start, first: 'desc' },
  { key: 'title', label: 'Activity', value: (a) => a.title.toLowerCase(), first: 'asc' },
  { key: 'distance', label: 'Distance', num: true, value: (a) => a.distanceM },
  { key: 'time', label: 'Time', num: true, value: (a) => a.durationS },
  {
    key: 'pace',
    label: 'Pace / speed',
    num: true,
    title: 'Sorted by speed, fastest first',
    value: (a) => (secondsPerMeter(a) ? 1 / secondsPerMeter(a) : null),
  },
  { key: 'elevation', label: 'Elev. gain', num: true, value: (a) => a.elevationGainM },
  { key: 'hr', label: 'Avg HR', num: true, value: (a) => a.avgHr },
  { key: 'calories', label: 'Calories', num: true, value: (a) => a.calories },
];

export function sortActivities(list, { key, dir }) {
  const col = COLUMNS.find((c) => c.key === key) ?? COLUMNS[0];
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const va = col.value(a);
    const vb = col.value(b);
    if (va == null || vb == null) {
      if (va != null) return -1;
      if (vb != null) return 1;
    } else if (va !== vb) {
      return va < vb ? -sign : sign;
    }
    return a.start < b.start ? 1 : a.start > b.start ? -1 : 0; // ties: newest first
  });
}

export default function ActivitiesView({ activities, years, year, onYear, units, filterBar }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const [limit, setLimit] = useState(PAGE);

  const list = useMemo(() => stats.forYear(activities, year), [activities, year]);
  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return list;
    return list.filter((a) => {
      const text = `${a.title} ${a.typeLabel}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [list, query]);
  const sorted = useMemo(() => sortActivities(matches, sort), [matches, sort]);
  const t = useMemo(() => stats.totals(matches), [matches]);

  useEffect(() => setLimit(PAGE), [activities, year, query, sort]);

  // Leave out columns that are empty for everything shown (e.g. no heart rate in the export).
  const columns = COLUMNS.filter((c) => !c.num || matches.some((a) => c.value(a) != null));
  const shown = sorted.slice(0, limit);

  const onSort = (col) =>
    setSort((s) => (s.key === col.key ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: col.key, dir: col.first ?? 'desc' }));

  const scope = year === 'all' ? 'all years' : String(year);
  const summary = [
    `${fmt.formatNumber(t.count)} ${t.count === 1 ? 'activity' : 'activities'}`,
    t.distanceM > 0 && fmt.formatDistance(t.distanceM, units),
    fmt.formatDuration(t.durationS),
    t.elevationGainM > 0 && `${fmt.formatElevation(t.elevationGainM, units)} climbed`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Activities</h1>
          <p className="page-sub">
            Every activity in {scope}. Click a column to sort; search matches titles and activity types.
          </p>
        </div>
        <YearStrip years={years} year={year} onYear={onYear} activities={activities} />
      </div>
      {filterBar}
      <section className="card" aria-labelledby="log-title">
        <div className="section-head">
          <div>
            <h2 id="log-title">{query.trim() ? 'Matching activities' : 'Activity log'}</h2>
            <p className="muted small subtitle" aria-live="polite">
              {summary}
            </p>
          </div>
          <label className="search">
            <Search size={16} />
            <span className="sr-only">Search activities</span>
            <input type="search" value={query} placeholder="Search, e.g. trail or marathon" onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        {matches.length === 0 ? (
          <p className="muted empty-note">
            {query.trim() ? `No activities match “${query.trim()}”.` : `No activities for this selection in ${scope}.`}
          </p>
        ) : (
          <div className="table-wrap">
            <table className="log-table">
              <caption className="sr-only">Activities in {scope}, sorted by {columns.find((c) => c.key === sort.key)?.label ?? 'date'}</caption>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className={c.num ? 'num' : undefined}
                      aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      <button type="button" className="sort-btn" title={c.title} onClick={() => onSort(c)}>
                        {c.label}
                        <span className="sort-arrow" aria-hidden="true">
                          {sort.key === c.key ? (sort.dir === 'asc' ? '↑' : '↓') : ''}
                        </span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id}>
                    {columns.map((c) => (
                      <Cell key={c.key} column={c.key} a={a} units={units} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sorted.length > shown.length && (
          <div className="log-more">
            <span className="muted small">
              Showing {fmt.formatNumber(shown.length)} of {fmt.formatNumber(sorted.length)}
            </span>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLimit((l) => l + PAGE)}>
              Show {fmt.formatNumber(Math.min(PAGE, sorted.length - shown.length))} more
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLimit(Infinity)}>
              Show all
            </button>
          </div>
        )}
      </section>
    </>
  );
}

const dash = <span className="muted">–</span>;

function Cell({ column, a, units }) {
  switch (column) {
    case 'date':
      return (
        <td className="log-date">
          {fmt.formatDate(a.date)} <span className="muted">{a.start.slice(11, 16)}</span>
        </td>
      );
    case 'title':
      return (
        <th scope="row" className="log-title" style={{ '--c': `var(--cat-${a.category})` }}>
          <span className="log-name">
            <i className="log-dot" aria-hidden="true" />
            <span>
              <span className="log-main">{a.title}</span>
              <span className="log-type">{a.typeLabel}</span>
            </span>
          </span>
        </th>
      );
    case 'distance':
      return <td className="num">{a.distanceM ? fmt.formatCategoryDistance(a.distanceM, units, a.category) : dash}</td>;
    case 'time':
      return <td className="num">{a.durationS ? fmt.formatClock(a.durationS) : dash}</td>;
    case 'pace':
      return <td className="num">{fmt.formatPace(secondsPerMeter(a), units, a.category) || dash}</td>;
    case 'elevation':
      return <td className="num">{a.elevationGainM ? fmt.formatElevation(a.elevationGainM, units) : dash}</td>;
    case 'hr':
      return <td className="num">{a.avgHr ? `${Math.round(a.avgHr)} bpm` : dash}</td>;
    case 'calories':
      return <td className="num">{a.calories ? fmt.formatNumber(Math.round(a.calories)) : dash}</td>;
    default:
      return <td />;
  }
}
