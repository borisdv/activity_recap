// Builds the map data the Places view loads: public/geo/places.bin (town
// names with coordinates) and public/geo/countries.bin (country outlines).
//
//   node scripts/make-geo.mjs <folder>
//
// <folder> holds unzipped GeoNames dumps from download.geonames.org/export/dump:
//   cities500.txt  the world's towns over 500 people
//   SK.txt, CZ.txt  every village, since the app speaks Slovak and Czech
//   PL.txt, HU.txt, AT.txt ... (optional) neighbours: villages up to about
//   40 km from a Slovak or Czech one
// Outlines come from Natural Earth through the world-atlas package.
//
// Both files are gzip under a neutral extension: servers treat ".gz" in
// different ways, while ".bin" always arrives as is and the page unpacks it.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = process.argv[2];
if (!source || !existsSync(join(source, 'cities500.txt'))) {
  console.error('Usage: node scripts/make-geo.mjs <folder with cities500.txt>');
  process.exit(1);
}

const EUROPE = new Set('AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(' '));
const LATIN = /^[\p{Script=Latin}\s.'’-]{3,28}$/u;
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// GeoNames columns: id, name, ascii, alternates, lat, lon, class, code, country, ..., population (14)
const read = (file) =>
  readFileSync(join(source, file), 'utf8')
    .split('\n')
    .map((l) => l.split('\t'))
    .filter((r) => r.length > 14);

const full = readdirSync(source)
  .map((f) => f.match(/^([A-Z]{2})\.txt$/)?.[1])
  .filter(Boolean);

const towns = new Map(); // geonameid -> row
for (const r of read('cities500.txt')) {
  const population = Number(r[14]);
  if (!EUROPE.has(r[8]) && population < 10_000) continue;
  if (r[7] === 'PPLX' || r[7] === 'PPLH') continue; // districts and vanished places
  towns.set(r[0], r);
}
const HOME = ['SK', 'CZ'];
// Grid of roughly 20 x 20 km cells that have a Slovak or Czech place.
const cell = (lat, lon) => [Math.floor(lat / 0.18), Math.floor(lon / 0.28)];
const homeCells = new Set();
// Municipalities also appear as areas (class A). Garmin names activities after
// them, so they should win over a hamlet with the same name.
const municipalities = new Map(); // name -> [lat, lon] of the area
for (const cc of [...full].sort((a, b) => HOME.includes(b) - HOME.includes(a))) {
  const rows = read(`${cc}.txt`);
  for (const r of rows) {
    if (r[6] !== 'A' || !/^ADM[345]$/.test(r[7])) continue;
    const key = `${cc} ${r[1]}`;
    municipalities.set(key, [...(municipalities.get(key) ?? []), [Number(r[4]), Number(r[5])]]);
  }
  for (const r of rows) {
    if (r[6] !== 'P' || ['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLF'].includes(r[7])) continue;
    const [y, x] = cell(Number(r[4]), Number(r[5]));
    if (HOME.includes(cc)) homeCells.add(`${y},${x}`);
    else {
      let near = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near ||= homeCells.has(`${y + dy},${x + dx}`);
      if (!near) continue;
    }
    towns.set(r[0], r);
  }
}

const byCountry = new Map();
for (const r of towns.values()) {
  const [, name, , alternates, lat, lon, , , cc] = r;
  const population = Number(r[14]);
  const names = [name];
  // Local and foreign names of bigger towns: Vienna ~ Wien ~ Viedeň
  if (population >= 20_000 || (EUROPE.has(cc) && population >= 5000)) {
    const seen = new Set([plain(name)]);
    const limit = population >= 100_000 ? 12 : 3;
    for (const alt of alternates.split(',')) {
      if (names.length > limit) break;
      if (!LATIN.test(alt) || alt === alt.toUpperCase() || alt === alt.toLowerCase() || seen.has(plain(alt))) continue;
      seen.add(plain(alt));
      names.push(alt);
    }
  }
  let size = population > 0 ? Math.min(7, Math.floor(Math.log10(population))) : 0;
  const isMunicipality = municipalities.get(`${cc} ${name}`)?.some(([y, x]) => Math.abs(y - lat) < 0.06 && Math.abs(x - lon) < 0.09);
  if (isMunicipality) size = Math.max(size, 2);
  const line = `${names.join('~')}|${Math.round(lat * 100)}|${Math.round(lon * 100)}|${size}`;
  if (!byCountry.has(cc)) byCountry.set(cc, []);
  byCountry.get(cc).push(line);
}
const placesText = [...byCountry.keys()]
  .sort()
  .map((cc) => `=${cc}\n${[...new Set(byCountry.get(cc))].sort().join('\n')}`)
  .join('\n');

// ------------------------------------------------------------ outlines

const world = JSON.parse(readFileSync(join(root, 'node_modules/world-atlas/countries-10m.json'), 'utf8'));
const isoNumeric = JSON.parse(readFileSync(join(root, 'scripts/iso-numeric.json'), 'utf8'));

const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0) / 2);

/** Douglas-Peucker */
function simplify(points, tolerance) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > far) [far, at] = [d, i];
    }
    if (far > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const outlines = {};
for (const g of world.objects.countries.geometries) {
  const cc = isoNumeric[g.id] ?? (g.properties.name === 'Kosovo' ? 'XK' : null);
  if (!cc || cc === 'AQ') continue;
  const { geometry } = feature(world, g);
  const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).map((p) => p[0]);
  const biggest = Math.max(...rings.map(area));
  const main = rings.find((r) => area(r) === biggest);
  const xs = main.map((p) => p[0]);
  const ys = main.map((p) => p[1]);
  const span = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const tolerance = Math.max(0.004, span / 700);
  const list = rings
    .filter((r) => area(r) > biggest / 3000 || area(r) > 0.02)
    .sort((a, b) => area(b) - area(a))
    .map((r) => simplify(r, tolerance))
    .filter((r) => r.length > 3)
    .map((r) => {
      const flat = [];
      let px = 0;
      let py = 0;
      for (const [lon, lat] of r) {
        const x = Math.round(lon * 100);
        const y = Math.round(lat * 100);
        flat.push(x - px, y - py);
        [px, py] = [x, y];
      }
      return flat;
    });
  outlines[cc] = [...(outlines[cc] ?? []), ...list];
}

const out = join(root, 'public/geo');
mkdirSync(out, { recursive: true });
for (const [name, text] of [
  ['places.bin', placesText],
  ['countries.bin', JSON.stringify(outlines)],
]) {
  const packed = gzipSync(text, { level: 9 });
  writeFileSync(join(out, name), packed);
  console.log(`${name}: ${(text.length / 1e6).toFixed(2)} MB -> ${(packed.length / 1e3).toFixed(0)} KB`);
}
console.log(`${towns.size} places in ${byCountry.size} countries; full lists: ${full.join(', ') || 'none'}; ${Object.keys(outlines).length} outlines`);
