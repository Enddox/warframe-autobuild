import { snapshot } from '../../lib/catalog';

function snapshotText() {
  if (!snapshot) return '';
  const d = new Date(snapshot);
  if (Number.isNaN(d.getTime())) return '';
  return 'Data snapshot: ' + new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(d) + '.';
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <p>© 2026 Warframe Autobuild · Unofficial fan project, not affiliated with Digital Extremes.</p>
        <p>
          Data from the <a href="https://wiki.warframe.com/" target="_blank" rel="noopener noreferrer">WARFRAME Wiki</a>.{' '}
          <span>{snapshotText()}</span>{' '}
          Design inspired by <a href="https://lawsofux.com/" target="_blank" rel="noopener noreferrer">Laws of UX</a>.
        </p>
      </div>
    </footer>
  );
}
