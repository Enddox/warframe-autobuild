import { Link } from 'react-router-dom';
import { WIKI_DATA } from '../../data';
import { all, bySlot, snapshot } from '../../lib/catalog';
import { APP_VERSION } from '../../lib/changelog';

function snapshotText() {
  if (!snapshot) return '';
  const d = new Date(snapshot);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(d);
}

export function Footer() {
  const incarnon = all.filter((w) => w.incarnon).length;
  const total = bySlot.Primary.length + bySlot.Secondary.length + bySlot.Melee.length;
  const stamp = snapshotText();
  return (
    <footer className="site-footer">
      <div className="footer-top">Explore the arsenal · Fan-made toolkit</div>
      <div className="wrap footer-inner">
        <nav className="footer-links" aria-label="Footer">
          <Link to="/">Home</Link>
          <Link to="/weapons">Weapon Table</Link>
          <Link to="/detail">Weapon Detail</Link>
          <Link to="/build">Mod Autobuild</Link>
          <Link to="/riven-compare">Riven compare</Link>
          <Link to="/info">Model notes</Link>
          <Link to="/changelog">Changelog</Link>
          <a href={WIKI_DATA.home} target="_blank" rel="noopener noreferrer">WARFRAME Wiki</a>
        </nav>
        <img className="footer-logo" src="/images/logo-nav.png" width={449} height={68} alt="Warframe" loading="lazy" />
        <span className="footer-submark">Autobuild</span>
        <p className="footer-copy">
          © 2026 Warframe Autobuild · Unofficial fan project, not affiliated with Digital Extremes. Data from the{' '}
          <a href={WIKI_DATA.home} target="_blank" rel="noopener noreferrer">WARFRAME Wiki</a>.
          {stamp ? <> Data snapshot: {stamp}.</> : null}
        </p>
        <div className="footer-badges">
          <span className="footer-badge">{total} weapons</span>
          <span className="footer-badge">{incarnon} Incarnon</span>
          <span className="footer-badge">Live wiki data</span>
          <Link className="footer-badge footer-version" to="/changelog" title="Changelog and version history">v{APP_VERSION}</Link>
        </div>
        <p className="footer-legal">Warframe artwork, textures and trademarks belong to Digital Extremes Ltd. Used by a non-commercial fan project with attribution.</p>
      </div>
    </footer>
  );
}
