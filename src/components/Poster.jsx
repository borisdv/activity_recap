// The year on one page: a single SVG in A-series proportions (1000 x 1414), so
// the preview, the PNG and the print are the same drawing. Colours are plain
// values because an exported SVG can't read the page's CSS variables.

import { t } from '../i18n/index.js';
import * as fmt from '../lib/format.js';
import { dotRadius, fitCountry, placeLabels } from '../lib/geo.js';
import { SPORT_COLORS } from '../lib/palette.js';
import { byCountry } from '../lib/places.js';
import { MONTH_STARTS, dayAngle, dominant, onCircle, spokes } from '../lib/ring.js';
import { byCalendarDay, change } from '../lib/stats.js';

const W = 1000;
const H = 1414;
const M = 62; // margin
const INNER = W - 2 * M;
const FONT = "'Outfit Variable', system-ui, sans-serif";

const THEMES = {
  light: { bg: '#f3f4f6', ink: '#121316', soft: '#6b6f77', line: '#d5d8dd', panel: '#ffffff', land: '#d3d8df', bar: '#c9cdd4', glow: ['#ffffff', '#f6d9c8', '#cfdcea'] },
  dark: { bg: '#0b0b0c', ink: '#f4f5f7', soft: '#a0a4ac', line: '#2b2d32', panel: '#16171a', land: '#2a2d33', bar: '#4a4d55', glow: ['#1b1d21', '#5b3a2a', '#253a52'] },
};

let ruler = null;
/** Text width in poster units, measured with the real font. */
function textWidth(text, size, weight = 400) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = `${weight} ${size}px ${FONT}`;
  return ruler.measureText(text).width;
}

