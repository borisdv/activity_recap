import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { byCountry, collectPlaces, isIndoor, parseGazetteer, parseOutlines, placeOf } from '../src/lib/places.js';
import { fitCountry, placeLabels } from '../src/lib/geo.js';
import { normalizeTypeKey } from '../src/lib/categories.js';
import { parseGarminJson } from '../src/lib/garmin.js';

const act = (title, type, date = '2026-05-01', extra = {}) => ({
  title,
  typeLabel: type,
  typeKey: normalizeTypeKey(type),
  category: 'running',
  date,
  distanceM: 5000,
  durationS: 1800,
  elevationGainM: null,
  ...extra,
});

const small = parseGazetteer(`=CO
Valencia|826|-7615|4
=ES
Valencia~València|3947|-38|5
Gandia|3897|-18|4
Mataró|4154|244|5
=SK
Košice~Kosice~Kassa|4871|2126|5
Háj|4863|2085|2
Háj|4886|1888|2
=CZ
Košice|4933|1475|2
=AT
Vienna~Wien~Viedeň|4821|1637|6`);

test('the town is what is left without the activity type', () => {
  const name = (title, type) => placeOf(act(title, type))?.name ?? null;
  assert.equal(name('Košice Beh', 'Beh'), 'Košice');
  assert.equal(name('San Vito Lo Capo Turistika', 'Turistika'), 'San Vito Lo Capo');
  assert.equal(name('Oropesa del Mar Beh', 'Beh'), 'Oropesa del Mar');
  assert.equal(name('Brno Běh', 'Běh'), 'Brno');
  assert.equal(name('Brno Jízda na kole', 'Jízda na kole'), 'Brno');
  assert.equal(name('Riverton Trail Running', 'Trail Running'), 'Riverton');
  assert.equal(name('Girona Gravel/Unpaved Cycling', 'Gravel/Unpaved Cycling'), 'Girona');
  // the name keeps the language it was recorded in
  assert.equal(name('Košice Running', 'Beh'), 'Košice');
  assert.equal(name('Košice Beh', 'Trailový beh'), 'Košice');
});

test('titles without a town have no place', () => {
  for (const [title, type] of [['Beh', 'Beh'], ['Pilates', 'Pilates'], ['HIIT - Tabata', 'HIIT'], ['Cardio', 'Kardio'], ['Morning Running', 'Running'], ['Ranný beh', 'Beh'], ['Tempo Run', 'Running'], ['Košický maratón', 'Beh']]) {
    assert.equal(placeOf(act(title, type)), null, title);
  }
});

test('virtual rides are recognised with their country', () => {
  const p = placeOf(act('ROUVY - Los Gigantes | Tenerife', 'Virtuálna cyklistika'));
  assert.deepEqual(p, { name: 'Los Gigantes', virtual: true, country: 'ES' });
  assert.equal(placeOf(act('ROUVY - Veshab | Tajikistan', 'Virtuálna cyklistika')).country, 'TJ');
  assert.equal(placeOf(act('ROUVY - Popradské pleso | Vysoké Tatry | Slovakia', 'Cyklistika')).country, 'SK');
  assert.equal(placeOf(act('Zwift - Watopia', 'Virtual Cycling')).unsure, true);
  assert.ok(isIndoor(act('Zwift - Watopia', 'Cycling')));
  assert.ok(isIndoor(act('Beh na páse', 'Beh na páse')));
  assert.ok(isIndoor(act('Indoor Cycling', 'Indoor Cycling')));
  assert.ok(!isIndoor(act('Košice Beh', 'Beh')));
});

test('indoor and virtual activities are hidden unless asked for', () => {
  const list = [
    act('Košice Beh', 'Beh'),
    act('Košice Beh', 'Beh'),
    act('ROUVY - La Vuelta | Mataro', 'Virtuálna cyklistika'),
    act('ROUVY - Fat Be Gone | Fat Burner', 'Virtuálna cyklistika'),
    act('Pilates', 'Pilates'),
  ];
  const hiding = collectPlaces(list, { gazetteer: small });
  assert.deepEqual(hiding.places.map((p) => [p.name, p.count]), [['Košice', 2]]);
  assert.equal(hiding.hidden, 1); // the Mataró ride; "Fat Burner" is a workout, not a town
  assert.equal(hiding.withoutPlace, 2);
  const all = collectPlaces(list, { hideIndoor: false, gazetteer: small });
  assert.deepEqual(all.places.map((p) => [p.name, p.virtual, p.country]), [['Košice', false, 'SK'], ['Mataro', true, 'ES']]);
});

