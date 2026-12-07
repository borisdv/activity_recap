/* A tap-through "stories" player: progress bars, auto-advance, hold to pause. */
(function (R) {
  'use strict';

  const HOLD_MS = 280;

  R.Story = class Story {
    constructor(root, slides, opts) {
      this.root = root;
      this.slides = slides;
      this.opts = opts || {};
      this.i = -1;
      this.elapsed = 0;
      this.paused = false;
      this.holding = false;
      this.hovering = false;
      this.last = 0;
      this.render();
      this.bind();
    }

    render() {
      const frame = this.root.querySelector('.story-frame');
      this.progress = frame.querySelector('.progress');
      this.stage = frame.querySelector('.slides');
      this.pauseBtn = frame.querySelector('[data-action="pause"]');
      this.progress.innerHTML = this.slides.map(() => '<span class="seg"><span class="fill"></span></span>').join('');
      this.stage.innerHTML = this.slides.map((s, i) => `
        <section class="slide ${s.theme}" data-slide="${s.id}" aria-roledescription="slide"
          aria-label="${i + 1} of ${this.slides.length}" aria-hidden="true">
          <div class="deco" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="slide-inner">${s.html}</div>
        </section>`).join('');
      this.segs = Array.from(this.progress.children).map((el) => el.firstElementChild);
      this.els = Array.from(this.stage.children);
      // Size headline numbers by their final length so "12,345" fits as well as "42".
      this.stage.querySelectorAll('.mega').forEach((m) => {
        m.style.setProperty('--len', Math.max(3, m.textContent.trim().length));
      });
    }

    bind() {
      const frame = this.root.querySelector('.story-frame');
      let downAt = 0; let downX = 0; let holdTimer = 0;
      this.onDown = (e) => {
        if (e.button > 0 || e.target.closest('button, a, input, .actions')) return;
        downAt = performance.now(); downX = e.clientX;
        holdTimer = setTimeout(() => { this.holding = true; this.root.classList.add('holding'); }, HOLD_MS);
      };
      this.onUp = (e) => {
        if (!downAt) return;
        clearTimeout(holdTimer);
        const held = this.holding;
        this.holding = false; this.root.classList.remove('holding');
        downAt = 0;
        if (held || e.target.closest('button, a, input, .actions')) return;
        const rect = frame.getBoundingClientRect();
        if (downX - rect.left < rect.width * 0.3) this.prev(); else this.next();
      };
      this.onCancel = () => { clearTimeout(holdTimer); downAt = 0; this.holding = false; this.root.classList.remove('holding'); };
      frame.addEventListener('pointerdown', this.onDown);
      frame.addEventListener('pointerup', this.onUp);
      frame.addEventListener('pointercancel', this.onCancel);
      frame.oncontextmenu = (e) => e.preventDefault();

      this.onKey = (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); this.next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.prev(); }
        else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); this.togglePause(); }
        else if (e.key === 'Escape') this.close();
      };
      document.addEventListener('keydown', this.onKey);

      this.onVis = () => { if (document.hidden) this.setPaused(true); };
      document.addEventListener('visibilitychange', this.onVis);

      this.root.querySelector('[data-action="exit"]').onclick = () => this.close();
      this.pauseBtn.onclick = () => this.togglePause();

      // Tooltips: hover (desktop) shows details and pauses the clock.
      const tip = document.getElementById('tooltip');
      const show = (e) => {
        const t = e.target.closest('[data-tip]');
        if (!t || !this.stage.contains(t)) return;
        tip.textContent = t.getAttribute('data-tip');
        tip.hidden = false;
        this.hovering = true;
        t.classList.add('hover');
        move(e);
      };
      const move = (e) => {
        if (tip.hidden) return;
        const pad = 14;
        const w = tip.offsetWidth; const h = tip.offsetHeight;
        let x = e.clientX + pad; let y = e.clientY - h - pad;
        if (x + w > window.innerWidth - 8) x = e.clientX - w - pad;
        if (y < 8) y = e.clientY + pad;
        tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      };
      const hide = (e) => {
        const t = e.target.closest('[data-tip]');
        if (t) t.classList.remove('hover');
        tip.hidden = true;
        this.hovering = false;
      };
      this.onOver = (e) => { if (e.pointerType === 'mouse') show(e); };
      this.onMove = (e) => { if (e.pointerType === 'mouse') move(e); };
      this.onOut = hide;
      this.stage.addEventListener('pointerover', this.onOver);
      this.stage.addEventListener('pointermove', this.onMove);
      this.stage.addEventListener('pointerout', this.onOut);
    }

    start(i = 0) {
      this.root.hidden = false;
      document.body.classList.add('story-open');
      this.go(i);
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      const loop = (now) => {
        const dt = now - this.last; this.last = now;
        this.tick(dt);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
      this.root.querySelector('.story-frame').focus({ preventScroll: true });
    }

    tick(dt) {
      const s = this.slides[this.i];
      if (!s) return;
      if (!this.paused && !this.holding && !this.hovering && Number.isFinite(s.dur)) {
        this.elapsed += dt;
        if (this.elapsed >= s.dur) { this.next(); return; }
      }
      const p = Number.isFinite(s.dur) ? Math.min(1, this.elapsed / s.dur) : 1;
      this.segs[this.i].style.transform = `scaleX(${p})`;
    }

    go(i) {
      if (i < 0 || i >= this.slides.length) return;
      const prevEl = this.els[this.i];
      if (prevEl) { prevEl.classList.remove('active'); prevEl.setAttribute('aria-hidden', 'true'); }
      this.i = i;
      this.elapsed = 0;
      this.segs.forEach((f, k) => { f.style.transform = `scaleX(${k < i ? 1 : 0})`; });
      const el = this.els[i];
      // Restart CSS entrance animations.
      el.classList.remove('active'); void el.offsetWidth;
      el.classList.add('active');
      el.setAttribute('aria-hidden', 'false');
      this.root.dataset.theme = this.slides[i].theme;
      document.getElementById('tooltip').hidden = true;
      this.hovering = false;
      this.countUp(el);
      if (this.opts.onEnter) this.opts.onEnter(this.slides[i], el, this);
    }

    next() { if (this.i < this.slides.length - 1) this.go(this.i + 1); }
    prev() { if (this.i > 0) this.go(this.i - 1); else this.go(0); }

    setPaused(p) {
      this.paused = p;
      this.root.classList.toggle('paused', p);
      this.pauseBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
      this.pauseBtn.setAttribute('aria-pressed', String(p));
    }
    togglePause() { this.setPaused(!this.paused); }

    countUp(el) {
      if (R.reducedMotion()) return;
      el.querySelectorAll('.count').forEach((c) => {
        const to = parseFloat(c.dataset.to);
        const dec = parseInt(c.dataset.dec, 10) || 0;
        const delay = 250;
        const dur = 1300;
        const t0 = performance.now() + delay;
        c.textContent = R.num(0, dec);
        const step = (now) => {
          const k = Math.min(1, Math.max(0, (now - t0) / dur));
          const e = 1 - Math.pow(1 - k, 4);
          c.textContent = R.num(to * e, dec);
          if (k < 1 && el.classList.contains('active')) requestAnimationFrame(step);
          else c.textContent = R.num(to, dec);
        };
        requestAnimationFrame(step);
      });
    }

    close() {
      this.destroy();
      if (this.opts.onClose) this.opts.onClose();
    }

    destroy() {
      cancelAnimationFrame(this.raf);
      document.removeEventListener('keydown', this.onKey);
      document.removeEventListener('visibilitychange', this.onVis);
      const frame = this.root.querySelector('.story-frame');
      frame.removeEventListener('pointerdown', this.onDown);
      frame.removeEventListener('pointerup', this.onUp);
      frame.removeEventListener('pointercancel', this.onCancel);
      this.stage.removeEventListener('pointerover', this.onOver);
      this.stage.removeEventListener('pointermove', this.onMove);
      this.stage.removeEventListener('pointerout', this.onOut);
      this.root.hidden = true;
      this.root.classList.remove('paused', 'holding');
      document.body.classList.remove('story-open');
      document.getElementById('tooltip').hidden = true;
    }
  };
})(window.Recap);
