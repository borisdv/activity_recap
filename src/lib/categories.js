// Groups Garmin activity types (e.g. "trail_running", "Indoor Cycling",
// "lap_swimming") into a handful of recap categories.

import { t } from '../i18n/index.js';

// The order is also the stacking order in charts and the order of the
// colour slots (--cat-<id> in styles.css). That colour order was checked for
// colour-blind separation between neighbours, so keep the two in sync.
// `label` reads the current language.
export const CATEGORIES = [
  { id: 'running', icon: '🏃', hasDistance: true },
  { id: 'cycling', icon: '🚴', hasDistance: true },
  { id: 'swimming', icon: '🏊', hasDistance: true },
  { id: 'water', icon: '🛶', hasDistance: true },
  { id: 'fitness', icon: '🏋️', hasDistance: false },
  { id: 'walking', icon: '🥾', hasDistance: true },
  { id: 'winter', icon: '⛷️', hasDistance: true },
  { id: 'other', icon: '✨', hasDistance: false },
].map((c) => Object.defineProperty(c, 'label', { get: () => t.cats[c.id], enumerable: true }));

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryById(id) {
  return BY_ID.get(id) ?? BY_ID.get('other');
}

// Order matters: the first matching rule wins. Keys have accents removed, so
// Slovak and Czech names match too ("Beh"/"Běh" -> beh, "Chôdza" -> chodza).
// Indoor rowing is gym work, so the fitness rule runs before the rowing one,
// and "jog" is spelled out as "jogg" so that "joga" (yoga) stays in fitness.
const RULES = [
  ['swimming', /swim|plav/],
  ['running', /run|jogg|beh/],
  ['cycling', /cycl|bik|ride|spin|cykl|bicyk|na_kole/],
  ['walking', /walk|hik|trek|mountaineer|chodz|chuz|turist|prechadz|prochaz/],
  ['winter', /ski|snowboard|snowshoe|skat|lyz|snezn|korcul|brusl/],
  [
    'fitness',
    /strength|hiit|cardio|kardio|elliptical|elipt|stair|schod|yoga|joga|pilates|fitness|breath|dych|floor_climb|indoor_row|boxing|crossfit|jump_rope|training|trening|trenink|workout|gym|barre|mobility|posil|silov|cvic|strec|trenaz/,
  ],
  ['water', /row|kayak|kajak|paddl|canoe|kanoe|sail|surf|raft|vesl|placht/],
];

export function stripAccents(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** "Trail Running" / "trail_running_v2" / "Trailový beh" -> "trail_running" / "trailovy_beh" */
export function normalizeTypeKey(type) {
  return stripAccents(type)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_(ws|v\d+)$/, '');
}

/** "trail_running" -> "Trail Running" */
export function labelFromTypeKey(key) {
  if (!key) return 'Unknown';
  return key
    .split('_')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

/** Keeps a readable label as exported ("Virtuálna cyklistika", "HIIT"); turns API keys into words. */
export function typeLabel(type) {
  const t = String(type ?? '').trim();
  if (t && !t.includes('_') && t !== t.toLowerCase()) return t;
  return labelFromTypeKey(normalizeTypeKey(t));
}

export function categorize(type) {
  const key = normalizeTypeKey(type);
  for (const [id, re] of RULES) {
    if (re.test(key)) return id;
  }
  return 'other';
}
