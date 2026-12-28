// Where activities happened.
//
// Garmin's CSV has no coordinates, but it names outdoor activities after the
// nearest town plus the activity type: "Košice Beh", "Valencia Running".
// Taking the type off the end leaves the town. The account data export (JSON)
// can also carry a location name and start coordinates; those win when present.

import { stripAccents } from './categories.js';

export const normalizeName = (text) =>
  /^[A-Za-z]+$/.test(text)
    ? text.toLowerCase() // the common case, worth a shortcut with 200,000 names to read
    : stripAccents(text)
        .toLowerCase()
        .replace(/ł/g, 'l')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

// ------------------------------------------------------------ names

// Default activity names in English, Slovak and Czech, without accents. The
// name is fixed when the activity is recorded, so it can be in another
// language than the export: all of them are tried, longest first.
const TYPE_NAMES = [
  'running', 'trail running', 'treadmill running', 'track running', 'street running', 'ultra running', 'virtual running', 'indoor running',
  'cycling', 'road cycling', 'mountain biking', 'gravel cycling', 'gravel unpaved cycling', 'indoor cycling', 'virtual cycling', 'cyclocross', 'e biking', 'e bike mountain',
  'walking', 'casual walking', 'speed walking', 'hiking', 'mountaineering', 'swimming', 'open water swimming', 'pool swim', 'pool swimming',
  'skiing', 'resort skiing', 'resort skiing snowboarding', 'backcountry skiing', 'cross country skiing', 'cross country classic skiing', 'snowboarding', 'snowshoeing',
  'inline skating', 'ice skating', 'rowing', 'kayaking', 'paddling', 'stand up paddleboarding', 'multisport', 'triathlon',
  // Slovak
  'beh', 'trailovy beh', 'terenny beh', 'beh v terene', 'beh na pase', 'beh na drahe', 'cyklistika', 'cestna cyklistika', 'horska cyklistika', 'bicyklovanie', 'cestne bicyklovanie', 'horske bicyklovanie',
  'chodza', 'turistika', 'plavanie', 'plavanie v bazene', 'plavanie v otvorenej vode', 'plavanie na otvorenej vode', 'lyzovanie', 'bezecke lyzovanie', 'zjazdove lyzovanie', 'skialpinizmus', 'snezniciach', 'korculovanie', 'veslovanie',
  // Czech
  'trailovy beh', 'beh v terenu', 'beh na pasu', 'beh na draze', 'silnicni cyklistika', 'jizda na kole', 'chuze', 'plavani', 'plavani v bazenu', 'plavani ve volne vode', 'lyzovani', 'bezecke lyzovani', 'sjezdove lyzovani', 'brusleni', 'veslovani',
];
const SUFFIXES = [...new Set(TYPE_NAMES)].map((n) => n.split(' ')).sort((a, b) => b.length - a.length);

// "Morning Running" and the like are not towns.
const NOT_A_PLACE = new Set(
  ('morning afternoon evening lunch night noon daily easy long short slow fast tempo recovery base interval intervals sunday saturday race test indoor outdoor virtual treadmill my the a ' +
    'ranny rano poobedny popoludnajsi vecerny vecer obedny nocny lahky dlhy kratky pomaly rychly volny regeneracny nedelny sobotny moj ' +
    'ranni odpoledni vecerni poledni nocni lehky dlouhy kratky rychly regeneracni nedelni sobotni muj').split(' '),
);

/** Virtual platforms put their name first: "ROUVY - Los Gigantes | Tenerife". */
const PLATFORM = /^\s*(rouvy|zwift|mywhoosh|bkool|fulgaz|trainerroad|kinomap|wahoo|systm|rgt|tacx|indievelo|onelap|peloton|trainingpeaks virtual)\b[\s:–|-]*/i;
const INDOOR_TYPE = /virtual|indoor|treadmill|trenaz|na_pase|na_pasu|interier|vnitrni|vnutorn|halov/;

export function isIndoor(a) {
  return PLATFORM.test(a.title) || INDOOR_TYPE.test(a.typeKey);
}

function townFromTitle(title, typeName) {
  const words = title.normalize('NFC').trim().split(/\s+/);
  const plain = words.map(normalizeName);
  const own = normalizeName(typeName).split(' ');
  for (const suffix of [own, ...SUFFIXES]) {
    // "Gravel/Unpaved" is one word in the title but two when normalized
    const tail = plain.join(' ');
    const wanted = suffix.join(' ');
    if (!wanted || tail === wanted || !tail.endsWith(` ${wanted}`)) continue;
    let keep = words.length;
    for (let rest = suffix.length; rest > 0 && keep > 0; ) rest -= plain[--keep].split(' ').filter(Boolean).length;
    const town = words.slice(0, keep).join(' ').replace(/[\s,–-]+$/, '');
    return normalizeName(town).split(' ').every((w) => NOT_A_PLACE.has(w)) ? null : town;
  }
  return null;
}

