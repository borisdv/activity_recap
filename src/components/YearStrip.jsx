import { t } from '../i18n/index.js';
import * as fmt from '../lib/format.js';
import { ChevronLeft, ChevronRight } from './icons.jsx';

/** Year picker styled like a date strip: arrows, years with activity dots, and All. */
export default function YearStrip({ years, year, onYear, activities }) {
  const asc = [...years].sort((a, b) => a - b);
  const counts = new Map(asc.map((y) => [y, 0]));
  for (const a of activities) counts.set(a.year, (counts.get(a.year) ?? 0) + 1);
  const max = Math.max(1, ...counts.values());
  const items = [...asc, 'all'];
  const index = items.indexOf(year);
  const go = (d) => {
    const next = items[index + d];
    if (next !== undefined) onYear(next);
  };

  return (
    <nav className="year-strip" aria-label={t.ui.year}>
      <button type="button" className="strip-arrow" aria-label={t.ui.prevYear} disabled={index <= 0} onClick={() => go(-1)}>
        <ChevronLeft size={16} />
      </button>
      <div className="strip-items">
        {items.map((y) => {
          const count = y === 'all' ? activities.length : counts.get(y) ?? 0;
          const dots = y === 'all' ? 0 : Math.max(count ? 1 : 0, Math.round((count / max) * 3));
          return (
            <button key={y} type="button" className="strip-item" aria-pressed={year === y} onClick={() => onYear(y)}>
              <span className="strip-num">
                {y === 'all' ? t.ui.all : y}
                {dots > 0 && (
                  <span className="strip-dots" aria-hidden="true">
                    {Array.from({ length: dots }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
                )}
              </span>
              <span className="strip-sub">{fmt.countOf(count, 'activity')}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="strip-arrow" aria-label={t.ui.nextYear} disabled={index >= items.length - 1} onClick={() => go(1)}>
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