test('towns that share a name go to the one near your other activities', () => {
  const list = [
    act('Košice Beh', 'Beh', '2026-03-01'),
    act('Háj Chôdza', 'Chôdza', '2026-03-05'),
    act('Gandia Beh', 'Beh', '2026-07-10'),
    act('Valencia Beh', 'Beh', '2026-07-12'),
    act('Viedeň Beh', 'Beh', '2026-09-01'),
  ];
  const { places } = collectPlaces(list, { gazetteer: small });
  const at = Object.fromEntries(places.map((p) => [p.name, p]));
  assert.equal(at['Košice'].country, 'SK');
  assert.equal(at['Valencia'].country, 'ES');
  assert.equal(at['Háj'].lon, 20.85);
  assert.equal(at['Háj'].ambiguous, true);
  assert.equal(at['Valencia'].ambiguous, false);
  assert.equal(at['Viedeň'].country, 'AT');
  assert.deepEqual(byCountry(places).map((c) => [c.country, c.count]), [['SK', 2], ['ES', 2], ['AT', 1]]);
});

test('unknown towns stay in the list without coordinates', () => {
  const { places } = collectPlaces([act('Zlatá Idka Beh', 'Beh')], { gazetteer: small });
  assert.equal(places[0].lat, null);
  assert.equal(places[0].country, null);
});

test('JSON exports with a location use it instead of the title', () => {
  const json = JSON.stringify([
    { activityName: 'Večerný okruh', activityType: { typeKey: 'running' }, startTimeLocal: '2026-04-01 18:00:00', duration: 1800, distance: 5000, locationName: 'Košice', startLatitude: 48.72, startLongitude: 21.25 },
    { activityName: 'Treadmill', activityType: { typeKey: 'running' }, startTimeLocal: '2026-04-02 18:00:00', duration: 1800, startLatitude: 0, startLongitude: 0 },
  ]);
  const { activities } = parseGarminJson(json);
  const { places } = collectPlaces(activities, { gazetteer: small });
  assert.deepEqual([places.length, places[0].name, places[0].lat, places[0].country], [1, 'Košice', 48.72, 'SK']);
  assert.equal(activities[1].lat, null);
});

test('fitCountry keeps places inside the frame and leaves out far-away islands', () => {
  const mainland = [[0, 40], [10, 40], [10, 48], [0, 48], [0, 40]];
  const farIsland = [[-60, 0], [-55, 0], [-55, 5], [-60, 0]];
  const places = [{ name: 'A', lat: 44, lon: 5 }, { name: 'B', lat: 41, lon: 9 }];
  const { paths, points } = fitCountry([mainland, farIsland], places, 300, 200);
  assert.equal(paths.length, 1);
  for (const p of points) assert.ok(p.x > 0 && p.x < 300 && p.y > 0 && p.y < 200, JSON.stringify(p));
  assert.ok(points[0].y < points[1].y); // north is up
  assert.ok(points[0].x < points[1].x);
});

test('map labels never overlap', () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ x: 100 + (i % 4) * 14, y: 80 + Math.floor(i / 4) * 10, r: 4, place: { name: `Obec číslo ${i}` } }));
  const labels = placeLabels(points, { width: 320, height: 200, size: 12 });
  assert.ok(labels.length >= 1 && labels.length < points.length);
  const box = (l) => {
    const w = l.place.name.length * 12 * 0.54;
    const x = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
    return [x, l.y - 6, x + w, l.y + 6];
  };
  labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => {
    const [p, q] = [box(a), box(b)];
    assert.ok(p[2] <= q[0] || q[2] <= p[0] || p[3] <= q[1] || q[3] <= p[1], `${a.place.name} / ${b.place.name}`);
  }));
});

test('the shipped map data has Slovak and Czech villages and outlines', () => {
  const unpack = (f) => gunzipSync(readFileSync(new URL(`../public/geo/${f}`, import.meta.url))).toString();
  const gazetteer = parseGazetteer(unpack('places.bin'));
  for (const [name, country] of [['kojsov', 'SK'], ['zlata idka', 'SK'], ['velka trna', 'SK'], ['czorsztyn', 'PL'], ['praha', 'CZ'], ['vieden', 'AT'], ['san vito lo capo', 'IT']]) {
    assert.ok(gazetteer.get(name)?.some((x) => x.country === country), name);
  }
  const outlines = parseOutlines(unpack('countries.bin'));
  for (const cc of ['SK', 'CZ', 'PL', 'HU', 'AT', 'IT', 'ES', 'FR', 'US']) assert.ok(outlines[cc]?.[0].length > 20, cc);
  // Bratislava to Košice: Slovakia is about 5.7 degrees wide
  const xs = outlines.SK[0].map((p) => p[0]);
  assert.ok(Math.abs(Math.min(...xs) - 16.8) < 0.15 && Math.abs(Math.max(...xs) - 22.55) < 0.15);
});
