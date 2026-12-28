import { t } from '../i18n/index.js';
import { Upload } from './icons.jsx';
import { Rich } from './ui.jsx';

export default function ImportScreen({ csvUnits, onCsvUnits, onFiles, onSample, loading }) {
  return (
    <section className="card import">
      <p className="eyebrow">{t.start.eyebrow}</p>
      <h1>{t.start.title}</h1>
      <p className="lead">{t.start.lead}</p>

      <label className="dropzone">
        <input
          type="file"
          accept=".csv,.json,.zip,text/csv,application/json"
          multiple
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <span className="dropzone-icon" aria-hidden="true">
          <Upload size={20} />
        </span>
        <span className="dropzone-title">
          {loading ? t.start.reading : t.start.choose} <span className="muted">{t.start.drag}</span>
        </span>
        <span className="muted small">
          <Rich text={t.start.formats} as="code" />
        </span>
      </label>

      <div className="import-options">
        <label className="small">
          {t.start.unitsQuestion}{' '}
          <select value={csvUnits} onChange={(e) => onCsvUnits(e.target.value)}>
            <option value="metric">{t.start.metric}</option>
            <option value="imperial">{t.start.imperial}</option>
          </select>
        </label>
        <button type="button" className="btn btn-quiet" onClick={onSample} disabled={loading}>
          {t.start.sample}
        </button>
      </div>

      <details className="howto">
        <summary>{t.start.howTitle}</summary>
        <div className="howto-body">
          <h3>{t.start.quickTitle}</h3>
          <Steps items={t.start.quick} />
          <h3>{t.start.fullTitle}</h3>
          <Steps items={t.start.full} />
          <p className="muted small">{t.start.several}</p>
        </div>
      </details>
    </section>
  );
}

function Steps({ items }) {
  return (
    <ol>
      {items.map((text) => (
        <li key={text}>
          <Rich text={text} />
        </li>
      ))}
    </ol>
  );
}
