// Interface language. `t` is the dictionary of the current language; it is a
// live binding, so importers always see the current one. Text is read while
// rendering, and App re-mounts the page when the language changes.

import cs from './cs.js';
import en from './en.js';
import sk from './sk.js';

const DICTIONARIES = { sk, cs, en };

export const LANGUAGES = [
  { id: 'sk', short: 'SK', name: 'Slovenčina' },
  { id: 'cs', short: 'CZ', name: 'Čeština' },
  { id: 'en', short: 'EN', name: 'English' },
];

export let t = en;
export let lang = 'en';

export function setLanguage(id) {
  lang = DICTIONARIES[id] ? id : 'en';
  t = DICTIONARIES[lang];
}

/** First supported language among the browser's preferences, else English. */
export function detectLanguage(preferred = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]) {
  for (const p of preferred) {
    const id = String(p).slice(0, 2).toLowerCase();
    if (DICTIONARIES[id]) return id;
  }
  return 'en';
}

const pluralRules = new Map();

/**
 * Picks the right form of a noun for `n`. Forms are listed as
 * [one, few, other, fraction]: 1 deň, 2 dni, 5 dní, 1,5 dňa. English repeats.
 */
export function plural(n, forms) {
  if (!pluralRules.has(t.tag)) pluralRules.set(t.tag, new Intl.PluralRules(t.tag));
  const rule = pluralRules.get(t.tag).select(n);
  if (rule === 'one') return forms[0];
  if (rule === 'few') return forms[1];
  if (rule === 'many') return forms[3] ?? forms[2];
  return forms[2];
}

/** Every dictionary, for the test that keeps them in step. */
export const dictionaries = DICTIONARIES;
