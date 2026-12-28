import { LANGUAGES, lang, t } from '../i18n/index.js';
import { Logo, Plus, Trash } from './icons.jsx';
import { Segmented } from './ui.jsx';

const VIEWS = ['dashboard', 'compare', 'places', 'poster'];

export default function Header({ view, onView, units, onUnits, onLanguage, hasData, onAdd, onClear }) {
  return (
    <header className="topbar">
      <a className="brand" href="./" aria-label={t.ui.home}>
        <Logo />
        <span>
          activity <span className="brand-light">recap</span>
        </span>
      </a>

      {hasData && (
        <nav className="nav-pills" aria-label={t.nav.views}>
          {VIEWS.map((id) => (
            <button key={id} type="button" className="pill" aria-pressed={view === id} onClick={() => onView(id)}>
              {t.nav[id]}
            </button>
          ))}
        </nav>
      )}

      <div className="topbar-actions">
        <select className="lang-select" aria-label={t.ui.language} value={lang} onChange={(e) => onLanguage(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id} lang={l.id}>
              {l.short}
            </option>
          ))}
        </select>
        <Segmented
          label={t.ui.units}
          value={units}
          onChange={onUnits}
          options={[
            { value: 'metric', label: 'km' },
            { value: 'imperial', label: 'mi' },
          ]}
        />
        {hasData && (
          <>
            <button type="button" className="icon-btn" onClick={onClear} aria-label={t.ui.clear} title={t.ui.clear}>
              <Trash size={17} />
            </button>
            <button type="button" className="icon-btn dark" onClick={onAdd} aria-label={t.ui.add} title={t.ui.add}>
              <Plus size={18} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
