// Turns Garmin exports into a common activity shape:
//
//   {
//     id, title, typeKey, typeLabel, category,
//     start: 'YYYY-MM-DDTHH:MM:SS' (local wall-clock time), date: 'YYYY-MM-DD',
//     year, month (1-12),
//     distanceM, durationS, movingS, elevationGainM, calories, avgHr, maxHr,
//     place, lat, lon (JSON exports only)
//   }
//
// Missing values are null. Supported inputs:
//   - Activities CSV from Garmin Connect (Activities > All Activities > Export CSV)
//   - *_summarizedActivities.json from the Garmin account data export
//   - Activity lists from the Garmin Connect API (e.g. the python `garminconnect` lib)

import { dictionaries } from '../i18n/index.js';
import { parseCsv } from './csv.js';
import { categorize, normalizeTypeKey, stripAccents, typeLabel } from './categories.js';

const KM = 1000;
const MILE = 1609.344;
const YARD = 0.9144;
const FOOT = 0.3048;
const KJ_PER_KCAL = 4.184;

/** Thrown for files that can't be read; `code` picks the text in the dictionaries. */
export class ImportError extends Error {
  constructor(code) {
    super(dictionaries.en.errors[code]);
    this.code = code;
  }
}

// ---------------------------------------------------------------- helpers

/** Parses "1,234.5", "5.01", "5,01", "--" and plain numbers. */
export function parseNumber(value) {
  if (value == null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  let s = String(value).trim().replace(/\s/g, '');
  if (s === '' || /^-+$/.test(s)) return null;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); // thousands separators
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); // decimal comma
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Parses "01:02:03", "1:02:03.5", "45:12" into seconds. */
export function parseDuration(value) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!/^\d+(:\d{1,2})*(\.\d+)?$/.test(s)) return null;
  return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

const pad = (n) => String(n).padStart(2, '0');

