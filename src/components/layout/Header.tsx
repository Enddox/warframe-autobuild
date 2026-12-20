import { NavLink } from 'react-router-dom';
import { APP_NAME } from '../../config';
import { useTheme } from '../../lib/theme';
import { LogoIcon, MoonIcon, SunIcon } from '../ui/Icons';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/weapons', label: 'Weapons' },
  { to: '/detail', label: 'Weapon detail' },
  { to: '/build', label: 'Mod autobuild' },
];

export function Header() {
  const { theme, toggle } = useTheme();
  const next = theme === 'light' ? 'dark' : 'light';
  return (
    <header className="site-header">
      <div className="wrap bar">
        <NavLink className="brand" to="/" aria-label={`${APP_NAME} home`}>
          <LogoIcon />
          <span>Warframe <b>Autobuild</b></span>
        </NavLink>
        <nav className="main-nav" aria-label="Main">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggle}
          aria-label={`Switch to ${next} mode`}
        >
          {theme === 'light' ? <MoonIcon width={16} height={16} /> : <SunIcon width={16} height={16} />}
          <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
        </button>
      </div>
    </header>
  );
}
