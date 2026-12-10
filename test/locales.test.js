import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorize, typeLabel } from '../src/lib/categories.js';
import { mapColumns, parseGarminCsv } from '../src/lib/garmin.js';
import { parseCsv } from '../src/lib/csv.js';

// Header row of a real Slovak Garmin Connect export (column names only).
const SK_HEADER =
  'Typ aktivity,Dátum,Obľúbená položka,Názov,Vzdialenosť,Kalórie,Čas,Priemerný tep,Maximálny Srdcový Tep,' +
  'Priemerná kadencia behu,Maximálna kadencia behu,Priemerné tempo,Najlepšie tempo,Celkové stúpanie,Celkové klesanie,' +
  'Priemerná dĺžka kroku,Priem. vertikálny pomer,Priemerná zvislá oscilácia,Priemerná doba kontaktu so zemou,' +
  'Priemerná kadencia behu,Maximálna kadencia behu,Normalized Power® (NP®),Training Stress Score®,' +
  'Maximálny priemerný výkon (20 min.),Priemerný výkon,Maximálny výkon,Kroky,Celkový počet opakovaní,' +
  'Celkový počet sérií,Zníženie energetickej rezervy,Dekompresia,Najlepší čas okruhu,Počet okruhov,Čas jazdy,' +
  'Uplynutý čas,Min. nadmorská výška,Max. nadmorská výška';

// Czech wording as Garmin Connect uses it (short "TF" heart-rate labels included).
const CZ_HEADER =
  'Typ aktivity,Datum,Oblíbené,Název,Vzdálenost,Kalorie,Čas,Prům. TF,Max. TF,Průměrné tempo,Celkový výstup,' +
  'Celkový sestup,Čas pohybu,Uplynulý čas';

test('Slovak column names map to the right fields', () => {
  assert.deepEqual(mapColumns(parseCsv(SK_HEADER)[0]), {
    type: 0,
    date: 1,
    title: 3,
    distance: 4,
    calories: 5,
    time: 6,
    moving: 33,
    elapsed: 34,
    avgHr: 7,
    maxHr: 8,
    ascent: 13,
  });
});

test('Czech column names map to the right fields', () => {
  assert.deepEqual(mapColumns(parseCsv(CZ_HEADER)[0]), {
    type: 0,
    date: 1,
    title: 3,
    distance: 4,
    calories: 5,
    time: 6,
    moving: 12,
    elapsed: 13,
    avgHr: 7,
    maxHr: 8,
    ascent: 10,
  });
});

test('a Slovak export parses end to end', () => {
  const row = (type, date, title, dist, kcal, time, hr, max, ascent, moving, elapsed) =>
    `${type},${date},false,"${title}","${dist}","${kcal}","${time}","${hr}","${max}",` +
    `"--","--","--","--","${ascent}",` +
    Array(19).fill('"--"').join(',') +
    `,"${moving}","${elapsed}","--","--"`;
  const csv = [
    SK_HEADER,
    row('Beh', '2026-10-25 13:08:15', 'Ranný beh', '12.50', '1,091', '01:04:10', '160', '181', '1,222', '01:03:05', '01:07:50'),
    row('Virtuálna cyklistika', '2026-10-24 18:00:00', 'Zwift', '20.00', '300', '00:40:00', '130', '150', '156', '00:40:00', '00:40:00'),
    row('Pilates', '2026-10-23 10:00:00', 'Pilates', '0.00', '75', '00:30:00', '100', '120', '--', '00:30:00', '00:35:00'),
  ].join('\n');
  const { activities, skipped } = parseGarminCsv(csv);
  assert.equal(skipped, 0);
  const [run, ride, gym] = activities;
  assert.equal(run.category, 'running');
  assert.equal(run.typeLabel, 'Beh');
  assert.equal(run.title, 'Ranný beh');
  assert.equal(run.distanceM, 12_500);
  assert.equal(run.calories, 1091);
  assert.equal(run.durationS, 3850);
  assert.equal(run.movingS, 3785);
  assert.equal(run.avgHr, 160);
  assert.equal(run.maxHr, 181);
  assert.equal(run.elevationGainM, 1222);
  assert.equal(ride.category, 'cycling');
  assert.equal(ride.typeLabel, 'Virtuálna cyklistika');
  assert.equal(gym.category, 'fitness');
  assert.equal(gym.distanceM, null);
});

test('Slovak and Czech activity names land in the right sport', () => {
  const cases = {
    Beh: 'running',
    Běh: 'running',
    'Trailový beh': 'running',
    'Beh na páse': 'running',
    'Běh na pásu': 'running',
    Bicyklovanie: 'cycling',
    Cyklistika: 'cycling',
    'Virtuálna cyklistika': 'cycling',
    'Horská cyklistika': 'cycling',
    'Jízda na kole': 'cycling',
    'Plávanie v bazéne': 'swimming',
    'Plavání v bazénu': 'swimming',
    'Plávanie v otvorenej vode': 'swimming',
    Chôdza: 'walking',
    Chůze: 'walking',
    Turistika: 'walking',
    'Bežecké lyžovanie': 'winter',
    'Běžecké lyžování': 'winter',
    Lyžovanie: 'winter',
    Pilates: 'fitness',
    HIIT: 'fitness',
    Kardio: 'fitness',
    Posilňovanie: 'fitness',
    'Silový tréning': 'fitness',
    'Silový trénink': 'fitness',
    Joga: 'fitness',
    Jóga: 'fitness',
    'Veslovanie na trenažéri': 'fitness',
    Veslovanie: 'water',
    Veslování: 'water',
    Tenis: 'other',
  };
  for (const [name, expected] of Object.entries(cases)) {
    assert.equal(categorize(name), expected, name);
  }
});

test('typeLabel keeps exported names and spells out API keys', () => {
  assert.equal(typeLabel('Virtuálna cyklistika'), 'Virtuálna cyklistika');
  assert.equal(typeLabel('HIIT'), 'HIIT');
  assert.equal(typeLabel('road_biking'), 'Road Biking');
  assert.equal(typeLabel('running'), 'Running');
});
