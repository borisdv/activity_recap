import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/index.js';
import { usePlaces } from '../../hooks/usePlaces.js';
import { forYear } from '../../lib/stats.js';
import { computeStory } from '../../lib/story.js';
import { canShareFiles, saveShareImage, shareImage } from '../../lib/shareImage.js';
import { Close, Pause, Play } from '../icons.jsx';
import { buildSlides } from './slides.jsx';
import './story.css';

const HOLD_MS = 280;

/**
 * Full-screen, tap-through year story. Tap the right side (or →) for the next
 * slide, the left side (or ←) to go back, press and hold (or Space) to pause,
 * Esc to close.
 */
export default function StoryPlayer({ activities, year, dataEnd, units, hideIndoor, onClose }) {
  const story = useMemo(() => computeStory(activities, year, dataEnd), [activities, year, dataEnd]);
  const inYear = useMemo(() => forYear(activities, year), [activities, year]);
  // Counted before the map data arrives too, so slides never appear mid-story.
  const { places } = usePlaces(inYear, hideIndoor);
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const canShare = useMemo(canShareFiles, []);

  const frameRef = useRef(null);
  const fills = useRef([]);
  const state = useRef({ index: 0, elapsed: 0, paused: false, holding: false });
  state.current.paused = paused;
  state.current.holding = holding;

  const slidesRef = useRef([]);
  const go = useCallback((i) => {
    if (i < 0 || i >= slidesRef.current.length) return;
    state.current.index = i;
    state.current.elapsed = 0;
    setIndex(i);
  }, []);
  const next = useCallback(() => go(state.current.index + 1), [go]);
  const prev = useCallback(() => go(Math.max(0, state.current.index - 1)), [go]);

  const withBusy = (fn) => async () => {
    setBusy(true);
    try {
      await fn(story, units);
    } finally {
      setBusy(false);
    }
  };
  const actions = {
    save: withBusy(saveShareImage),
    share: withBusy(shareImage),
    replay: () => {
      setRun((r) => r + 1);
      go(0);
    },
    close: onClose,
    busy,
    canShare,
  };
  // `actions` is rebuilt every render, but only `busy` changes what the slides show.
  const slides = useMemo(() => buildSlides(story, units, actions, places), [story, units, busy, canShare, places]);
  slidesRef.current = slides;
  const slide = slides[Math.min(index, slides.length - 1)];

  // Progress bars: finished segments full, upcoming empty.
  useEffect(() => {
    fills.current.forEach((el, k) => {
      if (el) el.style.transform = `scaleX(${k < index ? 1 : 0})`;
    });
  }, [index, run]);

  // Clock: advances the current slide unless paused, held or on the last slide.
  useEffect(() => {
    let raf;
    let last = performance.now();
    const loop = (now) => {
      const dt = now - last;
      last = now;
      const s = state.current;
      const current = slidesRef.current[s.index];
      if (current && Number.isFinite(current.dur)) {
        if (!s.paused && !s.holding) s.elapsed += dt;
        if (s.elapsed >= current.dur) {
          go(s.index + 1);
        } else {
          const el = fills.current[s.index];
          if (el) el.style.transform = `scaleX(${Math.min(1, s.elapsed / current.dur)})`;
        }
      } else if (fills.current[s.index]) {
        fills.current[s.index].style.transform = 'scaleX(1)';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [go]);

  // Keyboard, tab visibility, scroll lock and focus.
  useEffect(() => {
    const opener = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      } else if (e.key === ' ' && !e.target.closest?.('button')) {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    const onVisibility = () => document.hidden && setPaused(true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    frameRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      document.body.style.overflow = overflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, [next, prev, onClose]);

  // Tap left/right to move, press and hold to pause.
  const press = useRef({ at: 0, x: 0, timer: 0, held: false });
  const isControl = (target) => target.closest('button, a, .story-actions');
  const onPointerDown = (e) => {
    if (e.button > 0 || isControl(e.target)) return;
    const p = press.current;
    p.at = performance.now();
    p.x = e.clientX;
    p.held = false;
    clearTimeout(p.timer);
    p.timer = setTimeout(() => {
      p.held = true;
      setHolding(true);
    }, HOLD_MS);
  };
  const onPointerUp = (e) => {
    const p = press.current;
    if (!p.at) return;
    clearTimeout(p.timer);
    p.at = 0;
    setHolding(false);
    if (p.held || isControl(e.target)) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (p.x - rect.left < rect.width * 0.3) prev();
    else next();
  };
  const onPointerCancel = () => {
    clearTimeout(press.current.timer);
    press.current.at = 0;
    setHolding(false);
  };

  return (
    <div className="story-overlay" role="dialog" aria-modal="true" aria-label={t.story.label(year)}>
      <div
        ref={frameRef}
        className={`story-frame${holding ? ' holding' : ''}`}
        data-theme={slide.theme}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="story-progress" aria-hidden="true">
          {slides.map((s, i) => (
            <span className="seg" key={s.id}>
              <span className="fill" ref={(el) => (fills.current[i] = el)} />
            </span>
          ))}
        </div>

        <div className="story-controls">
          <button type="button" className="sr-only story-skip" onClick={prev} disabled={index === 0}>
            {t.story.prev}
          </button>
          <button type="button" className="sr-only story-skip" onClick={next} disabled={index === slides.length - 1}>
            {t.story.next}
          </button>
          <button
            type="button"
            className="story-icon"
            aria-label={paused ? t.story.play : t.story.pause}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
          <button type="button" className="story-icon" aria-label={t.story.close} onClick={onClose}>
            <Close size={18} />
          </button>
        </div>

        <section
          key={`${run}-${index}`}
          className={`slide ${slide.theme}`}
          style={slide.color ? { '--c': slide.color } : undefined}
          aria-roledescription="slide"
          aria-label={t.story.slideOf(index + 1, slides.length)}
        >
          <div className="deco" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="slide-inner">{slide.content}</div>
        </section>

        {(paused || holding) && (
          <div className="paused-badge" aria-hidden="true">
            {t.story.paused}
          </div>
        )}
      </div>
    </div>
  );
}
