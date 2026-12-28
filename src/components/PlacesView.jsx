import { useMemo, useState } from 'react';
import { t } from '../i18n/index.js';
import { useElementWidth } from '../hooks/useElementWidth.js';
import * as fmt from '../lib/format.js';
import { dotRadius, fitCountry, placeLabels } from '../lib/geo.js';
import { formatMeasure, totalsValue } from '../lib/measures.js';
import { byCountry } from '../lib/places.js';
import { dominant } from '../lib/ring.js';
import { forYear } from '../lib/stats.js';
import { usePlaces } from '../hooks/usePlaces.js';
import YearStrip from './YearStrip.jsx';

const SHORT_LIST = 8;

/** Where you trained: one card per country with a map and its places. */
export default function PlacesView({ activities, years, year, onYear, measure, units, filterBar, hideIndoor, onHideIndoor }) {
  const list = useMemo(() => forYear(activities, year), [activities, year]);
  const { places, hidden, withoutPlace, status, outlines } = usePlaces(list, hideIndoor);
  const countries = useMemo(() => byCountry(places), [places]);
  const known = countries.filter((c) => c.country).length;
  const max = Math.max(...places.map((p) => totalsValue(p, measure, units)), 0);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.places.title}</h1>
          <p className="page-sub">
            {places.length
              ? t.places.sub(fmt.countOf(places.length, 'place'), known ? fmt.countOf(known, 'countryIn') : '…')
              : status === 'loading'
                ? t.places.loading
                : t.places.subNone}
          </p>
        </div>
        <YearStrip years={years} year={year} onYear={onYear} activities={activities} />
      </div>
      {filterBar}

      <label className="check">
        <input type="checkbox" checked={hideIndoor} onChange={(e) => onHideIndoor(e.target.checked)} />
        <span>
          {t.places.hideIndoor}
          <span className="muted small">
            {' '}
            {t.places.hideIndoorHint}
            {hideIndoor && hidden > 0 ? ` · ${t.places.hidden(hidden)}` : ''}
          </span>
        </span>
      </label>

      {status === 'failed' && <p className="status">{t.places.failed}</p>}

      {places.length > 0 && (
        <div className="country-grid">
          {countries.map((c) => (
            <CountryCard
              key={c.country ?? 'unknown'}
              country={c}
              rings={outlines?.[c.country]}
              max={max}
              measure={measure}
              units={units}
              loading={status === 'loading'}
            />
          ))}
        </div>
      )}

      <p className="muted small places-note">
        {t.places.how} {withoutPlace > 0 ? `${t.places.noPlace(withoutPlace)}. ` : ''}
        {t.places.credit}
      </p>
    </>
  );
}

function CountryCard({ country, rings, max, measure, units, loading }) {
  const [all, setAll] = useState(false);
  const value = (p) => totalsValue(p, measure, units);
  const places = [...country.places].sort((a, b) => value(b) - value(a) || b.count - a.count);
  const shown = all || places.length <= SHORT_LIST + 1 ? places : places.slice(0, SHORT_LIST);
  const located = places.filter((p) => p.lat != null);
  const name = country.country ? fmt.countryName(country.country) : loading ? t.places.loading : t.places.unknownCountry;
  const total = places.reduce((sum, p) => sum + value(p), 0);

  return (
    <section className="card country-card" aria-label={name}>
      <div className="section-head">
        <h2>{name}</h2>
        <span className="muted small">
          {fmt.countOf(places.length, 'place')} · {formatMeasure(total, measure, units)}
        </span>
      </div>

      {located.length > 0 && rings && <CountryMap places={located} rings={rings} max={max} value={value} name={name} />}

      <ol className="place-list">
        {shown.map((p) => (
          <li key={p.key} style={{ '--c': `var(--cat-${dominant(p.cats)})` }}>
            <i className="key place-key" />
            <span className="place-name">
              {p.name}
              {p.virtual && <span className="badge">{t.places.virtual}</span>}
              {p.ambiguous && (
                <span className="place-hint" title={t.places.ambiguous} aria-label={t.places.ambiguous}>
                  ?
                </span>
              )}
              {p.lat == null && !loading && <span className="muted small"> · {t.places.noCoords}</span>}
            </span>
            <span className="place-value">
              {value(p) > 0 ? formatMeasure(value(p), measure, units) : '–'}
              {measure !== 'count' && <span className="muted small"> {t.places.times(p.count)}</span>}
            </span>
          </li>
        ))}
      </ol>
      {places.length > shown.length && (
        <button type="button" className="btn btn-quiet more" onClick={() => setAll(true)}>
          {t.places.more(places.length - shown.length)}
        </button>
      )}
    </section>
  );
}

function CountryMap({ places, rings, max, value, name }) {
  const [ref, width] = useElementWidth();
  const height = Math.round(Math.min(300, Math.max(180, width * 0.62)));
  const { paths, points } = useMemo(() => (width ? fitCountry(rings, places, width, height, 14) : { paths: [], points: [] }), [rings, places, width, height]);
  const dots = points.map((p) => ({ ...p, r: dotRadius(value(p.place), max) }));
  const labels = placeLabels(dots, { width, height, size: 12 });

  return (
    <div className="country-map" ref={ref}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={t.places.mapLabel(name, places.map((p) => p.name).join(', '))}
        >
          {paths.map((d, i) => (
            <path key={i} d={d} className="land" />
          ))}
          {[...dots].reverse().map(({ x, y, r, place }) => (
            <circle key={place.key} cx={x} cy={y} r={r} className={`place-dot${place.virtual ? ' virtual' : ''}`} style={{ '--c': `var(--cat-${dominant(place.cats)})` }}>
              <title>{`${place.name} · ${t.places.times(place.count)}`}</title>
            </circle>
          ))}
          {labels.map(({ x, y, anchor, place }) => (
            <text key={place.key} x={x} y={y} dy="0.34em" textAnchor={anchor} className="place-label">
              {place.name}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
