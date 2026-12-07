/* Shared helpers: escaping, units, number formatting. */
window.Recap = window.Recap || {};

(function (R) {
  'use strict';

  R.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  R.store = store;

  R.prefs = {
    units: store.get('recap.units', 'metric'),
    setUnits(u) { this.units = u; store.set('recap.units', u); },
  };

  R.MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  R.MONTHS_SHORT = R.MONTHS.map((m) => m.slice(0, 3));
  R.WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const nf = {};
  R.num = (n, dec = 0) => {
    const k = String(dec);
    if (!nf[k]) nf[k] = new Intl.NumberFormat('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return nf[k].format(n);
  };

  /** Pick a sensible number of decimals for a big headline number. */
  R.autoDec = (v) => (v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 1 : 2);

  R.dist = (m) => {
    const imp = R.prefs.units === 'imperial';
    return { value: imp ? m / 1609.344 : m / 1000, unit: imp ? 'mi' : 'km' };
  };
  R.distStr = (m, dec) => {
    const d = R.dist(m);
    return `${R.num(d.value, dec == null ? (d.value >= 100 ? 0 : 1) : dec)} ${d.unit}`;
  };
  R.elev = (m) => {
    const imp = R.prefs.units === 'imperial';
    return { value: imp ? m * 3.28084 : m, unit: imp ? 'ft' : 'm' };
  };
  R.elevStr = (m) => { const e = R.elev(m); return `${R.num(e.value)} ${e.unit}`; };

  R.durStr = (s) => {
    s = Math.round(s || 0);
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    if (h === 0) return `${m} min`;
    return m ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
  };

  R.dateStr = (d, opts) =>
    d.toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric' });

  R.hourStr = (h) => {
    const ap = h < 12 ? 'AM' : 'PM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh} ${ap}`;
  };

  R.dayKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** Whole days since epoch for a local calendar date (DST-safe). */
  R.dayIndex = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

  R.reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
})(window.Recap);
