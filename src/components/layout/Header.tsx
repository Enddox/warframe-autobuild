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
        </nav>
        <div className="header-actions">
          <Link className="btn btn-sm" to="/build">Try Autobuild</Link>
          <Link className="btn btn-ghost btn-sm" to="/weapons">Weapon Table</Link>
        </div>
      </div>
    </header>
  );
}
