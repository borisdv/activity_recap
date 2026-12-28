import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, detectLanguage, dictionaries, plural, setLanguage, t } from '../src/i18n/index.js';
import * as fmt from '../src/lib/format.js';

afterEach(() => setLanguage('en'));

/** "a.b.c:type" for every leaf; arrays count their length, functions their arity. */
function shape(value, path = '') {
  if (typeof value === 'function') return [`${path}:fn${value.length}`];
  if (Array.isArray(value)) {
    // noun forms: 3 in English, 4 with the Slavic fraction form
    if (path.startsWith('.nouns.')) return [`${path}:noun`];
    return [`${path}:array${value.length}`];
  }
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => shape(v, `${path}.${k}`));
  return [`${path}:${typeof value}`];
}

/** Functions may ignore arguments (Slovak dates don't need the month name). */
const loose = (list) => list.map((x) => x.replace(/:fn\d+$/, ':fn')).sort();

test('every language has the same texts', () => {
  const en = loose(shape(dictionaries.en));
  for (const { id } of LANGUAGES) assert.deepEqual(loose(shape(dictionaries[id])), en, id);
});

test('no text is empty', () => {
  const walk = (v, path) => {
    if (typeof v === 'string') assert.ok(v.trim(), path);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  for (const { id } of LANGUAGES) walk(dictionaries[id], id);
});

test('detectLanguage takes the first supported preference', () => {
  assert.equal(detectLanguage(['sk-SK', 'en']), 'sk');
  assert.equal(detectLanguage(['de-DE', 'cs']), 'cs');
  assert.equal(detectLanguage(['de-DE']), 'en');
  assert.equal(detectLanguage([undefined]), 'en');
});

test('Slovak and Czech nouns follow the number', () => {
  setLanguage('sk');
  assert.deepEqual([1, 2, 4, 5, 21, 254].map((n) => fmt.countOf(n, 'activity')), [
    '1 aktivita', '2 aktivity', '4 aktivity', '5 aktivít', '21 aktivít', '254 aktivít',
  ]);
  assert.equal(fmt.countOf(7.1, 'day', 1), '7,1 dňa');
  assert.equal(fmt.countOf(7.04, 'day', 1), '7 dní'); // the rounded number decides
  setLanguage('cs');
  assert.deepEqual([1, 3, 5].map((n) => fmt.countOf(n, 'year')), ['1 rok', '3 roky', '5 let']);
  setLanguage('en');
  assert.deepEqual([1, 2].map((n) => plural(n, t.nouns.activity)), ['activity', 'activities']);
});

test('numbers, dates and durations follow the language', () => {
  const plain = (s) => s.replace(/\s/g, ' ');
  setLanguage('sk');
  assert.equal(plain(fmt.formatDistance(3_832_000, 'metric')), '3 832 km');
  assert.equal(fmt.formatDistance(18_370, 'metric'), '18,4 km');
  assert.equal(plain(fmt.formatDuration(3723)), '1 h 2 min');
  assert.equal(plain(fmt.formatDate('2026-03-05')), '5. 3. 2026');
  assert.equal(plain(fmt.formatMonthDay('10-25')), '25. 10.');
  assert.equal(plain(fmt.formatPercent(0.18)), '18 %');
  assert.equal(plain(fmt.formatChange(-0.054)), '−5 %');
  setLanguage('en');
  assert.equal(fmt.formatDate('2026-03-05'), 'Mar 5, 2026');
  assert.equal(fmt.formatDuration(3723), '1h 02m');
});
