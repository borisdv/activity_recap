// Display formatting in the current language. `units` is 'metric' or 'imperial'.

import { plural, t } from '../i18n/index.js';

const MILE = 1609.344;
const YARD = 0.9144;
const FOOT = 0.3048;

const numberFormats = new Map();
function num(value, maxDigits = 0) {
  const key = `${t.tag}|${maxDigits}`;
  let nf = numberFormats.get(key);
  if (!nf) {
    // useGrouping "always": some locales would otherwise leave 4-digit numbers ungrouped
    nf = new Intl.NumberFormat(t.tag, { maximumFractionDigits: maxDigits, minimumFractionDigits: 0, useGrouping: 'always' });
    numberFormats.set(key, nf);
  }
  return nf.format(value);
}

export function formatNumber(value, maxDigits = 0) {
  return num(value ?? 0, maxDigits);
}

/** "254 aktivít", "1 day": the number with the matching form of a noun from the dictionary. */
export function countOf(n, noun, maxDigits = 0) {
  return `${num(n, maxDigits)} ${nounFor(n, noun, maxDigits)}`;
}

/** Just the noun, for layouts that show the number separately. */
export function nounFor(n, noun, maxDigits = 0) {
  return plural(Number(n.toFixed(maxDigits)), t.nouns[noun]);
}

/** Distance as a number (km or mi) for charts and comparisons. */
export function distanceValue(meters, units) {
  return (meters ?? 0) / (units === 'imperial' ? MILE : 1000);
}

export function distanceUnit(units) {
  return units === 'imperial' ? 'mi' : 'km';
}

export function formatDistance(meters, units) {
  const v = distanceValue(meters, units);
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${num(v, digits)} ${distanceUnit(units)}`;
}

/** Swims read better in pool units. */
function formatSwimDistance(meters, units) {
  if (units === 'imperial') return `${num((meters ?? 0) / YARD)} yd`;
  return `${num(meters ?? 0)} m`;
}

export function formatCategoryDistance(meters, units, category) {
  if (category === 'swimming' && (meters ?? 0) < 10_000) return formatSwimDistance(meters, units);
  return formatDistance(meters, units);
}

export function formatElevation(meters, units) {
  if (units === 'imperial') return `${num((meters ?? 0) / FOOT)} ft`;
  return `${num(meters ?? 0)} m`;
}

export function formatDuration(seconds) {
  const total = Math.round(seconds ?? 0);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return t.format.duration(num(h), t.tag.startsWith('en') ? String(m).padStart(2, '0') : m);
  if (m > 0) return t.format.minutes(m);
  return t.format.seconds(total);
}

export function formatPercent(ratio, digits = 0) {
  return t.format.percent(num(ratio * 100, digits));
}

/** "+12%", "−5%", or "±0%". */
export function formatChange(ratio) {
  if (ratio == null) return '';
  const pct = Math.round(ratio * 100);
  if (pct === 0) return `±${t.format.percent(0)}`;
  return `${pct > 0 ? '+' : '−'}${t.format.percent(num(Math.abs(pct)))}`;
}

export const monthShort = (m) => t.monthsShort[m - 1];
export const monthLong = (m) => t.months[m - 1];
/** One capital letter for narrow charts. */
export const monthLetter = (m) => t.monthsShort[m - 1][0].toUpperCase();

export const capitalize = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);

/** '2024-03-15' -> 'Mar 15, 2024' / '15. 3. 2024' */
export function formatDate(date) {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  return t.format.date(y, m, d, monthShort(m));
}

/** 'MM-DD' -> 'Mar 15' / '15. 3.' */
export function formatMonthDay(md) {
  const [m, d] = md.split('-').map(Number);
  return t.format.monthDay(m, d, monthShort(m));
}

/** 'Saturday 20 June' / 'sobota 20. júna' */
export function formatLongDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  const tag = t.tag === 'en-US' ? 'en-GB' : t.tag;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(tag, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

const regionNames = new Map();

/** 'SK' -> 'Slovensko' */
export function countryName(code) {
  if (!regionNames.has(t.tag)) regionNames.set(t.tag, new Intl.DisplayNames([t.tag], { type: 'region' }));
  return regionNames.get(t.tag).of(code);
}
