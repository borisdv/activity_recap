/*
 * Turns export files into a flat list of activities:
 *   { id, name, rawType, sport, start: Date, distance (m), movingTime (s),
 *     elapsedTime (s), elevation (m), avgHr, maxHr, calories, gear }
 *
 * Supported: Strava bulk export (.zip or activities.csv), Garmin Connect
 * "Activities.csv", and single .gpx / .tcx files (optionally .gz).
 */
(function (R) {
  'use strict';

  /* ---------- low level ---------- */

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const nl = text.indexOf('\n');
    const firstLine = nl < 0 ? text : text.slice(0, nl);
    const delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';
    const rows = [];
    let row = [];
    let field = '';
    let inQ = false;
    let start = 0;
    const n = text.length;
    for (let i = 0; i < n; i++) {
      const c = text.charCodeAt(i);
      if (inQ) {
        if (c === 34) {
          if (text.charCodeAt(i + 1) === 34) { field += text.slice(start, i + 1); i++; start = i + 1; }
          else { field += text.slice(start, i); inQ = false; start = i + 1; }
        }
        continue;
      }
      if (c === 34) { field += text.slice(start, i); inQ = true; start = i + 1; }
      else if (text[i] === delim) { row.push(field + text.slice(start, i)); field = ''; start = i + 1; }
      else if (c === 10 || c === 13) {
        row.push(field + text.slice(start, i)); field = '';
        if (c === 13 && text.charCodeAt(i + 1) === 10) i++;
        start = i + 1;
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      }
    }
    const last = field + text.slice(start);
    if (last !== '' || row.length) { row.push(last); rows.push(row); }
    return rows;
  }

  function toNum(s) {
    if (s == null) return NaN;
    s = String(s).trim().replace(/\s/g, '');
    if (!s || s === '--') return NaN;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');       // 1,234.5
    else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,5
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');                   // 10,02
    const v = parseFloat(s);
    return Number.isFinite(v) ? v : NaN;
  }

  function toDuration(s) {
    if (s == null) return NaN;
    s = String(s).trim();
    if (!s || s === '--') return NaN;
    if (s.includes(':')) {
      const parts = s.split(':').map((p) => parseFloat(p.replace(',', '.')));
      if (parts.some((p) => !Number.isFinite(p))) return NaN;
      return parts.reduce((acc, p) => acc * 60 + p, 0);
    }
    return toNum(s);
  }

  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  function mk(utc, y, mo, d, h, mi, se) {
    return utc ? new Date(Date.UTC(y, mo, d, h, mi, se)) : new Date(y, mo, d, h, mi, se);
  }
  function hour12(h, ap) {
    ap = (ap || '').toLowerCase();
    if (ap === 'pm' && h < 12) return h + 12;
    if (ap === 'am' && h === 12) return 0;
    return h;
  }

  /** Parses the date formats seen in Strava/Garmin exports. `utc` = naive times are UTC. */
  function toDate(s, utc) {
    s = String(s || '').trim();
    if (!s) return null;
    let m;
    // "Jan 1, 2024, 7:42:11 AM" (Strava, US)
    m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.? (\d{1,2}),? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AaPp][Mm])?$/);
    if (m && MON[m[1].toLowerCase()] != null) {
      return mk(utc, +m[3], MON[m[1].toLowerCase()], +m[2], hour12(+m[4], m[7]), +m[5], +(m[6] || 0));
    }
    // "1 Jan 2024, 07:42:11" (Strava, UK/EU)
    m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[A-Za-z]*\.? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AaPp][Mm])?$/);
    if (m && MON[m[2].toLowerCase()] != null) {
      return mk(utc, +m[3], MON[m[2].toLowerCase()], +m[1], hour12(+m[4], m[7]), +m[5], +(m[6] || 0));
    }
    // ISO-ish "2024-01-05 07:12:33" / "2024-01-05T07:12:33Z"
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/);
    if (m) {
      if (m[7]) return new Date(s.replace(' ', 'T'));
      return mk(utc, +m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function nz(v) { return Number.isFinite(v) && v > 0 ? v : 0; }
  function orNull(v) { return Number.isFinite(v) && v > 0 ? v : null; }

  function finish(a) {
    a.sport = R.sportFor(a.rawType);
    a.distance = nz(a.distance);
    a.elapsedTime = nz(a.elapsedTime);
    a.movingTime = nz(a.movingTime) || a.elapsedTime;
    a.elevation = nz(a.elevation);
    // Guard against obviously broken rows (e.g. a stuck watch recording for days).
    if (a.movingTime > 3 * 86400) a.movingTime = a.elapsedTime = 0;
    return a;
  }

  /* ---------- CSV formats ---------- */

  function headerIndex(header) {
    const idx = {};
    header.forEach((h, i) => {
      const k = h.trim().toLowerCase();
      (idx[k] = idx[k] || []).push(i);
    });
    return idx;
  }

  function parseStrava(rows, idx) {
    const col = (name) => idx[name] || [];
    // Strava repeats some headers: the first "Distance" is in the athlete's display unit,
    // the later one is metres. Prefer the last non-empty value of each.
    const last = (row, name) => {
      const a = col(name);
      for (let k = a.length - 1; k >= 0; k--) {
        const v = row[a[k]];
        if (v != null && String(v).trim() !== '') return v;
      }
      return '';
    };
    const distCols = col('distance');
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const start = toDate(row[col('activity date')[0]], true);
      if (!start) continue;
      let distance = NaN;
      if (distCols.length > 1 && String(row[distCols[distCols.length - 1]] || '').trim() !== '') {
        distance = toNum(row[distCols[distCols.length - 1]]);
      } else if (distCols.length) {
        distance = toNum(row[distCols[0]]) * 1000; // older exports: single column in km
      }
      out.push(finish({
        id: last(row, 'activity id') || `s${r}`,
        name: last(row, 'activity name'),
        rawType: last(row, 'activity type'),
        start,
        distance,
        movingTime: toDuration(last(row, 'moving time')),
        elapsedTime: toDuration(last(row, 'elapsed time')),
        elevation: toNum(last(row, 'elevation gain')),
        avgHr: orNull(toNum(last(row, 'average heart rate'))),
        maxHr: orNull(toNum(last(row, 'max heart rate'))),
        calories: orNull(toNum(last(row, 'calories'))),
        gear: (last(row, 'activity gear') || '').trim() || null,
        commute: /^(true|1)$/i.test(String(last(row, 'commute')).trim()),
      }));
    }
    return out;
  }

  function parseGarmin(rows, idx, imperialHint) {
    const pick = (row, ...names) => {
      for (const n of names) if (idx[n]) return row[idx[n][0]];
      return '';
    };
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const start = toDate(pick(row, 'date', 'start time', 'start'), false);
      if (!start) continue;
      const rawType = pick(row, 'activity type', 'type', 'sport');
      let dist = toNum(pick(row, 'distance'));
      // Garmin reports swims in metres/yards and everything else in km/mi.
      if (Number.isFinite(dist)) {
        if (/swim/i.test(rawType)) dist = imperialHint ? dist * 0.9144 : dist;
        else dist = imperialHint ? dist * 1609.344 : dist * 1000;
      }
      let elev = toNum(pick(row, 'total ascent', 'elevation gain'));
      if (imperialHint && Number.isFinite(elev)) elev *= 0.3048;
      out.push(finish({
        id: `g${r}`,
        name: pick(row, 'title', 'name'),
        rawType,
        start,
        distance: dist,
        movingTime: toDuration(pick(row, 'moving time', 'time')),
        elapsedTime: toDuration(pick(row, 'elapsed time', 'time')),
        elevation: elev,
        avgHr: orNull(toNum(pick(row, 'avg hr', 'average heart rate'))),
        maxHr: orNull(toNum(pick(row, 'max hr', 'max heart rate'))),
        calories: orNull(toNum(pick(row, 'calories'))),
        gear: null,
      }));
    }
    return out;
  }

  function parseActivityCSV(text, imperialHint) {
    const rows = parseCSV(text);
    if (rows.length < 2) throw new Error('That CSV file is empty.');
    const idx = headerIndex(rows[0]);
    if (idx['activity date'] && idx['activity type']) return parseStrava(rows, idx);
    if ((idx['date'] || idx['start time']) && (idx['activity type'] || idx['type'] || idx['sport'])) {
      return parseGarmin(rows, idx, imperialHint);
    }
    throw new Error("That CSV doesn't look like a Strava or Garmin activity export.");
  }

  /* ---------- GPX / TCX ---------- */

  const tags = (el, name) => Array.from(el.getElementsByTagNameNS('*', name));
  const text1 = (el, name) => { const t = el && tags(el, name)[0]; return t ? t.textContent.trim() : ''; };

  function haversine(a, b) {
    const R0 = 6371008.8;
    const toRad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toRad;
    const dLon = (b.lon - a.lon) * toRad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2;
    return 2 * R0 * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function trackStats(pts) {
    let distance = 0; let gain = 0; let moving = 0;
    let ref = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i > 0 && Number.isFinite(p.lat) && Number.isFinite(pts[i - 1].lat)) {
        const d = haversine(pts[i - 1], p);
        distance += d;
        if (p.t && pts[i - 1].t) {
          const dt = (p.t - pts[i - 1].t) / 1000;
          if (dt > 0 && dt <= 60 && d / dt > 0.3) moving += dt;
        }
      }
      if (Number.isFinite(p.ele)) {
        // Hysteresis so GPS altitude jitter doesn't inflate the climb.
        if (ref == null || p.ele < ref) ref = p.ele;
        else if (p.ele - ref >= 3) { gain += p.ele - ref; ref = p.ele; }
      }
    }
    const times = pts.filter((p) => p.t).map((p) => p.t.getTime());
    const elapsed = times.length > 1 ? (times[times.length - 1] - times[0]) / 1000 : 0;
    return { distance, gain, moving, elapsed, start: times.length ? new Date(times[0]) : null };
  }

  function parseXML(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Could not read that file (invalid XML).');
    return doc;
  }

  function parseGPX(text, filename) {
    const doc = parseXML(text);
    const pts = tags(doc, 'trkpt').concat(tags(doc, 'rtept')).map((el) => {
      const t = text1(el, 'time');
      return {
        lat: parseFloat(el.getAttribute('lat')),
        lon: parseFloat(el.getAttribute('lon')),
        ele: parseFloat(text1(el, 'ele')),
        t: t ? new Date(t) : null,
      };
    });
    const st = trackStats(pts);
    const trk = tags(doc, 'trk')[0];
    const meta = tags(doc, 'metadata')[0];
    const start = st.start || (meta && text1(meta, 'time') ? new Date(text1(meta, 'time')) : null);
    if (!start || Number.isNaN(start.getTime())) return [];
    const hrs = tags(doc, 'hr').map((e) => parseFloat(e.textContent)).filter(Number.isFinite);
    return [finish({
      id: `gpx:${filename}:${start.getTime()}`,
      name: (trk && text1(trk, 'name')) || filename.replace(/\.(gpx|tcx)(\.gz)?$/i, ''),
      rawType: (trk && text1(trk, 'type')) || '',
      start,
      distance: st.distance,
      movingTime: st.moving,
      elapsedTime: st.elapsed,
      elevation: st.gain,
      avgHr: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null,
      maxHr: hrs.length ? Math.max(...hrs) : null,
      calories: null,
      gear: null,
    })];
  }

  function parseTCX(text, filename) {
    const doc = parseXML(text);
    return tags(doc, 'Activity').map((act, n) => {
      const laps = tags(act, 'Lap');
      const direct = (el, name) => {
        const c = Array.from(el.children).find((ch) => ch.localName === name);
        return c ? parseFloat(c.textContent) : NaN;
      };
      let time = 0; let dist = 0; let cal = 0;
      laps.forEach((l) => {
        time += direct(l, 'TotalTimeSeconds') || 0;
        dist += direct(l, 'DistanceMeters') || 0;
        cal += direct(l, 'Calories') || 0;
      });
      const pts = tags(act, 'Trackpoint').map((tp) => {
        const pos = tags(tp, 'Position')[0];
        const t = text1(tp, 'Time');
        return {
          lat: pos ? parseFloat(text1(pos, 'LatitudeDegrees')) : NaN,
          lon: pos ? parseFloat(text1(pos, 'LongitudeDegrees')) : NaN,
          ele: parseFloat(text1(tp, 'AltitudeMeters')),
          t: t ? new Date(t) : null,
        };
      });
      const st = trackStats(pts);
      const idTxt = text1(act, 'Id');
      const start = idTxt ? new Date(idTxt) : st.start;
      if (!start || Number.isNaN(start.getTime())) return null;
      const hrs = tags(act, 'HeartRateBpm').map((e) => parseFloat(text1(e, 'Value'))).filter(Number.isFinite);
      return finish({
        id: `tcx:${filename}:${n}:${start.getTime()}`,
        name: text1(act, 'Notes') || filename.replace(/\.tcx(\.gz)?$/i, ''),
        rawType: act.getAttribute('Sport') || '',
        start,
        distance: dist || st.distance,
        movingTime: time || st.moving,
        elapsedTime: st.elapsed || time,
        elevation: st.gain,
        avgHr: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null,
        maxHr: hrs.length ? Math.max(...hrs) : null,
        calories: cal || null,
        gear: null,
      });
    }).filter(Boolean);
  }

  /* ---------- zip / gzip ---------- */

  async function bytes(blob) { return new Uint8Array(await blob.arrayBuffer()); }
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
  const u64 = (b, o) => u32(b, o) + u32(b, o + 4) * 0x100000000;

  /** Reads the zip central directory only, so multi-GB exports stay cheap. */
  async function zipEntries(file) {
    const tailLen = Math.min(file.size, 65557 + 20);
    const tailStart = file.size - tailLen;
    const tail = await bytes(file.slice(tailStart));
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("That doesn't look like a zip file.");
    let cdSize = u32(tail, eocd + 12);
    let cdOffset = u32(tail, eocd + 16);
    if (cdOffset === 0xffffffff || cdSize === 0xffffffff || u16(tail, eocd + 10) === 0xffff) {
      const loc = eocd - 20;
      if (loc >= 0 && u32(tail, loc) === 0x07064b50) {
        const off = u64(tail, loc + 8);
        const z = await bytes(file.slice(off, off + 56));
        if (u32(z, 0) === 0x06064b50) { cdSize = u64(z, 40); cdOffset = u64(z, 48); }
      }
    }
    const cd = await bytes(file.slice(cdOffset, cdOffset + cdSize));
    const dec = new TextDecoder();
    const entries = [];
    let p = 0;
    while (p + 46 <= cd.length && u32(cd, p) === 0x02014b50) {
      const method = u16(cd, p + 10);
      let csize = u32(cd, p + 20);
      let usize = u32(cd, p + 24);
      const nlen = u16(cd, p + 28); const xlen = u16(cd, p + 30); const clen = u16(cd, p + 32);
      let offset = u32(cd, p + 42);
      const name = dec.decode(cd.subarray(p + 46, p + 46 + nlen));
      let x = p + 46 + nlen; const xend = x + xlen;
      while (x + 4 <= xend) {
        const id = u16(cd, x); const sz = u16(cd, x + 2);
        if (id === 1) {
          let q = x + 4;
          if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
          if (csize === 0xffffffff) { csize = u64(cd, q); q += 8; }
          if (offset === 0xffffffff) { offset = u64(cd, q); q += 8; }
        }
        x += 4 + sz;
      }
      entries.push({ name, method, csize, usize, offset });
      p = xend + clen;
    }
    return entries;
  }

  async function zipRead(file, e) {
    const lh = await bytes(file.slice(e.offset, e.offset + 30));
    if (u32(lh, 0) !== 0x04034b50) throw new Error('Corrupt zip entry: ' + e.name);
    const start = e.offset + 30 + u16(lh, 26) + u16(lh, 28);
    const blob = file.slice(start, start + e.csize);
    if (e.method === 0) return blob;
    if (e.method === 8) return inflate(blob, 'deflate-raw');
    throw new Error('Unsupported zip compression in ' + e.name);
  }

  async function inflate(blob, format) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot unzip files. Try a recent Chrome, Edge, Firefox or Safari — or unzip and drop activities.csv.');
    }
    return new Response(blob.stream().pipeThrough(new DecompressionStream(format))).blob();
  }

  async function blobText(blob) { return blob.text(); }

  async function parseTrackBlob(blob, name) {
    const lower = name.toLowerCase();
    if (lower.endsWith('.gz')) { blob = await inflate(blob, 'gzip'); name = name.slice(0, -3); }
    const t = await blobText(blob);
    if (/\.gpx$/i.test(name)) return parseGPX(t, name.split('/').pop());
    if (/\.tcx$/i.test(name)) return parseTCX(t.trim(), name.split('/').pop());
    return [];
  }

  async function fromZip(file, onProgress, imperialHint) {
    const entries = await zipEntries(file);
    const csv = entries.find((e) => /(^|\/)activities\.csv$/i.test(e.name))
      || entries.find((e) => /\.csv$/i.test(e.name) && !/__macosx/i.test(e.name) && /activit/i.test(e.name));
    if (csv) return parseActivityCSV(await blobText(await zipRead(file, csv)), imperialHint);

    const tracks = entries.filter((e) => /\.(gpx|tcx)(\.gz)?$/i.test(e.name) && !/__macosx/i.test(e.name));
    if (!tracks.length) throw new Error('No activities.csv, GPX or TCX files found inside that zip.');
    const out = [];
    for (let i = 0; i < tracks.length; i++) {
      try { out.push(...await parseTrackBlob(await zipRead(file, tracks[i]), tracks[i].name)); } catch (e) { /* skip bad file */ }
      if (onProgress && i % 10 === 0) onProgress(`Reading tracks… ${i + 1} / ${tracks.length}`);
    }
    return out;
  }

  /* ---------- public ---------- */

  /** Loads any mix of supported files. Returns { activities, skipped }. */
  R.loadFiles = async (files, onProgress) => {
    const imperialHint = R.prefs.units === 'imperial';
    const all = [];
    let skipped = 0;
    let lastError = null;
    for (const f of files) {
      const name = f.name.toLowerCase();
      try {
        if (name.endsWith('.zip')) all.push(...await fromZip(f, onProgress, imperialHint));
        else if (name.endsWith('.csv')) all.push(...parseActivityCSV(await f.text(), imperialHint));
        else if (/\.(gpx|tcx)(\.gz)?$/.test(name)) all.push(...await parseTrackBlob(f, f.name));
        else skipped++;
      } catch (e) {
        lastError = e;
        skipped++;
      }
    }
    if (!all.length && lastError) throw lastError;
    // The same activity can arrive twice (CSV + its GPX): keep the first.
    const seen = new Set();
    const activities = [];
    all.sort((a, b) => a.start - b.start).forEach((a) => {
      const k = `${a.sport.key}|${Math.round(a.start.getTime() / 120000)}`;
      if (seen.has(k)) return;
      seen.add(k);
      activities.push(a);
    });
    return { activities, skipped };
  };

  // Exposed for tests.
  R._parse = { parseCSV, toNum, toDuration, toDate, parseActivityCSV, parseGPX, parseTCX };
})(window.Recap);
