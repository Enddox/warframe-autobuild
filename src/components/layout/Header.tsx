import { Link, NavLink } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/weapons', label: 'Weapons' },
  { to: '/detail', label: 'Weapon detail' },
  { to: '/build', label: 'Mod autobuild' },
  { to: '/riven-compare', label: 'Riven compare' },
];

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap bar">
        <Link className="brand" to="/" aria-label="Warframe Autobuild home">
          <img className="brand-logo" src="/images/logo-nav.png" width={449} height={68} alt="Warframe" />
          <span className="brand-sub">Autobuild</span>
        </Link>
        <nav className="main-nav" aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              {item.label}
            </NavLink>
          ))}
          <NavLink
            to="/info"
            className="nav-info-link"
            aria-label="Model coverage and limitations"
            title="What’s modeled and what isn’t"
          >
            <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M12 11v6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="7.5" r="1.25" fill="currentColor" />
            </svg>
          </NavLink>
          <NavLink
            to="/changelog"
            className="nav-info-link nav-changelog-link"
            aria-label="Changelog and version history"
            title="Changelog and version history"
          >
            <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" focusable="false">
              <path d="M4.2 12a8 8 0 1 0 2.4-5.7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M4 4.2v4.4h4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M12 7.6v4.8l3 1.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </NavLink>
        </nav>
        <div className="header-actions">
          <Link className="btn btn-sm" to="/build">Try Autobuild</Link>
          <Link className="btn btn-ghost btn-sm" to="/weapons">Weapon Table</Link>
        </div>
      </div>
    </header>
  );
}
