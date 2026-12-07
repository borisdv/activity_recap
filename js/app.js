/* Landing page: load files or demo data, pick a year, play the story. */
(function (R) {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const state = { activities: [], year: null, demo: false, story: null };

  const status = $('#status');
  const setStatus = (msg, kind) => {
    status.textContent = msg || '';
    status.className = 'status' + (kind ? ' ' + kind : '');
  };

  /* ---------- units ---------- */
  function syncUnits() {
    document.querySelectorAll('[data-units]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.units === R.prefs.units));
    });
  }
  document.querySelectorAll('[data-units]').forEach((b) => {
    b.addEventListener('click', () => { R.prefs.setUnits(b.dataset.units); syncUnits(); });
  });
  syncUnits();

  /* ---------- loading ---------- */
  async function handleFiles(files) {
    files = Array.from(files || []);
    if (!files.length) return;
    setStatus('Reading your activities…', 'busy');
    try {
      const { activities, skipped } = await R.loadFiles(files, (m) => setStatus(m, 'busy'));
      if (!activities.length) throw new Error('No activities found in those files.');
      state.activities = activities;
      state.demo = false;
      setStatus(`Loaded ${R.num(activities.length)} activities${skipped ? ` (skipped ${skipped} unsupported ${skipped === 1 ? 'file' : 'files'})` : ''}.`, 'ok');
      showSetup();
    } catch (e) {
      console.error(e);
      setStatus(e.message || 'Something went wrong reading that file.', 'error');
    }
  }

  const input = $('#file-input');
  const dz = $('#dropzone');
  input.addEventListener('change', () => { handleFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => handleFiles(e.dataTransfer.files));
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  // Dropping outside the zone shouldn't navigate away from the page.
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); if (!dz.contains(e.target)) handleFiles(e.dataTransfer.files); });

  $('#demo-btn').addEventListener('click', () => {
    const y = new Date().getFullYear();
    state.activities = R.demoActivities(y);
    state.demo = true;
    state.year = y;
    setStatus('Demo data loaded — a made-up runner who also rides, swims and lifts.', 'ok');
    showSetup();
    play();
  });

  /* ---------- year picker ---------- */
  function showSetup() {
    const years = R.yearsIn(state.activities);
    if (!state.year || !years.some((y) => y.year === state.year)) state.year = years[0].year;
    const wrap = $('#years');
    wrap.innerHTML = '';
    years.forEach((y) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.setAttribute('aria-pressed', String(y.year === state.year));
      b.innerHTML = `<b>${y.year}</b><span>${R.num(y.count)} ${y.count === 1 ? 'activity' : 'activities'}</span>`;
      b.addEventListener('click', () => {
        state.year = y.year;
        wrap.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
        $('#play-btn').textContent = `Play my ${y.year} recap`;
      });
      wrap.appendChild(b);
    });
    $('#play-btn').textContent = `Play my ${state.year} recap`;
    $('#setup').hidden = false;
  }

  $('#play-btn').addEventListener('click', () => play());

  /* ---------- story ---------- */
  function play() {
    const stats = R.computeStats(state.activities, state.year);
    if (!stats.count) { setStatus(`No activities in ${state.year}.`, 'error'); return; }
    const slides = R.buildSlides(stats);
    if (state.story) state.story.destroy();
    $('#landing').setAttribute('aria-hidden', 'true');
    const story = new R.Story($('#story'), slides, {
      onClose: () => {
        $('#landing').removeAttribute('aria-hidden');
        state.story = null;
        $('#play-btn').focus();
      },
      onEnter: (slide, el) => {
        if (slide.id !== 'summary') return;
        const shareBtn = el.querySelector('[data-action="share"]');
        if (R.canShareFiles()) shareBtn.hidden = false;
        el.querySelector('[data-action="save"]').onclick = async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true; btn.textContent = 'Saving…';
          await R.saveShareImage(stats);
          btn.disabled = false; btn.textContent = 'Save image';
        };
        shareBtn.onclick = () => R.shareImage(stats);
        el.querySelector('[data-action="replay"]').onclick = () => story.go(0);
        el.querySelector('[data-action="close"]').onclick = () => story.close();
      },
    });
    state.story = story;
    story.start(0);
  }

  // Handy for sharing a demo link: index.html#demo jumps straight in.
  if (location.hash === '#demo') $('#demo-btn').click();
})(window.Recap);
