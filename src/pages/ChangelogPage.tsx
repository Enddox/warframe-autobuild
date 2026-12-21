import { Link } from 'react-router-dom';
import { APP_VERSION, CHANGELOG } from '../lib/changelog';
import { useTitle } from '../lib/useTitle';

export function ChangelogPage() {
  useTitle('Changelog · Warframe Autobuild');
  return (
    <div className="wrap changelog-page">
      <section className="page-head">
        <p className="eyebrow">Version history</p>
        <h1>Changelog</h1>
        <p className="lede">What changed in each version, newest first. The current build is <strong style={{ color: 'var(--text)' }}>{APP_VERSION}</strong>.</p>
      </section>

      <div className="notice changelog-note">
        <strong>How to read a version code.</strong> The code is the local date and 24-hour time: <code>DDMMYYHHmm</code>. For example, <code>2112261259</code> means 21 December 2026 at 12:59. Older test builds from before 20 December 2026 did not use this format, so the history below starts with the React release.
      </div>

      <ol className="changelog-list">
        {CHANGELOG.map((entry) => {
          const current = entry.version === APP_VERSION;
          return (
            <li key={entry.version} className="panel changelog-entry">
              <div className="changelog-meta">
                <span className="changelog-version">{entry.version}</span>
                <span className="muted">{entry.date}</span>
                {current ? <span className="changelog-current">Current</span> : null}
              </div>
              <h2>{entry.title}</h2>
              <p>{entry.summary}</p>
              <ul className="info-list">
                {entry.changes.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>

      <div className="info-actions">
        <Link className="btn" to="/build">Open the autobuild</Link>
        <Link className="btn btn-ghost" to="/info">Model notes</Link>
      </div>
    </div>
  );
}