/** Shortens text with an ellipsis so that it fits. */
function clip(text, max, size, weight) {
  if (textWidth(text, size, weight) <= max) return text;
  let s = text;
  while (s.length > 1 && textWidth(`${s}…`, size, weight) > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

function Text({ x, y, size, weight = 400, fill, anchor = 'start', max, children, ...rest }) {
  const text = String(children);
  return (
    <text x={x} y={y} fontSize={size} fontWeight={weight} fill={fill} textAnchor={anchor} {...rest}>
      {max ? clip(text, max, size, weight) : text}
    </text>
  );
}

export default function Poster({ story: s, activities, places, outlines, units, theme, name, svgRef }) {
  const c = THEMES[theme];
  const sport = SPORT_COLORS[theme];
  const isAll = s.year === 'all';
  const title = isAll ? spanOf(s) : String(s.year);
  const range = `${fmt.formatDate(s.firstDate)} – ${fmt.formatDate(s.lastDate)}`;
  const titleSize = isAll && title.length > 4 ? 124 : 190;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="poster-svg"
      fontFamily={FONT}
      role="img"
      aria-label={`${t.poster.label(title)}. ${fmt.countOf(s.count, 'activity')}, ${fmt.formatDuration(s.durationS)}, ${fmt.formatDistance(s.distanceM, units)}.`}
    >
      <defs>
        {[
          ['glow-a', c.glow[1], 0.95, 0.06, 0.5],
          ['glow-b', c.glow[2], 0, 0.72, 0.55],
          ['glow-c', c.glow[0], 0.2, 0.2, 0.5],
        ].map(([id, color, cx, cy, r]) => (
          <radialGradient key={id} id={`${id}-${theme}`} cx={cx} cy={cy} r={r}>
            <stop offset="0" stopColor={color} stopOpacity="0.9" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect width={W} height={H} fill={c.bg} />
      {['glow-c', 'glow-a', 'glow-b'].map((id) => (
        <rect key={id} width={W} height={H} fill={`url(#${id}-${theme})`} />
      ))}

      {/* header */}
      <Text x={M - 8} y={M + titleSize * 0.72} size={titleSize} weight={200} fill={c.ink} letterSpacing="-0.04em">
        {title}
      </Text>
      <Text x={M} y={M + titleSize * 0.72 + 46} size={34} weight={300} fill={c.ink}>
        {s.partial ? t.poster.headingSoFar : t.poster.heading}
      </Text>
      {name && (
        <Text x={W - M} y={M + 34} size={40} weight={350} fill={c.ink} anchor="end" max={420}>
          {name}
        </Text>
      )}
      <Text x={W - M} y={M + (name ? 66 : 24)} size={18} fill={c.soft} anchor="end">
        {range}
      </Text>
      <Persona s={s} c={c} y={M + 110} />

      <Ring days={byCalendarDay(activities)} s={s} c={c} sport={sport} cx={M + 262} cy={512} />
      <Numbers s={s} c={c} units={units} x={650} y={266} />

      <Sports s={s} c={c} sport={sport} units={units} y={828} />
      <Months s={s} c={c} x={M} y={990} w={400} h={146} />
      <Best s={s} c={c} sport={sport} units={units} x={M + 456} y={990} w={INNER - 456} />
      <Places places={places} outlines={outlines} c={c} sport={sport} y={1184} />

      <Text x={M} y={H - 27} size={13} fill={c.soft}>
        {t.poster.footer(range)}
      </Text>
      <text x={W - M} y={H - 27} fontSize={16} textAnchor="end" fill={c.ink}>
        <tspan fontWeight="600">activity</tspan>
        <tspan fontWeight="300" fill={c.soft}>
          {' '}
          recap
        </tspan>
      </text>
    </svg>
  );
}

function spanOf(s) {
  const [a, b] = [s.firstDate, s.lastDate].map((d) => d.slice(0, 4));
  return a === b ? a : `${a}–${b}`;
}

function Heading({ x, y, c, children }) {
  return (
    <Text x={x} y={y} size={19} weight={500} fill={c.ink}>
      {children}
    </Text>
  );
}

function Persona({ s, c, y }) {
  const p = s.persona.main;
  const size = 24;
  const w = textWidth(p.name, size, 400);
  return (
    <g>
      <Text x={W - M} y={y} size={14} fill={c.soft} anchor="end">
        {t.poster.persona}
      </Text>
      <Text x={W - M} y={y + 30} size={size} weight={400} fill={c.ink} anchor="end">
        {p.name}
      </Text>
      <text x={W - M - w - 10} y={y + 30} fontSize={28} textAnchor="end">
        {p.emoji}
      </text>
      <Text x={W - M} y={y + 56} size={14} fill={c.soft} anchor="end">
        {t.poster.rhythmLine(s.favWeekday.day, t.format.hour(s.peakHour.hour))}
      </Text>
    </g>
  );
}

function Ring({ days, s, c, sport, cx, cy }) {
  const rOuter = 236;
  const rInner = 142;
  const hours = Math.round(s.durationS / 3600);
  return (
    <g>
      <circle cx={cx} cy={cy} r={rInner} fill="none" stroke={c.line} />
      <circle cx={cx} cy={cy} r={rOuter + 4} fill="none" stroke={c.line} strokeOpacity="0.7" />
      {MONTH_STARTS.map((start, m) => {
        const [x1, y1] = onCircle(cx, cy, rInner - 7, dayAngle(start - 0.5));
        const [x2, y2] = onCircle(cx, cy, rInner, dayAngle(start - 0.5));
        const [lx, ly] = onCircle(cx, cy, rOuter + 19, dayAngle(start + 15));
        return (
          <g key={start}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c.soft} strokeOpacity="0.6" />
            <Text x={lx} y={ly + 4.5} size={13} fill={c.soft} anchor="middle">
              {fmt.monthLetter(m + 1)}
            </Text>
          </g>
        );
      })}
      {spokes(days, cx, cy, rInner, rOuter).map(({ i, category, from, to }) => (
        <line key={i} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={sport[category]} strokeWidth="2.3" strokeLinecap="round" />
      ))}
      <Text x={cx} y={cy + 22} size={96} weight={200} fill={c.ink} anchor="middle" letterSpacing="-0.04em">
        {fmt.formatNumber(hours)}
      </Text>
      <Text x={cx} y={cy + 54} size={22} weight={300} fill={c.ink} anchor="middle">
        {fmt.nounFor(hours, 'hour')}
      </Text>
      <Text x={cx - 262} y={cy + 279} size={12.5} fill={c.soft}>
        {t.poster.ringCaption}
      </Text>
    </g>
  );
}

function Numbers({ s, c, units, x, y }) {
  const p = s.previous;
  const rows = [
    [fmt.formatNumber(s.count), fmt.nounFor(s.count, 'activity'), change(s.count, p?.count)],
    s.distanceM > 0 && [fmt.formatDistance(s.distanceM, units), t.poster.distance, change(s.distanceM, p?.distanceM)],
    s.elevationGainM > 0 && [fmt.formatElevation(s.elevationGainM, units), t.poster.climb, change(s.elevationGainM, p?.elevationGainM)],
    [fmt.formatNumber(s.activeDays), fmt.nounFor(s.activeDays, 'activeDay'), change(s.activeDays, p?.activeDays)],
    s.streak.length > 1 && [fmt.formatNumber(s.streak.length), t.poster.inARow(fmt.nounFor(s.streak.length, 'day')), null],
    s.calories > 0 && [fmt.formatNumber(s.calories), t.poster.calories, change(s.calories, p?.calories)],
  ].filter(Boolean);
  const step = 82;
  const right = W - M;
  return (
    <g>
      {rows.map(([value, label, delta], i) => {
        const top = y + i * step;
        return (
          <g key={label}>
            {i > 0 && <line x1={x} x2={right} y1={top} y2={top} stroke={c.line} />}
            <Text x={x} y={top + 57} size={48} weight={250} fill={c.ink} letterSpacing="-0.03em">
              {value}
            </Text>
            <Text x={right} y={top + 56} size={16} fill={c.soft} anchor="end">
              {label}
            </Text>
            {p && delta != null && (
              <Text x={right} y={top + 34} size={14} weight={500} fill={c.ink} anchor="end">
                {Math.round(delta * 100) === 0 ? fmt.formatChange(0) : `${delta > 0 ? '▲' : '▼'} ${fmt.formatPercent(Math.abs(delta))}`}
              </Text>
            )}
          </g>
        );
      })}
      {p && (
        <Text x={right} y={y + rows.length * step + 18} size={12.5} fill={c.soft} anchor="end">
          {`▲▼ ${t.poster.versus(p.year, p.cutoff ? fmt.formatMonthDay(p.cutoff) : '')}`}
        </Text>
      )}
    </g>
  );
}

function Sports({ s, c, sport, units, y }) {
  const rows = s.bySport.slice(0, 5);
  const total = s.bySport.reduce((sum, r) => sum + r.durationS, 0) || 1;
  const gap = 4;
  const barW = INNER - gap * (s.bySport.length - 1);
  let x = M;
  const cell = INNER / rows.length;
  return (
    <g>
      <Heading x={M} y={y} c={c}>
        {t.poster.sports}
      </Heading>
      {s.bySport.map((r) => {
        const w = Math.max(4, (r.durationS / total) * barW);
        const left = x;
        x += w + gap;
        return <rect key={r.category} x={left} y={y + 16} width={w} height={22} rx={5} fill={sport[r.category]} />;
      })}
      {rows.map((r, i) => {
        const left = M + i * cell;
        const detail = r.distanceM > 0 ? fmt.formatCategoryDistance(r.distanceM, units, r.category) : fmt.countOf(r.count, 'activity');
        return (
          <g key={r.category}>
            <circle cx={left + 6} cy={y + 67} r={6} fill={sport[r.category]} />
            <Text x={left + 19} y={y + 72} size={15} weight={500} fill={c.ink} max={cell - 28}>
              {r.cat.label}
            </Text>
            <Text x={left} y={y + 104} size={26} weight={300} fill={c.ink} letterSpacing="-0.02em">
              {fmt.formatDuration(r.durationS)}
            </Text>
            <Text x={left} y={y + 125} size={14} fill={c.soft} max={cell - 10}>
              {`${fmt.formatPercent(r.durationS / total)} · ${detail}`}
            </Text>
          </g>
        );
      })}
    </g>
  );
}

function Months({ s, c, x, y, w, h }) {
  const max = Math.max(...s.byMonth.map((m) => m.durationS), 1);
  const gap = 9;
  const bw = (w - 11 * gap) / 12;
  const base = y + 16 + h - 20;
  return (
    <g>
      <Heading x={x} y={y} c={c}>
        {t.poster.months}
      </Heading>
      {s.byMonth.map((m, i) => {
        const bh = m.durationS ? Math.max(3, (m.durationS / max) * (h - 44)) : 0;
        const left = x + i * (bw + gap);
        const top = m.month === s.busiestMonth.month;
        return (
          <g key={m.month}>
            {bh > 0 && <path d={bar(left, base - bh, bw, bh, 4)} fill={top ? c.ink : c.bar} />}
            {top && (
              <Text x={left + bw / 2} y={base - bh - 7} size={13} weight={500} fill={c.ink} anchor="middle">
                {`${fmt.formatNumber(m.durationS / 3600)} h`}
              </Text>
            )}
            <Text x={left + bw / 2} y={base + 18} size={12} fill={c.soft} anchor="middle">
              {fmt.monthLetter(m.month)}
            </Text>
          </g>
        );
      })}
      <line x1={x} x2={x + w} y1={base + 0.5} y2={base + 0.5} stroke={c.line} />
    </g>
  );
}

function bar(x, y, w, h, r) {
  const q = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + q}Q${x},${y} ${x + q},${y}H${x + w - q}Q${x + w},${y} ${x + w},${y + q}V${y + h}Z`;
}

function Best({ s, c, sport, units, x, y, w }) {
  const rows = s.bySport
    .filter((r) => t.highlights.longest[r.category] && r.longest?.distanceM)
    .slice(0, 3)
    .map((r) => [t.highlights.longest[r.category], fmt.formatCategoryDistance(r.longest.distanceM, units, r.category), r.longest]);
  if (s.biggestClimb) rows.push([t.highlights.climb, fmt.formatElevation(s.biggestClimb.elevationGainM, units), s.biggestClimb]);
  const longest = s.top.length && !rows.length ? s.top[0] : null;
  if (longest) rows.push([t.highlights.session, fmt.formatDuration(longest.durationS), longest]);
  return (
    <g>
      <Heading x={x} y={y} c={c}>
        {t.poster.best}
      </Heading>
      {rows.map(([label, value, a], i) => {
        const top = y + 18 + i * 37;
        const valueW = textWidth(value, 24, 300);
        return (
          <g key={label}>
            {i > 0 && <line x1={x} x2={x + w} y1={top - 1} y2={top - 1} stroke={c.line} />}
            <circle cx={x + 5} cy={top + 13} r={5} fill={sport[a.category]} />
            <Text x={x + 17} y={top + 17} size={14} weight={500} fill={c.ink} max={w - valueW - 34}>
              {label}
            </Text>
            <Text x={x + 17} y={top + 31} size={11.5} fill={c.soft} max={w - valueW - 34}>
              {`${a.title} · ${fmt.formatDate(a.date)}`}
            </Text>
            <Text x={x + w} y={top + 25} size={24} weight={300} fill={c.ink} anchor="end" letterSpacing="-0.02em">
              {value}
            </Text>
          </g>
        );
      })}
    </g>
  );
}

const MAX_MAPS = 4;

function Places({ places, outlines, c, sport, y }) {
  if (!places.length) return null;
  const countries = byCountry(places).filter((x) => x.country);
  const mapped = outlines ? countries.filter((x) => outlines[x.country] && x.places.some((p) => p.lat != null)).slice(0, MAX_MAPS) : [];
  const h = 170;
  const max = Math.max(...places.map((p) => p.count));
  // The most visited country gets double width.
  const gap = 26;
  const shares = mapped.map((_, i) => (i === 0 && mapped.length > 1 ? 1.7 : 1));
  const unit = (INNER - gap * (mapped.length - 1)) / (shares.reduce((a, b) => a + b, 0) || 1);
  const others = mapped.length ? countries.filter((x) => !mapped.includes(x)) : [];
  const summary =
    fmt.countOf(places.length, 'place') +
    (countries.length ? `, ${fmt.countOf(countries.length, 'country')}` : '') +
    (others.length ? `  +  ${others.map((x) => `${fmt.countryName(x.country)} ${x.count}×`).join(', ')}` : '');
  const names = places.slice(0, 14).map((p) => (p.count > 1 ? `${p.name} ${p.count}×` : p.name)).join(' · ');
  let x = M;
  return (
    <g>
      <Heading x={M} y={y} c={c}>
        {t.poster.places}
      </Heading>
      <Text x={M + textWidth(t.poster.places, 19, 500) + 12} y={y} size={15} fill={c.soft} max={INNER - 120}>
        {summary}
      </Text>
      {mapped.map((country, i) => {
        const w = unit * shares[i];
        const left = x;
        x += w + gap;
        const located = country.places.filter((p) => p.lat != null);
        const { paths, points } = fitCountry(outlines[country.country], located, w, h - 34, 4);
        const dots = points.map((p) => ({ ...p, r: dotRadius(p.place.count, max, 3.4, 11) }));
        const size = 11;
        const labels = placeLabels(dots, { width: w, height: h - 34, size, max: i === 0 ? 9 : 3, measure: (text) => textWidth(text, size, 500) });
        return (
          <g key={country.country} transform={`translate(${left} ${y + 14})`}>
            {paths.map((d, k) => (
              <path key={k} d={d} fill={c.land} />
            ))}
            {[...dots].reverse().map(({ x: px, y: py, r, place }) => (
              <circle key={place.key} cx={px} cy={py} r={r} fill={sport[dominant(place.cats)]} fillOpacity="0.88" stroke={c.panel} strokeWidth="1.4" />
            ))}
            {labels.map(({ x: lx, y: ly, anchor, place }) => (
              <text key={place.key} x={lx} y={ly + 4} fontSize={size} fontWeight="500" textAnchor={anchor} fill={c.ink} stroke={c.land} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke">
                {place.name}
              </text>
            ))}
            <Text x={0} y={h - 12} size={14} weight={500} fill={c.ink} max={w - 40}>
              {`${fmt.countryName(country.country)} · ${country.count}×`}
            </Text>
          </g>
        );
      })}
      {!mapped.length && (
        <Text x={M} y={y + 30} size={15} fill={c.ink} max={INNER}>
          {names}
        </Text>
      )}
    </g>
  );
}