function wallClock(y, mo, d, h = 0, mi = 0, s = 0) {
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(Math.floor(s))}`;
}

/** Parses "2024-03-15 07:12:33" (or ISO-like) into a wall-clock string. */
export function parseLocalDateTime(value) {
  if (value == null) return null;
  const s = String(value).trim();
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return wallClock(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return wallClock(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
}

/** Garmin's startTimeLocal epoch is local wall-clock time stored as if it were UTC. */
function wallClockFromLocalEpoch(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return wallClock(
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
  );
}

const positive = (n) => (n != null && n > 0 ? n : null);

/** Coordinates in degrees, or nulls (0, 0 means "no position"). */
function validPoint(lat, lon) {
  const ok = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);
  return ok ? { lat, lon } : { lat: null, lon: null };
}

function makeActivity({ title, type, start, distanceM, durationS, movingS, elevationGainM, calories, avgHr, maxHr, place, lat, lon }) {
  const typeKey = normalizeTypeKey(type) || 'unknown';
  const category = categorize(typeKey);
  return {
    // Same start minute + same category = same activity, whatever file it came from.
    id: `${start.slice(0, 16)}|${category}`,
    title: title?.trim() || typeLabel(type),
    typeKey,
    typeLabel: typeLabel(type),
    category,
    start,
    date: start.slice(0, 10),
    year: Number(start.slice(0, 4)),
    month: Number(start.slice(5, 7)),
    distanceM: positive(distanceM),
    durationS: positive(durationS),
    movingS: positive(movingS),
    elevationGainM: positive(elevationGainM),
    calories: positive(calories),
    avgHr: positive(avgHr),
    maxHr: positive(maxHr),
    // Only the JSON exports can carry these; see places.js for the CSV.
    place: place?.trim() || null,
    ...validPoint(lat, lon),
  };
}

// ---------------------------------------------------------------- CSV

// Column names as Garmin Connect exports them in English, Slovak and Czech,
// compared without accents and in lower case. `match` catches wording that
// differs slightly between language versions.
const CSV_COLUMNS = {
  type: { names: ['activity type', 'typ aktivity'] },
  date: { names: ['date', 'datum'] },
  title: { names: ['title', 'nazov', 'nazev'] },
  distance: { names: ['distance', 'vzdialenost', 'vzdalenost'] },
  calories: { names: ['calories', 'kalorie'] },
  time: { names: ['time', 'cas'] },
  moving: { names: ['moving time', 'cas jazdy', 'cas pohybu', 'doba pohybu', 'cas v pohybe', 'cas jizdy'] },
  elapsed: { names: ['elapsed time', 'uplynuty cas', 'uplynuly cas'] },
  avgHr: {
    names: ['avg hr', 'average heart rate', 'priemerny tep', 'prumerny tep', 'prumerna tepova frekvence', 'prumerna srdecni frekvence'],
    match: /^(priem|prum)[a-z]*\.? .*\b(tep|tf|srdc)/,
  },
  maxHr: {
    names: ['max hr', 'maximum heart rate', 'maximalny srdcovy tep', 'maximalny tep', 'maximalni tep', 'maximalni tepova frekvence', 'maximalni srdecni frekvence'],
    match: /^max[a-z]*\.? .*\b(tep|tf|srdc)/,
  },
  ascent: {
    names: ['total ascent', 'elev gain', 'celkove stupanie', 'celkove stoupani', 'celkovy vystup'],
    match: /^celkov[a-z]* (stup|stoup|vystup)/,
  },
};

export function normalizeHeader(name) {
  return stripAccents(name)
    .toLowerCase()
    .replace(/[®™]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Column index per field: an exact name first, then the looser pattern. */
export function mapColumns(headerRow) {
  const header = headerRow.map(normalizeHeader);
  const col = {};
  for (const [key, { names, match }] of Object.entries(CSV_COLUMNS)) {
    let i = header.findIndex((h) => names.includes(h));
    if (i < 0 && match) i = header.findIndex((h) => match.test(h));
    col[key] = i;
  }
  return col;
}

/**
 * @param {string} text  CSV file contents
 * @param {{units?: 'metric'|'imperial'}} options  units the Garmin account was set to
 */
export function parseGarminCsv(text, { units = 'metric' } = {}) {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new ImportError('empty');

  const col = mapColumns(rows[0]);
  if (col.type < 0 || col.date < 0) throw new ImportError('notGarmin');

  const imperial = units === 'imperial';
  const activities = [];
  let skipped = 0;

  for (const row of rows.slice(1)) {
    const get = (key) => (col[key] >= 0 ? row[col[key]] : undefined);
    const start = parseLocalDateTime(get('date'));
    const type = get('type');
    if (!start || !type) {
      skipped++;
      continue;
    }

    // Garmin lists swims in pool units (m / yd) and everything else in km / mi.
    let distance = parseNumber(get('distance'));
    if (distance != null) {
      const isSwimInPoolUnits = categorize(type) === 'swimming' && distance >= 25;
      if (isSwimInPoolUnits) distance *= imperial ? YARD : 1;
      else distance *= imperial ? MILE : KM;
    }
    const ascent = parseNumber(get('ascent'));

    activities.push(
      makeActivity({
        title: get('title'),
        type,
        start,
        distanceM: distance,
        durationS: parseDuration(get('time')) ?? parseDuration(get('elapsed')),
        movingS: parseDuration(get('moving')),
        elevationGainM: ascent == null ? null : ascent * (imperial ? FOOT : 1),
        calories: parseNumber(get('calories')),
        avgHr: parseNumber(get('avgHr')),
        maxHr: parseNumber(get('maxHr')),
      }),
    );
  }
  return { activities, skipped };
}

// ---------------------------------------------------------------- JSON

function extractActivityList(data) {
  if (Array.isArray(data)) {
    if (data.length && data.every((d) => Array.isArray(d?.summarizedActivitiesExport))) {
      return data.flatMap((d) => d.summarizedActivitiesExport);
    }
    return data;
  }
  if (Array.isArray(data?.summarizedActivitiesExport)) return data.summarizedActivitiesExport;
  if (Array.isArray(data?.activities)) return data.activities;
  throw new ImportError('noList');
}

function typeOf(item) {
  const t = item.activityType;
  if (typeof t === 'string') return t;
  return t?.typeKey ?? item.sportType ?? null;
}

/**
 * The account data export (summarizedActivities.json) stores epoch ms
 * timestamps, durations in ms, distances and elevation in cm and energy in kJ.
 * The Connect API returns date strings, seconds, metres and kcal.
 */
function fromJsonItem(item) {
  const type = typeOf(item);
  if (!type) return null;

  const isExportFormat = typeof item.startTimeLocal === 'number';
  if (isExportFormat) {
    const start = wallClockFromLocalEpoch(item.startTimeLocal);
    if (!start) return null;
    const cal = parseNumber(item.calories);
    return makeActivity({
      title: item.name,
      type,
      start,
      distanceM: item.distance != null ? item.distance / 100 : null,
      durationS: item.duration != null ? item.duration / 1000 : null,
      movingS: item.movingDuration != null ? item.movingDuration / 1000 : null,
      elevationGainM: item.elevationGain != null ? item.elevationGain / 100 : null,
      calories: cal != null ? cal / KJ_PER_KCAL : null,
      avgHr: parseNumber(item.avgHr),
      maxHr: parseNumber(item.maxHr),
      place: item.locationName,
      lat: item.startLatitude,
      lon: item.startLongitude,
    });
  }

  const start = parseLocalDateTime(item.startTimeLocal ?? item.startTime);
  if (!start) return null;
  return makeActivity({
    title: item.activityName ?? item.name,
    type,
    start,
    distanceM: parseNumber(item.distance),
    durationS: parseNumber(item.duration),
    movingS: parseNumber(item.movingDuration),
    elevationGainM: parseNumber(item.elevationGain),
    calories: parseNumber(item.calories),
    avgHr: parseNumber(item.averageHR ?? item.avgHr),
    maxHr: parseNumber(item.maxHR ?? item.maxHr),
    place: item.locationName,
    lat: item.startLatitude,
    lon: item.startLongitude,
  });
}

export function parseGarminJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError('badJson');
  }
  const list = extractActivityList(data);

  // Multisport parents (triathlons etc.) repeat their legs' totals; drop the
  // parent when its child activities are in the same file.
  const ids = new Set(list.map((a) => a?.activityId).filter((id) => id != null));
  const isParentWithChildren = (a) => Array.isArray(a?.childIds) && a.childIds.some((id) => ids.has(id));

  const activities = [];
  let skipped = 0;
  for (const item of list) {
    const activity = item && !isParentWithChildren(item) ? fromJsonItem(item) : null;
    if (activity) activities.push(activity);
    else skipped++;
  }
  return { activities, skipped };
}

// ---------------------------------------------------------------- entry points

export function parseExportFile(name, text, options = {}) {
  const looksLikeJson = /\.json$/i.test(name) || /^\s*[[{]/.test(text);
  return looksLikeJson ? parseGarminJson(text) : parseGarminCsv(text, options);
}

/** Adds `incoming` to `existing`, skipping activities that are already there. */
export function mergeActivities(existing, incoming) {
  const seen = new Set(existing.map((a) => a.id));
  const merged = [...existing];
  let duplicates = 0;
  for (const a of incoming) {
    if (seen.has(a.id)) {
      duplicates++;
      continue;
    }
    seen.add(a.id);
    merged.push(a);
  }
  merged.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return { activities: merged, added: merged.length - existing.length, duplicates };
}
