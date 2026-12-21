import { Link, NavLink } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/weapons', label: 'Weapons' },
  { to: '/detail', label: 'Weapon detail' },
  { to: '/build', label: 'Mod autobuild' },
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
        </nav>
        <div className="header-actions">
          <Link className="btn btn-sm" to="/build">Try Autobuild</Link>
          <Link className="btn btn-ghost btn-sm" to="/weapons">Weapon Table</Link>
        </div>
      </div>
    </header>
  );
}