// ------------------------------------------------------------ countries

const ISO =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FK FM FO FR GA GB GD GE GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WS XK YE ZA ZM ZW'.split(' ');

// Regions that virtual rides use instead of a country.
const REGIONS = {
  ES: 'Tenerife, Gran Canaria, Lanzarote, Fuerteventura, La Palma, Canary Islands, Mallorca, Majorca, Menorca, Ibiza, Andalusia, Catalonia, Basque Country, Asturias, Galicia, Costa Blanca',
  IT: 'Sicily, Sardinia, Tuscany, Dolomites, Lombardy, South Tyrol, Veneto, Piedmont, Liguria, Emilia Romagna',
  PT: 'Azores, Madeira, Algarve',
  FR: 'Corsica, Provence, Brittany, Normandy, Alsace, French Alps, Pyrenees',
  GR: 'Crete, Rhodes, Corfu, Peloponnese',
  GB: 'England, Scotland, Wales, Northern Ireland, UK, Great Britain',
  DE: 'Bavaria, Black Forest',
  AT: 'Tyrol, Carinthia, Styria, Salzburgerland',
  BE: 'Flanders, Wallonia',
  CZ: 'Czech Republic',
  TR: 'Turkey',
  CA: 'British Columbia, Alberta, Ontario, Quebec, Nova Scotia',
  AU: 'Tasmania, Queensland, New South Wales',
  ID: 'Bali',
  US: 'USA, US, Alabama, Alaska, Arizona, Arkansas, California, Colorado, Connecticut, Delaware, Florida, Hawaii, Idaho, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maine, Maryland, Massachusetts, Michigan, Minnesota, Mississippi, Missouri, Montana, Nebraska, Nevada, New Hampshire, New Jersey, New Mexico, New York, North Carolina, North Dakota, Ohio, Oklahoma, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Tennessee, Texas, Utah, Vermont, Virginia, Washington, West Virginia, Wisconsin, Wyoming',
};

let countryLookup = null;
function countryByName(name) {
  if (!countryLookup) {
    countryLookup = new Map();
    for (const [cc, names] of Object.entries(REGIONS)) for (const n of names.split(', ')) countryLookup.set(normalizeName(n), cc);
    const english = new Intl.DisplayNames(['en'], { type: 'region' });
    for (const cc of ISO) countryLookup.set(normalizeName(english.of(cc)), cc);
  }
  return countryLookup.get(normalizeName(name)) ?? null;
}

// ------------------------------------------------------------ one activity

/**
 * @returns {{ name: string, virtual: boolean, country?: string, lat?: number, lon?: number, unsure?: boolean } | null}
 * `unsure` names only count when the gazetteer knows them ("Fat Burner" is a workout, not a town).
 */
export function placeOf(a) {
  const platform = a.title.match(PLATFORM);
  if (platform) {
    const parts = a.title.slice(platform[0].length).split('|').map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return null;
    for (let i = parts.length - 1; i > 0; i--) {
      const country = countryByName(parts[i]);
      if (country) return { name: parts[0], virtual: true, country };
    }
    return { name: parts.at(-1), virtual: true, unsure: true };
  }
  const virtual = isIndoor(a);
  const name = a.place || townFromTitle(a.title, a.typeLabel);
  if (!name) return null;
  if (a.lat != null && a.lon != null) return { name, virtual, lat: a.lat, lon: a.lon };
  return { name, virtual };
}

// ------------------------------------------------------------ all activities

/**
 * Groups activities by place, most visited first.
 * @param {{ hideIndoor?: boolean, gazetteer?: Map|null }} options
 */
