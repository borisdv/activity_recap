import { t } from '../i18n/index.js';
import { countOf } from '../lib/format.js';
import CompareYears from './CompareYears.jsx';

export default function CompareView({ years, filterBar, ...props }) {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.compare.title}</h1>
          <p className="page-sub">
            {years.length > 1 ? t.compare.sub(countOf(years.length, 'year'), `${years.at(-1)}–${years[0]}`) : t.compare.addYear}
          </p>
        </div>
      </div>
      {filterBar}
      <CompareYears years={years} {...props} />
    </>
  );
}
