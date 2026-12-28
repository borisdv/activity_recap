// Map geometry for one country with its places, and loading of the map data.

import { parseGazetteer, parseOutlines } from './places.js';

// ------------------------------------------------------------ loading

async function readPacked(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!gzipped) return new TextDecoder().decode(bytes);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

let pending = null;

/** Town names and country outlines, from this site only and once per visit. */
export function loadGeo(base) {
  pending ??= Promise.all([readPacked(`${base}geo/places.bin`), readPacked(`${base}geo/countries.bin`)])
    .then(([places, countries]) => ({ gazetteer: parseGazetteer(places), outlines: parseOutlines(countries) }))
    .catch((err) => {
      pending = null; // allow another try
      throw err;
    });
  return pending;
}

// ------------------------------------------------------------ fitting

function box(points) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

const join = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const diagonal = (b) => Math.hypot(b[2] - b[0], b[3] - b[1]);
const gap = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

function contains(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const nearestVertex = (ring, [x, y]) => Math.min(...ring.map(([a, b]) => Math.hypot(a - x, b - y)));

/**
 * Projects a country and its places into a width x height box. Far-away parts
 * without places (French Guiana, the Canaries) are left out so that the part
 * you visited fills the frame.
 * @returns {{ paths: string[], points: { x, y, place }[] }}
 */
export function fitCountry(rings = [], places, width, height, pad = 10) {
  const dots = places.map((p) => [p.lon, p.lat]);
  const boxes = rings.map(box);
  const used = new Set();
  for (const dot of dots) {
    let ring = rings.findIndex((r) => contains(r, dot));
    if (ring < 0 && rings.length) {
      const d = rings.map((r) => nearestVertex(r, dot));
      ring = d.indexOf(Math.min(...d));
    }
    if (ring >= 0) used.add(ring);
  }
  // The mainland (rings are sorted by size) joins if it is close to what's used.
  if (rings.length && !used.has(0)) {
    if ([...used].every((i) => gap(boxes[i], boxes[0]) < diagonal(boxes[0]) * 0.2)) used.add(0);
  }

  let view = [...used].map((i) => boxes[i]).concat(dots.length ? [box(dots)] : []).reduce(join);
  const grow = Math.max(0.05, diagonal(view) * 0.01);
  view = [view[0] - grow, view[1] - grow, view[2] + grow, view[3] + grow];

  const squeeze = Math.cos((((view[1] + view[3]) / 2) * Math.PI) / 180);
  const scale = Math.min((width - 2 * pad) / ((view[2] - view[0]) * squeeze), (height - 2 * pad) / (view[3] - view[1]));
  const dx = (width - (view[2] - view[0]) * squeeze * scale) / 2;
  const dy = (height - (view[3] - view[1]) * scale) / 2;
  const project = ([lon, lat]) => [dx + (lon - view[0]) * squeeze * scale, dy + (view[3] - lat) * scale];

  const paths = rings
    .filter((_, i) => used.has(i) || gap(boxes[i], view) === 0)
    .map((r) => `M${r.map((p) => project(p).map((v) => v.toFixed(1)).join(',')).join('L')}Z`);
  const points = places.map((place, i) => {
    const [x, y] = project(dots[i]);
    return { x, y, place };
  });
  return { paths, points };
}

/**
 * Chooses which places get a name on the map and where, so names don't cover
 * each other, the dots or the edge. `points` need x, y, r and place, most
 * important first.
 */
export function placeLabels(points, { width, height, size, max = 8, measure = (text) => text.length * size * 0.54 }) {
  const taken = points.map((p) => [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r]);
  const labels = [];
  points.forEach((p, i) => {
    if (labels.length >= max) return;
    const w = measure(p.place.name);
    const options = [
      { x: p.x + p.r + 4, y: p.y, anchor: 'start', box: [p.x + p.r + 3, p.y - size / 2, p.x + p.r + 5 + w, p.y + size / 2] },
      { x: p.x - p.r - 4, y: p.y, anchor: 'end', box: [p.x - p.r - 5 - w, p.y - size / 2, p.x - p.r - 3, p.y + size / 2] },
      { x: p.x, y: p.y - p.r - size * 0.62, anchor: 'middle', box: [p.x - w / 2, p.y - p.r - size * 1.2, p.x + w / 2, p.y - p.r - 2] },
      { x: p.x, y: p.y + p.r + size * 0.72, anchor: 'middle', box: [p.x - w / 2, p.y + p.r + 2, p.x + w / 2, p.y + p.r + size * 1.3] },
    ];
    const free = options.find(
      ({ box: b }) =>
        b[0] >= 0 && b[2] <= width && b[1] >= 0 && b[3] <= height &&
        taken.every((o, j) => j === i || b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]),
    );
    if (!free) return;
    taken.push(free.box);
    labels.push({ x: free.x, y: free.y, anchor: free.anchor, place: p.place });
  });
  return labels;
}

/** Dot radius: area grows with the value. */
export function dotRadius(value, max, smallest = 3.5, largest = 11) {
  if (!(max > 0) || !(value > 0)) return smallest;
  return Math.max(smallest, Math.sqrt(value / max) * largest);
}
