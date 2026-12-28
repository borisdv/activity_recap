// Draws the year story's summary as a 1080x1920 PNG (phone story size).
// Browser only: uses canvas, the Font Loading API and the Web Share API.

import { t } from '../i18n/index.js';
import { countOf, monthLetter } from './format.js';
import { SPORT_COLORS } from './palette.js';
import { summaryCells } from '../components/story/slides.jsx';

const W = 1080;
const H = 1920;
const FONT = '"Outfit Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function blob(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function fitFont(ctx, text, maxW, weight, size, min) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    s -= 2;
  } while (ctx.measureText(text).width > maxW && s > min);
}

async function fontsReady() {
  if (!document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load(`250 120px "Outfit Variable"`),
      document.fonts.load(`500 40px "Outfit Variable"`),
    ]);
  } catch {
    /* fall back to system fonts */
  }
}

export async function renderShareImage(s, units) {
  await fontsReady();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const accent = SPORT_COLORS.light[s.topSport?.category ?? 'other'];

  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 960, 160, 780, 'rgba(232,153,111,0.62)');
  blob(ctx, 40, 1060, 760, 'rgba(77,111,152,0.62)');
  blob(ctx, 980, 1860, 640, hexToRgba(accent, 0.45));

  const X = 84;
  ctx.textBaseline = 'alphabetic';

  // Wordmark
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `600 38px ${FONT}`;
  ctx.fillText('activity', X, 140);
  const w = ctx.measureText('activity ').width;
  ctx.font = `300 38px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('recap', X + w, 140);

  // Year
  ctx.fillStyle = '#fff';
  ctx.font = `250 300px ${FONT}`;
  ctx.fillText(String(s.year), X - 14, 430);
  if (s.partial) {
    ctx.font = `400 44px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(t.ui.soFar, X, 500);
  }

  // Personality
  const pm = s.persona.main;
  ctx.font = `130px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(pm.emoji, X - 4, 700);
  ctx.font = `400 32px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(t.story.myPersona, X + 180, 612);
  ctx.fillStyle = '#fff';
  fitFont(ctx, pm.name, W - X * 2 - 180, 450, 72, 40);
  ctx.fillText(pm.name, X + 178, 684);

  // Stat grid
  const cells = summaryCells(s, units);
  const gy = 790;
  const gap = 24;
  const cw = (W - X * 2 - gap) / 2;
  const ch = 196;
  cells.forEach(([label, value], i) => {
    const x = X + (i % 2) * (cw + gap);
    const y = gy + Math.floor(i / 2) * (ch + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, cw, ch, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `400 30px ${FONT}`;
    ctx.fillText(label, x + 36, y + 62);
    ctx.fillStyle = '#fff';
    fitFont(ctx, value, cw - 72, 300, 84, 36);
    ctx.fillText(value, x + 34, y + 156);
  });

  // Hours per month
  const cy = gy + 3 * (ch + gap) + 40;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = `400 30px ${FONT}`;
  ctx.fillText(t.story.hoursPerMonth, X, cy + 10);
  const top = cy + 40;
  const chartH = 190;
  const max = Math.max(...s.byMonth.map((m) => m.durationS), 1);
  const bw = (W - X * 2 - 11 * 14) / 12;
  s.byMonth.forEach((m, i) => {
    const h = m.durationS ? Math.max(6, (m.durationS / max) * chartH) : 0;
    const x = X + i * (bw + 14);
    ctx.fillStyle = m.month === s.busiestMonth.month ? '#ffffff' : 'rgba(255,255,255,0.3)';
    if (h) {
      roundRect(ctx, x, top + chartH - h, bw, h + 0.01, Math.min(10, h / 2, bw / 2));
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `400 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(monthLetter(m.month), x + bw / 2, top + chartH + 44);
    ctx.textAlign = 'left';
  });

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `400 30px ${FONT}`;
  ctx.fillText(t.story.imageFooter(countOf(s.activeDays, 'activeDay'), countOf(s.streak.length, 'day')), X, H - 64);

  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}

/** Offers a picture as a download. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canShareFiles() {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }));
  } catch {
    return false;
  }
}

/** Opens the system share sheet with the picture. */
export async function shareBlob(blob, name, title) {
  try {
    await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title });
  } catch {
    /* cancelled */
  }
}

const fileName = (s) => `activity-recap-${s.year}.png`;

export async function saveShareImage(s, units) {
  saveBlob(await renderShareImage(s, units), fileName(s));
}

export async function shareImage(s, units) {
  await shareBlob(await renderShareImage(s, units), fileName(s), t.story.shareTitle(s.year));
}