export function collectPlaces(activities, { hideIndoor = true, gazetteer = null } = {}) {
  const map = new Map();
  let hidden = 0;
  let withoutPlace = 0;
  for (const a of activities) {
    const p = placeOf(a);
    if (!p || (p.unsure && gazetteer && !gazetteer.has(normalizeName(p.name)))) {
      withoutPlace++;
      continue;
    }
    if (hideIndoor && p.virtual) {
      hidden++;
      continue;
    }
    if (p.unsure && !gazetteer) continue;
    const key = `${normalizeName(p.name)}${p.virtual ? '|virtual' : ''}`;
    let row = map.get(key);
    if (!row) {
      row = { key, name: p.name, virtual: p.virtual, country: p.country ?? null, lat: p.lat ?? null, lon: p.lon ?? null, count: 0, distanceM: 0, durationS: 0, elevationGainM: 0, cats: {}, days: [], ambiguous: false };
      map.set(key, row);
    }
    row.count += 1;
    row.distanceM += a.distanceM ?? 0;
    row.durationS += a.durationS ?? 0;
    row.elevationGainM += a.elevationGainM ?? 0;
    row.cats[a.category] = (row.cats[a.category] ?? 0) + 1;
    row.days.push(Date.parse(`${a.date}T00:00:00Z`) / 86_400_000);
  }
  const places = [...map.values()].sort((a, b) => b.count - a.count || b.durationS - a.durationS);
  if (gazetteer) locate(places, gazetteer);
  return { places, hidden, withoutPlace };
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

const NEAR_DAYS = 10;
const FAR_KM = 400; // beyond this it's a trip anyway, and further isn't less likely

/**
 * Adds coordinates and a country. Many towns share a name, so names with one
 * match are settled first and act as anchors for the rest, most visited first.
 * Being close to where you were within ten days counts most; for a far trip or
 * without such a hint the bigger town wins. Exact accents help too.
 */
function locate(places, gazetteer) {
  const open = [];
  const anchors = [];
  for (const p of places) {
    if (p.lat != null) {
      p.country ??= nearestCountry(p, gazetteer);
      anchors.push(p);
      continue;
    }
    let found = gazetteer.get(normalizeName(p.name)) ?? [];
    if (p.virtual && p.country) found = found.filter((c) => c.country === p.country);
    if (!found.length) continue;
    if (found.length === 1 && !p.virtual) {
      Object.assign(p, { lat: found[0].lat, lon: found[0].lon, country: found[0].country });
      anchors.push(p);
    } else open.push([p, found]);
  }

  const biggest = (found) => Math.max(...found.map((c) => c.size));
  open.sort(([a, x], [b, y]) => b.count - a.count || biggest(y) - biggest(x));
  for (const [p, found] of open) {
    const real = p.virtual ? [] : anchors.filter((x) => !x.virtual);
    const near = real.filter((x) => gapDays(p.days, x.days) <= NEAR_DAYS);
    const [refs, perKm, perSize] = near.length ? [near, 1, 60] : [real, 0.5, 100];
    const scored = found
      .map((c) => ({
        c,
        score:
          (refs.length ? perKm * Math.min(FAR_KM, ...refs.map((r) => distanceKm(c, r))) : 0) -
          perSize * c.size +
          (c.name.normalize('NFC') === p.name.normalize('NFC') ? 0 : 150),
      }))
      .sort((a, b) => a.score - b.score);
    const best = scored[0].c;
    Object.assign(p, { lat: best.lat, lon: best.lon, country: best.country });
    anchors.push(p);
    const second = scored[1];
    p.ambiguous = Boolean(second) && second.score - scored[0].score < 250 && best.size - second.c.size < 2 && distanceKm(second.c, best) > 5;
  }
}

/** Smallest gap in days between two sets of visits. */
function gapDays(a, b) {
  let best = Infinity;
  for (const x of a) for (const y of b) best = Math.min(best, Math.abs(x - y));
  return best;
}

function nearestCountry(p, gazetteer) {
  let best = null;
  for (const list of gazetteer.values()) {
    for (const c of list) {
      if (Math.abs(c.lat - p.lat) > 0.5 || Math.abs(c.lon - p.lon) > 0.8) continue;
      const d = distanceKm(c, p);
      if (!best || d < best.d) best = { d, country: c.country };
    }
  }
  return best?.country ?? null;
}

/** Places grouped by country, most visited first; unknown countries last. */
export function byCountry(places) {
  const map = new Map();
  for (const p of places) {
    const key = p.country ?? '';
    const row = map.get(key) ?? { country: p.country, count: 0, places: [] };
    row.count += p.count;
    row.places.push(p);
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => Boolean(b.country) - Boolean(a.country) || b.count - a.count);
}

// ------------------------------------------------------------ data files

/**
 * places.bin: one block per country ("=SK"), one town per line:
 * name[~other name...]|lat*100|lon*100|size (0-7, powers of ten of population;
 * municipalities at least 2)
 */
export function parseGazetteer(text) {
  const map = new Map();
  let country = '';
  for (const line of text.split('\n')) {
    if (line[0] === '=') {
      country = line.slice(1);
      continue;
    }
    const [names, lat, lon, size] = line.split('|');
    if (!lon) continue;
    for (const name of names.split('~')) {
      const key = normalizeName(name);
      const entry = { name, country, lat: lat / 100, lon: lon / 100, size: Number(size) };
      const list = map.get(key);
      if (!list) map.set(key, [entry]);
      else if (!list.some((e) => e.lat === entry.lat && e.lon === entry.lon)) list.push(entry);
    }
  }
  return map;
}

/** countries.bin: { SK: [[lon, lat, dLon, dLat, ...], ...] } in hundredths of a degree. */
export function parseOutlines(text) {
  const out = {};
  for (const [cc, rings] of Object.entries(JSON.parse(text))) {
    out[cc] = rings.map((flat) => {
      const ring = [];
      let x = 0;
      let y = 0;
      for (let i = 0; i < flat.length; i += 2) {
        x += flat[i];
        y += flat[i + 1];
        ring.push([x / 100, y / 100]);
      }
      return ring;
    });
  }
  return out;
}
