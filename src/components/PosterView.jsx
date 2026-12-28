import { useMemo, useRef, useState } from 'react';
import { t } from '../i18n/index.js';
import { usePlaces } from '../hooks/usePlaces.js';
import { svgToPng } from '../lib/exportSvg.js';
import { canShareFiles, saveBlob, shareBlob } from '../lib/shareImage.js';
import { forYear } from '../lib/stats.js';
import { computeStory } from '../lib/story.js';
import Poster from './Poster.jsx';
import { Segmented } from './ui.jsx';
import YearStrip from './YearStrip.jsx';

const PNG_WIDTH = 2480; // A4 at 300 dpi

/** One-page summary of a year, to save as a picture or to print. */
export default function PosterView({ activities, years, year, onYear, dataEnd, units, hideIndoor, onHideIndoor }) {
  const [theme, setTheme] = useState('light');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const svg = useRef(null);
  const canShare = useMemo(canShareFiles, []);

  const list = useMemo(() => forYear(activities, year), [activities, year]);
  const story = useMemo(() => computeStory(activities, year, dataEnd), [activities, year, dataEnd]);
  const { places, outlines, status } = usePlaces(list, hideIndoor);

  const file = `activity-recap-${year === 'all' ? 'all' : year}-poster.png`;
  const exportPng = async (deliver) => {
    setBusy(true);
    setFailed(false);
    try {
      await deliver(await svgToPng(svg.current, PNG_WIDTH));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.poster.title}</h1>
          <p className="page-sub">{t.poster.sub}</p>
        </div>
        <YearStrip years={years} year={year} onYear={onYear} activities={activities} />
      </div>

      <div className="poster-layout">
        <div className="card poster-tools">
          <label className="field">
            <span>{t.poster.name}</span>
            <input type="text" value={name} maxLength={40} placeholder={t.poster.namePlaceholder} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="field">
            <span>{t.poster.theme}</span>
            <Segmented
              label={t.poster.theme}
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'light', label: t.poster.light },
                { value: 'dark', label: t.poster.dark },
              ]}
            />
          </div>
          <label className="check">
            <input type="checkbox" checked={hideIndoor} onChange={(e) => onHideIndoor(e.target.checked)} />
            <span>
              {t.places.hideIndoor} <span className="muted small">{t.places.hideIndoorHint}</span>
            </span>
          </label>
          <div className="poster-actions">
            <button type="button" className="btn" disabled={busy || status === 'loading'} onClick={() => exportPng((blob) => saveBlob(blob, file))}>
              {busy ? t.poster.saving : t.poster.save}
            </button>
            {canShare && (
              <button type="button" className="btn btn-quiet" disabled={busy || status === 'loading'} onClick={() => exportPng((blob) => shareBlob(blob, file, t.poster.title))}>
                {t.story.share}
              </button>
            )}
            <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
              {t.poster.print}
            </button>
          </div>
          {failed && <p className="small">{t.poster.failed}</p>}
          <p className="muted small">{t.places.credit}</p>
        </div>

        <div className="poster-frame">
          <Poster story={story} activities={list} places={places} outlines={outlines} units={units} theme={theme} name={name.trim()} svgRef={svg} />
        </div>
      </div>
    </>
  );
}
